import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName } from "pdf-lib";
import { extractImages, extractedImageName, unpredict } from "@/engine/pdf-images";
import { readImageHeader } from "@/engine/raster";
import { encryptPdf } from "@/engine/qpdf";
import { makePdf } from "../../../tests/unit/helpers";
import { JPEG_64x48, addRawImage, decodePng, makeRgbaPng } from "./extraction-fixtures";

async function pdfWithJpegAndPng() {
  const doc = await PDFDocument.create();
  const jpg = await doc.embedJpg(JPEG_64x48);
  const { png, data } = makeRgbaPng(40, 36);
  const pngImg = await doc.embedPng(png);
  const p1 = doc.addPage([400, 400]);
  p1.drawImage(jpg, { x: 10, y: 10, width: 64, height: 48 });
  p1.drawImage(pngImg, { x: 100, y: 100, width: 40, height: 36 });
  const p2 = doc.addPage([400, 400]);
  // mesma imagem (mesmo objeto) usada de novo: não pode duplicar
  p2.drawImage(jpg, { x: 50, y: 50, width: 128, height: 96 });
  // mesmo JPEG incorporado de novo como outro objeto: duplicata por conteúdo
  const jpgCopy = await doc.embedJpg(JPEG_64x48);
  p2.drawImage(jpgCopy, { x: 200, y: 200, width: 64, height: 48 });
  return { bytes: await doc.save(), rgba: data };
}

describe("extractImages", () => {
  it("copies JPEG bytes exactly and decodes Flate+SMask images to PNG with alpha", async () => {
    const { bytes, rgba } = await pdfWithJpegAndPng();
    const r = await extractImages(bytes, { name: "catálogo.pdf" });
    expect(r.pageCount).toBe(2);
    expect(r.images).toHaveLength(2);
    expect(r.duplicates).toBe(1);
    const jpg = r.images.find((i) => i.ext === "jpg")!;
    expect(jpg.source).toBe("original");
    expect(Buffer.from(jpg.bytes).equals(Buffer.from(JPEG_64x48))).toBe(true);
    expect([jpg.width, jpg.height]).toEqual([64, 48]);
    expect(jpg.page).toBe(1);

    const png = r.images.find((i) => i.ext === "png")!;
    expect(png.hasAlpha).toBe(true);
    const dec = decodePng(png.bytes);
    expect([dec.width, dec.height, dec.channels]).toEqual([40, 36, 4]);
    expect(Buffer.from(dec.pixels).equals(Buffer.from(rgba))).toBe(true);
    expect(readImageHeader(png.bytes)).toMatchObject({ format: "png", width: 40, height: 36 });
  });

  it("skips tiny images (< 32 px) and honors a custom minimum", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([200, 200]);
    addRawImage(doc, 0, "Tiny", {
      width: 10,
      height: 10,
      colorSpace: "DeviceGray",
      bpc: 8,
      data: new Uint8Array(100).fill(90),
    });
    addRawImage(doc, 0, "Wide", {
      width: 300,
      height: 20,
      colorSpace: "DeviceGray",
      bpc: 8,
      data: new Uint8Array(6000).fill(30),
    });
    const bytes = await doc.save();
    const r = await extractImages(bytes);
    expect(r.images).toHaveLength(0);
    expect(r.tiny).toBe(2);
    const r2 = await extractImages(bytes, { minSize: 5 });
    expect(r2.images).toHaveLength(2);
  });

  it("decodes gray, CMYK, 1-bit and indexed (palette) images with correct pixels", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([300, 300]);
    const w = 40;
    const h = 33;
    const gray = new Uint8Array(w * h).map((_, i) => i % 251);
    addRawImage(doc, 0, "Gray", {
      width: w,
      height: h,
      colorSpace: "DeviceGray",
      bpc: 8,
      data: gray,
    });
    const cmyk = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) cmyk.set([255, 0, 0, 0], i * 4); // ciano puro
    addRawImage(doc, 0, "Cmyk", {
      width: w,
      height: h,
      colorSpace: "DeviceCMYK",
      bpc: 8,
      data: cmyk,
    });
    // 1 bit: linhas alternadas preto/branco (cada linha = 5 bytes)
    const bits = new Uint8Array(5 * h);
    for (let y = 0; y < h; y++) bits.fill(y % 2 ? 0xff : 0x00, y * 5, y * 5 + 5);
    addRawImage(doc, 0, "Bits", {
      width: w,
      height: h,
      colorSpace: "DeviceGray",
      bpc: 1,
      data: bits,
    });
    // paleta de 2 cores (vermelho, azul) com 8 bits por índice
    const idx = new Uint8Array(w * h).map((_, i) => (i % w < 20 ? 0 : 1));
    const ctx = doc.context;
    const palette = ctx.flateStream(new Uint8Array([255, 0, 0, 0, 0, 255]));
    const paletteRef = ctx.register(palette);
    addRawImage(doc, 0, "Pal", {
      width: w,
      height: h,
      colorSpace: "X",
      bpc: 8,
      data: idx,
    });
    // troca o ColorSpace pelo array Indexed
    const xo = doc
      .getPage(0)
      .node.Resources()!
      .lookup(PDFName.of("XObject")) as import("pdf-lib").PDFDict;
    const palStream = ctx.lookup(xo.get(PDFName.of("Pal"))) as import("pdf-lib").PDFStream;
    palStream.dict.set(
      PDFName.of("ColorSpace"),
      ctx.obj([PDFName.of("Indexed"), PDFName.of("DeviceRGB"), 1, paletteRef]),
    );

    const r = await extractImages(await doc.save());
    expect(r.images).toHaveLength(4);
    expect(r.pending).toHaveLength(0);
    const [g, c, b, p] = r.images.map((i) => decodePng(i.bytes));
    expect(g.channels).toBe(1);
    expect(Buffer.from(g.pixels).equals(Buffer.from(gray))).toBe(true);
    expect(c.channels).toBe(3);
    expect(Array.from(c.pixels.subarray(0, 3))).toEqual([0, 255, 255]);
    expect(b.pixels[0]).toBe(0);
    expect(b.pixels[w]).toBe(255);
    expect(p.channels).toBe(3);
    expect(Array.from(p.pixels.subarray(0, 3))).toEqual([255, 0, 0]);
    expect(Array.from(p.pixels.subarray(25 * 3, 25 * 3 + 3))).toEqual([0, 0, 255]);
  });

  it("decodes PNG-predictor Flate images", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([300, 300]);
    const w = 32;
    const h = 32;
    const rgb = new Uint8Array(w * h * 3).map((_, i) => (i * 13) & 255);
    // aplica o filtro "Sub" (1) em cada linha
    const pred = new Uint8Array((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) {
      pred[y * (w * 3 + 1)] = 1;
      for (let i = 0; i < w * 3; i++) {
        const left = i >= 3 ? rgb[y * w * 3 + i - 3] : 0;
        pred[y * (w * 3 + 1) + 1 + i] = (rgb[y * w * 3 + i] - left) & 255;
      }
    }
    addRawImage(
      doc,
      0,
      "Pred",
      { width: w, height: h, colorSpace: "DeviceRGB", bpc: 8, data: pred },
      { DecodeParms: { Predictor: 15, Colors: 3, BitsPerComponent: 8, Columns: w } },
    );
    const r = await extractImages(await doc.save());
    expect(r.images).toHaveLength(1);
    const d = decodePng(r.images[0].bytes);
    expect(Buffer.from(d.pixels).equals(Buffer.from(rgb))).toBe(true);
    expect(unpredict(pred, 15, 3, 8, w)).toEqual(rgb);
  });

  it("returns unsupported encodings as pending for the browser (pdf.js) decoder", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([300, 300]);
    const ctx = doc.context;
    const stream = ctx.stream(new Uint8Array(100), {
      Type: "XObject",
      Subtype: "Image",
      Width: 50,
      Height: 50,
      ColorSpace: "DeviceGray",
      BitsPerComponent: 8,
      Filter: "JPXDecode",
    });
    doc.getPage(0).node.setXObject(PDFName.of("Jpx"), ctx.register(stream));
    const r = await extractImages(await doc.save());
    expect(r.images).toHaveLength(0);
    expect(r.pending).toEqual([{ page: 1, width: 50, height: 50, reason: "filtro JPXDecode" }]);
  });

  it("finds images inside Form XObjects and returns none for text-only PDFs", async () => {
    const plain = await extractImages(await makePdf(3));
    expect(plain.images).toHaveLength(0);
    expect(plain.found).toBe(0);

    const src = await PDFDocument.create();
    const jpg = await src.embedJpg(JPEG_64x48);
    src.addPage([200, 200]).drawImage(jpg, { x: 0, y: 0 });
    const out = await PDFDocument.create();
    const [embedded] = await out.embedPdf(await src.save());
    out.addPage([300, 300]).drawPage(embedded, { x: 10, y: 10 });
    const r = await extractImages(await out.save());
    expect(r.images).toHaveLength(1);
    expect(Buffer.from(r.images[0].bytes).equals(Buffer.from(JPEG_64x48))).toBe(true);
  });

  it("handles 200 pages reusing the same image quickly", async () => {
    const doc = await PDFDocument.create();
    const jpg = await doc.embedJpg(JPEG_64x48);
    for (let i = 0; i < 200; i++) doc.addPage([200, 200]).drawImage(jpg, { x: 0, y: 0 });
    let last = 0;
    const r = await extractImages(await doc.save(), { onProgress: (f) => (last = f) });
    expect(r.pageCount).toBe(200);
    expect(r.images).toHaveLength(1);
    expect(last).toBe(1);
  });

  it("rejects password-protected and invalid files; opens owner-password-only PDFs", async () => {
    const { bytes } = await pdfWithJpegAndPng();
    const locked = await encryptPdf(bytes, { userPassword: "segredo" });
    await expect(extractImages(locked, { name: "fotos.pdf" })).rejects.toThrow(
      /fotos\.pdf.*protegido/,
    );
    const ownerOnly = await encryptPdf(bytes, { userPassword: "", ownerPassword: "dono" });
    const r = await extractImages(ownerOnly);
    expect(r.images).toHaveLength(2);
    expect(
      Buffer.from(r.images.find((i) => i.ext === "jpg")!.bytes).equals(Buffer.from(JPEG_64x48)),
    ).toBe(true);
    await expect(
      extractImages(new TextEncoder().encode("não é pdf"), { name: "x.pdf" }),
    ).rejects.toThrow(/não é um PDF/);
    await expect(extractImages(new Uint8Array(), { name: "vazio.pdf" })).rejects.toThrow(/vazio/);
  });

  it("can be cancelled", async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(extractImages(await makePdf(2), { signal: ac.signal })).rejects.toThrow(
      /cancelado/,
    );
  });
});

describe("extractedImageName", () => {
  it("pads numbers and keeps accents", () => {
    expect(extractedImageName("relatório ação", 3, 12, "jpg")).toBe("relatório ação-imagem-03.jpg");
    expect(extractedImageName("a", 7, 150, "png")).toBe("a-imagem-007.png");
  });
});
