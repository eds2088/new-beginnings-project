import { expect, test, type Page } from "@playwright/test";
import { PDFArray, PDFDict, PDFDocument, PDFName, StandardFonts, degrees } from "pdf-lib";
import { inflateSync } from "node:zlib";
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
import { inspectVisual, makePng } from "../../src/engine/__tests__/stamp-fixtures";

/** Sem locale UTF-8 o Chromium troca nomes de download com acento por "download". */
const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");
const near = (a: number, b: number, tol = 2) => Math.abs(a - b) <= tol;
/** Distância das bordas usada nos cantos (≈ 1 cm). */
const MARGIN = 28;

/** Página normal + página girada 90° com MediaBox deslocada + página deitada girada 270°. */
async function rotatedPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const a = doc.addPage([595, 842]);
  a.drawText("normal", { x: 72, y: 700, size: 14, font });
  const b = doc.addPage([595, 842]);
  b.setMediaBox(40, 60, 595, 842);
  b.setRotation(degrees(90));
  b.drawText("girada", { x: 120, y: 700, size: 14, font });
  const c = doc.addPage([842, 595]);
  c.setRotation(degrees(270));
  c.drawText("deitada", { x: 200, y: 300, size: 14, font });
  return Buffer.from(await doc.save());
}

function extGStateAlphas(doc: PDFDocument, pageIndex: number): string[] {
  const res = doc.getPage(pageIndex).node.Resources();
  const dict = res?.lookupMaybe(PDFName.of("ExtGState"), PDFDict);
  if (!dict) return [];
  return dict
    .values()
    .map((v) => doc.context.lookup(v, PDFDict).get(PDFName.of("ca"))?.toString() ?? "");
}

function pageContent(doc: PDFDocument, pageIndex: number): string {
  const contents = doc.getPage(pageIndex).node.Contents();
  const streams =
    contents instanceof PDFArray
      ? contents.asArray().map((r) => doc.context.lookup(r))
      : [contents];
  return streams
    .map((s) => {
      const raw = s as unknown as { contents: Uint8Array; dict: PDFDict };
      const filter = raw.dict.get(PDFName.of("Filter"))?.toString();
      return (
        filter === "/FlateDecode" ? inflateSync(raw.contents) : Buffer.from(raw.contents)
      ).toString("latin1");
    })
    .join("\n");
}

async function setSlider(page: Page, label: string, presses: number, key = "ArrowRight") {
  const thumb = page.locator(`[aria-label="${label}"] [role="slider"]`);
  await thumb.focus();
  for (let i = 0; i < presses; i++) await thumb.press(key);
}

test.describe("Marca d'água", () => {
  test("texto CONFIDENCIAL a 45°, no centro, com opacidade e cor escolhidas @mobile", async ({
    page,
  }) => {
    await openTool(page, "marca-dagua");
    await upload(page, [pdfPayload("contrato de locação.pdf", await makePdf(3, "Clausula"))]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    await expect(page.getByTestId("watermark-preview")).toBeVisible();
    // padrão: CONFIDENCIAL, 45°, centro, 30%
    await expect(page.getByLabel("Texto da marca d'água")).toHaveValue("CONFIDENCIAL");
    await setSlider(page, "Opacidade", 2); // 30% → 40%
    await page.getByLabel("Cor", { exact: true }).fill("#0000ff");

    await runTool(page);
    await expect(page.getByTitle("contrato de locação-marca-dagua.pdf")).toBeVisible();
    const { name, bytes } = await downloadResult(page);
    if (UTF8_LOCALE) expect(name).toBe("contrato de locação-marca-dagua.pdf");
    expect((await pdfInfo(bytes)).pages).toBe(3);
    const texts = await pdfTexts(bytes);
    texts.forEach((t, i) => {
      expect(t).toContain(`Clausula ${i + 1}`);
      expect(t).toContain("CONFIDENCIAL");
    });
    const v = await inspectVisual(new Uint8Array(bytes));
    for (const pg of v) {
      const mark = pg.texts.find((t) => t.str === "CONFIDENCIAL")!;
      expect(near(mark.angle, 45, 0.5)).toBe(true);
      expect(near(mark.cx, pg.vw / 2, 6)).toBe(true);
      expect(near(mark.cy, pg.vh / 2, 6)).toBe(true);
      expect(near(mark.size, 60, 0.5)).toBe(true);
    }
    const doc = await PDFDocument.load(bytes);
    expect(extGStateAlphas(doc, 0)).toContain("0.4");
    expect(pageContent(doc, 0)).toMatch(/0 0 1 rg/);
  });

  test("mosaico com texto acentuado, reto, só na página escolhida", async ({ page }) => {
    await openTool(page, "marca-dagua");
    await upload(page, [pdfPayload("rg.pdf", await makePdf(3, "Documento"))]);
    await page.getByLabel("Texto da marca d'água").fill("Cópia para cadastro — imobiliária");
    await page.getByRole("radio", { name: "0° (reto)" }).check();
    await page.getByRole("radio", { name: /^Mosaico/ }).check();
    await page.getByLabel("Aplicar nas páginas").fill("2");
    await setSlider(page, "Tamanho da fonte", 30, "ArrowLeft"); // 60 → 30 pt
    await runTool(page);
    const { bytes } = await downloadResult(page);
    const v = await inspectVisual(new Uint8Array(bytes));
    const TEXT = "Cópia para cadastro — imobiliária";
    // pdf.js corta o texto na borda da página: peças parciais aparecem como fragmentos
    const pieces = (i: number) => v[i].texts.filter((t) => /Cópia|imobiliária/.test(t.str));
    expect(pieces(0)).toHaveLength(0);
    expect(pieces(2)).toHaveLength(0);
    const marks = pieces(1);
    expect(marks.filter((t) => t.str === TEXT).length).toBeGreaterThanOrEqual(3);
    expect(marks.every((t) => near(t.angle, 0, 0.5) && near(t.size, 30, 0.5))).toBe(true);
    // espalhado pela página inteira, em várias linhas
    const rows = new Set(marks.map((t) => Math.round(t.y / 10)));
    expect(rows.size).toBeGreaterThanOrEqual(5);
    expect(marks.some((t) => t.cy < v[1].vh / 4)).toBe(true);
    expect(marks.some((t) => t.cy > (3 * v[1].vh) / 4)).toBe(true);
    // o conteúdo original continua lá
    expect((await pdfTexts(bytes))[1]).toContain("Documento 2");
  });

  test("logotipo PNG no canto inferior direito, de pé em páginas giradas", async ({ page }) => {
    await openTool(page, "marca-dagua");
    await upload(page, [pdfPayload("relatorio.pdf", await rotatedPdf())]);
    await page.getByRole("radio", { name: /^Imagem/ }).check();
    // sem imagem, não deixa processar
    await page.getByTestId("run").click();
    await expect(
      page.getByText("Escolha a imagem (PNG ou JPG) da marca d'água.").first(),
    ).toBeVisible();

    const png = makePng(60, 30, (x) => (x < 30 ? [220, 0, 0, 255] : [0, 0, 220, 120]));
    await page.getByLabel("Imagem da marca d'água (PNG ou JPG)").setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: Buffer.from(png),
    });
    await expect(page.getByTestId("watermark-image-name")).toContainText("logo.png");
    await page.getByRole("radio", { name: "0° (reto)" }).check();
    await page.getByRole("radio", { name: "Canto inferior direito" }).check();
    await setSlider(page, "Largura da imagem", 15, "ArrowLeft"); // 40% → 25%

    await runTool(page);
    const { bytes } = await downloadResult(page);
    const v = await inspectVisual(new Uint8Array(bytes), { images: true });
    expect(v.map((p) => [Math.round(p.vw), Math.round(p.vh)])).toEqual([
      [595, 842],
      [842, 595],
      [595, 842],
    ]);
    v.forEach((pg) => {
      expect(pg.images).toHaveLength(1);
      const im = pg.images[0];
      const w = im.bbox.maxX - im.bbox.minX;
      const h = im.bbox.maxY - im.bbox.minY;
      expect(near(w, pg.vw * 0.25, 1)).toBe(true);
      expect(near(h, w / 2, 1)).toBe(true);
      expect(near(im.bbox.maxX, pg.vw - MARGIN, 1)).toBe(true);
      expect(near(im.bbox.minY, MARGIN, 1)).toBe(true);
      // de pé: o canto inferior esquerdo da imagem fica embaixo à esquerda
      expect(
        near(im.corners[0][0], im.bbox.minX, 1) && near(im.corners[0][1], im.bbox.minY, 1),
      ).toBe(true);
    });
    // a imagem é incorporada uma vez só e reutilizada nas páginas, com transparência (SMask)
    const doc = await PDFDocument.load(bytes);
    const images = [...doc.context.enumerateIndirectObjects()].filter(
      ([, o]) =>
        (o as { dict?: PDFDict }).dict?.get(PDFName.of("Subtype"))?.toString() === "/Image",
    );
    expect(images.length).toBe(2); // imagem + máscara alfa
  });

  test("lote: vários PDFs saem num ZIP com nomes em português", async ({ page }) => {
    await openTool(page, "marca-dagua");
    await upload(page, [
      pdfPayload("fatura março.pdf", await makePdf(2, "F")),
      pdfPayload("boleto.pdf", await makePdf(1, "B")),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await page.getByRole("button", { name: "RASCUNHO" }).click();
    await runTool(page);
    const { name, bytes } = await downloadResult(page, "zip");
    expect(name).toMatch(/\.zip$/);
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual([
      "boleto-marca-dagua.pdf",
      "fatura março-marca-dagua.pdf",
    ]);
    expect(await pdfTexts(entries["fatura março-marca-dagua.pdf"])).toEqual([
      "F 1 RASCUNHO",
      "F 2 RASCUNHO",
    ]);
    expect(await pdfTexts(entries["boleto-marca-dagua.pdf"])).toEqual(["B 1 RASCUNHO"]);
  });

  test("texto vazio e intervalo inválido são recusados com mensagem clara", async ({ page }) => {
    await openTool(page, "marca-dagua");
    await upload(page, [pdfPayload("curto.pdf", await makePdf(2))]);
    await page.getByLabel("Aplicar nas páginas").fill("4");
    await expect(page.getByRole("alert").filter({ hasText: /não existe/ })).toBeVisible();
    await page.getByLabel("Aplicar nas páginas").fill("");
    await page.getByLabel("Texto da marca d'água").fill("   ");
    await page.getByTestId("run").click();
    await expect(page.getByText("Digite o texto da marca d'água.").first()).toBeVisible();
    await expect(page.getByTestId("result")).toHaveCount(0);
  });
});
