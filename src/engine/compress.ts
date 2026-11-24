import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  type PDFContext,
  type PDFObject,
} from "pdf-lib";
import { unzlibSync, inflateSync } from "fflate";
import { loadPdf, looksLikePdf, savePdf } from "./pdf";
import { optimizeStructure } from "./qpdf";
import { jpegInfo } from "./exif";
import { copyDocumentInfo } from "./organize";
import { Errors, UserError, throwIfAborted } from "@/lib/errors";

/**
 * Compressão de PDF (isomórfica, sem DOM).
 *
 * 1) Imagens: as imagens XObject (fotos, digitalizações) são recomprimidas em JPEG
 *    e reduzidas a um tamanho máximo em pixels. A decodificação/codificação de pixels
 *    é feita por um `ImageCodec` injetado (no navegador: canvas; nos testes: um codec falso),
 *    então toda a lógica de estrutura do PDF é testável no Node.
 *    Um stream só é trocado se o novo for realmente menor.
 * 2) Estrutura: object streams + recompressão Flate pelo qpdf (sem perdas).
 * 3) Extremo: cada página vira uma imagem JPEG (`PageRasterizer` injetado).
 */

// ───────────────────────────── tipos ─────────────────────────────

export type CompressLevel = "leve" | "recomendado" | "forte" | "extremo";

export interface ImageSettings {
  /** Maior lado da imagem, em pixels, depois da redução. */
  maxSide: number;
  /** Qualidade JPEG (0 a 1). */
  quality: number;
}

export interface RasterSettings {
  /** Resolução da página rasterizada (pontos por polegada). */
  dpi: number;
  quality: number;
}

/** Pixels de 8 bits por componente, linha a linha, sem preenchimento. */
export type CodecInput =
  | { kind: "jpeg"; bytes: Uint8Array; width: number; height: number; components: 1 | 3 }
  | { kind: "raw"; pixels: Uint8Array; width: number; height: number; components: 1 | 3 };

export interface CodecOutput {
  /** JPEG baseline/progressivo de 8 bits. */
  bytes: Uint8Array;
  width: number;
  height: number;
  components: 1 | 3;
}

/** Decodifica a imagem de origem e codifica em JPEG (no navegador, via canvas). */
export interface ImageCodec {
  encodeJpeg(input: CodecInput, settings: ImageSettings): Promise<CodecOutput | null>;
}

export interface RasterPage {
  jpeg: Uint8Array;
  /** Tamanho da página em pontos, como é exibida (rotação já aplicada). */
  widthPt: number;
  heightPt: number;
}

/** Renderiza as páginas do PDF como JPEG, uma de cada vez (economiza memória no celular). */
export interface PageRasterizer {
  rasterize(
    bytes: Uint8Array,
    settings: RasterSettings,
    opts: { signal?: AbortSignal; onProgress?: (fraction: number) => void },
  ): AsyncIterable<RasterPage>;
}

export const IMAGE_LEVELS = {
  recomendado: { maxSide: 2000, quality: 0.72 },
  forte: { maxSide: 1400, quality: 0.55 },
  /** só usado no modo "meta de tamanho", entre Forte e Extremo */
  maximo: { maxSide: 1000, quality: 0.42 },
} satisfies Record<string, ImageSettings>;

export const RASTER_LEVELS = {
  extremo: { dpi: 100, quality: 0.5 },
  /** último recurso do modo "meta de tamanho" */
  extremoMax: { dpi: 72, quality: 0.4 },
} satisfies Record<string, RasterSettings>;

export type StepId = "leve" | "recomendado" | "forte" | "maximo" | "extremo" | "extremoMax";

export const STEP_LABELS: Record<StepId, string> = {
  leve: "Leve (sem perda)",
  recomendado: "Recomendado",
  forte: "Forte",
  maximo: "Forte (imagens ainda menores)",
  extremo: "Extremo (páginas em imagem, 100 DPI)",
  extremoMax: "Extremo (páginas em imagem, 72 DPI)",
};

export function isRasterStep(step: StepId): step is "extremo" | "extremoMax" {
  return step === "extremo" || step === "extremoMax";
}

/** Sequência de tentativas do modo "meta de tamanho" (da mais leve para a mais forte). */
export function targetLadder(allowRaster: boolean): StepId[] {
  const steps: StepId[] = ["leve", "recomendado", "forte", "maximo"];
  return allowRaster ? [...steps, "extremo", "extremoMax"] : steps;
}

// ───────────────────────── classificação de imagens ─────────────────────────

export type SkipReason =
  | "transparencia" // tem /SMask ou /Mask, ou é a máscara de outra imagem
  | "cores" // Indexed, CMYK, Lab, Separation, DeviceN...
  | "formato" // JPX, JBIG2, CCITT, LZW, filtros encadeados, /Decode, 16 bits...
  | "pequena" // ícones, logotipos pequenos
  | "grande-demais" // pixels demais para decodificar com segurança no celular
  | "decodificacao" // dados corrompidos ou inconsistentes
  | "sem-ganho"; // a versão nova não ficou menor

export const SKIP_LABELS: Record<SkipReason, string> = {
  transparencia: "com transparência ou máscara",
  cores: "em espaço de cor não suportado (CMYK, paleta indexada…)",
  formato: "em formato não suportado (JPEG 2000, JBIG2, CCITT…)",
  pequena: "pequenas demais para valer a pena",
  "grande-demais": "grandes demais para processar no navegador",
  decodificacao: "com dados que não puderam ser lidos",
  "sem-ganho": "que não ficariam menores",
};

/** Imagens menores que isto não são recomprimidas (ícones, logotipos). */
export const MIN_IMAGE_PIXELS = 128 * 128;
export const MIN_IMAGE_BYTES = 8 * 1024;
/** Limite de pixels decodificados por imagem (memória do celular). */
export const MAX_IMAGE_PIXELS = 50_000_000;

export type ImageCandidate =
  | {
      ok: true;
      ref: PDFRef;
      stream: PDFRawStream;
      encoding: "jpeg" | "flate" | "none";
      width: number;
      height: number;
      components: 1 | 3;
    }
  | { ok: false; ref: PDFRef; reason: SkipReason };

function nameOf(obj: PDFObject | undefined): string | undefined {
  return obj instanceof PDFName ? obj.decodeText() : undefined;
}

function numberOf(obj: PDFObject | undefined): number | undefined {
  return obj instanceof PDFNumber ? obj.asNumber() : undefined;
}

function isImageStream(obj: PDFObject | undefined): obj is PDFRawStream {
  return obj instanceof PDFRawStream && nameOf(obj.dict.get(PDFName.of("Subtype"))) === "Image";
}

/** Referências usadas como /SMask ou /Mask (stream) por outras imagens. */
export function collectMaskRefs(context: PDFContext): Set<PDFRef> {
  const refs = new Set<PDFRef>();
  for (const [, obj] of context.enumerateIndirectObjects()) {
    if (!isImageStream(obj)) continue;
    for (const key of ["SMask", "Mask"]) {
      const v = obj.dict.get(PDFName.of(key));
      if (v instanceof PDFRef) refs.add(v);
    }
  }
  return refs;
}

/** Componentes de cor que a recompressão aceita (1 = cinza, 3 = RGB), ou null. */
export function colorComponents(context: PDFContext, cs: PDFObject | undefined): 1 | 3 | null {
  const obj = cs instanceof PDFRef ? context.lookup(cs) : cs;
  const name = nameOf(obj);
  if (name === "DeviceRGB" || name === "CalRGB") return 3;
  if (name === "DeviceGray" || name === "CalGray") return 1;
  if (obj instanceof PDFArray && obj.size() >= 1) {
    const family = nameOf(obj.get(0));
    if (family === "CalRGB") return 3;
    if (family === "CalGray") return 1;
    if (family === "ICCBased" && obj.size() >= 2) {
      const profile = context.lookup(obj.get(1));
      const n = profile instanceof PDFRawStream ? numberOf(profile.dict.get(PDFName.of("N"))) : 0;
      return n === 3 ? 3 : n === 1 ? 1 : null;
    }
  }
  return null;
}

function singleFilter(context: PDFContext, dict: PDFDict): string | null | undefined {
  const f = dict.get(PDFName.of("Filter"));
  if (f === undefined) return null; // sem filtro
  const obj = f instanceof PDFRef ? context.lookup(f) : f;
  if (obj instanceof PDFName) return obj.decodeText();
  if (obj instanceof PDFArray) {
    if (obj.size() === 0) return null;
    if (obj.size() === 1) return nameOf(context.lookup(obj.get(0)) ?? obj.get(0));
  }
  return undefined; // filtros encadeados ou inválidos
}

function decodeParms(context: PDFContext, dict: PDFDict): PDFDict | undefined {
  const p = dict.get(PDFName.of("DecodeParms")) ?? dict.get(PDFName.of("DP"));
  const obj = p instanceof PDFRef ? context.lookup(p) : p;
  if (obj instanceof PDFDict) return obj;
  if (obj instanceof PDFArray && obj.size() === 1) {
    const first = context.lookup(obj.get(0)) ?? obj.get(0);
    return first instanceof PDFDict ? first : undefined;
  }
  return undefined;
}

/** Decide se uma imagem pode ser recomprimida (e por que não, quando não pode). */
export function classifyImage(
  context: PDFContext,
  ref: PDFRef,
  stream: PDFRawStream,
  maskRefs: Set<PDFRef>,
): ImageCandidate {
  const d = stream.dict;
  const get = (k: string) => d.get(PDFName.of(k));
  if (maskRefs.has(ref) || get("SMask") || get("Mask") || get("SMaskInData"))
    return { ok: false, ref, reason: "transparencia" };
  const imageMask = get("ImageMask");
  if (imageMask instanceof PDFBool && imageMask.asBoolean())
    return { ok: false, ref, reason: "transparencia" };
  const filter = singleFilter(context, d);
  if (filter === undefined || (filter !== null && !["DCTDecode", "FlateDecode"].includes(filter)))
    return { ok: false, ref, reason: "formato" };
  if (get("Decode")) return { ok: false, ref, reason: "formato" };
  const comps = colorComponents(context, get("ColorSpace"));
  if (!comps) return { ok: false, ref, reason: "cores" };
  const width = numberOf(context.lookup(get("Width")) ?? get("Width")) ?? 0;
  const height = numberOf(context.lookup(get("Height")) ?? get("Height")) ?? 0;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1)
    return { ok: false, ref, reason: "decodificacao" };
  if (width * height < MIN_IMAGE_PIXELS || stream.contents.length < MIN_IMAGE_BYTES)
    return { ok: false, ref, reason: "pequena" };
  if (width * height > MAX_IMAGE_PIXELS) return { ok: false, ref, reason: "grande-demais" };

  if (filter === "DCTDecode") {
    const info = jpegInfo(stream.contents);
    if (!info) return { ok: false, ref, reason: "decodificacao" };
    if (info.components !== comps) return { ok: false, ref, reason: "cores" };
    if (info.width !== width || info.height !== height || info.precision !== 8)
      return { ok: false, ref, reason: "formato" };
    const ct = numberOf(decodeParms(context, d)?.get(PDFName.of("ColorTransform")));
    if (ct !== undefined && ct !== (comps === 3 ? 1 : 0))
      return { ok: false, ref, reason: "formato" };
    return { ok: true, ref, stream, encoding: "jpeg", width, height, components: comps };
  }
  const bpc = numberOf(context.lookup(get("BitsPerComponent")) ?? get("BitsPerComponent"));
  if (bpc !== 8) return { ok: false, ref, reason: "formato" };
  return {
    ok: true,
    ref,
    stream,
    encoding: filter === "FlateDecode" ? "flate" : "none",
    width,
    height,
    components: comps,
  };
}

// ───────────────────────── decodificação Flate ─────────────────────────

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/** Desfaz os preditores PNG (Predictor 10–15) de imagens de 8 bits. */
export function unpredictPng(
  data: Uint8Array,
  width: number,
  height: number,
  colors: number,
): Uint8Array | null {
  const bpp = colors;
  const rowLen = width * colors;
  if (data.length < height * (rowLen + 1)) return null;
  const out = new Uint8Array(height * rowLen);
  for (let y = 0; y < height; y++) {
    const type = data[y * (rowLen + 1)];
    const src = y * (rowLen + 1) + 1;
    const dst = y * rowLen;
    const prev = dst - rowLen;
    for (let x = 0; x < rowLen; x++) {
      const raw = data[src + x];
      const left = x >= bpp ? out[dst + x - bpp] : 0;
      const up = y > 0 ? out[prev + x] : 0;
      const upLeft = y > 0 && x >= bpp ? out[prev + x - bpp] : 0;
      let v: number;
      switch (type) {
        case 0:
          v = raw;
          break;
        case 1:
          v = raw + left;
          break;
        case 2:
          v = raw + up;
          break;
        case 3:
          v = raw + ((left + up) >> 1);
          break;
        case 4:
          v = raw + paeth(left, up, upLeft);
          break;
        default:
          return null;
      }
      out[dst + x] = v & 0xff;
    }
  }
  return out;
}

/** Desfaz o preditor TIFF 2 (diferença horizontal) de imagens de 8 bits. */
function unpredictTiff(
  data: Uint8Array,
  width: number,
  height: number,
  colors: number,
): Uint8Array | null {
  const rowLen = width * colors;
  if (data.length < height * rowLen) return null;
  const out = data.slice(0, height * rowLen);
  for (let y = 0; y < height; y++) {
    const row = y * rowLen;
    for (let x = colors; x < rowLen; x++)
      out[row + x] = (out[row + x] + out[row + x - colors]) & 0xff;
  }
  return out;
}

function inflate(data: Uint8Array): Uint8Array {
  try {
    return unzlibSync(data);
  } catch {
    // alguns geradores gravam Flate "cru", sem o cabeçalho zlib
    return inflateSync(data);
  }
}

/** Pixels de uma imagem Flate (ou sem filtro) de 8 bits, ou null se inconsistente. */
export function decodeRawImage(
  context: PDFContext,
  stream: PDFRawStream,
  encoding: "flate" | "none",
  width: number,
  height: number,
  components: 1 | 3,
): Uint8Array | null {
  let data: Uint8Array;
  try {
    data = encoding === "flate" ? inflate(stream.contents) : stream.contents;
  } catch {
    return null;
  }
  const parms = decodeParms(context, stream.dict);
  const predictor = numberOf(parms?.get(PDFName.of("Predictor"))) ?? 1;
  if (predictor > 1) {
    const colors = numberOf(parms?.get(PDFName.of("Colors"))) ?? 1;
    const bpc = numberOf(parms?.get(PDFName.of("BitsPerComponent"))) ?? 8;
    const columns = numberOf(parms?.get(PDFName.of("Columns"))) ?? 1;
    if (colors !== components || bpc !== 8 || columns !== width) return null;
    const un =
      predictor >= 10
        ? unpredictPng(data, width, height, components)
        : predictor === 2
          ? unpredictTiff(data, width, height, components)
          : null;
    if (!un) return null;
    data = un;
  }
  const expected = width * height * components;
  if (data.length < expected) return null;
  return data.length === expected ? data : data.subarray(0, expected);
}

// ───────────────────────── troca do stream ─────────────────────────

const REPLACED_KEYS = [
  "Filter",
  "DecodeParms",
  "DP",
  "Length",
  "DL",
  "Width",
  "Height",
  "BitsPerComponent",
  "ColorSpace",
  "Decode",
];

/**
 * Monta o novo stream JPEG preservando as demais chaves do original (/Interpolate,
 * /Intent, /OC, /Metadata, /StructParent...). O espaço de cor original (ex.: perfil ICC)
 * é mantido quando o número de componentes não muda.
 */
export function buildJpegStream(
  context: PDFContext,
  original: PDFRawStream,
  out: CodecOutput,
  originalComponents: 1 | 3,
): PDFRawStream {
  const dict = original.dict.clone(context);
  const colorSpace = original.dict.get(PDFName.of("ColorSpace"));
  for (const k of REPLACED_KEYS) dict.delete(PDFName.of(k));
  dict.set(PDFName.of("Width"), PDFNumber.of(out.width));
  dict.set(PDFName.of("Height"), PDFNumber.of(out.height));
  dict.set(PDFName.of("BitsPerComponent"), PDFNumber.of(8));
  dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
  dict.set(
    PDFName.of("ColorSpace"),
    out.components === originalComponents && colorSpace
      ? colorSpace
      : PDFName.of(out.components === 3 ? "DeviceRGB" : "DeviceGray"),
  );
  return PDFRawStream.of(dict, out.bytes);
}

/** Uma imagem só é trocada se o novo stream for pelo menos 5% menor. */
export const MIN_IMAGE_GAIN = 0.95;

export interface ImagePassResult {
  /** imagens encontradas (sem contar máscaras) */
  total: number;
  recompressed: number;
  skipped: Partial<Record<SkipReason, number>>;
  /** bytes dos streams trocados, antes e depois */
  bytesBefore: number;
  bytesAfter: number;
}

/** Recomprime as imagens do documento (modifica `doc`). */
export async function recompressImages(
  doc: PDFDocument,
  codec: ImageCodec,
  settings: ImageSettings,
  opts: { signal?: AbortSignal; onProgress?: (fraction: number) => void } = {},
): Promise<ImagePassResult> {
  const context = doc.context;
  const masks = collectMaskRefs(context);
  const images: [PDFRef, PDFRawStream][] = [];
  for (const [ref, obj] of context.enumerateIndirectObjects())
    if (isImageStream(obj)) images.push([ref, obj]);
  const result: ImagePassResult = {
    total: images.filter(([ref]) => !masks.has(ref)).length,
    recompressed: 0,
    skipped: {},
    bytesBefore: 0,
    bytesAfter: 0,
  };
  const skip = (reason: SkipReason) => {
    result.skipped[reason] = (result.skipped[reason] ?? 0) + 1;
  };
  for (let i = 0; i < images.length; i++) {
    throwIfAborted(opts.signal);
    const [ref, stream] = images[i];
    const c = classifyImage(context, ref, stream, masks);
    if (!c.ok) {
      if (!masks.has(ref)) skip(c.reason);
      opts.onProgress?.((i + 1) / images.length);
      continue;
    }
    let input: CodecInput | null;
    if (c.encoding === "jpeg") {
      input = {
        kind: "jpeg",
        bytes: stream.contents,
        width: c.width,
        height: c.height,
        components: c.components,
      };
    } else {
      const pixels = decodeRawImage(context, stream, c.encoding, c.width, c.height, c.components);
      input = pixels
        ? { kind: "raw", pixels, width: c.width, height: c.height, components: c.components }
        : null;
    }
    let out: CodecOutput | null = null;
    if (input) {
      try {
        out = await codec.encodeJpeg(input, settings);
      } catch {
        out = null;
      }
    }
    throwIfAborted(opts.signal);
    if (!input || !out || out.bytes.length === 0) skip("decodificacao");
    else if (out.bytes.length >= stream.contents.length * MIN_IMAGE_GAIN) skip("sem-ganho");
    else {
      result.recompressed++;
      result.bytesBefore += stream.contents.length;
      result.bytesAfter += out.bytes.length;
      context.assign(ref, buildJpegStream(context, stream, out, c.components));
    }
    opts.onProgress?.((i + 1) / images.length);
  }
  return result;
}

/** Tamanho alvo respeitando o maior lado (nunca aumenta a imagem). */
export function fitSize(width: number, height: number, maxSide: number): [number, number] {
  const side = Math.max(width, height);
  if (side <= maxSide) return [width, height];
  const k = maxSide / side;
  return [Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k))];
}

// ───────────────────────── rasterização (Extremo) ─────────────────────────

/** Monta um PDF novo com uma imagem JPEG por página (mesmo tamanho de página). */
export async function rasterizeToPdf(
  bytes: Uint8Array,
  source: PDFDocument,
  rasterizer: PageRasterizer,
  settings: RasterSettings,
  opts: { signal?: AbortSignal; onProgress?: (fraction: number) => void } = {},
): Promise<Uint8Array> {
  const out = await PDFDocument.create({ updateMetadata: false });
  copyDocumentInfo(source, out);
  for await (const page of rasterizer.rasterize(bytes, settings, opts)) {
    throwIfAborted(opts.signal);
    const img = await out.embedJpg(page.jpeg);
    const p = out.addPage([page.widthPt, page.heightPt]);
    p.drawImage(img, { x: 0, y: 0, width: page.widthPt, height: page.heightPt });
  }
  return savePdf(out);
}

// ───────────────────────── orquestração ─────────────────────────

export interface CompressDeps {
  codec?: ImageCodec;
  rasterizer?: PageRasterizer;
}

export interface CompressOptions extends CompressDeps {
  /** Nível fixo (padrão: recomendado). Ignorado quando `targetBytes` é informado. */
  level?: CompressLevel;
  /** Modo "meta de tamanho": tenta níveis em ordem até ficar abaixo disto. */
  targetBytes?: number;
  /** No modo meta, permite chegar à rasterização (o texto deixa de ser selecionável). */
  allowRaster?: boolean;
  name?: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number, label?: string) => void;
}

export interface CompressAttempt {
  step: StepId;
  size: number;
  valid: boolean;
  /** a etapa falhou com erro (nenhum arquivo foi gerado) */
  failed?: boolean;
}

export interface CompressResult {
  bytes: Uint8Array;
  originalSize: number;
  finalSize: number;
  pageCount: number;
  /** true quando o arquivo original foi devolvido sem alterações */
  keptOriginal: boolean;
  /** nível que gerou o arquivo devolvido (null quando o original foi mantido) */
  step: StepId | null;
  /** só no modo meta */
  targetMet?: boolean;
  images: ImagePassResult | null;
  attempts: CompressAttempt[];
  warnings: string[];
}

/** Ganho mínimo para valer a pena trocar o arquivo (2%). */
export const MIN_FILE_GAIN = 0.98;

/** Executa as variantes em sequência e fica com a menor (ignora as que falharem). */
async function smallest(
  candidates: (() => Promise<Uint8Array> | Uint8Array)[],
): Promise<Uint8Array> {
  let best: Uint8Array | null = null;
  for (const c of candidates) {
    try {
      const b = await c();
      if (b.length > 0 && (!best || b.length < best.length)) best = b;
    } catch {
      // uma das variantes falhou: fica com as outras
    }
  }
  if (!best) throw new UserError("Não foi possível otimizar este PDF.", "COMPRESS_FAILED");
  return best;
}

/** Executa um nível de compressão a partir do arquivo original. */
export async function runStep(
  original: Uint8Array,
  step: StepId,
  deps: CompressDeps,
  opts: {
    name?: string;
    signal?: AbortSignal;
    onProgress?: (fraction: number, label?: string) => void;
  } = {},
): Promise<{ bytes: Uint8Array; images: ImagePassResult | null }> {
  const progress = opts.onProgress ?? (() => {});
  if (step === "leve") {
    progress(0.1, "Otimizando a estrutura…");
    const bytes = await smallest([
      () => optimizeStructure(original),
      async () => savePdf(await loadPdf(original, { name: opts.name })),
    ]);
    progress(1);
    return { bytes, images: null };
  }
  if (isRasterStep(step)) {
    if (!deps.rasterizer)
      throw new UserError("A compressão extrema não está disponível aqui.", "NO_RASTERIZER");
    const src = await loadPdf(original, { name: opts.name });
    const bytes = await rasterizeToPdf(original, src, deps.rasterizer, RASTER_LEVELS[step], {
      signal: opts.signal,
      onProgress: (f) => progress(f * 0.95, "Transformando páginas em imagem…"),
    });
    progress(1);
    return { bytes, images: null };
  }
  if (!deps.codec)
    throw new UserError("A recompressão de imagens não está disponível aqui.", "NO_CODEC");
  const doc = await loadPdf(original, { name: opts.name });
  const images = await recompressImages(doc, deps.codec, IMAGE_LEVELS[step], {
    signal: opts.signal,
    onProgress: (f) => progress(f * 0.8, "Recomprimindo imagens…"),
  });
  throwIfAborted(opts.signal);
  progress(0.85, "Otimizando a estrutura…");
  const saved = await savePdf(doc);
  const bytes = await smallest([() => optimizeStructure(saved), () => saved]);
  progress(1);
  return { bytes, images };
}

/** Confere se o resultado abre e tem o mesmo número de páginas do original. */
export async function verifyIntegrity(bytes: Uint8Array, expectedPages: number): Promise<boolean> {
  try {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    return doc.getPageCount() === expectedPages;
  } catch {
    return false;
  }
}

/**
 * Comprime um PDF por nível fixo ou por meta de tamanho.
 * Se nada ficar significativamente menor, devolve o arquivo ORIGINAL com um aviso.
 */
export async function compressPdf(
  original: Uint8Array,
  opts: CompressOptions = {},
): Promise<CompressResult> {
  if (original.length === 0) throw Errors.empty(opts.name);
  if (!looksLikePdf(original)) throw Errors.notPdf(opts.name);
  const progress = opts.onProgress ?? (() => {});
  const source = await loadPdf(original, { name: opts.name });
  const pageCount = source.getPageCount();
  const target = opts.targetBytes;
  const warnings: string[] = [];
  const attempts: CompressAttempt[] = [];

  const keep = (extra: Partial<CompressResult> = {}): CompressResult => ({
    bytes: original,
    originalSize: original.length,
    finalSize: original.length,
    pageCount,
    keptOriginal: true,
    step: null,
    images: null,
    attempts,
    warnings,
    ...extra,
  });

  if (target !== undefined && original.length <= target) {
    warnings.push(
      "O arquivo já está abaixo do tamanho escolhido, então nada foi alterado (o original foi mantido).",
    );
    return keep({ targetMet: true });
  }

  const steps: StepId[] =
    target !== undefined
      ? targetLadder(Boolean(opts.allowRaster && opts.rasterizer))
      : [(opts.level ?? "recomendado") as StepId];

  let best: { bytes: Uint8Array; step: StepId; images: ImagePassResult | null } | null = null;
  for (let i = 0; i < steps.length; i++) {
    throwIfAborted(opts.signal);
    const step = steps[i];
    const base = i / steps.length;
    const span = 1 / steps.length;
    const prefix = target !== undefined ? `${STEP_LABELS[step]}: ` : "";
    let r: { bytes: Uint8Array; images: ImagePassResult | null };
    try {
      r = await runStep(original, step, opts, {
        name: opts.name,
        signal: opts.signal,
        onProgress: (f, label) =>
          progress(base + f * span * 0.95, label ? `${prefix}${label}` : undefined),
      });
    } catch (e) {
      if (e instanceof UserError && (e.code === "ABORTED" || e.code === "ENCRYPTED_PDF")) throw e;
      attempts.push({ step, size: 0, valid: false, failed: true });
      continue;
    }
    progress(base + span * 0.97, "Conferindo o resultado…");
    const valid = await verifyIntegrity(r.bytes, pageCount);
    attempts.push({ step, size: r.bytes.length, valid });
    if (!valid) continue;
    if (!best || r.bytes.length < best.bytes.length) best = { ...r, step };
    if (target !== undefined && best.bytes.length <= target) break;
  }
  progress(1);

  if (attempts.length > 0 && attempts.every((a) => a.failed))
    warnings.push(
      "Não foi possível comprimir este PDF neste aparelho; o arquivo original foi mantido.",
    );
  else if (attempts.length > 0 && attempts.every((a) => !a.valid))
    warnings.push(
      "A compressão gerou um arquivo inconsistente e foi descartada; o original foi mantido.",
    );

  if (!best || best.bytes.length >= original.length * MIN_FILE_GAIN) {
    if (attempts.some((a) => a.valid))
      warnings.push(
        "Este PDF já estava otimizado: não foi possível reduzir o tamanho de forma significativa, então o arquivo original foi mantido.",
      );
    const result = keep({ targetMet: target !== undefined ? false : undefined });
    if (target !== undefined) warnings.push(targetMissText(target, original.length, opts));
    return result;
  }

  const targetMet = target !== undefined ? best.bytes.length <= target : undefined;
  if (target !== undefined && !targetMet)
    warnings.push(targetMissText(target, best.bytes.length, opts));
  if (isRasterStep(best.step))
    warnings.push(
      "As páginas foram transformadas em imagem: o texto deixou de ser selecionável e pesquisável, e links e campos de formulário foram perdidos.",
    );
  return {
    bytes: best.bytes,
    originalSize: original.length,
    finalSize: best.bytes.length,
    pageCount,
    keptOriginal: false,
    step: best.step,
    targetMet,
    images: best.images,
    attempts,
    warnings,
  };
}

function formatMb(bytes: number): string {
  return `${(bytes / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

function targetMissText(target: number, achieved: number, opts: CompressOptions): string {
  const base = `Não foi possível ficar abaixo de ${formatMb(target)}: o menor tamanho alcançado foi ${formatMb(achieved)}.`;
  if (!opts.allowRaster)
    return `${base} Ative “Se necessário, transformar páginas em imagem” para tentar a compressão extrema, ou divida o PDF em partes.`;
  return `${base} Tente dividir o PDF em partes menores.`;
}
