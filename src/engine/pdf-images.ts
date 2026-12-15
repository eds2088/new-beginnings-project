import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  type PDFDocument,
  type PDFObject,
} from "pdf-lib";
import { inflateSync, unzlibSync } from "fflate";
import { loadPdf } from "./pdf";
import { encodePng, hashBytes, type RawImage } from "./raster";
import { Errors, UserError, throwIfAborted } from "@/lib/errors";

/**
 * Extração de imagens incorporadas em PDFs (isomórfico, sem DOM).
 *
 * - JPEG (filtro DCTDecode): os bytes originais são copiados exatamente como estão no PDF —
 *   sem recompressão, com a qualidade original.
 * - Imagens Flate (ou sem filtro) em cinza, RGB, CMYK, ICC ou paleta, com 1 a 16 bits,
 *   preditores PNG/TIFF, transparência (SMask/Mask) e Decode: decodificadas aqui e salvas em PNG.
 * - Demais casos (JPEG 2000, CCITT, JBIG2, LZW, Lab, Separation…) voltam em `pending`
 *   para o navegador decodificar com o pdf.js.
 */

export interface ExtractedImage {
  /** Primeira página (1-based) em que a imagem aparece. */
  page: number;
  width: number;
  height: number;
  ext: "jpg" | "png";
  bytes: Uint8Array;
  /** original = bytes copiados do PDF; convertida = pixels decodificados e salvos em PNG. */
  source: "original" | "convertida";
  hasAlpha: boolean;
  /** hash para eliminar duplicatas entre arquivos/caminhos de decodificação. */
  hash: string;
}

export interface PendingImage {
  page: number;
  width: number;
  height: number;
  reason: string;
}

export interface ExtractImagesOptions {
  name?: string;
  /** Ignora imagens com largura OU altura menor que isto (ícones, linhas, pixels de rastreio). */
  minSize?: number;
  /** Limite de pixels por imagem (proteção de memória). */
  maxPixels?: number;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

export interface ExtractImagesResult {
  pageCount: number;
  images: ExtractedImage[];
  pending: PendingImage[];
  /** Objetos de imagem distintos encontrados (antes de filtrar). */
  found: number;
  duplicates: number;
  tiny: number;
  failed: number;
  /** Hashes já vistos (para deduplicar também o que o navegador decodificar). */
  seen: Set<string>;
}

export const DEFAULT_MIN_SIZE = 32;
const DEFAULT_MAX_PIXELS = 60_000_000;

class Unsupported extends Error {}

// ───────────── leitura de objetos ─────────────

function nameOf(o: PDFObject | undefined): string | undefined {
  return o instanceof PDFName ? o.decodeText() : undefined;
}

function numOf(o: PDFObject | undefined, fallback: number): number {
  return o instanceof PDFNumber ? o.asNumber() : fallback;
}

function streamBytes(s: PDFStream): Uint8Array {
  return s instanceof PDFRawStream ? s.contents : s.getContents();
}

function stringBytes(o: PDFObject | undefined): Uint8Array | undefined {
  if (o instanceof PDFHexString || o instanceof PDFString) return o.asBytes();
  return undefined;
}

// ───────────── filtros ─────────────

const FILTER_ALIASES: Record<string, string> = {
  Fl: "FlateDecode",
  DCT: "DCTDecode",
  LZW: "LZWDecode",
  AHx: "ASCIIHexDecode",
  A85: "ASCII85Decode",
  RL: "RunLengthDecode",
  CCF: "CCITTFaxDecode",
};

function filtersOf(dict: PDFDict): { names: string[]; parms: (PDFDict | undefined)[] } {
  const f = dict.lookup(PDFName.of("Filter"));
  const p = dict.lookup(PDFName.of("DecodeParms")) ?? dict.lookup(PDFName.of("DP"));
  const names: string[] = [];
  const parms: (PDFDict | undefined)[] = [];
  if (f instanceof PDFName) {
    names.push(f.decodeText());
    parms.push(p instanceof PDFDict ? p : undefined);
  } else if (f instanceof PDFArray) {
    f.asArray().forEach((x, i) => {
      const n = nameOf(dict.context.lookup(x));
      if (n) names.push(n);
      const pi = p instanceof PDFArray ? dict.context.lookup(p.get(i)) : undefined;
      parms.push(pi instanceof PDFDict ? pi : undefined);
    });
  }
  return { names: names.map((n) => FILTER_ALIASES[n] ?? n), parms };
}

function inflate(data: Uint8Array): Uint8Array {
  try {
    return unzlibSync(data);
  } catch {
    // alguns geradores gravam deflate "cru" ou com checksum quebrado
    try {
      return inflateSync(data.length > 2 ? data.subarray(2) : data);
    } catch {
      throw new Unsupported("Flate danificado");
    }
  }
}

/** Desfaz preditores PNG (10–15) e TIFF (2) definidos em DecodeParms. */
export function applyPredictor(data: Uint8Array, parms: PDFDict | undefined): Uint8Array {
  if (!parms) return data;
  const predictor = numOf(parms.lookup(PDFName.of("Predictor")), 1);
  if (predictor <= 1) return data;
  const colors = numOf(parms.lookup(PDFName.of("Colors")), 1);
  const bpc = numOf(parms.lookup(PDFName.of("BitsPerComponent")), 8);
  const columns = numOf(parms.lookup(PDFName.of("Columns")), 1);
  return unpredict(data, predictor, colors, bpc, columns);
}

export function unpredict(
  data: Uint8Array,
  predictor: number,
  colors: number,
  bpc: number,
  columns: number,
): Uint8Array {
  const bpp = Math.max(1, Math.ceil((colors * bpc) / 8));
  const rowLen = Math.ceil((colors * bpc * columns) / 8);
  if (predictor === 2) {
    if (bpc !== 8) throw new Unsupported("Preditor TIFF com bits ≠ 8");
    const out = data.slice();
    for (let r = 0; r + rowLen <= out.length; r += rowLen)
      for (let i = bpp; i < rowLen; i++) out[r + i] = (out[r + i] + out[r + i - bpp]) & 0xff;
    return out;
  }
  const rows = Math.floor(data.length / (rowLen + 1));
  const out = new Uint8Array(rows * rowLen);
  for (let y = 0; y < rows; y++) {
    const type = data[y * (rowLen + 1)];
    const src = y * (rowLen + 1) + 1;
    const dst = y * rowLen;
    for (let i = 0; i < rowLen; i++) {
      const raw = data[src + i];
      const a = i >= bpp ? out[dst + i - bpp] : 0;
      const b = y > 0 ? out[dst - rowLen + i] : 0;
      const c = y > 0 && i >= bpp ? out[dst - rowLen + i - bpp] : 0;
      let v: number;
      switch (type) {
        case 0:
          v = raw;
          break;
        case 1:
          v = raw + a;
          break;
        case 2:
          v = raw + b;
          break;
        case 3:
          v = raw + ((a + b) >> 1);
          break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          v = raw + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default:
          throw new Unsupported(`Filtro PNG ${type} inválido`);
      }
      out[dst + i] = v & 0xff;
    }
  }
  return out;
}

/** Decodifica a sequência de filtros. Retorna os bytes e, se o último filtro for DCT, "jpeg". */
function decodeStream(stream: PDFStream): { bytes: Uint8Array; jpeg: boolean } {
  const { names, parms } = filtersOf(stream.dict);
  let data = streamBytes(stream);
  for (let i = 0; i < names.length; i++) {
    const n = names[i];
    if (n === "DCTDecode") {
      if (i !== names.length - 1) throw new Unsupported("DCT seguido de outro filtro");
      return { bytes: data, jpeg: true };
    }
    if (n === "FlateDecode") data = applyPredictor(inflate(data), parms[i]);
    else throw new Unsupported(`filtro ${n}`);
  }
  return { bytes: data, jpeg: false };
}

// ───────────── espaços de cor ─────────────

type ColorSpace =
  | { kind: "gray" | "rgb" | "cmyk"; n: 1 | 3 | 4 }
  | {
      kind: "indexed";
      n: 1;
      base: { kind: "gray" | "rgb" | "cmyk"; n: 1 | 3 | 4 };
      hival: number;
      lookup: Uint8Array;
    };

const DEVICE: Record<string, ColorSpace> = {
  DeviceGray: { kind: "gray", n: 1 },
  G: { kind: "gray", n: 1 },
  CalGray: { kind: "gray", n: 1 },
  DeviceRGB: { kind: "rgb", n: 3 },
  RGB: { kind: "rgb", n: 3 },
  CalRGB: { kind: "rgb", n: 3 },
  DeviceCMYK: { kind: "cmyk", n: 4 },
  CMYK: { kind: "cmyk", n: 4 },
};

function resolveColorSpace(
  obj: PDFObject | undefined,
  doc: PDFDocument,
  resources: PDFDict | undefined,
  depth = 0,
): ColorSpace {
  if (depth > 5) throw new Unsupported("espaço de cor recursivo");
  const o = obj instanceof PDFRef ? doc.context.lookup(obj) : obj;
  if (o instanceof PDFName) {
    const n = o.decodeText();
    if (DEVICE[n]) return DEVICE[n];
    // alguns geradores usam o nome de um recurso /ColorSpace
    const named = resources?.lookup(PDFName.of("ColorSpace"));
    if (named instanceof PDFDict && named.get(o))
      return resolveColorSpace(named.get(o), doc, undefined, depth + 1);
    throw new Unsupported(`espaço de cor ${n}`);
  }
  if (o instanceof PDFArray && o.size() > 0) {
    const family = nameOf(doc.context.lookup(o.get(0)));
    if (family === "CalGray" || family === "CalRGB" || family === "CalCMYK")
      return DEVICE[family === "CalCMYK" ? "DeviceCMYK" : family];
    if (family === "ICCBased") {
      const s = doc.context.lookup(o.get(1));
      const n = s instanceof PDFStream ? numOf(s.dict.lookup(PDFName.of("N")), 0) : 0;
      if (n === 1) return DEVICE.DeviceGray;
      if (n === 3) return DEVICE.DeviceRGB;
      if (n === 4) return DEVICE.DeviceCMYK;
      const alt = s instanceof PDFStream ? s.dict.get(PDFName.of("Alternate")) : undefined;
      if (alt) return resolveColorSpace(alt, doc, resources, depth + 1);
      throw new Unsupported("ICC sem número de componentes");
    }
    if (family === "Indexed" || family === "I") {
      const base = resolveColorSpace(o.get(1), doc, resources, depth + 1);
      if (base.kind === "indexed") throw new Unsupported("paleta de paleta");
      const hival = Math.max(0, Math.min(255, Math.round(numOf(doc.context.lookup(o.get(2)), 0))));
      const lk = doc.context.lookup(o.get(3));
      let lookup = stringBytes(lk);
      if (!lookup && lk instanceof PDFStream) {
        const d = decodeStream(lk);
        if (d.jpeg) throw new Unsupported("paleta em JPEG");
        lookup = d.bytes;
      }
      if (!lookup) throw new Unsupported("paleta ausente");
      return { kind: "indexed", n: 1, base, hival, lookup };
    }
    throw new Unsupported(`espaço de cor ${family ?? "desconhecido"}`);
  }
  throw new Unsupported("espaço de cor ausente");
}

// ───────────── amostras → pixels ─────────────

/** Lê as amostras (linhas alinhadas em byte) como inteiros 0..2^bpc-1. */
function readSamples(
  data: Uint8Array,
  width: number,
  height: number,
  comps: number,
  bpc: number,
): Uint8Array | Uint16Array {
  const perRow = width * comps;
  const rowBytes = Math.ceil((perRow * bpc) / 8);
  if (data.length < rowBytes * height) {
    // dados truncados: completa com zeros (como os leitores fazem)
    const padded = new Uint8Array(rowBytes * height);
    padded.set(data.subarray(0, padded.length));
    data = padded;
  }
  if (bpc === 8) return data.subarray(0, perRow * height);
  if (bpc === 16) {
    const out = new Uint16Array(perRow * height);
    for (let y = 0; y < height; y++)
      for (let i = 0; i < perRow; i++) {
        const p = y * rowBytes + i * 2;
        out[y * perRow + i] = (data[p] << 8) | data[p + 1];
      }
    return out;
  }
  if (bpc !== 1 && bpc !== 2 && bpc !== 4) throw new Unsupported(`${bpc} bits por componente`);
  const out = new Uint8Array(perRow * height);
  const mask = (1 << bpc) - 1;
  for (let y = 0; y < height; y++) {
    let bit = y * rowBytes * 8;
    for (let i = 0; i < perRow; i++) {
      const byte = data[bit >> 3];
      out[y * perRow + i] = (byte >> (8 - bpc - (bit & 7))) & mask;
      bit += bpc;
    }
  }
  return out;
}

function decodeArray(dict: PDFDict, doc: PDFDocument): number[] | undefined {
  const d = dict.lookup(PDFName.of("Decode")) ?? dict.lookup(PDFName.of("D"));
  if (!(d instanceof PDFArray)) return undefined;
  return d.asArray().map((x) => numOf(doc.context.lookup(x), 0));
}

/** Converte componentes de cor (0..255) para RGB ou cinza. */
function toOutput(
  base: { kind: "gray" | "rgb" | "cmyk" },
  src: ArrayLike<number>,
  si: number,
  out: Uint8Array,
  oi: number,
): void {
  if (base.kind === "gray") out[oi] = src[si];
  else if (base.kind === "rgb") {
    out[oi] = src[si];
    out[oi + 1] = src[si + 1];
    out[oi + 2] = src[si + 2];
  } else {
    const k = 255 - src[si + 3];
    out[oi] = ((255 - src[si]) * k + 127) / 255;
    out[oi + 1] = ((255 - src[si + 1]) * k + 127) / 255;
    out[oi + 2] = ((255 - src[si + 2]) * k + 127) / 255;
  }
}

interface Pixels {
  width: number;
  height: number;
  /** 1 (cinza) ou 3 (RGB) */
  channels: 1 | 3;
  data: Uint8Array;
  /** amostras originais (para máscara por cor) */
  samples: Uint8Array | Uint16Array;
  comps: number;
}

function decodePixels(
  stream: PDFStream,
  doc: PDFDocument,
  resources: PDFDict | undefined,
  forceGray = false,
): Pixels {
  const dict = stream.dict;
  const width = Math.round(numOf(dict.lookup(PDFName.of("Width")), 0));
  const height = Math.round(numOf(dict.lookup(PDFName.of("Height")), 0));
  if (width < 1 || height < 1) throw new Unsupported("sem dimensões");
  const im = dict.lookup(PDFName.of("ImageMask"));
  const isMask = im instanceof PDFBool && im.asBoolean();
  const bpc = isMask ? 1 : numOf(dict.lookup(PDFName.of("BitsPerComponent")), 8);
  const cs: ColorSpace =
    isMask || forceGray
      ? DEVICE.DeviceGray
      : resolveColorSpace(dict.get(PDFName.of("ColorSpace")), doc, resources);
  const { bytes, jpeg } = decodeStream(stream);
  if (jpeg) throw new Unsupported("JPEG");
  const comps = cs.n;
  const samples = readSamples(bytes, width, height, comps, bpc);
  const maxv = (1 << bpc) - 1;
  const decode = decodeArray(dict, doc);
  const count = width * height;

  if (cs.kind === "indexed") {
    const baseN = cs.base.n;
    const outCh = cs.base.kind === "gray" ? 1 : 3;
    const data = new Uint8Array(count * outCh);
    const entry = new Uint8Array(baseN);
    const dmin = decode ? decode[0] : 0;
    const dmax = decode ? decode[1] : maxv;
    for (let i = 0; i < count; i++) {
      let idx = samples[i];
      if (decode) idx = Math.round(dmin + (idx * (dmax - dmin)) / maxv);
      idx = Math.max(0, Math.min(cs.hival, idx));
      for (let c = 0; c < baseN; c++) entry[c] = cs.lookup[idx * baseN + c] ?? 0;
      toOutput(cs.base, entry, 0, data, i * outCh);
    }
    return { width, height, channels: outCh, data, samples, comps };
  }

  // componentes normalizados para 0..255 (aplicando Decode)
  let norm: Uint8Array;
  const defaultDecode = !decode || decode.every((v, i) => (i % 2 === 0 ? v === 0 : v === 1));
  if (bpc === 8 && defaultDecode && samples instanceof Uint8Array) norm = samples;
  else {
    norm = new Uint8Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
      const c = i % comps;
      const dmin = defaultDecode ? 0 : decode![c * 2];
      const dmax = defaultDecode ? 1 : decode![c * 2 + 1];
      const v = (dmin + (samples[i] * (dmax - dmin)) / maxv) * 255;
      norm[i] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
    }
  }
  if (cs.kind === "gray") return { width, height, channels: 1, data: norm, samples, comps };
  if (cs.kind === "rgb") return { width, height, channels: 3, data: norm, samples, comps };
  const data = new Uint8Array(count * 3);
  for (let i = 0; i < count; i++) toOutput(cs, norm, i * 4, data, i * 3);
  return { width, height, channels: 3, data, samples, comps };
}

/** Canal alfa (0..255) a partir de SMask ou Mask; redimensiona por vizinho mais próximo. */
function alphaFor(
  dict: PDFDict,
  doc: PDFDocument,
  width: number,
  height: number,
  samples: Uint8Array | Uint16Array,
  comps: number,
): Uint8Array | null {
  const smask = dict.lookup(PDFName.of("SMask"));
  const mask = dict.lookup(PDFName.of("Mask"));
  const resample = (m: Pixels, invert: boolean): Uint8Array => {
    const a = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      const my = Math.min(m.height - 1, Math.floor((y * m.height) / height));
      for (let x = 0; x < width; x++) {
        const mx = Math.min(m.width - 1, Math.floor((x * m.width) / width));
        const v = m.data[(my * m.width + mx) * m.channels];
        a[y * width + x] = invert ? 255 - v : v;
      }
    }
    return a;
  };
  if (smask instanceof PDFStream) return resample(decodePixels(smask, doc, undefined, true), false);
  if (mask instanceof PDFStream) {
    // máscara explícita (1 bit): amostra 1 = área recortada (transparente) com Decode [0 1]
    return resample(decodePixels(mask, doc, undefined, true), true);
  }
  if (mask instanceof PDFArray) {
    // máscara por faixa de cor, nos valores originais das amostras
    const ranges = mask.asArray().map((x) => numOf(doc.context.lookup(x), 0));
    if (ranges.length < comps * 2) return null;
    const a = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) {
      let inside = true;
      for (let c = 0; c < comps && inside; c++) {
        const v = samples[i * comps + c];
        if (v < ranges[c * 2] || v > ranges[c * 2 + 1]) inside = false;
      }
      a[i] = inside ? 0 : 255;
    }
    return a;
  }
  return null;
}

function withAlpha(p: Pixels, alpha: Uint8Array | null): RawImage {
  if (!alpha || alpha.every((v) => v === 255))
    return { width: p.width, height: p.height, channels: p.channels, data: p.data };
  const ch = (p.channels + 1) as 2 | 4;
  const out = new Uint8Array(p.width * p.height * ch);
  for (let i = 0; i < p.width * p.height; i++) {
    for (let c = 0; c < p.channels; c++) out[i * ch + c] = p.data[i * p.channels + c];
    out[i * ch + p.channels] = alpha[i];
  }
  return { width: p.width, height: p.height, channels: ch, data: out };
}

// ───────────── varredura do documento ─────────────

interface Found {
  stream: PDFStream;
  page: number;
  resources: PDFDict | undefined;
}

/** Imagens referenciadas nos recursos da página, inclusive dentro de Form XObjects. */
function collectImages(
  doc: PDFDocument,
  resources: PDFDict | undefined,
  page: number,
  seenRefs: Set<string>,
  out: Found[],
  depth = 0,
): void {
  if (!resources || depth > 12) return;
  const xobjects = resources.lookup(PDFName.of("XObject"));
  if (!(xobjects instanceof PDFDict)) return;
  for (const [, value] of xobjects.entries()) {
    const key = value instanceof PDFRef ? value.toString() : null;
    if (key) {
      if (seenRefs.has(key)) continue;
      seenRefs.add(key);
    }
    const obj = doc.context.lookup(value);
    if (!(obj instanceof PDFStream)) continue;
    const subtype = nameOf(obj.dict.lookup(PDFName.of("Subtype")));
    if (subtype === "Image") out.push({ stream: obj, page, resources });
    else if (subtype === "Form") {
      const inner = obj.dict.lookup(PDFName.of("Resources"));
      collectImages(
        doc,
        inner instanceof PDFDict ? inner : undefined,
        page,
        seenRefs,
        out,
        depth + 1,
      );
    }
  }
}

async function openForImages(bytes: Uint8Array, name?: string): Promise<PDFDocument> {
  try {
    return await loadPdf(bytes, { name });
  } catch (err) {
    if (!(err instanceof UserError) || !["ENCRYPTED_PDF", "INVALID_PDF"].includes(err.code))
      throw err;
    // PDF protegido só com senha de proprietário (abre sem senha): o qpdf remove a
    // criptografia sem precisar de senha. Também recupera estruturas que o pdf-lib não lê.
    let decrypted: Uint8Array;
    try {
      const { decryptPdf } = await import("./qpdf");
      decrypted = await decryptPdf(bytes, "");
    } catch (e) {
      if (e instanceof UserError && e.code === "ENCRYPTED_PDF") throw Errors.encrypted(name);
      throw err;
    }
    return loadPdf(decrypted, { name });
  }
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** Extrai as imagens incorporadas de um PDF. */
export async function extractImages(
  bytes: Uint8Array,
  opts: ExtractImagesOptions = {},
): Promise<ExtractImagesResult> {
  const doc = await openForImages(bytes, opts.name);
  const minSize = opts.minSize ?? DEFAULT_MIN_SIZE;
  const maxPixels = opts.maxPixels ?? DEFAULT_MAX_PIXELS;
  const pages = doc.getPages();
  const seenRefs = new Set<string>();
  const seen = new Set<string>();
  const result: ExtractImagesResult = {
    pageCount: pages.length,
    images: [],
    pending: [],
    found: 0,
    duplicates: 0,
    tiny: 0,
    failed: 0,
    seen,
  };
  for (let i = 0; i < pages.length; i++) {
    throwIfAborted(opts.signal);
    const found: Found[] = [];
    collectImages(doc, pages[i].node.Resources(), i + 1, seenRefs, found);
    for (const f of found) {
      result.found++;
      const dict = f.stream.dict;
      const width = Math.round(numOf(dict.lookup(PDFName.of("Width")), 0));
      const height = Math.round(numOf(dict.lookup(PDFName.of("Height")), 0));
      if (width < minSize || height < minSize) {
        result.tiny++;
        continue;
      }
      if (width * height > maxPixels) {
        result.failed++;
        continue;
      }
      try {
        const { names } = filtersOf(dict);
        if (names.length === 1 && names[0] === "DCTDecode") {
          // JPEG: cópia exata dos bytes originais
          const jpg = streamBytes(f.stream);
          const hash = hashBytes(jpg, "jpg");
          if (seen.has(hash)) {
            result.duplicates++;
            continue;
          }
          seen.add(hash);
          result.images.push({
            page: f.page,
            width,
            height,
            ext: "jpg",
            bytes: jpg,
            source: "original",
            hasAlpha: false,
            hash,
          });
          continue;
        }
        const px = decodePixels(f.stream, doc, f.resources);
        const raw = withAlpha(px, alphaFor(dict, doc, px.width, px.height, px.samples, px.comps));
        const hash = hashBytes(raw.data, `${raw.width}x${raw.height}x${raw.channels}`);
        if (seen.has(hash)) {
          result.duplicates++;
          continue;
        }
        seen.add(hash);
        result.images.push({
          page: f.page,
          width: raw.width,
          height: raw.height,
          ext: "png",
          bytes: encodePng(raw),
          source: "convertida",
          hasAlpha: raw.channels === 2 || raw.channels === 4,
          hash,
        });
      } catch (e) {
        if (e instanceof Unsupported) {
          result.pending.push({ page: f.page, width, height, reason: e.message });
        } else {
          result.failed++;
        }
      }
    }
    opts.onProgress?.((i + 1) / pages.length);
    if (found.length) await tick();
  }
  return result;
}

/** Nome de saída: "<base>-imagem-07.jpg" (mínimo 2 dígitos). */
export function extractedImageName(
  base: string,
  index: number,
  total: number,
  ext: string,
): string {
  const digits = Math.max(2, String(total).length);
  return `${base}-imagem-${String(index).padStart(digits, "0")}.${ext}`;
}
