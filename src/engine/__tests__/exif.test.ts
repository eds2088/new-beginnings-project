import { describe, expect, it } from "vitest";
import {
  applyMatrix,
  canvasOrientationTransform,
  isJpeg,
  isPdfCompatibleJpeg,
  isPng,
  jpegInfo,
  orientationMatrix,
  orientedSize,
  pngInfo,
  readJpegOrientation,
  stripJpegExif,
} from "@/engine/exif";
import { exifApp1, makeFakeJpeg, makePng } from "./stamp-fixtures";

describe("EXIF Orientation", () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("lê a orientação %i (little e big endian)", (o) => {
    expect(readJpegOrientation(makeFakeJpeg(30, 20, { orientation: o, little: true }))).toBe(o);
    expect(readJpegOrientation(makeFakeJpeg(30, 20, { orientation: o, little: false }))).toBe(o);
  });

  it("sem EXIF, com XMP antes do EXIF e valores inválidos", () => {
    expect(readJpegOrientation(makeFakeJpeg(30, 20))).toBe(1);
    expect(readJpegOrientation(makeFakeJpeg(30, 20, { orientation: 6, xmp: true }))).toBe(6);
    expect(readJpegOrientation(makeFakeJpeg(30, 20, { orientation: 9 }))).toBe(1);
    expect(readJpegOrientation(new Uint8Array([1, 2, 3]))).toBe(1);
  });

  it("aceita a tag gravada como LONG por alguns aparelhos", () => {
    const base = makeFakeJpeg(30, 20);
    const app1 = exifApp1(8, true, true);
    const withLong = new Uint8Array(base.length + app1.length);
    withLong.set(base.subarray(0, 2));
    withLong.set(app1, 2);
    withLong.set(base.subarray(2), 2 + app1.length);
    expect(jpegInfo(withLong)).toMatchObject({ width: 30, height: 20, orientation: 8 });
  });

  it("lê dimensões e componentes do SOF; rejeita JPEG truncado", () => {
    const j = makeFakeJpeg(4032, 3024, { orientation: 6 });
    expect(jpegInfo(j)).toEqual({
      width: 4032,
      height: 3024,
      orientation: 6,
      components: 3,
      sof: 0xc0,
      precision: 8,
    });
    expect(isPdfCompatibleJpeg(jpegInfo(j)!)).toBe(true);
    // JPEG com codificação aritmética (SOF9) não pode ir direto para o PDF
    const arith = j.slice();
    const sofAt = arith.findIndex((v, i) => v === 0xff && arith[i + 1] === 0xc0);
    arith[sofAt + 1] = 0xc9;
    expect(jpegInfo(arith)?.sof).toBe(0xc9);
    expect(isPdfCompatibleJpeg(jpegInfo(arith)!)).toBe(false);
    expect(jpegInfo(j.slice(0, 30))).toBeNull();
    expect(isJpeg(j)).toBe(true);
    expect(isPng(j)).toBe(false);
  });

  it("remove EXIF/XMP sem tocar nos dados da imagem", () => {
    const j = makeFakeJpeg(40, 20, { orientation: 6, xmp: true });
    const s = stripJpegExif(j);
    expect(s.length).toBeLessThan(j.length);
    expect(readJpegOrientation(s)).toBe(1);
    expect(jpegInfo(s)).toMatchObject({ width: 40, height: 20 });
    // o final (SOS + dados + EOI) é idêntico
    expect(Array.from(s.slice(-20))).toEqual(Array.from(j.slice(-20)));
    const plain = makeFakeJpeg(10, 10);
    expect(stripJpegExif(plain)).toBe(plain);
  });

  it("tamanho exibido troca largura e altura de 5 a 8", () => {
    expect(orientedSize(1, 300, 200)).toEqual({ width: 300, height: 200 });
    expect(orientedSize(3, 300, 200)).toEqual({ width: 300, height: 200 });
    for (const o of [5, 6, 7, 8])
      expect(orientedSize(o, 300, 200)).toEqual({ width: 200, height: 300 });
  });

  /**
   * Para cada orientação, onde o canto superior esquerdo da imagem gravada deve aparecer.
   * Coordenadas do PDF (y para cima) no retângulo exibido 0..w × 0..h.
   */
  const storedTopLeftShowsAt: Record<number, string> = {
    1: "topo-esquerda",
    2: "topo-direita",
    3: "base-direita",
    4: "base-esquerda",
    5: "topo-esquerda",
    6: "topo-direita",
    7: "base-direita",
    8: "base-esquerda",
  };

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("matriz PDF da orientação %i", (o) => {
    const w = 200;
    const h = 100;
    const m = orientationMatrix(o, 10, 20, w, h);
    // o quadrado unitário inteiro cai exatamente no retângulo (10,20)-(210,120)
    const pts = [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ].map(([u, v]) => applyMatrix(m, u, v));
    expect(Math.min(...pts.map((p) => p[0]))).toBeCloseTo(10);
    expect(Math.max(...pts.map((p) => p[0]))).toBeCloseTo(210);
    expect(Math.min(...pts.map((p) => p[1]))).toBeCloseTo(20);
    expect(Math.max(...pts.map((p) => p[1]))).toBeCloseTo(120);
    // canto superior esquerdo gravado = (u=0, v=1) na convenção do PDF
    const [x, y] = applyMatrix(m, 0, 1);
    const where = `${y > 70 ? "topo" : "base"}-${x < 110 ? "esquerda" : "direita"}`;
    expect(where).toBe(storedTopLeftShowsAt[o]);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("transformação de canvas da orientação %i", (o) => {
    const w = 200; // tamanho gravado
    const h = 100;
    const t = canvasOrientationTransform(o, w, h);
    const out = orientedSize(o, w, h);
    // canvas: y para baixo; canto superior esquerdo gravado = (0,0)
    const [x, y] = applyMatrix(t, 0, 0);
    const where = `${y < out.height / 2 ? "topo" : "base"}-${x < out.width / 2 ? "esquerda" : "direita"}`;
    expect(where).toBe(storedTopLeftShowsAt[o]);
    const [x2, y2] = applyMatrix(t, w, h);
    expect([x2, y2].every((v) => v >= -1e-9)).toBe(true);
    expect(x2 <= out.width + 1e-9 && y2 <= out.height + 1e-9).toBe(true);
  });

  it("lê o cabeçalho PNG", () => {
    expect(pngInfo(makePng(33, 7))).toEqual({ width: 33, height: 7 });
    expect(pngInfo(new Uint8Array(10))).toBeNull();
  });
});
