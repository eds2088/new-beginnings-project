import { expect, test } from "@playwright/test";
import {
  downloadResult,
  makePdf,
  openTool,
  pdfPayload,
  runTool,
  unzipEntries,
  upload,
} from "./helpers";

/** Lê formato, largura, altura e DPI direto dos cabeçalhos (PNG IHDR/pHYs, JPEG SOF/JFIF). */
function imageHeader(b: Uint8Array): {
  format: "png" | "jpg";
  width: number;
  height: number;
  dpi?: number;
} {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    let dpi: number | undefined;
    let off = 8;
    while (off + 12 <= b.length) {
      const len = dv.getUint32(off);
      const type = String.fromCharCode(...b.subarray(off + 4, off + 8));
      if (type === "pHYs" && b[off + 16] === 1) dpi = Math.round(dv.getUint32(off + 8) * 0.0254);
      if (type === "IDAT") break;
      off += 12 + len;
    }
    return { format: "png", width: dv.getUint32(16), height: dv.getUint32(20), dpi };
  }
  expect(b[0] === 0xff && b[1] === 0xd8).toBe(true);
  let off = 2;
  let dpi: number | undefined;
  while (off < b.length) {
    const marker = b[off + 1];
    const len = dv.getUint16(off + 2);
    if (
      marker === 0xe0 &&
      String.fromCharCode(...b.subarray(off + 4, off + 8)) === "JFIF" &&
      b[off + 11] === 1
    )
      dpi = dv.getUint16(off + 12);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { format: "jpg", height: dv.getUint16(off + 5), width: dv.getUint16(off + 7), dpi };
    off += 2 + len;
  }
  throw new Error("SOF não encontrado");
}

/** Primeiro valor da primeira tabela de quantização (DQT) do JPEG. */
function firstQuantValue(b: Uint8Array): number {
  let off = 2;
  while (off < b.length) {
    const marker = b[off + 1];
    const len = (b[off + 2] << 8) | b[off + 3];
    if (marker === 0xdb) return b[off + 5];
    off += 2 + len;
  }
  throw new Error("DQT não encontrado");
}

const A4: [number, number] = [595, 842];

test.describe("PDF para JPG", () => {
  test("converte todas as páginas em JPG a 150 DPI com as dimensões certas @mobile", async ({
    page,
  }) => {
    await openTool(page, "pdf-para-jpg");
    await upload(page, [pdfPayload("relatório ação.pdf", await makePdf(3, "R", A4))]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Imagens3");
    const { name, bytes } = await downloadResult(page, "zip");
    expect(name).toMatch(/\.zip$/);
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries)).toEqual([
      "relatório ação-pagina-01.jpg",
      "relatório ação-pagina-02.jpg",
      "relatório ação-pagina-03.jpg",
    ]);
    for (const data of Object.values(entries)) {
      const h = imageHeader(data);
      expect(h).toEqual({
        format: "jpg",
        width: Math.floor((595 * 150) / 72),
        height: Math.floor((842 * 150) / 72),
        dpi: 150,
      });
    }
  });

  test("PNG em 300 DPI só das páginas escolhidas, com várias medidas de página", async ({
    page,
  }) => {
    await openTool(page, "pdf-para-jpg");
    await upload(page, [pdfPayload("carta.pdf", await makePdf(5, "C", [612, 792]))]);
    await page.getByRole("radio", { name: /^PNG/ }).check();
    await page.getByRole("radio", { name: /300 DPI/ }).check();
    await page.getByRole("radio", { name: /Escolher páginas/ }).check();
    await page.getByLabel("Páginas (ex.: 1-3, 5, 8-)").fill("2, 4-");
    await runTool(page);
    const entries = await unzipEntries((await downloadResult(page, "zip")).bytes);
    expect(Object.keys(entries)).toEqual([
      "carta-pagina-02.png",
      "carta-pagina-04.png",
      "carta-pagina-05.png",
    ]);
    for (const data of Object.values(entries))
      expect(imageHeader(data)).toEqual({ format: "png", width: 2550, height: 3300, dpi: 300 });
  });

  test("?formato=png já vem com PNG selecionado; 72 DPI e página única dá download direto", async ({
    page,
  }) => {
    await page.goto("/pdf-para-jpg?formato=png");
    await upload(page, [pdfPayload("panfleto.pdf", await makePdf(1, "P", [300, 400]))]);
    await expect(page.getByRole("radio", { name: /^PNG/ })).toBeChecked();
    await page.getByRole("radio", { name: /72 DPI/ }).check();
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("panfleto-pagina-01.png");
    expect(imageHeader(bytes)).toEqual({ format: "png", width: 300, height: 400, dpi: 72 });
  });

  test("lote de 2 PDFs gera imagens com o nome de cada arquivo", async ({ page }) => {
    await openTool(page, "pdf-para-jpg");
    await upload(page, [
      pdfPayload("a.pdf", await makePdf(2, "A")),
      pdfPayload("b.pdf", await makePdf(1, "B")),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await runTool(page);
    const hi = await unzipEntries((await downloadResult(page, "zip")).bytes);
    expect(Object.keys(hi)).toEqual(["a-pagina-01.jpg", "a-pagina-02.jpg", "b-pagina-01.jpg"]);
    expect(imageHeader(hi["b-pagina-01.jpg"]).width).toBe(1239);
  });

  test("a qualidade do JPG muda de fato o tamanho do arquivo", async ({ page }) => {
    const pdf = await makePdf(1, "Qualidade", A4);
    await openTool(page, "pdf-para-jpg");
    await upload(page, [pdfPayload("q.pdf", pdf)]);
    await runTool(page);
    const q90 = (await downloadResult(page)).bytes;
    await openTool(page, "pdf-para-jpg");
    await upload(page, [pdfPayload("q.pdf", pdf)]);
    const slider = page.getByRole("slider");
    await slider.focus();
    await page.keyboard.press("Home");
    await expect(page.getByText("50%")).toBeVisible();
    await runTool(page);
    const q50 = (await downloadResult(page)).bytes;
    expect(imageHeader(q50).width).toBe(imageHeader(q90).width);
    expect(q50.length).toBeLessThan(q90.length);
    // tabela de quantização: qualidade menor = divisores maiores
    expect(firstQuantValue(q50)).toBeGreaterThan(firstQuantValue(q90) * 2);
  });

  test("intervalo inválido mostra erro amigável", async ({ page }) => {
    await openTool(page, "pdf-para-jpg");
    await upload(page, [pdfPayload("curto.pdf", await makePdf(2))]);
    await page.getByRole("radio", { name: /Escolher páginas/ }).check();
    await page.getByLabel("Páginas (ex.: 1-3, 5, 8-)").fill("7");
    await expect(page.getByTestId("range-error")).toContainText("não existe");
    await page.getByTestId("run").click();
    await expect(page.locator("[data-sonner-toast]")).toContainText("A página 7 não existe");
    await expect(page.getByTestId("result")).toHaveCount(0);
  });

  test("PDF com senha de abertura é recusado com mensagem clara", async ({ page }) => {
    await openTool(page, "pdf-para-jpg");
    await upload(page, [pdfPayload("boleto.pdf", await encryptedPdf())]);
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText("protegido por senha");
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
