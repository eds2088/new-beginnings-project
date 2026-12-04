import { describe, expect, it } from "vitest";
import { ConvertApiConverter, GotenbergConverter, CloudConvertConverter } from "./index";

/** Dublês de fetch que registram as requisições (testes do contrato dos adaptadores). */
function recorder(responses: ((url: string, init?: RequestInit) => Response)[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    const next = responses.shift();
    if (!next) return new Response("sem resposta", { status: 500 });
    return next(String(url), init);
  }) as typeof fetch;
  return { f, calls };
}

const bytes = new TextEncoder().encode("PK\u0003\u0004word/document.xml");

describe("adaptadores de conversão", () => {
  it("Gotenberg: envia para o endpoint LibreOffice com autenticação básica", async () => {
    const { f, calls } = recorder([() => new Response(new Uint8Array([37, 80, 68, 70]))]);
    const g = new GotenbergConverter("https://gotenberg.interno/", "user:senha", f);
    expect(g.supports("docx", "pdf")).toBe(true);
    expect(g.supports("pdf", "docx")).toBe(false);
    const out = await g.convert({ bytes, name: "contrato.docx", kind: "docx", to: "pdf" });
    expect(Array.from(out)).toEqual([37, 80, 68, 70]);
    expect(calls[0].url).toBe("https://gotenberg.interno/forms/libreoffice/convert");
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe(
      `Basic ${btoa("user:senha")}`,
    );
    expect((calls[0].init?.body as FormData).get("files")).toBeInstanceOf(Blob);
  });

  it("Gotenberg: HTML usa o Chromium e erro 5xx vira ConvertError", async () => {
    const { f, calls } = recorder([() => new Response("x", { status: 503 })]);
    const g = new GotenbergConverter("https://g", undefined, f);
    await expect(g.convert({ bytes, name: "p.html", kind: "html", to: "pdf" })).rejects.toThrow(
      /503/,
    );
    expect(calls[0].url).toBe("https://g/forms/chromium/convert/html");
  });

  it("ConvertAPI: rota from/to, Bearer e decodificação base64", async () => {
    const { f, calls } = recorder([
      () => Response.json({ Files: [{ FileName: "a.docx", FileData: btoa("DOCX!") }] }),
    ]);
    const c = new ConvertApiConverter("segredo", f);
    expect(c.supports("pdf", "docx")).toBe(true);
    const out = await c.convert({ bytes, name: "a.pdf", kind: "pdf", to: "docx" });
    expect(new TextDecoder().decode(out)).toBe("DOCX!");
    expect(calls[0].url).toBe("https://v2.convertapi.com/convert/pdf/to/docx");
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe("Bearer segredo");
  });

  it("CloudConvert: cria job, faz upload, espera e baixa", async () => {
    const { f, calls } = recorder([
      () =>
        Response.json({
          data: {
            id: "job1",
            tasks: [
              {
                id: "t1",
                name: "import-1",
                operation: "import/upload",
                status: "waiting",
                result: { form: { url: "https://upload", parameters: { key: "k" } } },
              },
            ],
          },
        }),
      () => new Response("ok"),
      () =>
        Response.json({
          data: {
            status: "finished",
            tasks: [
              {
                id: "t3",
                name: "export-1",
                operation: "export/url",
                status: "finished",
                result: { files: [{ url: "https://download/arquivo.pdf" }] },
              },
            ],
          },
        }),
      () => new Response(new Uint8Array([1, 2, 3])),
    ]);
    const c = new CloudConvertConverter("chave", f);
    const out = await c.convert({ bytes, name: "a.docx", kind: "docx", to: "pdf" });
    expect(Array.from(out)).toEqual([1, 2, 3]);
    expect(calls.map((c) => c.url)).toEqual([
      "https://api.cloudconvert.com/v2/jobs",
      "https://upload",
      "https://sync.api.cloudconvert.com/v2/jobs/job1",
      "https://download/arquivo.pdf",
    ]);
  });
});
