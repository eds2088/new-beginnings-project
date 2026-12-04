import { describe, expect, it } from "vitest";
import { deflateSync } from "node:zlib";
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  concatTransformationMatrix,
  drawObject,
  popGraphicsState,
  pushGraphicsState,
  type PDFPage,
} from "pdf-lib";
import {
  compressPdf,
  decodeRawImage,
  fitSize,
  recompressImages,
  targetLadder,
  unpredictPng,
  verifyIntegrity,
  type CodecInput,
  type ImageCodec,
  type ImageSettings,
  type PageRasterizer,
} from "@/engine/compress";
import { encryptPdf } from "@/engine/qpdf";
import { makePdf, pageLabels } from "../../../tests/unit/helpers";

// ───────────── fixtures ─────────────

/** Pseudoaleatório determinístico (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise(length: number, seed = 1): Uint8Array {
  const r = rng(seed);
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) out[i] = Math.floor(r() * 256);
  return out;
}

/** JPEG estrutural: SOI + SOF0 (dimensões e componentes) + enchimento + EOI. */
function fakeJpeg(width: number, height: number, components: number, padding = 0): Uint8Array {
  const sof = [0xff, 0xc0, 0x00, 8 + 3 * components, 8, height >> 8, height & 255];
  sof.push(width >> 8, width & 255, components);
  for (let c = 0; c < components; c++) sof.push(c + 1, 0x11, 0);
  const head = new Uint8Array([0xff, 0xd8, ...sof]);
  const out = new Uint8Array(head.length + padding + 2);
  out.set(head);
  out.set(noise(padding, width + height), head.length);
  out.set([0xff, 0xd9], head.length + padding);
  return out;
}

/** Codec de teste: tamanho de saída proporcional aos pixels de saída. */
class TestCodec implements ImageCodec {
  calls: { input: CodecInput; settings: ImageSettings }[] = [];
  constructor(private bytesPerPixel = 0.2) {}
  async encodeJpeg(input: CodecInput, settings: ImageSettings) {
    this.calls.push({ input, settings });
    const [width, height] = fitSize(input.width, input.height, settings.maxSide);
    const size = Math.max(16, Math.round(width * height * this.bytesPerPixel));
    return { bytes: fakeJpeg(width, height, 3, size), width, height, components: 3 as const };
  }
}

/** Rasterizador de teste: uma "foto" pequena por página, com o tamanho de página certo. */
const testRasterizer: PageRasterizer = {
  async *rasterize(bytes, settings) {
    const doc = await PDFDocument.load(bytes);
    for (const p of doc.getPages()) {
      const { width, height } = p.getSize();
      const w = Math.round((width / 72) * settings.dpi);
      const h = Math.round((height / 72) * settings.dpi);
      yield { jpeg: fakeJpeg(w, h, 3, 2000), widthPt: width, heightPt: height };
    }
  },
};

/** Coloca um stream de imagem na página (recurso XObject + operador Do). */
function placeImage(doc: PDFDocument, page: PDFPage, stream: PDFRawStream, x = 0, y = 0): PDFRef {
  const ref = doc.context.register(stream);
  const name = page.node.newXObject("Im", ref);
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(100, 0, 0, 100, x, y),
    drawObject(name),
    popGraphicsState(),
  );
  return ref;
}

function imageDict(width: number, height: number, extra: Record<string, unknown> = {}) {
  return {
    Type: "XObject",
    Subtype: "Image",
    Width: width,
    Height: height,
    BitsPerComponent: 8,
    ColorSpace: "DeviceRGB",
    ...extra,
  };
}

function lookupStream(doc: PDFDocument, ref: PDFRef): PDFRawStream {
  const s = doc.context.lookup(ref);
  if (!(s instanceof PDFRawStream)) throw new Error("não é stream");
  return s;
}

const get = (s: PDFRawStream, key: string) => s.dict.get(PDFName.of(key));
const num = (s: PDFRawStream, key: string) => (get(s, key) as PDFNumber).asNumber();

/** PDF com uma foto "pesada" (ruído em tons de cinza, Flate) e texto. */
async function photoPdf(width = 1800, height = 1200, label = "Foto"): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const s = doc.context.flateStream(
    noise(width * height, 7),
    imageDict(width, height, { ColorSpace: "DeviceGray" }),
  );
  placeImage(doc, page, s);
  const font = await doc.embedFont("Helvetica");
  page.drawText(`${label} 1`, { x: 72, y: 742, size: 24, font });
  return doc.save();
}

// ───────────── testes ─────────────

describe("recompressImages: troca de streams e regras de exclusão", () => {
  it("recomprime só imagens elegíveis e atualiza o dicionário corretamente", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const ctx = doc.context;
    const flateRgb = noise(600 * 400 * 3, 1);
    const refs = {
      rgb: placeImage(
        doc,
        page,
        ctx.flateStream(flateRgb, imageDict(600, 400, { Interpolate: true })),
      ),
      jpeg: placeImage(
        doc,
        page,
        ctx.stream(fakeJpeg(800, 600, 3, 200_000), imageDict(800, 600, { Filter: "DCTDecode" })),
      ),
      withSmask: placeImage(
        doc,
        page,
        ctx.flateStream(
          noise(300 * 300 * 3, 3),
          imageDict(300, 300, {
            SMask: ctx.register(
              ctx.flateStream(
                noise(300 * 300, 4),
                imageDict(300, 300, { ColorSpace: "DeviceGray" }),
              ),
            ),
          }),
        ),
      ),
      cmyk: placeImage(
        doc,
        page,
        ctx.stream(
          fakeJpeg(500, 500, 4, 50_000),
          imageDict(500, 500, { Filter: "DCTDecode", ColorSpace: "DeviceCMYK" }),
        ),
      ),
      indexed: placeImage(
        doc,
        page,
        ctx.flateStream(
          noise(400 * 400, 5),
          imageDict(400, 400, {
            ColorSpace: ["Indexed", "DeviceRGB", 1, ctx.obj([]) as unknown as string],
          }),
        ),
      ),
      tiny: placeImage(doc, page, ctx.flateStream(noise(16 * 16 * 3, 6), imageDict(16, 16))),
      jpx: placeImage(
        doc,
        page,
        ctx.stream(noise(60_000, 8), imageDict(400, 400, { Filter: "JPXDecode" })),
      ),
      bits16: placeImage(
        doc,
        page,
        ctx.flateStream(noise(200 * 200 * 6, 9), imageDict(200, 200, { BitsPerComponent: 16 })),
      ),
      icc: placeImage(
        doc,
        page,
        ctx.flateStream(
          noise(400 * 400 * 3, 10),
          imageDict(400, 400, {
            ColorSpace: ["ICCBased", ctx.register(ctx.stream(noise(3000, 11), { N: 3 }))],
          }),
        ),
      ),
      gray: placeImage(
        doc,
        page,
        ctx.flateStream(noise(500 * 500, 12), imageDict(500, 500, { ColorSpace: "DeviceGray" })),
      ),
    };
    const before = Object.fromEntries(
      Object.entries(refs).map(([k, r]) => [k, lookupStream(doc, r).contents.length]),
    );
    const codec = new TestCodec(0.1);
    const r = await recompressImages(doc, codec, { maxSide: 400, quality: 0.7 });

    expect(r.total).toBe(10); // a SMask não conta como imagem
    expect(r.recompressed).toBe(4);
    expect(r.skipped).toEqual({ transparencia: 1, cores: 2, pequena: 1, formato: 2 });
    expect(r.bytesAfter).toBeLessThan(r.bytesBefore);

    // Flate RGB: pixels inflados chegam intactos ao codec; reduzida a 400 px no maior lado
    const rgbCall = codec.calls.find((c) => c.input.width === 600)!;
    expect(rgbCall.input.kind).toBe("raw");
    if (rgbCall.input.kind === "raw") expect(rgbCall.input.pixels).toEqual(flateRgb);
    const rgb = lookupStream(doc, refs.rgb);
    expect(get(rgb, "Filter")).toEqual(PDFName.of("DCTDecode"));
    expect([num(rgb, "Width"), num(rgb, "Height")]).toEqual([400, 267]);
    expect(num(rgb, "BitsPerComponent")).toBe(8);
    expect(get(rgb, "DecodeParms")).toBeUndefined();
    expect(get(rgb, "Interpolate")?.toString()).toBe("true"); // outras chaves preservadas
    expect(rgb.contents.length).toBeLessThan(before.rgb);

    // JPEG: vai para o codec como JPEG
    const jpeg = lookupStream(doc, refs.jpeg);
    expect(codec.calls.find((c) => c.input.width === 800)?.input.kind).toBe("jpeg");
    expect([num(jpeg, "Width"), num(jpeg, "Height")]).toEqual([400, 300]);

    // ICC com 3 componentes: perfil de cor mantido
    const icc = lookupStream(doc, refs.icc);
    expect(get(icc, "ColorSpace")).toBeInstanceOf(PDFArray);
    expect((get(icc, "ColorSpace") as PDFArray).get(0)).toEqual(PDFName.of("ICCBased"));

    // cinza → JPEG RGB do codec: espaço de cor ajustado
    expect(get(lookupStream(doc, refs.gray), "ColorSpace")).toEqual(PDFName.of("DeviceRGB"));

    // imagens ignoradas ficam byte a byte iguais
    for (const k of ["withSmask", "cmyk", "indexed", "tiny", "jpx", "bits16"] as const)
      expect(lookupStream(doc, refs[k]).contents.length, k).toBe(before[k]);
    expect(get(lookupStream(doc, refs.withSmask), "Filter")).toEqual(PDFName.of("FlateDecode"));

    // o arquivo salvo abre e mantém a página
    const saved = await doc.save();
    expect(await verifyIntegrity(saved, 1)).toBe(true);
  });

  it("não troca o stream quando a versão nova não fica menor", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    const ref = placeImage(
      doc,
      page,
      doc.context.flateStream(noise(300 * 300 * 3, 2), imageDict(300, 300)),
    );
    const original = lookupStream(doc, ref).contents;
    const r = await recompressImages(doc, new TestCodec(5), { maxSide: 2000, quality: 0.7 });
    expect(r.recompressed).toBe(0);
    expect(r.skipped).toEqual({ "sem-ganho": 1 });
    expect(lookupStream(doc, ref).contents).toBe(original);
    expect(get(lookupStream(doc, ref), "Filter")).toEqual(PDFName.of("FlateDecode"));
  });

  it("descarta imagens com dados corrompidos sem quebrar o documento", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    const ref = placeImage(
      doc,
      page,
      doc.context.stream(noise(50_000, 3), imageDict(300, 300, { Filter: "FlateDecode" })),
    );
    const r = await recompressImages(doc, new TestCodec(0.1), { maxSide: 2000, quality: 0.7 });
    expect(r.skipped).toEqual({ decodificacao: 1 });
    expect(get(lookupStream(doc, ref), "Filter")).toEqual(PDFName.of("FlateDecode"));
  });
});

describe("decodeRawImage: preditores PNG e TIFF", () => {
  const width = 5;
  const height = 4;
  const pixels = noise(width * height * 3, 42);

  function pngEncode(type: number[]): Uint8Array {
    const row = width * 3;
    const out = new Uint8Array(height * (row + 1));
    for (let y = 0; y < height; y++) {
      out[y * (row + 1)] = type[y];
      for (let x = 0; x < row; x++) {
        const cur = pixels[y * row + x];
        const left = x >= 3 ? pixels[y * row + x - 3] : 0;
        const up = y > 0 ? pixels[(y - 1) * row + x] : 0;
        const ul = y > 0 && x >= 3 ? pixels[(y - 1) * row + x - 3] : 0;
        const p = left + up - ul;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - ul);
        const paeth = pa <= pb && pa <= pc ? left : pb <= pc ? up : ul;
        const pred = [0, left, up, (left + up) >> 1, paeth][type[y]];
        out[y * (row + 1) + 1 + x] = (cur - pred) & 0xff;
      }
    }
    return out;
  }

  it("desfaz None/Sub/Up/Average/Paeth", () => {
    const encoded = pngEncode([1, 2, 3, 4]);
    expect(unpredictPng(encoded, width, height, 3)).toEqual(pixels);
    expect(unpredictPng(pngEncode([0, 4, 2, 1]), width, height, 3)).toEqual(pixels);
    expect(unpredictPng(encoded.subarray(0, 10), width, height, 3)).toBeNull();
  });

  it("lê streams Flate com DecodeParms e com preditor TIFF", async () => {
    const doc = await PDFDocument.create();
    const ctx = doc.context;
    const png = PDFRawStream.of(
      ctx.obj({
        ...imageDict(width, height),
        Filter: "FlateDecode",
        DecodeParms: { Predictor: 15, Colors: 3, BitsPerComponent: 8, Columns: width },
      }) as PDFDict,
      new Uint8Array(deflateSync(pngEncode([4, 3, 2, 1]))),
    );
    expect(decodeRawImage(ctx, png, "flate", width, height, 3)).toEqual(pixels);

    const tiff = new Uint8Array(pixels.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width * 3; x++) {
        const i = y * width * 3 + x;
        tiff[i] = (pixels[i] - (x >= 3 ? pixels[i - 3] : 0)) & 0xff;
      }
    const t = PDFRawStream.of(
      ctx.obj({
        ...imageDict(width, height),
        Filter: "FlateDecode",
        DecodeParms: { Predictor: 2, Colors: 3, Columns: width },
      }) as PDFDict,
      new Uint8Array(deflateSync(tiff)),
    );
    expect(decodeRawImage(ctx, t, "flate", width, height, 3)).toEqual(pixels);

    // tamanho incoerente com Width × Height → null
    const short = PDFRawStream.of(
      ctx.obj(imageDict(width, height)) as PDFDict,
      new Uint8Array(deflateSync(pixels.subarray(0, 10))),
    );
    expect(decodeRawImage(ctx, short, "flate", width, height, 3)).toBeNull();
  });
});

describe("compressPdf", () => {
  it("reduz um PDF com foto, mantém páginas e texto", async () => {
    const original = await photoPdf();
    const r = await compressPdf(original, { level: "recomendado", codec: new TestCodec(0.2) });
    expect(r.keptOriginal).toBe(false);
    expect(r.step).toBe("recomendado");
    expect(r.images?.recompressed).toBe(1);
    expect(r.finalSize).toBe(r.bytes.length);
    expect(r.finalSize).toBeLessThan(original.length * 0.5);
    expect(r.pageCount).toBe(1);
    expect(await pageLabels(r.bytes)).toEqual(["Foto 1"]);
  });

  it("devolve o ORIGINAL com aviso quando o PDF já está otimizado", async () => {
    const original = await makePdf(3, { title: "Relatório ção" });
    for (const level of ["leve", "recomendado", "forte"] as const) {
      const r = await compressPdf(original, { level, codec: new TestCodec() });
      expect(r.keptOriginal, level).toBe(true);
      expect(r.bytes).toBe(original);
      expect(r.warnings.join(" ")).toMatch(/já estava otimizado/);
    }
  });

  it("Leve: compressão estrutural sem perdas em um PDF sem object streams (200 páginas)", async () => {
    const doc = await PDFDocument.load(await makePdf(200));
    const loose = await doc.save({ useObjectStreams: false });
    const r = await compressPdf(loose, { level: "leve" });
    expect(r.keptOriginal).toBe(false);
    expect(r.pageCount).toBe(200);
    expect(r.finalSize).toBeLessThan(loose.length);
    const labels = await pageLabels(r.bytes);
    expect(labels.length).toBe(200);
    expect(labels[199]).toBe("Pagina 200");
  });

  it("meta de tamanho: sobe de nível até caber e é honesto quando não cabe", async () => {
    const original = await photoPdf(1800, 1200);
    const codec = new TestCodec(0.2);
    // recomendado ≈ 432 KB, forte ≈ 261 KB, máximo ≈ 133 KB
    const fit = await compressPdf(original, { targetBytes: 300_000, codec });
    expect(fit.targetMet).toBe(true);
    expect(fit.step).toBe("forte");
    expect(fit.finalSize).toBeLessThanOrEqual(300_000);
    expect(fit.attempts.map((a) => a.step)).toEqual(["leve", "recomendado", "forte"]);

    const miss = await compressPdf(original, { targetBytes: 50_000, codec });
    expect(miss.targetMet).toBe(false);
    expect(miss.keptOriginal).toBe(false);
    expect(miss.step).toBe("maximo");
    expect(miss.warnings.join(" ")).toMatch(/Não foi possível ficar abaixo de 0,1 MB/);
    expect(miss.warnings.join(" ")).toMatch(/transformar páginas em imagem/);

    const raster = await compressPdf(original, {
      targetBytes: 50_000,
      allowRaster: true,
      codec,
      rasterizer: testRasterizer,
    });
    expect(raster.targetMet).toBe(true);
    expect(raster.step).toBe("extremo");
    expect(raster.pageCount).toBe(1);
    expect(raster.warnings.join(" ")).toMatch(/texto deixou de ser selecionável/);

    const already = await compressPdf(original, { targetBytes: original.length + 1, codec });
    expect(already.keptOriginal).toBe(true);
    expect(already.targetMet).toBe(true);
    expect(already.bytes).toBe(original);
  });

  it("Extremo: uma imagem por página, mesmo tamanho de página, sem texto", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont("Helvetica");
    doc.setTitle("Prova de São João");
    doc.addPage([595, 842]).drawText("A", { font, x: 50, y: 50, size: 300 });
    doc.addPage([842, 595]).drawText("B", { font, x: 50, y: 50, size: 300 });
    // páginas "pesadas" para o raster ficar menor que o original
    const p = doc.getPages()[0];
    placeImage(
      doc,
      p,
      doc.context.flateStream(
        noise(500 * 500, 3),
        imageDict(500, 500, { ColorSpace: "DeviceGray" }),
      ),
    );
    const original = await doc.save();
    const r = await compressPdf(original, { level: "extremo", rasterizer: testRasterizer });
    expect(r.step).toBe("extremo");
    const out = await PDFDocument.load(r.bytes);
    expect(out.getPages().map((pg) => pg.getSize())).toEqual([
      { width: 595, height: 842 },
      { width: 842, height: 595 },
    ]);
    expect(out.getTitle()).toBe("Prova de São João");
    for (const pg of out.getPages()) {
      const res = pg.node.Resources()!;
      const fonts = res.lookupMaybe(PDFName.of("Font"), PDFDict);
      expect(fonts?.keys().length ?? 0).toBe(0);
      expect((res.lookup(PDFName.of("XObject"), PDFDict) as PDFDict).keys().length).toBe(1);
    }
    expect(await pageLabels(r.bytes)).toEqual(["", ""]);
  });

  it("rejeita PDF protegido, inválido e vazio com mensagens amigáveis", async () => {
    const enc = await encryptPdf(await makePdf(1), { userPassword: "x" });
    await expect(
      compressPdf(enc, { name: "relatório-ção.pdf", codec: new TestCodec() }),
    ).rejects.toThrow(/relatório-ção\.pdf.*protegido por senha/);
    await expect(compressPdf(new TextEncoder().encode("olá"), { name: "x.pdf" })).rejects.toThrow(
      /não é um PDF/,
    );
    await expect(compressPdf(new Uint8Array())).rejects.toThrow(/vazio/);
  });

  it("respeita o cancelamento", async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(
      compressPdf(await photoPdf(400, 300), { codec: new TestCodec(), signal: ac.signal }),
    ).rejects.toThrow(/cancelado/);
  });

  it("escada da meta e verificação de integridade", async () => {
    expect(targetLadder(false)).toEqual(["leve", "recomendado", "forte", "maximo"]);
    expect(targetLadder(true).slice(-2)).toEqual(["extremo", "extremoMax"]);
    expect(await verifyIntegrity(new TextEncoder().encode("%PDF-1.4 lixo"), 1)).toBe(false);
    expect(await verifyIntegrity(await makePdf(2), 3)).toBe(false);
    expect(fitSize(4000, 3000, 2000)).toEqual([2000, 1500]);
    expect(fitSize(100, 50, 2000)).toEqual([100, 50]);
  });
});
