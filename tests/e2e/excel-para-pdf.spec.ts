import { expect, test } from "@playwright/test";
import {
  downloadResult,
  openTool,
  pdfInfo,
  pdfTexts,
  runTool,
  unzipEntries,
  upload,
} from "./helpers";
import { makeXlsx } from "../../src/engine/__tests__/office-docs-fixtures";

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

test.describe("Excel para PDF", () => {
  test("cada aba visível vira uma seção com valores em R$, % e datas no padrão brasileiro @mobile", async ({
    page,
  }) => {
    await openTool(page, "excel-para-pdf");
    await upload(page, [
      { name: "vendas.xlsx", mimeType: XLSX_MIME, buffer: Buffer.from(await makeXlsx()) },
    ]);
    // escolha de abas: a oculta vem desmarcada
    const picker = page.getByTestId("sheet-picker");
    await expect(picker.getByText("Vendas", { exact: true })).toBeVisible();
    await expect(picker.getByRole("switch", { name: /Segredo/ })).not.toBeChecked();
    await expect(picker.getByRole("switch", { name: /Larga/ })).toBeChecked();
    // sem rolagem horizontal mesmo em 320 px de largura
    await page.setViewportSize({ width: 320, height: 760 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("vendas.pdf");
    const info = await pdfInfo(bytes);
    expect(info.pages).toBe(2);
    expect(info.title).toBe("vendas");
    const texts = await pdfTexts(bytes);
    const vendas = texts[0];
    for (const s of [
      "Vendas",
      "Produto",
      "Café torrado",
      "Açúcar mascavo",
      "R$ 1.234,56",
      "-R$ 19,90",
      "12,5%",
      "50,0%",
      "05/03/2026",
      "31/12/2026",
      "R$ 1.222,16",
      "Observação mesclada em três colunas",
    ])
      expect(vendas).toContain(s);
    // coluna e linha ocultas, aba oculta e aba vazia ficam de fora
    expect(vendas).not.toContain("Oculta");
    expect(vendas).not.toContain("Linha oculta");
    expect(texts.join(" ")).not.toContain("conteúdo da aba oculta");
    // a aba larga ganhou página própria em paisagem
    expect(texts[1]).toContain("Larga");
    expect(texts[1]).toContain("Coluna 18");
    expect(texts[1]).toContain("18.000");
    expect(info.sizes[0].width).toBeLessThan(info.sizes[0].height);
    expect(info.sizes[1].width).toBeGreaterThan(info.sizes[1].height);
    // a aba vazia é avisada
    await expect(page.getByTestId("result")).toContainText("Vazia");
  });

  test("sem ajuste à largura e em retrato, colunas que sobram continuam em outra página", async ({
    page,
  }) => {
    await openTool(page, "excel-para-pdf");
    await upload(page, [
      { name: "larga.xlsx", mimeType: XLSX_MIME, buffer: Buffer.from(await makeXlsx()) },
    ]);
    const picker = page.getByTestId("sheet-picker");
    await picker.getByRole("switch", { name: /^Vendas/ }).click();
    await expect(picker.getByRole("switch", { name: /^Vendas/ })).not.toBeChecked();
    await page.getByRole("radio", { name: /^Retrato/ }).check();
    await page.getByRole("switch", { name: /Ajustar à largura/ }).click();
    await runTool(page);
    const { bytes } = await downloadResult(page);
    const texts = await pdfTexts(bytes);
    expect(texts.length).toBeGreaterThan(1);
    expect(texts[0]).toContain("Coluna 1");
    expect(texts[0]).not.toContain("Coluna 18");
    expect(texts.at(-1)).toContain("Coluna 18");
    expect(texts.at(-1)).toContain("(continuação)");
    expect(texts.join(" ")).not.toContain("Café torrado");
    const info = await pdfInfo(bytes);
    for (const s of info.sizes) expect(s.width).toBeLessThan(s.height);
    await expect(page.getByTestId("result")).toContainText("divididas");
  });

  test("várias planilhas viram PDFs separados num ZIP", async ({ page }) => {
    await openTool(page, "excel-para-pdf");
    const x = Buffer.from(await makeXlsx());
    await upload(page, [
      { name: "janeiro.xlsx", mimeType: XLSX_MIME, buffer: x },
      { name: "fevereiro.xlsx", mimeType: XLSX_MIME, buffer: x },
    ]);
    await expect(page.getByTestId("sheet-picker")).toHaveCount(2);
    await runTool(page);
    const { bytes } = await downloadResult(page, "zip");
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual(["fevereiro.pdf", "janeiro.pdf"]);
    for (const pdf of Object.values(entries))
      expect((await pdfTexts(Buffer.from(pdf)))[0]).toContain("R$ 1.234,56");
  });

  test(".xls antigo sem servidor ativado orienta salvar como .xlsx", async ({ page }) => {
    await openTool(page, "excel-para-pdf");
    const ole = Buffer.alloc(2048);
    Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(ole);
    await upload(page, [{ name: "antigo.xls", mimeType: "application/vnd.ms-excel", buffer: ole }]);
    await expect(page.getByTestId("legacy-warning")).toContainText(".xlsx");
    await page.getByTestId("run").click();
    await expect(page.getByText(/só pode ser convertido em servidor/).first()).toBeVisible();
    await expect(page.getByTestId("result")).toHaveCount(0);
  });
});
