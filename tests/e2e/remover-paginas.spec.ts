import { expect, test, type Page } from "@playwright/test";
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

const thumb = (page: Page, n: number) =>
  page
    .getByTestId("page-tile")
    .nth(n - 1)
    .getByRole("button")
    .first();

const rangeBox = (page: Page) => page.getByLabel("Páginas que serão removidas");

/**
 * Nome sugerido pelo download. O Chromium sem locale UTF-8 (LANG vazio, comum em CI)
 * troca nomes com acentos por "download"; por isso também conferimos o nome exibido
 * na lista de arquivos gerados.
 */
async function expectFileName(page: Page, downloaded: string, expected: string) {
  await expect(page.getByRole("list", { name: "Arquivos gerados" })).toContainText(expected);
  const utf8 = /utf-?8/i.test(`${process.env.LC_ALL ?? ""}${process.env.LANG ?? ""}`);
  if (utf8 || /^[\x20-\x7e]*$/.test(expected)) expect(downloaded).toBe(expected);
  else expect([expected, "download"]).toContain(downloaded);
}

test.describe("Remover páginas", () => {
  test("marca páginas tocando nas miniaturas e o PDF final não tem essas páginas @mobile", async ({
    page,
  }) => {
    await openTool(page, "remover-paginas");
    await upload(page, [pdfPayload("fatura março.pdf", await makePdf(6, "F"))]);
    await expect(page.getByTestId("page-tile")).toHaveCount(6);
    await thumb(page, 2).click();
    await thumb(page, 4).click();
    await expect(thumb(page, 4)).toHaveAccessibleName(/marcada para remover/);
    await expect(rangeBox(page)).toHaveValue("2, 4");
    await expect(page.getByTestId("selection-summary")).toHaveText("2 para remover · 4 ficam");
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Removidas2");
    await expect(page.getByTestId("result-stats")).toContainText("Restantes4");
    const { name, bytes } = await downloadResult(page);
    await expectFileName(page, name, "fatura março-sem-paginas-2_4.pdf");
    expect(await pdfTexts(bytes)).toEqual(["F 1", "F 3", "F 5", "F 6"]);
  });

  test("intervalo + inverter seleção remove o resto e o arquivo encolhe", async ({ page }) => {
    await openTool(page, "remover-paginas");
    const src = await makePdf(40, "Z");
    await upload(page, [pdfPayload("digitalizacao.pdf", src)]);
    await expect(page.getByTestId("page-tile")).toHaveCount(40);
    await rangeBox(page).fill("1-3");
    await page.getByRole("button", { name: "Inverter seleção" }).click();
    await expect(rangeBox(page)).toHaveValue("4-40");
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("digitalizacao-sem-paginas-4-40.pdf");
    expect(await pdfTexts(bytes)).toEqual(["Z 1", "Z 2", "Z 3"]);
    expect(bytes.length).toBeLessThan(src.length);
  });

  test("não deixa remover todas as páginas", async ({ page }) => {
    await openTool(page, "remover-paginas");
    await upload(page, [pdfPayload("unico.pdf", await makePdf(3, "U"))]);
    await expect(page.getByTestId("page-tile")).toHaveCount(3);
    await rangeBox(page).fill("1-3");
    await expect(
      page.getByRole("alert").filter({ hasText: "Todas as páginas estão marcadas" }),
    ).toBeVisible();
    await page.getByTestId("run").click();
    await expect(page.locator("[data-sonner-toast]")).toContainText(
      "Não é possível remover todas as páginas",
    );
    await expect(page.getByTestId("result")).toHaveCount(0);
    // desmarcando uma, funciona
    await thumb(page, 2).click();
    await runTool(page);
    const { bytes } = await downloadResult(page);
    expect((await pdfInfo(bytes)).pages).toBe(1);
    expect(await pdfTexts(bytes)).toEqual(["U 2"]);
  });

  test("PDF protegido por senha mostra aviso e não processa", async ({ page }) => {
    await openTool(page, "remover-paginas");
    await upload(page, [pdfPayload("contracheque.pdf", await encryptedPdf())]);
    await expect(page.getByText(/“contracheque\.pdf” está protegido por senha/)).toBeVisible();
    await expect(page.getByTestId("page-tile")).toHaveCount(0);
    await page.getByTestId("run").click();
    await expect(page.locator("[data-sonner-toast]")).toContainText(
      "Desbloqueie antes de remover páginas",
    );
    await expect(page.getByTestId("result")).toHaveCount(0);
  });

  test("pede ao menos uma página marcada", async ({ page }) => {
    await openTool(page, "remover-paginas");
    await upload(page, [pdfPayload("a.pdf", await makePdf(2, "A"))]);
    await expect(page.getByTestId("page-tile")).toHaveCount(2);
    await page.getByTestId("run").click();
    await expect(page.locator("[data-sonner-toast]")).toContainText(
      "Marque pelo menos uma página para remover",
    );
  });
});

/** PDF criptografado de verdade (qpdf/AES-256) com senha de abertura. */
async function encryptedPdf(): Promise<Buffer> {
  const { readFile } = await import("node:fs/promises");
  const { encryptPdf, setQpdfWasmLoader } = await import("../../src/engine/qpdf");
  setQpdfWasmLoader(() =>
    readFile(new URL("../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm", import.meta.url)),
  );
  return Buffer.from(
    await encryptPdf(new Uint8Array(await makePdf(2, "S")), { userPassword: "1234" }),
  );
}
