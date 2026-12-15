import { expect, test } from "@playwright/test";
import { strFromU8 } from "fflate";
import {
  downloadResult,
  makePdf,
  openTool,
  pdfPayload,
  runTool,
  unzipEntries,
  upload,
} from "./helpers";
import {
  docxParagraphs,
  docxRuns,
  makeDocLikePdf,
  makeScannedLikePdf,
} from "../../src/engine/__tests__/office-fixtures";

/** Sem locale UTF-8 o Chromium troca nomes de download com acento por "download". */
const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");

async function documentXml(bytes: Buffer): Promise<string> {
  const files = await unzipEntries(bytes);
  expect(Object.keys(files)).toContain("word/document.xml");
  return strFromU8(files["word/document.xml"]);
}

test.describe("PDF para Word", () => {
  test("converte PDF com títulos, negrito, itálico e lista em DOCX editável @mobile", async ({
    page,
  }) => {
    await openTool(page, "pdf-para-word");
    await upload(page, [
      pdfPayload("relatório anual ação.pdf", Buffer.from(await makeDocLikePdf())),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    // o serviço de conversão em servidor não está ativo: a opção não aparece
    await expect(page.getByTestId("options")).toBeVisible();
    await expect(page.getByTestId("engine-choice")).toHaveCount(0);
    await expect(page.getByText("Alta fidelidade (servidor)")).toHaveCount(0);
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Títulos");
    const { name, bytes } = await downloadResult(page);
    await expect(page.getByTitle("relatório anual ação.docx")).toBeVisible();
    if (UTF8_LOCALE) expect(name).toBe("relatório anual ação.docx");
    const xml = await documentXml(bytes);
    const paras = docxParagraphs(xml).filter((p) => p.text.trim());
    expect(paras.find((p) => p.text === "Relatório Anual de Atividades")?.style).toBe("Heading1");
    expect(paras.find((p) => p.text === "1. Introdução e contexto")?.style).toBe("Heading2");
    const mixed = paras.find((p) => p.text.startsWith("Este parágrafo tem"))!;
    expect(mixed.text).toBe(
      "Este parágrafo tem uma palavra em negrito e outra em itálico no meio da frase.",
    );
    const runs = docxRuns(mixed.xml);
    expect(runs.find((r) => r.text === "negrito")?.bold).toBe(true);
    expect(runs.find((r) => r.text === "itálico")?.italic).toBe(true);
    expect(paras.filter((p) => p.xml.includes("<w:numPr>")).map((p) => p.text)).toEqual([
      "Primeiro item da lista: ação, coração e informação",
      "Segundo item da lista",
    ]);
    expect(paras.find((p) => p.text.startsWith("Este relatório apresenta"))?.text).toMatch(
      /redução dos custos de operação em todas as unidades da organização\.$/,
    );
    expect(paras.filter((p) => p.xml.includes("<w:pageBreakBefore/>")).map((p) => p.text)).toEqual([
      "2. Conclusão",
    ]);
  });

  test("texto corrido sem quebra de página quando a opção é desligada", async ({ page }) => {
    await openTool(page, "pdf-para-word");
    await upload(page, [pdfPayload("contrato.pdf", Buffer.from(await makeDocLikePdf()))]);
    const sw = page.getByRole("switch", { name: /Começar cada página do PDF/ });
    await expect(sw).toBeChecked();
    await sw.click();
    await expect(sw).not.toBeChecked();
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("contrato.docx");
    const xml = await documentXml(bytes);
    expect(xml).not.toContain("<w:pageBreakBefore/>");
    expect(docxParagraphs(xml).some((p) => p.text === "2. Conclusão")).toBe(true);
  });

  test("converte vários PDFs em lote (ZIP com um DOCX por arquivo)", async ({ page }) => {
    await openTool(page, "pdf-para-word");
    await upload(page, [
      pdfPayload("primeiro.pdf", await makePdf(2, "Primeira parte")),
      pdfPayload("segundo.pdf", await makePdf(3, "Segunda parte")),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await runTool(page);
    const { name, bytes } = await downloadResult(page, "zip");
    expect(name).toMatch(/\.zip$/);
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual(["primeiro.docx", "segundo.docx"]);
    const second = docxParagraphs(await documentXml(Buffer.from(entries["segundo.docx"])));
    expect(second.map((p) => p.text).filter(Boolean)).toEqual([
      "Segunda parte 1",
      "Segunda parte 2",
      "Segunda parte 3",
    ]);
  });

  test("avisa que o PDF parece digitalizado e sugere OCR", async ({ page }) => {
    await openTool(page, "pdf-para-word");
    await upload(page, [pdfPayload("digitalizado.pdf", Buffer.from(await makeScannedLikePdf(2)))]);
    await page.getByTestId("run").click();
    const err = page.getByTestId("error");
    await expect(err).toBeVisible({ timeout: 60_000 });
    await expect(err).toContainText("digitalizado");
    await expect(err).toContainText("OCR em PDF");
  });
});
