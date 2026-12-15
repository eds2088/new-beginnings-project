import { expect, test } from "@playwright/test";
import ExcelJS from "exceljs";
import { downloadResult, openTool, pdfPayload, runTool, unzipEntries, upload } from "./helpers";
import {
  STATEMENT_ROWS,
  makeScannedLikePdf,
  makeStatementPdf,
} from "../../src/engine/__tests__/office-fixtures";

async function readXlsx(bytes: Buffer) {
  const files = await unzipEntries(bytes);
  expect(Object.keys(files)).toContain("xl/workbook.xml");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes as unknown as ArrayBuffer);
  return wb;
}

function values(ws: ExcelJS.Worksheet): unknown[][] {
  const out: unknown[][] = [];
  ws.eachRow({ includeEmpty: true }, (row, r) => {
    out[r - 1] = (row.values as unknown[]).slice(1);
  });
  return out;
}

test.describe("PDF para Excel", () => {
  test("converte extrato bancário em planilha com números, moeda e datas reais @mobile", async ({
    page,
  }) => {
    await openTool(page, "pdf-para-excel");
    await upload(page, [pdfPayload("extrato-outubro.pdf", Buffer.from(await makeStatementPdf()))]);
    await expect(page.getByTestId("engine-choice")).toHaveCount(0);
    await expect(page.getByRole("switch", { name: /Converter números/ })).toBeChecked();
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Linhas");
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("extrato-outubro.xlsx");
    const wb = await readXlsx(bytes);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Página 1"]);
    const ws = wb.worksheets[0];
    const v = values(ws);
    expect(String(v[0][0])).toMatch(/^Extrato da conta corrente/);
    expect(v[1]).toEqual(["Data", "Descrição", "Valor"]);
    expect(ws.getCell("B2").font?.bold).toBe(true);
    const rows = v.slice(2);
    expect(rows.map((r) => r[1])).toEqual(STATEMENT_ROWS.map((r) => r.desc));
    expect(rows.map((r) => r[2])).toEqual([1234.56, 350, -1200, -19.9, 0.005, 10364.66]);
    expect((rows[5][0] as Date).toISOString()).toBe("2026-10-31T00:00:00.000Z");
    expect(ws.getCell("A3").numFmt).toBe("dd/mm/yyyy");
    expect(ws.getCell("C4").numFmt).toContain('"R$"');
  });

  test("todas as páginas numa aba e sem converter números", async ({ page }) => {
    await openTool(page, "pdf-para-excel");
    await upload(page, [
      pdfPayload("extrato.pdf", Buffer.from(await makeStatementPdf({ pages: 3 }))),
    ]);
    await page.getByRole("switch", { name: /Todas as páginas em uma só planilha/ }).click();
    await page.getByRole("switch", { name: /Converter números/ }).click();
    await expect(page.getByRole("switch", { name: /Converter números/ })).not.toBeChecked();
    await runTool(page);
    const { bytes } = await downloadResult(page);
    const wb = await readXlsx(bytes);
    expect(wb.worksheets).toHaveLength(1);
    const v = values(wb.worksheets[0]);
    expect(v).toHaveLength(3 * (2 + STATEMENT_ROWS.length));
    expect(String(v[v.length - 1][2])).toBe("R$ 10.364,66");
    expect(v[2][0]).toBeInstanceOf(Date);
  });

  test("uma aba por página por padrão", async ({ page }) => {
    await openTool(page, "pdf-para-excel");
    await upload(page, [
      pdfPayload("extrato.pdf", Buffer.from(await makeStatementPdf({ pages: 2 }))),
    ]);
    await runTool(page);
    const wb = await readXlsx((await downloadResult(page)).bytes);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Página 1", "Página 2"]);
    expect(String(wb.worksheets[1].getCell("A1").value)).toContain("folha 2");
  });

  test("PDF sem texto mostra aviso de OCR", async ({ page }) => {
    await openTool(page, "pdf-para-excel");
    await upload(page, [pdfPayload("nota.pdf", Buffer.from(await makeScannedLikePdf(1)))]);
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText("OCR em PDF", { timeout: 60_000 });
  });
});
