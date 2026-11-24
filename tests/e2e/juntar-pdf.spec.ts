import { expect, test } from "@playwright/test";
import {
  downloadResult,
  makePdf,
  openTool,
  pdfInfo,
  pdfPayload,
  pdfTexts,
  runTool,
  upload,
} from "./helpers";

test.describe("Juntar PDF", () => {
  test("junta 3 PDFs na ordem escolhida e o arquivo resultante tem as páginas certas @mobile", async ({
    page,
  }) => {
    await openTool(page, "juntar-pdf");
    await upload(page, [
      pdfPayload("primeiro.pdf", await makePdf(2, "A")),
      pdfPayload("segundo com acentuação ção.pdf", await makePdf(1, "B")),
      pdfPayload("terceiro.pdf", await makePdf(3, "C")),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(3);
    // move o terceiro para cima (antes do segundo)
    await page.getByRole("button", { name: "Mover terceiro.pdf para cima" }).click();
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toMatch(/\.pdf$/);
    const info = await pdfInfo(bytes);
    expect(info.pages).toBe(6);
    expect(await pdfTexts(bytes)).toEqual(["A 1", "A 2", "C 1", "C 2", "C 3", "B 1"]);
  });

  test("rejeita arquivo que não é PDF (mesmo com extensão .pdf) e arquivo vazio", async ({
    page,
  }) => {
    await openTool(page, "juntar-pdf");
    await upload(page, [
      { name: "falso.pdf", mimeType: "application/pdf", buffer: Buffer.from("isto não é um pdf") },
      { name: "vazio.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(0) },
    ]);
    await expect(page.getByText(/2 arquivos ignorados|não é PDF|está vazio/).first()).toBeVisible();
    await expect(page.getByTestId("file-row")).toHaveCount(0);
  });

  test("encadeia o resultado para Comprimir PDF sem novo upload", async ({ page }) => {
    await openTool(page, "juntar-pdf");
    await upload(page, [
      pdfPayload("a.pdf", await makePdf(1, "A")),
      pdfPayload("b.pdf", await makePdf(1, "B")),
    ]);
    await runTool(page);
    await page.getByTestId("chain-comprimir-pdf").click();
    await expect(page).toHaveURL(/\/comprimir-pdf$/);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
  });
});
