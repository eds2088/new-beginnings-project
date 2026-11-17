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

async function chooseMode(page: Page, label: RegExp) {
  await page.getByRole("radio", { name: label }).check();
}

/** Nome e texto das páginas de cada PDF do ZIP. */
async function zipPdfs(bytes: Buffer) {
  const entries = await unzipEntries(bytes);
  const names = Object.keys(entries); // ordem do ZIP = ordem dos arquivos gerados
  const out: { name: string; texts: string[] }[] = [];
  for (const n of names) out.push({ name: n, texts: await pdfTexts(Buffer.from(entries[n])) });
  return out;
}

test.describe("Dividir PDF", () => {
  test("divide por intervalos e o ZIP traz um PDF por intervalo, com as páginas certas @mobile", async ({
    page,
  }) => {
    await openTool(page, "dividir-pdf");
    await upload(page, [pdfPayload("relatório ação.pdf", await makePdf(10, "R"))]);
    await expect(page.getByTestId("page-count")).toHaveText("O PDF tem 10 páginas");
    await page.getByLabel("Intervalos (um arquivo por intervalo)").fill("1-3, 4-8, 9-");
    await expect(page.getByTestId("split-preview")).toContainText("Serão criados 3 arquivos");
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Arquivos3");
    const { name, bytes } = await downloadResult(page, "zip");
    expect(name).toMatch(/\.zip$/);
    const parts = await zipPdfs(bytes);
    expect(parts.map((p) => p.name)).toEqual([
      "relatório ação-paginas-1-3.pdf",
      "relatório ação-paginas-4-8.pdf",
      "relatório ação-paginas-9-10.pdf",
    ]);
    expect(parts[0].texts).toEqual(["R 1", "R 2", "R 3"]);
    expect(parts[1].texts).toEqual(["R 4", "R 5", "R 6", "R 7", "R 8"]);
    expect(parts[2].texts).toEqual(["R 9", "R 10"]);
  });

  test("a cada N páginas: o último arquivo fica com o resto", async ({ page }) => {
    await openTool(page, "dividir-pdf");
    await upload(page, [pdfPayload("holerites.pdf", await makePdf(5, "H"))]);
    await expect(page.getByTestId("page-count")).toHaveText("O PDF tem 5 páginas");
    await chooseMode(page, /A cada N páginas/);
    await page.getByLabel("Quantas páginas em cada arquivo").fill("2");
    await expect(page.getByTestId("split-preview")).toContainText("Serão criados 3 arquivos");
    await runTool(page);
    const parts = await zipPdfs((await downloadResult(page, "zip")).bytes);
    expect(parts.map((p) => p.name)).toEqual([
      "holerites-paginas-1-2.pdf",
      "holerites-paginas-3-4.pdf",
      "holerites-pagina-5.pdf",
    ]);
    expect(parts.map((p) => p.texts)).toEqual([["H 1", "H 2"], ["H 3", "H 4"], ["H 5"]]);
  });

  test("cada página em um arquivo e ao meio", async ({ page }) => {
    await openTool(page, "dividir-pdf");
    await upload(page, [pdfPayload("apostila.pdf", await makePdf(7, "A"))]);
    await expect(page.getByTestId("page-count")).toHaveText("O PDF tem 7 páginas");
    await chooseMode(page, /Cada página em um arquivo/);
    await runTool(page);
    const single = await zipPdfs((await downloadResult(page, "zip")).bytes);
    expect(single).toHaveLength(7);
    expect(single[6]).toEqual({ name: "apostila-pagina-7.pdf", texts: ["A 7"] });

    await page.getByRole("button", { name: "Processar outro" }).click();
    await upload(page, [pdfPayload("apostila.pdf", await makePdf(7, "A"))]);
    await expect(page.getByTestId("page-count")).toHaveText("O PDF tem 7 páginas");
    await chooseMode(page, /Ao meio/);
    await expect(page.getByTestId("split-preview")).toContainText("páginas 1–4, 5–7");
    await runTool(page);
    const halves = await zipPdfs((await downloadResult(page, "zip")).bytes);
    expect(halves.map((h) => h.texts.length)).toEqual([4, 3]);
    expect(halves[1].texts[0]).toBe("A 5");
  });

  test("um único intervalo gera um único PDF (download direto) e mantém o tamanho da página", async ({
    page,
  }) => {
    await openTool(page, "dividir-pdf");
    await upload(page, [pdfPayload("planta.pdf", await makePdf(4, "P", [842, 595]))]);
    await page.getByLabel("Intervalos (um arquivo por intervalo)").fill("3 a 2");
    await expect(page.getByTestId("split-preview")).toContainText("Será criado 1 arquivo");
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("planta-paginas-3-2.pdf");
    expect(await pdfTexts(bytes)).toEqual(["P 3", "P 2"]);
    const info = await pdfInfo(bytes);
    expect(info.sizes.map((s) => [Math.round(s.width), Math.round(s.height)])).toEqual([
      [842, 595],
      [842, 595],
    ]);
  });

  test("avisa sobre intervalo inválido e não processa", async ({ page }) => {
    await openTool(page, "dividir-pdf");
    await upload(page, [pdfPayload("curto.pdf", await makePdf(3, "C"))]);
    await expect(page.getByTestId("page-count")).toHaveText("O PDF tem 3 páginas");
    await page.getByLabel("Intervalos (um arquivo por intervalo)").fill("1-2, 9");
    await expect(page.getByTestId("split-preview")).toContainText("A página 9 não existe");
    await page.getByTestId("run").click();
    await expect(page.locator("[data-sonner-toast]")).toContainText("A página 9 não existe");
    await expect(page.getByTestId("result")).toHaveCount(0);

    // "a cada N" com N >= total também é recusado
    await chooseMode(page, /A cada N páginas/);
    await page.getByLabel("Quantas páginas em cada arquivo").fill("3");
    await expect(page.getByTestId("split-preview")).toContainText("escolha um número menor que 3");
  });

  test("PDF protegido por senha mostra aviso em vez das opções", async ({ page }) => {
    await openTool(page, "dividir-pdf");
    await upload(page, [pdfPayload("boleto.pdf", await encryptedPdf())]);
    await expect(page.getByText(/“boleto\.pdf” está protegido por senha/)).toBeVisible();
    await page.getByTestId("run").click();
    await expect(page.locator("[data-sonner-toast]")).toContainText("Desbloqueie antes de dividir");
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
