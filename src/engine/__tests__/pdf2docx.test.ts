import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import mammoth from "mammoth";
import { layoutToDocx } from "@/engine/pdf2docx";
import {
  cleanText,
  familyFromFontName,
  looksScanned,
  styleFromFontName,
} from "@/engine/pdf-layout";
import { encryptPdf } from "@/engine/qpdf";
import {
  PARA1,
  PARA3,
  docxParagraphs,
  docxRuns,
  layoutOf,
  makeDocLikePdf,
  makeScannedLikePdf,
  unzip,
} from "./office-fixtures";
import { makePdf } from "../../../tests/unit/helpers";

async function convert(bytes: Uint8Array) {
  const pages = await layoutOf(bytes, { name: "relatório.pdf" });
  const r = await layoutToDocx(pages, { title: "relatório" });
  const files = unzip(r.bytes);
  return { ...r, pages, files, paras: docxParagraphs(files["word/document.xml"]) };
}

describe("nomes de fonte", () => {
  it("detecta negrito/itálico e família a partir de nomes PostScript reais", () => {
    expect(styleFromFontName("ABCDEF+Arial-BoldMT")).toEqual({ bold: true, italic: false });
    expect(styleFromFontName("TimesNewRomanPS-ItalicMT")).toEqual({ bold: false, italic: true });
    expect(styleFromFontName("Calibri-BoldItalic")).toEqual({ bold: true, italic: true });
    expect(styleFromFontName("Helvetica-Oblique")).toEqual({ bold: false, italic: true });
    expect(styleFromFontName("ArialMT")).toEqual({ bold: false, italic: false });
    expect(styleFromFontName("CMBX12")).toEqual({ bold: true, italic: false });
    expect(styleFromFontName("CMTI10")).toEqual({ bold: false, italic: true });
    expect(familyFromFontName("ABCDEF+Arial-BoldMT")).toBe("Arial");
    expect(familyFromFontName("TimesNewRomanPS-ItalicMT")).toBe("Times New Roman");
    expect(familyFromFontName("Helvetica-Bold")).toBe("Arial");
    expect(familyFromFontName("OpenSans-Semibold")).toBe("Open Sans");
    expect(familyFromFontName("F1")).toBe("");
  });

  it("limpa caracteres inválidos em XML e mapeia marcadores da fonte Symbol", () => {
    expect(cleanText("a\u0001b\u000bc")).toBe("abc");
    expect(cleanText("\uf0b7 item")).toBe("• item");
    expect(cleanText("coração")).toBe("coraçã" + "o"); // NFC
  });
});

describe("layoutToDocx", () => {
  it("reconstrói títulos, parágrafos, negrito/itálico, lista e quebra de página", async () => {
    const { paras, files, model, pages } = await convert(await makeDocLikePdf());
    // nomes reais das fontes vieram do pdf.js (commonObjs)
    expect(pages[0].items.some((i) => i.font === "Helvetica-Bold" && i.bold)).toBe(true);
    expect(pages[0].items.some((i) => i.font === "Helvetica-Oblique" && i.italic)).toBe(true);

    const nonEmpty = paras.filter((p) => p.text.trim());
    const h1 = nonEmpty.find((p) => p.text === "Relatório Anual de Atividades");
    expect(h1?.style).toBe("Heading1");
    expect(nonEmpty.find((p) => p.text === "1. Introdução e contexto")?.style).toBe("Heading2");
    expect(nonEmpty.find((p) => p.text === "2. Conclusão")?.style).toBe("Heading2");

    // parágrafo quebrado em várias linhas no PDF vira um único parágrafo
    const p1 = nonEmpty.find((p) => p.text.startsWith("Este relatório"));
    expect(p1?.text).toBe(PARA1);
    expect(p1?.style).toBeNull();
    expect(nonEmpty.find((p) => p.text.startsWith("A conclusão"))?.text).toBe(PARA3);

    // runs com negrito e itálico no meio da frase
    const mixed = nonEmpty.find((p) => p.text.startsWith("Este parágrafo"))!;
    expect(mixed.text).toBe(
      "Este parágrafo tem uma palavra em negrito e outra em itálico no meio da frase.",
    );
    const runs = docxRuns(mixed.xml);
    expect(runs.find((r) => r.text === "negrito")?.bold).toBe(true);
    expect(runs.find((r) => r.text === "itálico")?.italic).toBe(true);
    expect(runs.find((r) => r.text.startsWith("Este parágrafo"))?.bold).toBe(false);

    // lista com marcadores reais do Word (numPr), sem o caractere "•" no texto
    const items = nonEmpty.filter((p) => p.xml.includes("<w:numPr>"));
    expect(items.map((p) => p.text)).toEqual([
      "Primeiro item da lista: ação, coração e informação",
      "Segundo item da lista",
    ]);
    expect(files["word/numbering.xml"]).toContain('<w:numFmt w:val="bullet"/>');

    // página 2 começa com quebra de página
    const breaks = paras.filter((p) => p.xml.includes("<w:pageBreakBefore/>"));
    expect(breaks).toHaveLength(1);
    expect(breaks[0].text).toBe("2. Conclusão");

    // tamanho A4 e fonte do corpo
    expect(files["word/document.xml"]).toMatch(/<w:pgSz w:w="11900" w:h="16840"/);
    expect(files["word/styles.xml"]).toContain('w:ascii="Arial"');
    expect(model.stats).toMatchObject({ headings: 3, bullets: 2, pages: 2 });
  });

  it("gera um DOCX válido que outro leitor (mammoth) entende", async () => {
    const { bytes } = await convert(await makeDocLikePdf());
    const html = (await mammoth.convertToHtml({ buffer: Buffer.from(bytes) })).value;
    // títulos em negrito no PDF continuam em negrito dentro do estilo de título
    expect(html).toContain("<h1><strong>Relatório Anual de Atividades</strong></h1>");
    expect(html).toContain("<h2><strong>1. Introdução e contexto</strong></h2>");
    expect(html).toContain("<strong>negrito</strong>");
    expect(html).toContain("<em>itálico</em>");
    expect(html).toMatch(/<ul><li>Primeiro item da lista: ação, coração e informação<\/li>/);
  });

  it("centraliza linhas centralizadas e mantém quebras de linha de blocos curtos", async () => {
    const doc = await PDFDocument.create();
    const reg = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const p = doc.addPage([595, 842]);
    const t = "CONTRATO DE PRESTAÇÃO DE SERVIÇOS";
    p.drawText(t, { x: (595 - bold.widthOfTextAtSize(t, 12)) / 2, y: 780, size: 12, font: bold });
    p.drawText("Contratante: Maria José de Araújo", { x: 72, y: 740, size: 11, font: reg });
    p.drawText("Rua das Acácias, 123", { x: 72, y: 725.7, size: 11, font: reg });
    p.drawText("São Paulo - SP", { x: 72, y: 711.4, size: 11, font: reg });
    p.drawText("As partes acima identificadas têm entre si justo e acertado o presente contrato.", {
      x: 72,
      y: 680,
      size: 11,
      font: reg,
    });
    const { paras } = await convert(await doc.save());
    const title = paras.find((x) => x.text === t)!;
    expect(title.xml).toContain('<w:jc w:val="center"/>');
    const runs = docxRuns(title.xml);
    expect(runs.every((r) => r.bold)).toBe(true);
    const addr = paras.find((x) => x.text.startsWith("Contratante"))!;
    expect(addr.text).toBe(
      "Contratante: Maria José de Araújo\nRua das Acácias, 123\nSão Paulo - SP",
    );
  });

  it("trata página em paisagem e PDF com 200 páginas", async () => {
    const land = await makePdf(1, { size: [842, 595], label: "Paisagem" });
    const r1 = await convert(land);
    expect(r1.files["word/document.xml"]).toMatch(
      /<w:pgSz w:w="16840" w:h="11900" w:orient="landscape"/,
    );
    expect(r1.paras.some((p) => p.text === "Paisagem 1")).toBe(true);

    const big = await makePdf(200, { label: "Página" });
    const t0 = Date.now();
    const r = await convert(big);
    expect(Date.now() - t0).toBeLessThan(30_000);
    const texts = r.paras.map((p) => p.text).filter(Boolean);
    expect(texts).toHaveLength(200);
    expect(texts[199]).toBe("Página 200");
    expect(r.paras.filter((p) => p.xml.includes("<w:pageBreakBefore/>"))).toHaveLength(199);
  });

  it("pode juntar as páginas sem quebra de página", async () => {
    const pages = await layoutOf(await makeDocLikePdf());
    const r = await layoutToDocx(pages, { pageBreaks: false });
    const paras = docxParagraphs(unzip(r.bytes)["word/document.xml"]);
    expect(paras.some((p) => p.xml.includes("<w:pageBreakBefore/>"))).toBe(false);
    expect(paras.find((p) => p.text === "2. Conclusão")?.style).toBe("Heading2");
    expect(paras.some((p) => p.text === PARA3)).toBe(true);
  });

  it("detecta PDF digitalizado (sem texto)", async () => {
    const pages = await layoutOf(await makeScannedLikePdf(3));
    expect(pages).toHaveLength(3);
    expect(looksScanned(pages)).toBe(true);
    expect(looksScanned(await layoutOf(await makeDocLikePdf()))).toBe(false);
  });

  it("recusa PDF protegido, vazio ou que não é PDF com mensagens claras", async () => {
    const enc = await encryptPdf(await makePdf(1), { userPassword: "segredo" });
    await expect(layoutOf(enc, { name: "fatura.pdf" })).rejects.toThrow(/fatura\.pdf.*protegido/);
    await expect(layoutOf(enc, { name: "fatura.pdf", password: "errada" })).rejects.toThrow(
      /Senha incorreta/,
    );
    const ok = await layoutOf(enc, { password: "segredo" });
    expect(ok[0].items.map((i) => i.str).join("")).toBe("Pagina 1");
    await expect(layoutOf(new Uint8Array(0), { name: "vazio.pdf" })).rejects.toThrow(/vazio/);
    await expect(
      layoutOf(new TextEncoder().encode("não sou um pdf"), { name: "x.pdf" }),
    ).rejects.toThrow(/não é um PDF/);
  });
});
