import { expect, test, type Page } from "@playwright/test";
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

/** PDF com páginas de tamanhos/rotações dados; texto "<label> i" em cada página. */
async function pdfWith(
  label: string,
  pages: { size: [number, number]; rotate?: number }[],
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  pages.forEach((spec, i) => {
    const p = doc.addPage(spec.size);
    p.drawText(`${label} ${i + 1}`, { x: 72, y: spec.size[1] - 100, size: 24, font });
    if (spec.rotate) p.setRotation(degrees(spec.rotate));
  });
  return Buffer.from(await doc.save());
}

const A4: [number, number] = [595, 842];
const A4_LAND: [number, number] = [842, 595];

const radio = (page: Page, name: RegExp) => page.getByRole("radio", { name }).check();

test.describe("Girar PDF", () => {
  test("gira 180° só as páginas deitadas e preserva o conteúdo @mobile", async ({ page }) => {
    await openTool(page, "girar-pdf");
    await upload(page, [
      pdfPayload("misto.pdf", await pdfWith("M", [{ size: A4 }, { size: A4_LAND }, { size: A4 }])),
    ]);
    await expect(page.getByTestId("page-tile")).toHaveCount(3);
    await radio(page, /^180°/);
    await radio(page, /^Só as deitadas/);
    await expect(page.getByTestId("rotate-summary")).toHaveText("1 de 3 páginas serão giradas");
    await expect(page.getByTestId("page-tile").nth(1)).toContainText("180°");
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("misto-girado.pdf");
    const info = await pdfInfo(bytes);
    expect(info.rotations).toEqual([0, 180, 0]);
    expect(await pdfTexts(bytes)).toEqual(["M 1", "M 2", "M 3"]);
    await expect(page.getByTestId("result-stats")).toContainText("Páginas giradas1 de 3");
  });

  test("páginas específicas + ajuste página por página nas miniaturas", async ({ page }) => {
    await openTool(page, "girar-pdf");
    await upload(page, [pdfPayload("scan.pdf", await makePdf(4, "S"))]);
    await expect(page.getByTestId("page-tile")).toHaveCount(4);
    await radio(page, /^Páginas específicas/);
    await page.getByLabel("Páginas para girar").fill("2");
    await expect(page.getByTestId("rotate-summary")).toHaveText("1 de 4 páginas serão giradas");
    // toque na miniatura da página 3: +90° horário
    await page.getByTestId("page-tile").nth(2).getByRole("button").first().click();
    // botão ↺ da página 1: 90° anti-horário
    await page.getByRole("button", { name: "Girar página 1 90° no sentido anti-horário" }).click();
    await expect(page.getByTestId("page-tile").nth(0)).toContainText("90° anti-horário");
    await expect(page.getByTestId("rotate-summary")).toHaveText("3 de 4 páginas serão giradas");
    await runTool(page);
    const { bytes } = await downloadResult(page);
    expect((await pdfInfo(bytes)).rotations).toEqual([270, 90, 90, 0]);
    expect(await pdfTexts(bytes)).toEqual(["S 1", "S 2", "S 3", "S 4"]);

    // "Desfazer ajustes por página" volta a girar só a página 2
    await page.getByRole("button", { name: "Processar outro" }).click();
    await upload(page, [pdfPayload("scan.pdf", await makePdf(4, "S"))]);
    await expect(page.getByTestId("page-tile")).toHaveCount(4);
    await page.getByTestId("page-tile").nth(0).getByRole("button").first().click();
    await expect(page.getByTestId("rotate-summary")).toHaveText("4 de 4 páginas serão giradas");
    await page.getByRole("button", { name: /Desfazer ajustes por página/ }).click();
    await expect(page.getByTestId("rotate-summary")).toHaveText("4 de 4 páginas serão giradas");
    await runTool(page);
    expect((await pdfInfo((await downloadResult(page)).bytes)).rotations).toEqual([90, 90, 90, 90]);
  });

  test("lote: gira vários PDFs, somando à rotação que já existe, e entrega um ZIP", async ({
    page,
  }) => {
    await openTool(page, "girar-pdf");
    await upload(page, [
      pdfPayload("contrato.pdf", await makePdf(2, "C")),
      pdfPayload("anexo.pdf", await pdfWith("X", [{ size: A4, rotate: 90 }, { size: A4 }])),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await radio(page, /^90° anti-horário/);
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Arquivos2");
    const entries = await unzipEntries((await downloadResult(page, "zip")).bytes);
    expect(Object.keys(entries)).toEqual(["contrato-girado.pdf", "anexo-girado.pdf"]);
    expect((await pdfInfo(Buffer.from(entries["contrato-girado.pdf"]))).rotations).toEqual([
      270, 270,
    ]);
    // a página que já estava em 90° volta para 0°
    expect((await pdfInfo(Buffer.from(entries["anexo-girado.pdf"]))).rotations).toEqual([0, 270]);
    expect(await pdfTexts(Buffer.from(entries["anexo-girado.pdf"]))).toEqual(["X 1", "X 2"]);
  });

  test("explica quando nenhuma página corresponde à escolha", async ({ page }) => {
    await openTool(page, "girar-pdf");
    await upload(page, [pdfPayload("retrato.pdf", await makePdf(2, "R"))]);
    await expect(page.getByTestId("page-tile")).toHaveCount(2);
    await radio(page, /^Só as deitadas/);
    await expect(page.getByTestId("rotate-summary")).toHaveText(
      "Nenhuma página será girada com estas opções.",
    );
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText(
      "Nenhuma página deitada (paisagem) foi encontrada",
    );
    await expect(page.getByTestId("result")).toHaveCount(0);
  });

  test("intervalo inválido e PDF protegido são recusados com mensagem clara", async ({ page }) => {
    await openTool(page, "girar-pdf");
    await upload(page, [
      pdfPayload("ok.pdf", await makePdf(2, "O")),
      pdfPayload("cofre.pdf", await encryptedPdf()),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await expect(page.getByText(/“cofre\.pdf” está protegido por senha/)).toBeVisible();
    await page.getByTestId("run").click();
    await expect(page.locator("[data-sonner-toast]")).toContainText("Desbloqueie antes de girar");
    await expect(page.getByTestId("result")).toHaveCount(0);

    await page.getByRole("button", { name: "Limpar e recomeçar" }).click();
    await upload(page, [pdfPayload("ok.pdf", await makePdf(2, "O"))]);
    await radio(page, /^Páginas específicas/);
    await page.getByLabel("Páginas para girar").fill("5");
    await expect(page.getByTestId("range-error")).toContainText("A página 5 não existe");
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
