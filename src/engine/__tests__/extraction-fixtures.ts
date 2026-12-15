import { PDFDocument, PDFName, StandardFonts, rgb } from "pdf-lib";
import { unzlibSync } from "fflate";
import { encodePng } from "@/engine/raster";
import { unpredict } from "@/engine/pdf-images";

/** JPEG real 64×48 (gradiente), gerado uma vez para servir de fixture. */
export const JPEG_64x48 = Uint8Array.from(
  atob(
    "/9j/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAwAEADASIAAhEBAxEB/8QAFwABAQEBAAAAAAAAAAAAAAAABAUGCP/EABkQAAMBAQEAAAAAAAAAAAAAAAADBGEhMf/EABcBAQEBAQAAAAAAAAAAAAAAAAQGAwj/xAAYEQEBAQEBAAAAAAAAAAAAAAAEAAIDYf/aAAwDAQACEQMRAD8A57TJ5waqTCkqTBqpPOFrtMIq6aqTBipMKapMGqkwH0TUpV0xUmDUyecKSpMGqkwFtNSFXTVSYMVJ5wppk84NVJgPaalKuwqZPODFSYU1SYNTJ5w36JuayrpiZPODVSYUlSYNVJgLaalKumqkwYmTzhTVJg1UmA+iakKumKkwamTzhTVJ5wYqTAfRNSlXYVUnnBqpMKapMGJk84b7Tc1lX7TVSecGqkwpKkwaqTAXRNSFX7TFSYNVJhTVJgxUmA9pqUq/aaqTBqZPOFJMnnBqpMB7TUhV+3//2Q==",
  ),
  (c) => c.charCodeAt(0),
);

/** PNG RGBA w×h com um padrão determinístico (meia imagem semitransparente). */
export function makeRgbaPng(w: number, h: number): { png: Uint8Array; data: Uint8Array } {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = (x * 7) & 255;
      data[i + 1] = (y * 11) & 255;
      data[i + 2] = ((x + y) * 3) & 255;
      data[i + 3] = x < w / 2 ? 255 : 128;
    }
  return { png: encodePng({ width: w, height: h, channels: 4, data }), data };
}

/** Decodifica um PNG de 8 bits (sem entrelaçamento) gerado pelos nossos codificadores. */
export function decodePng(png: Uint8Array): {
  width: number;
  height: number;
  channels: number;
  pixels: Uint8Array;
} {
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const width = dv.getUint32(16);
  const height = dv.getUint32(20);
  const colorType = png[25];
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[colorType as 0 | 2 | 4 | 6];
  const idat: Uint8Array[] = [];
  let off = 8;
  while (off + 12 <= png.length) {
    const len = dv.getUint32(off);
    const type = String.fromCharCode(...png.subarray(off + 4, off + 8));
    if (type === "IDAT") idat.push(png.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }
  const all = new Uint8Array(idat.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of idat) {
    all.set(p, o);
    o += p.length;
  }
  const pixels = unpredict(unzlibSync(all), 15, channels, 8, width);
  return { width, height, channels, pixels };
}

/** Adiciona um XObject de imagem "cru" (Flate) a uma página. */
export function addRawImage(
  doc: PDFDocument,
  pageIndex: number,
  key: string,
  img: { width: number; height: number; colorSpace: string; bpc: number; data: Uint8Array },
  extra: Record<string, unknown> = {},
) {
  const ctx = doc.context;
  const stream = ctx.flateStream(img.data, {
    Type: "XObject",
    Subtype: "Image",
    Width: img.width,
    Height: img.height,
    ColorSpace: img.colorSpace,
    BitsPerComponent: img.bpc,
    ...extra,
  });
  const ref = ctx.register(stream);
  const page = doc.getPage(pageIndex);
  page.node.setXObject(PDFName.of(key), ref);
  page.pushOperators();
  return ref;
}

/** PDF com texto em várias páginas, usando a fonte Unicode quando precisa de acentos. */
export async function makeTextPdf(
  pages: string[][],
  font?: (doc: PDFDocument) => Promise<import("pdf-lib").PDFFont>,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const f = font ? await font(doc) : await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const p = doc.addPage([595, 842]);
    let y = 780;
    for (const line of lines) {
      if (line === "") {
        y -= 18;
        continue;
      }
      p.drawText(line, { x: 60, y, size: 12, font: f, color: rgb(0, 0, 0) });
      y -= 16;
    }
  }
  return doc.save();
}
