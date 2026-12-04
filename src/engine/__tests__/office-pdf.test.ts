import { describe, expect, it } from "vitest";
import { UserError } from "@/lib/errors";
import {
  emptyReport,
  fitTables,
  htmlSourceToDocDefinition,
  prepareHtml,
  reportWarnings,
  sanitizeHtml,
} from "@/engine/html-pdf";
import { buildStyleMap, docxToHtml, encodeAlignment } from "@/engine/docx-pdf";
import {
  MARGIN_PRESETS,
  PAGE_BREAK_MARK,
  applyPageBreaks,
  checkEmbeddableImage,
  dataUriBytes,
  renderPdf,
} from "@/engine/pdfmake-doc";
import { encryptPdf } from "@/engine/qpdf";
import { CM } from "@/engine/text-pdf";
import { DOCX_TEXT, makeDocx, makePng, pngDataUri } from "./office-docs-fixtures";
import { jsdomWindow, nodePdfMake, pdfPages } from "./office-pdf-helpers";
import { makePdf } from "../../../tests/unit/helpers";

const win = jsdomWindow();
const A4_NORMAL = { pageSize: "A4" as const, margins: MARGIN_PRESETS.normais, fontSize: 11 };

async function htmlToPdf(
  html: string,
  extra: Partial<Parameters<typeof htmlSourceToDocDefinition>[2]> = {},
) {
  const r = await htmlSourceToDocDefinition(html, win, { ...A4_NORMAL, ...extra });
  const bytes = await renderPdf(nodePdfMake(), r.docDefinition);
  return { ...r, bytes, pages: await pdfPages(bytes) };
}

async function rejects(p: Promise<unknown>, code: string) {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(UserError);
  expect((err as UserError).code).toBe(code);
  return err as UserError;
}

describe("html-pdf: sanitização", () => {
  it("remove scripts, iframes, eventos, links javascript: e campos de formulário, contando cada um", () => {
    const report = emptyReport();
    const out = sanitizeHtml(
      `<head><style>p{color:red}</style><script>alert(1)</script><link rel="stylesheet" href="a.css"></head>
       <body><p onclick="alert(2)">Olá, ação!</p><img src=x onerror="alert(3)">
       <iframe src="https://exemplo.invalid"></iframe><a href="javascript:alert(4)">clique</a>
       <form><input name="cpf" value="123"><button>Enviar</button></form><script>alert(5)</script></body>`,
      win,
      report,
    );
    expect(out).toContain("Olá, ação!");
    expect(out).toContain("clique");
    expect(out).not.toMatch(/script|onclick|onerror|iframe|javascript:|<input|<form|<style|alert/i);
    expect(report.scripts).toBe(2);
    expect(report.styleSheets).toBe(2);
    expect(report.frames).toBe(1);
    expect(report.handlers).toBe(3);
    expect(report.formFields).toBe(2);
    const w = reportWarnings(report).join(" ");
    expect(w).toContain("Nada foi executado");
    expect(w).toContain("Folhas de estilo");
  });

  it("só mantém imagens PNG/JPEG embutidas; externas e relativas saem sem download", async () => {
    const report = emptyReport();
    const clean = sanitizeHtml(
      `<img src="https://exemplo.invalid/a.png"><img src="foto.jpg"><img src="${pngDataUri(4, 4)}">
       <img src="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">`,
      win,
      report,
    );
    const body = await prepareHtml(clean, win, report);
    expect((body.match(/<img/g) ?? []).length).toBe(1);
    expect(body).toContain("data:image/png;base64,");
    expect(report.remoteImages).toBe(2);
    expect(report.unsupportedImages).toBe(2);
  });

  it("usa o conversor de imagens para formatos não suportados", async () => {
    const report = emptyReport();
    const clean = sanitizeHtml(
      `<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">`,
      win,
      report,
    );
    const seen: string[] = [];
    const body = await prepareHtml(clean, win, report, {
      convertImage: async (mime) => {
        seen.push(mime);
        return makePng(3, 3);
      },
    });
    expect(seen).toEqual(["image/gif"]);
    expect(body).toContain("data:image/png;base64,");
    expect(report.convertedImages).toBe(1);
  });

  it("troca quebras de página CSS e do Word por marcadores e remove links relativos", async () => {
    const report = emptyReport();
    const body = await prepareHtml(
      `<p>Um</p><h2 style="page-break-before: always">Dois</h2><p><hr class="quebra-de-pagina"></p><p>Três</p><a href="pagina.html">relativo</a><a href="https://exemplo.com">externo</a>`,
      win,
      report,
    );
    expect(body.split(PAGE_BREAK_MARK).length - 1).toBe(2);
    expect(body).not.toContain("<p></p>");
    expect(body).toContain("<a>relativo</a>");
    expect(body).toContain('href="https://exemplo.com"');
  });
});

describe("html-pdf: geração do PDF", () => {
  it("gera PDF com texto real, acentos, tabela e imagem, nas margens pedidas", async () => {
    const r = await htmlToPdf(
      `<h1>Relatório anual — São João</h1><p>Coração, ação, informação e pão.</p>
       <table><tr><th>Mês</th><th>Valor</th></tr><tr><td>Março</td><td>R$ 1.234,56</td></tr></table>
       <img src="${pngDataUri(200, 100)}">`,
      { margins: MARGIN_PRESETS.abnt, title: "Relatório" },
    );
    expect(r.pages).toHaveLength(1);
    const p = r.pages[0];
    for (const s of [
      "Relatório anual — São João",
      "Coração, ação, informação e pão.",
      "Mês",
      "Março",
      "R$ 1.234,56",
    ])
      expect(p.text).toContain(s);
    expect(r.tables).toBe(1);
    expect(r.images).toBe(1);
    const title = p.items.find((i) => i.str.startsWith("Relatório"))!;
    expect(Math.abs(title.x - 3 * CM)).toBeLessThan(1);
    expect(Buffer.from(r.bytes).includes(Buffer.from("/Subtype /Image"))).toBe(true);
  });

  it("aplica quebras de página, paisagem, Carta e numeração no canto superior direito", async () => {
    const r = await htmlToPdf(
      `<p>Página A</p><p style="page-break-before:always">Página B</p><p style="break-after: page">Página C</p><p>Página D</p>`,
      { pageSize: "Carta", orientation: "paisagem", pageNumbers: "topo-direita" },
    );
    expect(r.pages.map((p) => [p.width, p.height])).toEqual([
      [792, 612],
      [792, 612],
      [792, 612],
    ]);
    expect(r.pages[0].text).toContain("Página A");
    expect(r.pages[1].text).toContain("Página B");
    expect(r.pages[1].text).toContain("Página C");
    expect(r.pages[2].text).toContain("Página D");
    r.pages.forEach((p, i) => {
      const num = p.items.find((it) => it.str === String(i + 1))!;
      expect(num.y).toBeGreaterThan(612 - 2.5 * CM);
    });
  });

  it("200 páginas com quebras e numeração no rodapé", async () => {
    const html = Array.from(
      { length: 200 },
      (_, i) =>
        `<h2 style="page-break-before:always">Seção ${i + 1} — ação</h2><p>Conteúdo ${i + 1}</p>`,
    ).join("");
    const r = await htmlToPdf(html, { pageNumbers: "rodape" });
    expect(r.pages).toHaveLength(200);
    expect(r.pages[0].text).toContain("Seção 1 — ação");
    expect(r.pages[199].text).toContain("Seção 200 — ação");
    expect(r.pages[199].text).toContain("200 de 200");
  }, 60_000);

  it("tabelas largas sem larguras passam a dividir a área útil", () => {
    const content = [
      {
        table: { body: [[{ text: "a" }, { text: "b", colSpan: 2 }, {}]], widths: [400, 400, 400] },
      },
    ];
    expect(fitTables(content, 450)).toBe(1);
    const w = content[0].table.widths as number[];
    expect(w.reduce((s, x) => s + x, 0)).toBeLessThanOrEqual(450);
    const auto = [{ table: { body: [[{ text: "a" }, { text: "b" }]] } }];
    fitTables(auto, 450);
    expect((auto[0].table as { widths?: unknown }).widths).toEqual(["*", "*"]);
  });

  it("HTML vazio ou só com scripts gera erro amigável", async () => {
    await rejects(
      htmlSourceToDocDefinition("<script>alert(1)</script>   ", win, A4_NORMAL),
      "EMPTY_DOCUMENT",
    );
    await rejects(htmlSourceToDocDefinition("", win, A4_NORMAL), "EMPTY_DOCUMENT");
  });

  it("marcadores de quebra no início não criam página em branco", () => {
    const out = applyPageBreaks([
      { text: PAGE_BREAK_MARK },
      { text: "A" },
      { text: PAGE_BREAK_MARK },
      "B",
    ]);
    expect(out).toEqual([{ text: "A" }, { text: "B", pageBreak: "before" }]);
  });

  it("detecta PNG/JPEG embutíveis pelo conteúdo, não pelo MIME", () => {
    const d = dataUriBytes(
      `data:image/jpeg;base64,${Buffer.from(makePng(5, 7)).toString("base64")}`,
    )!;
    expect(d.mime).toBe("image/jpeg");
    expect(checkEmbeddableImage(d.bytes)).toEqual({ ok: true, format: "png", width: 5, height: 7 });
    expect(checkEmbeddableImage(new Uint8Array([1, 2, 3])).ok).toBe(false);
    expect(dataUriBytes("https://x")).toBeNull();
  });
});

describe("docx-pdf", () => {
  it("converte títulos, alinhamento, negrito/itálico, listas, tabela, imagem e quebra de página", async () => {
    const r = await docxToHtml(await makeDocx({ image: true }));
    const t = DOCX_TEXT;
    expect(r.images).toBe(1);
    expect(r.html).toContain(`<h1 class="al-center">${t.title}</h1>`);
    expect(r.html).toContain(`<h1>${t.heading}</h1>`);
    expect(r.html).toMatch(/<p class="al-justify">[^<]*coração/);
    expect(r.html).toContain(`<strong>${t.bold}</strong>`);
    expect(r.html).toContain(`<em>${t.italic}</em>`);
    expect(r.html).toMatch(/<ul><li>Primeiro item com ç<\/li>/);
    expect(r.html).toMatch(/<ol><li>Etapa número um<\/li>/);
    expect(r.html).toContain("<table>");
    expect(r.html).toContain('class="quebra-de-pagina"');
    expect(r.html).toContain("data:image/png;base64,");

    const d = await htmlSourceToDocDefinition(r.html, win, A4_NORMAL);
    const bytes = await renderPdf(nodePdfMake(), d.docDefinition);
    const pages = await pdfPages(bytes);
    expect(pages).toHaveLength(2);
    for (const row of t.table) for (const c of row) expect(pages[0].text).toContain(c);
    expect(pages[1].text).toContain(t.final);
    // título centralizado: começa depois da margem e antes do centro da página
    const title = pages[0].items.find((i) => i.str === t.title)!;
    expect(title.x).toBeGreaterThan(MARGIN_PRESETS.normais.left + 20);
    expect(title.x).toBeLessThan(595.28 / 2);
    // o título 1 comum fica na margem esquerda
    const h1 = pages[0].items.find((i) => i.str === t.heading)!;
    expect(Math.abs(h1.x - MARGIN_PRESETS.normais.left)).toBeLessThan(1);
  });

  it("documento longo vira várias páginas", async () => {
    const r = await docxToHtml(await makeDocx({ extraParagraphs: 400 }));
    const d = await htmlSourceToDocDefinition(r.html, win, A4_NORMAL);
    const pages = await pdfPages(await renderPdf(nodePdfMake(), d.docDefinition));
    expect(pages.length).toBeGreaterThan(8);
    expect(pages.map((p) => p.text).join(" ")).toContain(
      "Parágrafo extra número 400 com acentuação: ação.",
    );
  }, 60_000);

  it("mapa de estilos cobre títulos com alinhamento e não mexe em listas", () => {
    const map = buildStyleMap();
    expect(map).toContain("p[style-name='Heading 1§al-center'] => h1.al-center:fresh");
    expect(map).toContain("p[style-name='§al-justify'] => p.al-justify:fresh");
    expect(
      encodeAlignment({ type: "paragraph", styleName: "Heading 2", alignment: "right" }).styleName,
    ).toBe("Heading 2§al-right");
    expect(
      encodeAlignment({ type: "paragraph", styleName: null, alignment: "center", numbering: {} })
        .styleName,
    ).toBeNull();
    expect(
      encodeAlignment({ type: "paragraph", styleName: "Meu Estilo", alignment: "center" })
        .styleName,
    ).toBe("Meu Estilo");
  });

  it("arquivos inválidos geram mensagens claras", async () => {
    await rejects(docxToHtml(new Uint8Array()), "EMPTY_FILE");
    await rejects(docxToHtml(new TextEncoder().encode("não sou um docx")), "NOT_DOCX");
    const ole = new Uint8Array(1024);
    ole.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    const e = await rejects(
      docxToHtml(ole, { name: "contrato sigiloso.docx" }),
      "ENCRYPTED_OR_DOC",
    );
    expect(e.message).toContain("contrato sigiloso.docx");
    // ZIP sem word/document.xml
    const { zipSync } = await import("fflate");
    await rejects(docxToHtml(zipSync({ "outra.txt": new Uint8Array([1]) })), "INVALID_DOCX");
    // PDF protegido renomeado para .docx
    const locked = await encryptPdf(await makePdf(1), { userPassword: "1234" });
    await rejects(docxToHtml(locked), "NOT_DOCX");
  });
});
