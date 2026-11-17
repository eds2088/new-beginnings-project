import { expect, test, type Page } from "@playwright/test";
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

/** Botão da miniatura da página N (1-based). */
const thumb = (page: Page, n: number) =>
  page
    .getByTestId("page-tile")
    .nth(n - 1)
    .getByRole("button")
    .first();

const rangeBox = (page: Page) => page.getByLabel("Páginas selecionadas");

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

test.describe("Extrair páginas", () => {
  test("seleciona tocando nas miniaturas e pela caixa de texto, e extrai só essas páginas @mobile", async ({
    page,
  }) => {
    await openTool(page, "extrair-paginas");
    await upload(page, [pdfPayload("edital nº 3 ação.pdf", await makePdf(8, "E"))]);
    await expect(page.getByTestId("page-tile")).toHaveCount(8);
    await thumb(page, 2).click();
    await thumb(page, 5).click();
    await expect(rangeBox(page)).toHaveValue("2, 5");
    await expect(thumb(page, 2)).toHaveAttribute("aria-pressed", "true");
    // a caixa de texto também atualiza as miniaturas
    await rangeBox(page).fill("2, 5-6");
    await expect(thumb(page, 6)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("selection-summary")).toHaveText("3 selecionadas");
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    await expectFileName(page, name, "edital nº 3 ação-paginas-2_5-6.pdf");
    expect(await pdfTexts(bytes)).toEqual(["E 2", "E 5", "E 6"]);
    await expect(page.getByTestId("result-stats")).toContainText("Páginas extraídas2, 5-6");
  });

  test("atalhos de seleção e um arquivo por página (ZIP)", async ({ page }) => {
    await openTool(page, "extrair-paginas");
    await upload(page, [pdfPayload("provas.pdf", await makePdf(7, "P"))]);
    await expect(page.getByTestId("page-tile")).toHaveCount(7);
    await page.getByRole("button", { name: "Selecionar todas" }).click();
    await expect(rangeBox(page)).toHaveValue("1-7");
    await page.getByRole("button", { name: "Pares", exact: true }).click();
    await expect(rangeBox(page)).toHaveValue("2, 4, 6");
    await page.getByRole("button", { name: "Ímpares" }).click();
    await expect(rangeBox(page)).toHaveValue("1, 3, 5, 7");
    await page.getByLabel("Salvar cada página selecionada em um arquivo separado").check();
    await runTool(page);
    const { bytes } = await downloadResult(page, "zip");
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries)).toEqual([
      "provas-pagina-1.pdf",
      "provas-pagina-3.pdf",
      "provas-pagina-5.pdf",
      "provas-pagina-7.pdf",
    ]);
    for (const [n, data] of Object.entries(entries)) {
      const num = n.match(/pagina-(\d+)/)![1];
      expect(await pdfTexts(Buffer.from(data))).toEqual([`P ${num}`]);
    }
  });

  test("mantém o tamanho e a orientação originais da página extraída", async ({ page }) => {
    await openTool(page, "extrair-paginas");
    await upload(page, [pdfPayload("planilha.pdf", await makePdf(3, "L", [842, 595]))]);
    await expect(page.getByTestId("page-tile")).toHaveCount(3);
    await rangeBox(page).fill("3");
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("planilha-pagina-3.pdf");
    const info = await pdfInfo(bytes);
    expect(info.pages).toBe(1);
    expect(Math.round(info.sizes[0].width)).toBe(842);
    expect(await pdfTexts(bytes)).toEqual(["L 3"]);
  });

  test("valida seleção vazia e intervalo inexistente", async ({ page }) => {
    await openTool(page, "extrair-paginas");
    await upload(page, [pdfPayload("curto.pdf", await makePdf(4, "C"))]);
    await expect(page.getByTestId("page-tile")).toHaveCount(4);
    await page.getByRole("button", { name: "Selecionar todas" }).click();
    await page.getByRole("button", { name: "Limpar" }).click();
    await expect(rangeBox(page)).toHaveValue("");
    await page.getByTestId("run").click();
    await expect(page.locator("[data-sonner-toast]")).toContainText(
      "Selecione pelo menos uma página para extrair",
    );
    await rangeBox(page).fill("1-20");
    await expect(page.getByTestId("range-error")).toContainText("A página 20 não existe");
    await expect(page.getByTestId("result")).toHaveCount(0);
  });

  test("PDF protegido por senha mostra aviso e não processa", async ({ page }) => {
    await openTool(page, "extrair-paginas");
    await upload(page, [pdfPayload("extrato.pdf", await encryptedPdf())]);
    await expect(page.getByText(/“extrato\.pdf” está protegido por senha/)).toBeVisible();
    await page.getByTestId("run").click();
    await expect(page.locator("[data-sonner-toast]")).toContainText("Desbloqueie antes de extrair");
    await expect(page.getByTestId("result")).toHaveCount(0);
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
