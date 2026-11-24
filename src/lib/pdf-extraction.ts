/**
 * Etapas de navegador (pdf.js) compartilhadas por PDF para JPG, Extrair imagens,
 * PDF para texto e Comparar PDF. Só roda no navegador.
 */
import type { PDFDocumentProxy } from "pdfjs-dist";
import { extractText, openPdfjs } from "@/lib/pdf/pdfjs";
import { throwIfAborted } from "@/lib/errors";
import { encodePng, hashBytes, type RawImage } from "@/engine/raster";

/** Abre o PDF com pdf.js, executa `fn` e sempre libera o documento (memória do worker). */
export async function withPdfjs<T>(
  bytes: Uint8Array,
  name: string,
  fn: (doc: PDFDocumentProxy) => Promise<T>,
): Promise<T> {
  const doc = await openPdfjs(bytes, { name });
  try {
    return await fn(doc);
  } finally {
    void doc.loadingTask.destroy().catch(() => undefined);
  }
}

/**
 * Celulares e tablets têm limite de tamanho de canvas (o Safari do iPhone para em
 * ~16,7 milhões de pixels). No computador o limite é maior.
 */
export function maxCanvasPixels(): number {
  if (typeof navigator === "undefined") return 16_777_216;
  const touch =
    navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  return touch ? 16_777_216 : 40_000_000;
}

/** Texto (linhas reconstruídas) de cada página. */
export async function pageTexts(
  doc: PDFDocumentProxy,
  opts: { signal?: AbortSignal; onProgress?: (f: number) => void } = {},
): Promise<string[]> {
  const pages = await extractText(doc, opts);
  return pages.map((p) => p.text);
}

// ───────────── decodificação de imagens pelo pdf.js ─────────────

interface PdfjsImage {
  width: number;
  height: number;
  /** 1 = 1 bit cinza, 2 = RGB 24 bits, 3 = RGBA 32 bits */
  kind?: number;
  data?: Uint8Array | Uint8ClampedArray;
  bitmap?: ImageBitmap;
}

function getObj(
  page: { objs: unknown; commonObjs: unknown },
  id: string,
): Promise<PdfjsImage | null> {
  const store = (id.startsWith("g_") ? page.commonObjs : page.objs) as {
    get: (id: string, cb: (d: unknown) => void, err?: (e: unknown) => void) => void;
  };
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 15_000);
    try {
      store.get(
        id,
        (d) => {
          clearTimeout(timer);
          resolve((d as PdfjsImage) ?? null);
        },
        () => {
          clearTimeout(timer);
          resolve(null);
        },
      );
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

/** Converte o objeto de imagem do pdf.js em pixels RGBA (ou RGB, quando não há transparência). */
function toRaw(img: PdfjsImage): RawImage | null {
  const { width, height } = img;
  if (!width || !height) return null;
  if (img.bitmap) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img.bitmap, 0, 0);
    const rgba = new Uint8Array(ctx.getImageData(0, 0, width, height).data.buffer);
    canvas.width = 0;
    canvas.height = 0;
    return dropOpaqueAlpha({ width, height, channels: 4, data: rgba });
  }
  const data = img.data;
  if (!data) return null;
  if (img.kind === 3)
    return dropOpaqueAlpha({ width, height, channels: 4, data: new Uint8Array(data) });
  if (img.kind === 2) return { width, height, channels: 3, data: new Uint8Array(data) };
  if (img.kind === 1) {
    // 1 bit por pixel, linhas alinhadas em byte; 1 = branco
    const rowBytes = (width + 7) >> 3;
    const out = new Uint8Array(width * height);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        out[y * width + x] = (data[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0;
    return { width, height, channels: 1, data: out };
  }
  return null;
}

function dropOpaqueAlpha(img: RawImage): RawImage {
  if (img.channels !== 4) return img;
  const d = img.data;
  for (let i = 3; i < d.length; i += 4) if (d[i] !== 255) return img;
  const rgb = new Uint8Array(img.width * img.height * 3);
  for (let i = 0, j = 0; i < d.length; i += 4, j += 3) {
    rgb[j] = d[i];
    rgb[j + 1] = d[i + 1];
    rgb[j + 2] = d[i + 2];
  }
  return { width: img.width, height: img.height, channels: 3, data: rgb };
}

export interface DecodedPending {
  page: number;
  width: number;
  height: number;
  png: Uint8Array;
  hasAlpha: boolean;
  hash: string;
}

/**
 * Decodifica com o pdf.js as imagens que o motor isomórfico não sabe ler (JPEG 2000,
 * JBIG2, CCITT, LZW…). Para cada página com pendências, percorre a lista de operações e
 * pega as imagens pintadas com as dimensões esperadas.
 */
export async function decodePendingWithPdfjs(
  doc: PDFDocumentProxy,
  pending: { page: number; width: number; height: number }[],
  opts: { signal?: AbortSignal; onProgress?: (f: number) => void } = {},
): Promise<{ images: DecodedPending[]; failed: number }> {
  const lib = await import("pdfjs-dist");
  const OPS = lib.OPS;
  const byPage = new Map<number, { width: number; height: number }[]>();
  for (const p of pending) {
    const list = byPage.get(p.page) ?? [];
    list.push({ width: p.width, height: p.height });
    byPage.set(p.page, list);
  }
  const images: DecodedPending[] = [];
  let failed = 0;
  let done = 0;
  for (const [pageNo, wanted] of byPage) {
    throwIfAborted(opts.signal);
    const page = await doc.getPage(pageNo);
    try {
      const ops = await page.getOperatorList();
      const ids = new Set<string>();
      ops.fnArray.forEach((fn, i) => {
        if (fn === OPS.paintImageXObject || fn === OPS.paintImageXObjectRepeat) {
          const id = ops.argsArray[i]?.[0];
          if (typeof id === "string") ids.add(id);
        }
      });
      const remaining = [...wanted];
      for (const id of ids) {
        if (remaining.length === 0) break;
        const obj = await getObj(page, id);
        if (!obj) continue;
        const at = remaining.findIndex((w) => w.width === obj.width && w.height === obj.height);
        if (at < 0) continue;
        remaining.splice(at, 1);
        const raw = toRaw(obj);
        if (!raw) {
          failed++;
          continue;
        }
        images.push({
          page: pageNo,
          width: raw.width,
          height: raw.height,
          png: encodePng(raw),
          hasAlpha: raw.channels === 4,
          hash: hashBytes(raw.data, `${raw.width}x${raw.height}x${raw.channels}`),
        });
      }
      failed += remaining.length;
    } catch {
      failed += wanted.length;
    } finally {
      page.cleanup();
    }
    done++;
    opts.onProgress?.(done / byPage.size);
  }
  return { images, failed };
}
