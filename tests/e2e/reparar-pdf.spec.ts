import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import {
  downloadResult,
  makePdf,
  openTool,
  pdfInfo,
  pdfPayload,
  pdfTexts,
  runTool,
  unzipEntries,
  upload,
} from "./helpers";

/** Sem locale UTF-8 o Chromium troca nomes de download com acento por "download". */
const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");

/** PDF sem object streams (tabela xref clássica), para poder corromper os offsets. */
async function classicPdf(pages: number, label: string): Promise<Buffer> {
  const doc = await PDFDocument.load(await makePdf(pages, label));
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

// Buffer "latin1" é ISO-8859-1 real (TextDecoder("latin1") é windows-1252 e corromperia binários)
const corrupt = (b: Buffer, f: (s: string) => string) =>
  Buffer.from(f(b.toString("latin1")), "latin1");

test.describe("Reparar PDF", () => {
  test("recupera um PDF com offsets da xref quebrados @mobile", async ({ page }) => {
    const good = await classicPdf(3, "Contrato");
    // bytes inseridos no começo deslocam todos os offsets; startxref aponta para o lugar errado
    const broken = corrupt(good, (s) =>
      s
        .replace("%PDF-1.7", "%PDF-1.7\n%lixo-inserido-que-desloca-os-offsets-da-tabela\n")
        .replace(/startxref\s+\d+/, "startxref\n999999"),
    );
    await openTool(page, "reparar-pdf");
    await upload(page, [pdfPayload("contrato ação.pdf", broken)]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    await runTool(page);
    await expect(
      page.getByRole("heading", { name: /PDF reparado: 3 páginas recuperadas/ }),
    ).toBeVisible();
    await expect(page.getByTestId("result-stats")).toContainText("Páginas recuperadas3");
    await expect(page.getByTitle("contrato ação-reparado.pdf")).toBeVisible();
    const { name, bytes } = await downloadResult(page);
    if (UTF8_LOCALE) expect(name).toBe("contrato ação-reparado.pdf");
    // o resultado abre no pdf-lib (estrito) e no pdf.js, com o texto de cada página
    expect((await pdfInfo(bytes)).pages).toBe(3);
    expect(await pdfTexts(bytes)).toEqual(["Contrato 1", "Contrato 2", "Contrato 3"]);
  });

  test("arquivo sem tabela xref e truncado no fim", async ({ page }) => {
    const good = await classicPdf(2, "Recibo");
    const broken = corrupt(good, (s) => s.slice(0, s.lastIndexOf("xref")));
    await openTool(page, "reparar-pdf");
    await upload(page, [pdfPayload("recibo.pdf", broken)]);
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("recibo-reparado.pdf");
    expect(await pdfTexts(bytes)).toEqual(["Recibo 1", "Recibo 2"]);
  });

  test("PDF íntegro: avisa honestamente que não havia problema", async ({ page }) => {
    await openTool(page, "reparar-pdf");
    await upload(page, [pdfPayload("ok.pdf", await makePdf(2, "Ok"))]);
    await runTool(page);
    await expect(
      page.getByRole("heading", { name: "O PDF não tinha problemas de estrutura" }),
    ).toBeVisible();
    await expect(page.getByText(/nenhum problema de estrutura foi encontrado/)).toBeVisible();
    const { bytes } = await downloadResult(page);
    expect(await pdfTexts(bytes)).toEqual(["Ok 1", "Ok 2"]);
  });

  test("arquivo irrecuperável: mensagem amigável, sem resultado falso", async ({ page }) => {
    const junk = Buffer.from(
      "%PDF-1.4\n" + "isto não tem nenhum objeto de PDF ".repeat(50),
      "latin1",
    );
    await openTool(page, "reparar-pdf");
    await upload(page, [pdfPayload("estragado.pdf", junk)]);
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText(
      /danificado demais|Nenhuma página recuperável/,
    );
    await expect(page.getByTestId("error")).toContainText("outra cópia");
    await expect(page.getByTestId("result")).toHaveCount(0);
  });

  test("lote: dois arquivos danificados viram um ZIP", async ({ page }) => {
    const a = corrupt(await classicPdf(1, "Alfa"), (s) =>
      s.replace(/startxref\s+\d+/, "startxref\n1"),
    );
    const b = corrupt(await classicPdf(2, "Beta"), (s) => s.slice(0, s.lastIndexOf("xref")));
    await openTool(page, "reparar-pdf");
    await upload(page, [pdfPayload("alfa.pdf", a), pdfPayload("beta.pdf", b)]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Páginas recuperadas3");
    const { bytes } = await downloadResult(page, "zip");
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual(["alfa-reparado.pdf", "beta-reparado.pdf"]);
    expect(await pdfTexts(Buffer.from(entries["beta-reparado.pdf"]))).toEqual(["Beta 1", "Beta 2"]);
  });
});
