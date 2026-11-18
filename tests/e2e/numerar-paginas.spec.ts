import { expect, test } from "@playwright/test";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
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
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { inspectVisual } from "../../src/engine/__tests__/stamp-fixtures";
import { encryptPdf, setQpdfWasmLoader } from "../../src/engine/qpdf";

setQpdfWasmLoader(() =>
  readFile(
    fileURLToPath(
      new URL("../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm", import.meta.url),
    ),
  ),
);

const CM = 72 / 2.54;
/** Sem locale UTF-8 o Chromium troca nomes de download com acento por "download". */
const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");
const near = (a: number, b: number, tol = 2) => Math.abs(a - b) <= tol;

/** PDF com uma página normal, uma girada 90° e uma deitada com MediaBox deslocada. */
async function rotatedPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const a = doc.addPage([595, 842]);
  a.drawText("normal", { x: 72, y: 700, size: 14, font });
  const b = doc.addPage([595, 842]);
  b.setRotation(degrees(90));
  b.drawText("girada", { x: 72, y: 700, size: 14, font });
  const c = doc.addPage([842, 595]);
  c.setMediaBox(100, 50, 842, 595);
  c.setRotation(degrees(270));
  c.drawText("deitada", { x: 200, y: 300, size: 14, font });
  return Buffer.from(await doc.save());
}

test.describe("Numerar páginas", () => {
  test("numera no topo à direita, pula a capa e usa “Página X de Y” @mobile", async ({ page }) => {
    await openTool(page, "numerar-paginas");
    await upload(page, [pdfPayload("relatório ção.pdf", await makePdf(5, "Conteudo"))]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    await expect(page.getByTestId("position-pad")).toBeVisible();

    await page.getByRole("radio", { name: "Topo, à direita" }).check();
    await page.getByRole("radio", { name: "Página 1 de 12", exact: true }).check();
    await page.getByRole("switch", { name: /Não numerar a primeira página/ }).click();
    // a prévia acompanha as opções (5 páginas, capa pulada → 1 de 4)
    await expect(page.getByTestId("number-preview")).toHaveText("Página 1 de 4");

    await runTool(page);
    await expect(page.getByTitle("relatório ção-numerado.pdf")).toBeVisible();
    const { name, bytes } = await downloadResult(page);
    if (UTF8_LOCALE) expect(name).toBe("relatório ção-numerado.pdf");
    expect((await pdfInfo(bytes)).pages).toBe(5);
    expect(await pdfTexts(bytes)).toEqual([
      "Conteudo 1",
      "Conteudo 2 Página 1 de 4",
      "Conteudo 3 Página 2 de 4",
      "Conteudo 4 Página 3 de 4",
      "Conteudo 5 Página 4 de 4",
    ]);
    const v = await inspectVisual(new Uint8Array(bytes));
    const num = v[1].texts.find((t) => t.str.startsWith("Página"))!;
    // canto superior direito, a 1 cm (padrão) das bordas
    expect(near(num.x + num.width, 595 - CM)).toBe(true);
    expect(num.y).toBeGreaterThan(842 - CM - 12);
    expect(num.y).toBeLessThan(842 - CM);
  });

  test("modelo personalizado, número inicial e intervalo em lote (ZIP)", async ({ page }) => {
    await openTool(page, "numerar-paginas");
    await upload(page, [
      pdfPayload("autos.pdf", await makePdf(4, "A")),
      pdfPayload("anexo.pdf", await makePdf(3, "B")),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await page.getByRole("radio", { name: "Personalizado" }).check();
    const tpl = page.getByLabel("Modelo do texto");
    await tpl.fill("fl.");
    await expect(page.getByText("O modelo precisa ter {n}")).toBeVisible();
    await tpl.fill("Processo nº 123 — fl. {n}/{total}");
    await page.getByLabel("Páginas a numerar").fill("2-3");
    await page.getByLabel("Começar a contagem em").fill("41");
    await expect(page.getByTestId("number-sample")).toContainText("Processo nº 123 — fl. 41/42");

    await runTool(page);
    const { name, bytes } = await downloadResult(page, "zip");
    expect(name).toMatch(/\.zip$/);
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual(["anexo-numerado.pdf", "autos-numerado.pdf"]);
    expect(await pdfTexts(entries["autos-numerado.pdf"])).toEqual([
      "A 1",
      "A 2 Processo nº 123 — fl. 41/42",
      "A 3 Processo nº 123 — fl. 42/42",
      "A 4",
    ]);
    expect(await pdfTexts(entries["anexo-numerado.pdf"])).toEqual([
      "B 1",
      "B 2 Processo nº 123 — fl. 41/42",
      "B 3 Processo nº 123 — fl. 42/42",
    ]);
  });

  test("número fica de pé e no rodapé visível em páginas giradas", async ({ page }) => {
    await openTool(page, "numerar-paginas");
    await upload(page, [pdfPayload("misto.pdf", await rotatedPdf())]);
    await page.getByRole("radio", { name: "Rodapé, à direita" }).check();
    await page.getByRole("radio", { name: "1/12", exact: true }).check();
    await runTool(page);
    const { bytes } = await downloadResult(page);
    const v = await inspectVisual(new Uint8Array(bytes));
    expect(v.map((p) => [Math.round(p.vw), Math.round(p.vh)])).toEqual([
      [595, 842],
      [842, 595],
      [595, 842],
    ]);
    v.forEach((pg, i) => {
      const t = pg.texts.find((x) => x.str === `${i + 1}/3`);
      expect(t, `número da página ${i + 1}`).toBeTruthy();
      expect(near(t!.angle, 0, 0.5)).toBe(true);
      expect(near(t!.x + t!.width, pg.vw - CM)).toBe(true);
      expect(t!.y).toBeLessThan(CM + 6);
      expect(t!.y).toBeGreaterThan(CM);
    });
  });

  test("intervalo inválido e PDF protegido mostram erro", async ({ page }) => {
    await openTool(page, "numerar-paginas");
    await upload(page, [pdfPayload("curto.pdf", await makePdf(2))]);
    await page.getByLabel("Páginas a numerar").fill("5-9");
    await expect(page.getByRole("alert").filter({ hasText: /não existe/ })).toBeVisible();
    await page.getByTestId("run").click();
    await expect(page.getByText(/não existe — o documento tem 2/).first()).toBeVisible();
    await expect(page.getByTestId("result")).toHaveCount(0);

    // PDF com senha: a ferramenta pede para desbloquear antes
    await page.getByRole("button", { name: "Remover curto.pdf" }).click();
    const locked = await encryptPdf(new Uint8Array(await makePdf(1)), { userPassword: "segredo" });
    await upload(page, [pdfPayload("fatura ção.pdf", Buffer.from(locked))]);
    await expect(page.getByTestId("locked-notice")).toContainText(
      "“fatura ção.pdf” está protegido por senha",
    );
    await page.getByLabel("Páginas a numerar").fill("");
    await page.getByTestId("run").click();
    await expect(page.getByText(/fatura ção\.pdf" está protegido por senha/).first()).toBeVisible();
    await expect(page.getByTestId("result")).toHaveCount(0);
  });
});
