import { describe, expect, it } from "vitest";
import {
  crc32,
  encodePng,
  hashBytes,
  pageImageName,
  pagePixelSize,
  readImageHeader,
  setJpegDpi,
  setPngDpi,
} from "@/engine/raster";
import { JPEG_64x48, decodePng, makeRgbaPng } from "./extraction-fixtures";

describe("raster utilities", () => {
  it("crc32 matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789")).toString(16)).toBe("cbf43926");
  });

  it("encodePng round-trips gray, gray+alpha, RGB and RGBA pixels", () => {
    for (const channels of [1, 2, 3, 4] as const) {
      const w = 37;
      const h = 19;
      const data = new Uint8Array(w * h * channels).map((_, i) => (i * 31 + (i >> 5)) & 255);
      const png = encodePng({ width: w, height: h, channels, data }, { dpi: 150 });
      const d = decodePng(png);
      expect([d.width, d.height, d.channels]).toEqual([w, h, channels]);
      expect(Buffer.from(d.pixels).equals(Buffer.from(data))).toBe(true);
      expect(readImageHeader(png)?.dpi).toBe(150);
    }
    expect(() => encodePng({ width: 0, height: 1, channels: 1, data: new Uint8Array() })).toThrow();
  });

  it("writes DPI into PNG (pHYs) and JPEG (JFIF) without touching pixels", () => {
    const { png } = makeRgbaPng(20, 10);
    expect(readImageHeader(png)?.dpi).toBeUndefined();
    const png300 = setPngDpi(png, 300);
    expect(readImageHeader(png300)).toMatchObject({
      format: "png",
      width: 20,
      height: 10,
      dpi: 300,
    });
    // substitui o pHYs existente em vez de duplicar
    const png72 = setPngDpi(png300, 72);
    expect(png72.length).toBe(png300.length);
    expect(readImageHeader(png72)?.dpi).toBe(72);
    expect(decodePng(png72).pixels).toEqual(decodePng(png).pixels);

    // fixture sem APP0 JFIF: um é inserido
    const jpg = setJpegDpi(JPEG_64x48, 150);
    expect(readImageHeader(jpg)).toEqual({ format: "jpg", width: 64, height: 48, dpi: 150 });
    expect(jpg.length).toBe(JPEG_64x48.length + 18);
    const jpg300 = setJpegDpi(jpg, 300);
    expect(jpg300.length).toBe(jpg.length);
    expect(readImageHeader(jpg300)?.dpi).toBe(300);
    // bytes que não são imagem passam intactos
    const junk = new Uint8Array([1, 2, 3]);
    expect(setJpegDpi(junk, 10)).toBe(junk);
    expect(readImageHeader(junk)).toBeNull();
  });

  it("computes pixel sizes for DPI like pdf.js and names pages in Portuguese", () => {
    expect(pagePixelSize(595, 842, 72)).toEqual([595, 842]);
    expect(pagePixelSize(595, 842, 150)).toEqual([1239, 1754]);
    expect(pagePixelSize(612, 792, 300)).toEqual([2550, 3300]);
    expect(pageImageName("contrato ação", 1, 9, "jpg")).toBe("contrato ação-pagina-01.jpg");
    expect(pageImageName("livro", 42, 250, "png")).toBe("livro-pagina-042.png");
  });

  it("hashBytes distinguishes content and seed", () => {
    const a = new Uint8Array([1, 2, 3]);
    expect(hashBytes(a)).toBe(hashBytes(new Uint8Array([1, 2, 3])));
    expect(hashBytes(a)).not.toBe(hashBytes(new Uint8Array([1, 2, 4])));
    expect(hashBytes(a, "x")).not.toBe(hashBytes(a, "y"));
  });
});
