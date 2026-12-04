import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument, PDFName, PDFRawStream, StandardFonts, rgb } from "pdf-lib";
import {
  downloadResult,
  makePdf,
  openTool,
  pdfInfo,
  pdfPayload,
  pdfTexts,
  unzipEntries,
  upload,
} from "./helpers";

const LINES = ["Contrato de prestação de serviços", "nº 12345 — São Paulo"];
const TYPED = "Esta pagina ja tem texto selecionavel no arquivo original";

/** Desenha o texto em um canvas no navegador e devolve o PNG. */
async function renderTextPng(page: Page, lines: string[]): Promise<Buffer> {
  const b64 = await page.evaluate(async (lines) => {
    const c = document.createElement("canvas");
    c.width = 1400;
    c.height = 120 + lines.length * 90;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#111111";
    ctx.font = "56px Arial, Helvetica, sans-serif";
    ctx.textBaseline = "top";
    lines.forEach((l, i) => ctx.fillText(l, 60, 60 + i * 90));
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s);
  }, lines);
  return Buffer.from(b64, "base64");
}

/**
 * PDF "escaneado": páginas só com a imagem (sem camada de texto).
 * `typedPages` recebe texto real (como um PDF misto, com páginas digitadas).
 */
async function scannedPdf(png: Buffer, pages: number, typedPages: number[] = []): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const img = await doc.embedPng(png);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const p = doc.addPage([595, 842]);
    if (typedPages.includes(i)) {
      p.drawText(TYPED, { x: 60, y: 760, size: 14, font, color: rgb(0, 0, 0) });
      continue;
    }
    const w = 500;
    const h = (img.height / img.width) * w;
    p.drawImage(img, { x: 48, y: 842 - 80 - h, width: w, height: h });
  }
  return Buffer.from(await doc.save());
}

/** Bytes brutos da primeira imagem (XObject) da página — para provar que não foi recomprimida. */
async function firstImageStream(bytes: Buffer, pageIndex: number): Promise<Uint8Array | null> {
  const doc = await PDFDocument.load(bytes);
  const page = doc.getPage(pageIndex);
  const xobjects = page.node.Resources()?.lookup(PDFName.of("XObject"));
  if (!xobjects || !("entries" in xobjects)) return null;
  for (const [, ref] of (xobjects as { entries(): [PDFName, unknown][] }).entries()) {
    const s = doc.context.lookup(ref as never);
    if (s instanceof PDFRawStream && s.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"))
      return s.contents;
  }
  return null;
}

function trackRequests(page: Page): string[] {
  const urls: string[] = [];
  page.context().on("request", (r) => urls.push(r.url()));
  return urls;
}

function externalRequests(urls: string[], base: string): string[] {
  const origin = new URL(base).origin;
  return urls.filter((u) => !u.startsWith(origin) && !/^(data|blob):/.test(u));
}

async function encryptedPdf(): Promise<Buffer> {
  const { encryptPdf, setQpdfWasmLoader } = await import("../../src/engine/qpdf");
  setQpdfWasmLoader(() =>
    readFile(new URL("../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm", import.meta.url)),
  );
  return Buffer.from(
    await encryptPdf(new Uint8Array(await makePdf(2, "S")), { userPassword: "1234" }),
  );
}

test.describe("OCR em PDF", () => {
  test.setTimeout(300_000);

  test("torna pesquisável um PDF escaneado, pula a página digitada e baixa PDF + .txt @mobile", async ({
    page,
    baseURL,
  }) => {
    await openTool(page, "ocr-pdf");
    const png = await renderTextPng(page, LINES);
    const input = await scannedPdf(png, 2, [2]);
    // a página escaneada não tem nenhum texto antes do OCR
    expect(await pdfTexts(input)).toEqual(["", TYPED]);

    const urls = trackRequests(page);
    await upload(page, [pdfPayload("contrato-escaneado.pdf", input)]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    await expect(
      page.getByRole("switch", { name: /Pular páginas que já têm texto/ }),
    ).toBeChecked();
    await page.getByRole("radio", { name: /Rápida \(200 DPI\)/ }).check();
    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 280_000 });

    const stats = page.getByTestId("result-stats");
    await expect(stats).toContainText("Páginas com OCR1");
    await expect(stats).toContainText("Já tinham texto1");
    await expect(stats).toContainText("Confiança média");

    const inline = await page.getByTestId("result-text").inputValue();
    expect(inline).toContain("— Página 1 —");
    expect(inline).toContain("Contrato");
    expect(inline).toContain("12345");
    expect(inline).toContain(TYPED);

    const pdf = await downloadResult(page, 0);
    expect(pdf.name).toBe("contrato-escaneado-pesquisavel.pdf");
    const info = await pdfInfo(pdf.bytes);
    expect(info.pages).toBe(2);
    expect(info.sizes[0]).toEqual({ width: 595, height: 842 });
    const texts = await pdfTexts(pdf.bytes);
    expect(texts[0]).toContain("Contrato");
    expect(texts[0]).toContain("12345");
    expect(texts[0]).toContain("Paulo");
    // a página que já tinha texto não recebe OCR (nada duplicado)
    expect(texts[1]).toBe(TYPED);
    // a imagem escaneada é a mesma, byte a byte (sem recompressão)
    const before = await firstImageStream(input, 0);
    const after = await firstImageStream(pdf.bytes, 0);
    expect(before).not.toBeNull();
    expect(Buffer.from(after!).equals(Buffer.from(before!))).toBe(true);

    const txt = await downloadResult(page, 1);
    expect(txt.name).toBe("contrato-escaneado-texto.txt");
    expect(new TextDecoder("utf-8", { fatal: true }).decode(txt.bytes)).toBe(inline);

    expect(urls.some((u) => u.includes("/vendor/tesseract/worker.min.js"))).toBe(true);
    expect(urls.some((u) => u.includes("/vendor/tesseract/lang/por.traineddata.gz"))).toBe(true);
    expect(urls.filter((u) => u.includes("cdn.jsdelivr.net"))).toEqual([]);
    expect(externalRequests(urls, baseURL!)).toEqual([]);
  });

  test("lote com 2 PDFs e só a página escolhida (300 DPI): ZIP com PDFs e textos", async ({
    page,
    baseURL,
  }) => {
    await openTool(page, "ocr-pdf");
    const png = await renderTextPng(page, LINES);
    const a = await scannedPdf(png, 3);
    const b = await scannedPdf(png, 2);
    const urls = trackRequests(page);
    await upload(page, [pdfPayload("digitalização ação.pdf", a), pdfPayload("outro.pdf", b)]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await page.getByRole("radio", { name: /Escolher páginas/ }).check();
    await page.getByLabel("Páginas", { exact: true }).fill("2");
    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 280_000 });
    await expect(page.getByTestId("result-stats")).toContainText("Páginas com OCR2");

    const zip = await downloadResult(page, "zip");
    const entries = await unzipEntries(zip.bytes);
    const names = Object.keys(entries).sort();
    expect(names).toEqual([
      "digitalização ação-pesquisavel.pdf",
      "digitalização ação-texto.txt",
      "outro-pesquisavel.pdf",
      "outro-texto.txt",
    ]);
    const pa = await pdfTexts(entries["digitalização ação-pesquisavel.pdf"]);
    expect(pa).toHaveLength(3);
    expect(pa[0]).toBe("");
    expect(pa[1]).toContain("Contrato");
    expect(pa[1]).toContain("12345");
    expect(pa[2]).toBe("");
    const pb = await pdfTexts(entries["outro-pesquisavel.pdf"]);
    expect(pb[0]).toBe("");
    expect(pb[1]).toContain("Paulo");
    const ta = new TextDecoder().decode(entries["digitalização ação-texto.txt"]);
    expect(ta).toContain("12345");
    expect(ta).not.toContain("— Página");
    expect(externalRequests(urls, baseURL!)).toEqual([]);
  });

  test("PDF protegido por senha é recusado com orientação", async ({ page }) => {
    await openTool(page, "ocr-pdf");
    await upload(page, [pdfPayload("boleto.pdf", await encryptedPdf())]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    await page.getByTestId("run").click();
    // conforme o tipo de criptografia, o aviso vem na validação (toast) ou ao abrir o PDF
    await expect(page.locator('[data-testid="error"], [data-sonner-toast]').first()).toContainText(
      /boleto\.pdf.*protegido por senha.*Desbloquear PDF/,
    );
    await expect(page.getByTestId("result")).toHaveCount(0);
  });

  test("intervalo de páginas inválido mostra erro antes de processar", async ({ page }) => {
    await openTool(page, "ocr-pdf");
    const png = await renderTextPng(page, LINES);
    await upload(page, [pdfPayload("curto.pdf", await scannedPdf(png, 2))]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    await page.getByRole("radio", { name: /Escolher páginas/ }).check();
    await page.getByLabel("Páginas", { exact: true }).fill("5-9");
    await page.getByTestId("run").click();
    await expect(page.locator("[data-sonner-toast]")).toContainText("curto.pdf");
    await expect(page.getByTestId("result")).toHaveCount(0);
  });
  test("opções cabem em 320 px sem rolagem horizontal e com alvos de toque de 44 px @mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await openTool(page, "ocr-pdf");
    await upload(page, [
      pdfPayload("a.pdf", await scannedPdf(await renderTextPng(page, LINES), 1)),
    ]);
    await expect(page.getByTestId("options")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const box = await page.getByTestId("run").boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    for (const sw of await page.getByTestId("options").getByRole("switch").all()) {
      const row = await sw.locator("xpath=..").boundingBox();
      expect(row!.height).toBeGreaterThanOrEqual(44);
    }
  });
});
