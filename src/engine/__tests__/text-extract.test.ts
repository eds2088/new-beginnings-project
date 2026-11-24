import { describe, expect, it } from "vitest";
import { analyzeText, buildText, cleanPageText, joinParagraphs } from "@/engine/text-extract";
import { itemsToText, type TextItemPos } from "@/lib/pdf/pdfjs";
import { embedUnicodeFont } from "@/engine/fonts";
import { encryptPdf } from "@/engine/qpdf";
import { STD_FONTS } from "../../../tests/unit/helpers";
import { makeTextPdf } from "./extraction-fixtures";

/** Mesmo caminho do navegador: pdf.js → itens com posição → itemsToText. */
async function pdfPageTexts(bytes: Uint8Array, password?: string): Promise<string[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), password, standardFontDataUrl: STD_FONTS });
  const doc = await task.promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    const items: TextItemPos[] = [];
    for (const it of tc.items) {
      if (!("str" in it)) continue;
      const t = it.transform as number[];
      items.push({
        str: it.str,
        x: t[4],
        y: t[5],
        width: it.width,
        height: it.height || Math.hypot(t[2], t[3]),
        fontName: it.fontName,
        hasEOL: it.hasEOL,
      });
    }
    out.push(itemsToText(items));
  }
  await task.destroy();
  return out;
}

const LONG = [
  "A presente cláusula estabelece que o pagamento será efetuado em até trinta",
  "dias corridos após a emissão da nota fiscal, mediante comprovação da execução",
  "dos serviços contratados.",
  "",
  "Parágrafo único: a multa por atraso é de 2% ao mês.",
];

describe("buildText", () => {
  it("keeps line layout or joins wrapped lines into paragraphs", () => {
    const page = LONG.join("\n");
    expect(buildText([page], { markPages: false, layout: "linhas" })).toBe(`${page}\n`);
    const para = buildText([page], { markPages: false, layout: "paragrafos" });
    expect(para).toBe(
      "A presente cláusula estabelece que o pagamento será efetuado em até trinta dias corridos após a emissão da nota fiscal, mediante comprovação da execução dos serviços contratados.\n\nParágrafo único: a multa por atraso é de 2% ao mês.\n",
    );
  });

  it("marks the start of every page, including empty ones", () => {
    const t = buildText(["primeira", "", "terceira"], { markPages: true, layout: "linhas" });
    expect(t).toBe(
      "--- Página 1 ---\n\nprimeira\n\n--- Página 2 ---\n\n--- Página 3 ---\n\nterceira\n",
    );
    expect(buildText(["", ""], { markPages: false, layout: "linhas" })).toBe("");
  });

  it("joins hyphenated words and keeps list items separate", () => {
    const text = [
      "Este é um texto razoavelmente comprido que termina com uma pala-",
      "vra quebrada e continua normalmente na linha seguinte do documento.",
      "1. Primeiro item da lista",
      "2. Segundo item da lista",
    ].join("\n");
    const out = joinParagraphs(text);
    expect(out).toContain("pala-vra quebrada");
    expect(out).toContain("\n\n1. Primeiro item da lista\n\n2. Segundo item da lista");
  });

  it("cleans invisible and control characters and normalizes accents (NFC)", () => {
    const s = cleanPageText(`ac\u0327a\u0303o\u00ad\u200b \u0007fim  \r\nlinha\u00a0dois   `);
    expect(s).toBe("ação fim\nlinha dois");
  });
});

describe("analyzeText", () => {
  it("detects scanned (image-only) PDFs and empty pages", () => {
    const a = analyzeText(["", " ", "12"]);
    expect(a.noText).toBe(false);
    expect(a.likelyScanned).toBe(true);
    expect(a.emptyPages).toEqual([1, 2, 3]);
    expect(analyzeText(["", ""]).noText).toBe(true);
    const ok = analyzeText([LONG.join("\n")]);
    expect(ok.likelyScanned).toBe(false);
    expect(ok.words).toBe(38);
  });
});

describe("text extraction end to end (pdf.js in Node)", () => {
  it("extracts accented Portuguese text with line breaks and page markers", async () => {
    const bytes = await makeTextPdf(
      [LONG, ["Ação, coração e informação.", "Seção 2 — São Paulo"]],
      (doc) => embedUnicodeFont(doc),
    );
    const pages = await pdfPageTexts(bytes);
    expect(pages[1]).toBe("Ação, coração e informação.\nSeção 2 — São Paulo");
    const txt = buildText(pages, { markPages: true, layout: "paragrafos" });
    expect(txt).toContain("--- Página 1 ---\n\nA presente cláusula estabelece");
    expect(txt).toContain("serviços contratados.\n\nParágrafo único");
    expect(txt).toContain("--- Página 2 ---\n\nAção, coração e informação.\n\nSeção 2 — São Paulo");
  });

  it("handles 200 pages", async () => {
    const pages = Array.from({ length: 200 }, (_, i) => [`Página ${i + 1} do relatório`]);
    const bytes = await makeTextPdf(pages);
    const texts = await pdfPageTexts(bytes);
    expect(texts).toHaveLength(200);
    const txt = buildText(texts, { markPages: true, layout: "linhas" });
    expect(txt.match(/--- Página \d+ ---/g)).toHaveLength(200);
    expect(txt).toContain("--- Página 200 ---\n\nPágina 200 do relatório");
  });

  it("encrypted PDFs need the password (pdf.js refuses without it)", async () => {
    const bytes = await makeTextPdf([["Confidencial"]]);
    const locked = await encryptPdf(bytes, { userPassword: "1234" });
    await expect(pdfPageTexts(locked)).rejects.toThrow(/password/i);
    expect(await pdfPageTexts(locked, "1234")).toEqual(["Confidencial"]);
  });
});
