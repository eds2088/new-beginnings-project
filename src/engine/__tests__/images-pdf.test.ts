import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName, PDFDict } from "pdf-lib";
import {
  IMAGE_MARGINS,
  MAX_PAGE_PT,
  directEmbeddable,
  displaySize,
  imagesToPdf,
  layoutImage,
  type EmbeddableImage,
} from "@/engine/images-pdf";
import { inspectVisual, makeFakeJpeg, makePng } from "./stamp-fixtures";

const near = (a: number, b: number, tol = 0.6) => Math.abs(a - b) <= tol;

function jpg(name: string, w: number, h: number, orientation?: number): EmbeddableImage {
  const e = directEmbeddable(makeFakeJpeg(w, h, { orientation }), name);
  if (!e) throw new Error("fixture");
  return e;
}

describe("directEmbeddable", () => {
  it("reconhece JPEG (com orientação) e PNG; rejeita outros formatos", () => {
    expect(jpg("foto.jpg", 4032, 3024, 6)).toMatchObject({
      format: "jpg",
      width: 4032,
      height: 3024,
      orientation: 6,
    });
    expect(displaySize(jpg("f.jpg", 4032, 3024, 6))).toEqual({ width: 3024, height: 4032 });
    expect(directEmbeddable(makePng(30, 10), "a.png")).toMatchObject({
      format: "png",
      width: 30,
      height: 10,
      orientation: 1,
    });
    const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
    expect(directEmbeddable(webp, "a.webp")).toBeNull();
    const arith = makeFakeJpeg(10, 10);
    arith[arith.findIndex((v, i) => v === 0xff && arith[i + 1] === 0xc0) + 1] = 0xc9;
    expect(directEmbeddable(arith, "aritmetico.jpg")).toBeNull();
  });
});

describe("layoutImage", () => {
  it("A4 automático: retrato para foto em pé, paisagem para foto deitada", () => {
    const p = layoutImage(3024, 4032, { pageSize: "A4", margin: "sem" });
    expect([p.pageWidth, p.pageHeight]).toEqual([595.28, 841.89]);
    const l = layoutImage(4032, 3024, { pageSize: "A4", margin: "sem" });
    expect([l.pageWidth, l.pageHeight]).toEqual([841.89, 595.28]);
    expect(near(l.height, 595.28)).toBe(true);
    expect(near(l.width, 595.28 * (4032 / 3024))).toBe(true);
  });

  it("orientação forçada, margens e centralização sem distorcer", () => {
    const r = layoutImage(4000, 1000, {
      pageSize: "Carta",
      orientation: "retrato",
      margin: "grande",
    });
    expect([r.pageWidth, r.pageHeight]).toEqual([612, 792]);
    const m = IMAGE_MARGINS.grande;
    expect(near(m, 70.87, 0.01)).toBe(true);
    expect(near(r.width, 612 - 2 * m)).toBe(true);
    expect(near(r.height, r.width / 4)).toBe(true);
    expect(near(r.x, m)).toBe(true);
    expect(near(r.y + r.height / 2, 396)).toBe(true);
    const p = layoutImage(100, 400, { pageSize: "A4", orientation: "paisagem", margin: "pequena" });
    expect(p.pageWidth).toBeGreaterThan(p.pageHeight);
    expect(near(p.height, 595.28 - 2 * IMAGE_MARGINS.pequena)).toBe(true);
    expect(near(p.x + p.width / 2, 841.89 / 2)).toBe(true);
  });

  it("ajustar à imagem: 96 ppp, margem em volta e limites do PDF", () => {
    const r = layoutImage(800, 600, { pageSize: "ajustar", margin: "pequena" });
    const m = IMAGE_MARGINS.pequena;
    expect(near(r.width, 600)).toBe(true);
    expect(near(r.height, 450)).toBe(true);
    expect(near(r.pageWidth, 600 + 2 * m)).toBe(true);
    const huge = layoutImage(40000, 20000, { pageSize: "ajustar", margin: "sem" });
    expect(huge.pageWidth).toBeLessThanOrEqual(MAX_PAGE_PT);
    expect(near(huge.pageHeight, MAX_PAGE_PT / 2)).toBe(true);
    const icon = layoutImage(16, 16, { pageSize: "ajustar", margin: "sem" });
    expect(icon.pageWidth).toBe(72);
  });
});

describe("imagesToPdf", () => {
  it("uma imagem por página, na ordem, com tamanhos de página corretos", async () => {
    const imgs = [
      jpg("retrato.jpg", 300, 400),
      jpg("paisagem.jpg", 400, 300),
      { ...directEmbeddable(makePng(50, 50), "quadrado.png")! },
    ];
    const r = await imagesToPdf(imgs, { pageSize: "A4", margin: "sem" });
    expect(r.pageCount).toBe(3);
    const doc = await PDFDocument.load(r.bytes);
    const sizes = doc.getPages().map((p) => p.getSize());
    expect(sizes).toEqual([
      { width: 595.28, height: 841.89 },
      { width: 841.89, height: 595.28 },
      { width: 595.28, height: 841.89 },
    ]);
    const v = await inspectVisual(r.bytes, { images: true });
    expect(v.map((p) => p.images.length)).toEqual([1, 1, 1]);
    // página 2: imagem deitada ocupando toda a altura
    const b = v[1].images[0].bbox;
    expect(near(b.maxY - b.minY, 595.28)).toBe(true);
    expect(near((b.minX + b.maxX) / 2, 841.89 / 2)).toBe(true);
  });

  it.each([3, 6, 8])(
    "foto de celular com EXIF %i aparece de pé, sem recomprimir e sem EXIF",
    async (o) => {
      const original = makeFakeJpeg(400, 300, { orientation: o });
      const img = directEmbeddable(original, "foto.jpg")!;
      const r = await imagesToPdf([img], { pageSize: "ajustar", margin: "sem" });
      const doc = await PDFDocument.load(r.bytes);
      const rotated = o >= 5;
      expect(doc.getPage(0).getSize()).toEqual(
        rotated ? { width: 225, height: 300 } : { width: 300, height: 225 },
      );
      const [pg] = await inspectVisual(r.bytes, { images: true });
      const im = pg.images[0];
      // a imagem cobre a página inteira
      expect(near(im.bbox.minX, 0) && near(im.bbox.minY, 0)).toBe(true);
      expect(near(im.bbox.maxX, pg.vw) && near(im.bbox.maxY, pg.vh)).toBe(true);
      // onde aparece o canto superior esquerdo gravado (u=0, v=1)
      const [x, y] = im.corners[2];
      const where = `${y > pg.vh / 2 ? "topo" : "base"}-${x < pg.vw / 2 ? "esquerda" : "direita"}`;
      expect(where).toBe({ 3: "base-direita", 6: "topo-direita", 8: "base-esquerda" }[o]);
      // bytes da imagem: o JPEG original menos o bloco EXIF (sem recompressão)
      const stream = imageStreams(doc)[0];
      expect(stream.dict.get(PDFName.of("Filter"))?.toString()).toBe("/DCTDecode");
      expect(Buffer.from(stream.contents).includes(Buffer.from("Exif"))).toBe(false);
      expect(Buffer.from(original).includes(Buffer.from(stream.contents.subarray(-30)))).toBe(true);
    },
  );

  it("PNG com transparência mantém a máscara alfa (SMask)", async () => {
    const png = makePng(20, 20, (x) => (x < 10 ? [0, 128, 0, 255] : [0, 0, 0, 0]));
    const r = await imagesToPdf([directEmbeddable(png, "logo.png")!], { margin: "pequena" });
    const doc = await PDFDocument.load(r.bytes);
    const imgs = imageStreams(doc);
    expect(imgs.some((s) => s.dict.has(PDFName.of("SMask")))).toBe(true);
  });

  it("100 imagens com progresso", async () => {
    const imgs = Array.from({ length: 100 }, (_, i) =>
      jpg(`foto ${i + 1} ção.jpg`, 64, 48, (i % 8) + 1),
    );
    const progress: number[] = [];
    const r = await imagesToPdf(imgs, { onProgress: (f) => progress.push(f) });
    expect(r.pageCount).toBe(100);
    expect(progress.at(-1)).toBe(1);
  });

  it("erros amigáveis: nenhuma imagem, imagem corrompida com nome, cancelado", async () => {
    await expect(imagesToPdf([])).rejects.toThrow(/pelo menos uma imagem/);
    const broken: EmbeddableImage = {
      name: "comprovante ção.png",
      format: "png",
      bytes: makePng(4, 4).slice(0, 40),
      width: 4,
      height: 4,
      orientation: 1,
    };
    await expect(imagesToPdf([broken])).rejects.toThrow(/comprovante ção\.png/);
    const ac = new AbortController();
    ac.abort();
    await expect(imagesToPdf([jpg("a.jpg", 10, 10)], { signal: ac.signal })).rejects.toThrow(
      /cancelado/,
    );
  });
});

function imageStreams(doc: PDFDocument): { dict: PDFDict; contents: Uint8Array }[] {
  const out: { dict: PDFDict; contents: Uint8Array }[] = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    const s = obj as unknown as { dict?: PDFDict; contents?: Uint8Array };
    if (
      s.dict instanceof PDFDict &&
      s.dict.get(PDFName.of("Subtype"))?.toString() === "/Image" &&
      s.contents
    )
      out.push({ dict: s.dict, contents: s.contents });
  }
  return out;
}
