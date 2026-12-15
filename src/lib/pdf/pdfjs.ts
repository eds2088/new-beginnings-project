/**
 * pdf.js (somente navegador). Usado para renderizar páginas (miniaturas, PDF→imagem,
 * OCR, compressão por rasterização) e extrair texto com posições.
 * Carregado sob demanda para não pesar no carregamento inicial.
 */
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { Errors } from "@/lib/errors";

type PdfjsModule = typeof import("pdfjs-dist");

let modPromise: Promise<PdfjsModule> | null = null;

export function getPdfjs(): Promise<PdfjsModule> {
  if (typeof window === "undefined") throw new Error("pdf.js só pode ser usado no navegador");
  if (!modPromise) {
    modPromise = Promise.all([
      import("pdfjs-dist"),
      import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
    ]).then(([lib, worker]) => {
      lib.GlobalWorkerOptions.workerSrc = (worker as { default: string }).default;
      return lib;
    });
  }
  return modPromise;
}

const ASSETS = "/vendor/pdfjs";

export interface OpenOptions {
  password?: string;
  name?: string;
}

/** Abre um PDF com pdf.js. Os bytes são copiados (pdf.js transfere o buffer para o worker). */
export async function openPdfjs(
  bytes: Uint8Array,
  opts: OpenOptions = {},
): Promise<PDFDocumentProxy> {
  if (bytes.length === 0) throw Errors.empty(opts.name);
  const lib = await getPdfjs();
  const task = lib.getDocument({
    data: bytes.slice(),
    password: opts.password,
    cMapUrl: `${ASSETS}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${ASSETS}/standard_fonts/`,
    wasmUrl: `${ASSETS}/wasm/`,
    iccUrl: `${ASSETS}/iccs/`,
    enableXfa: false,
  });
  try {
    return await task.promise;
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === "PasswordException") {
      const code = (err as { code?: number }).code;
      throw code === 2 ? Errors.wrongPassword() : Errors.encrypted(opts.name);
    }
    if (name === "InvalidPDFException") throw Errors.invalidPdf(opts.name);
    throw Errors.invalidPdf(opts.name);
  }
}

export interface RenderOptions {
  /** Pontos por polegada (72 = tamanho real). */
  dpi?: number;
  /** Alternativa: largura máxima em pixels (miniaturas). */
  maxWidth?: number;
  /** Fundo branco (padrão) — importante para JPG. */
  background?: string;
  /** Limite de pixels para não estourar memória no celular. */
  maxPixels?: number;
}

export function viewportScale(page: PDFPageProxy, opts: RenderOptions): number {
  const base = page.getViewport({ scale: 1 });
  let scale = opts.maxWidth ? opts.maxWidth / base.width : (opts.dpi ?? 96) / 72;
  const maxPixels = opts.maxPixels ?? 40_000_000;
  const px = base.width * scale * base.height * scale;
  if (px > maxPixels) scale *= Math.sqrt(maxPixels / px);
  return scale;
}

/** Renderiza uma página (1-based) em um canvas novo. */
export async function renderPage(
  doc: PDFDocumentProxy,
  pageNumber: number,
  opts: RenderOptions = {},
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  const scale = viewportScale(page, opts);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas 2D indisponível");
  ctx.fillStyle = opts.background ?? "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  page.cleanup();
  return canvas;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type = "image/jpeg",
  quality = 0.9,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Falha ao gerar imagem"))),
      type,
      quality,
    );
  });
}

/** Libera a memória de um canvas (importante em lotes no celular). */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

export interface TextItemPos {
  str: string;
  /** coordenadas em pontos PDF, origem no canto inferior esquerdo */
  x: number;
  y: number;
  width: number;
  height: number;
  fontName: string;
  hasEOL: boolean;
}

export interface PageText {
  page: number;
  width: number;
  height: number;
  items: TextItemPos[];
  /** texto da página com quebras de linha aproximadas */
  text: string;
}

/** Extrai texto com posições de todas (ou algumas) páginas. */
export async function extractText(
  doc: PDFDocumentProxy,
  opts: { pages?: number[]; onProgress?: (f: number) => void; signal?: AbortSignal } = {},
): Promise<PageText[]> {
  const pages = opts.pages ?? Array.from({ length: doc.numPages }, (_, i) => i + 1);
  const out: PageText[] = [];
  for (let i = 0; i < pages.length; i++) {
    if (opts.signal?.aborted) throw Errors.aborted();
    const page = await doc.getPage(pages[i]);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items: TextItemPos[] = [];
    for (const it of content.items) {
      if (!("str" in it)) continue;
      const t = it.transform as number[];
      items.push({
        str: it.str,
        x: t[4],
        y: t[5],
        width: it.width,
        height: it.height || Math.hypot(t[2], t[3]),
        fontName: it.fontName,
        hasEOL: it.hasEOL,
      });
    }
    out.push({
      page: pages[i],
      width: vp.width,
      height: vp.height,
      items,
      text: itemsToText(items),
    });
    page.cleanup();
    opts.onProgress?.((i + 1) / pages.length);
  }
  return out;
}

/** Reconstrói linhas de texto agrupando itens pela coordenada y. */
export function itemsToText(items: TextItemPos[]): string {
  if (items.length === 0) return "";
  const lines: { y: number; h: number; parts: TextItemPos[] }[] = [];
  for (const it of items) {
    if (!it.str) continue;
    const tol = Math.max(2, it.height * 0.5);
    let line = lines.find((l) => Math.abs(l.y - it.y) <= tol);
    if (!line) {
      line = { y: it.y, h: it.height, parts: [] };
      lines.push(line);
    }
    line.parts.push(it);
  }
  lines.sort((a, b) => b.y - a.y);
  const textLines: string[] = [];
  let prevY: number | null = null;
  let prevH = 0;
  for (const l of lines) {
    l.parts.sort((a, b) => a.x - b.x);
    let s = "";
    let lastEnd: number | null = null;
    for (const p of l.parts) {
      if (lastEnd !== null) {
        const gap = p.x - lastEnd;
        const space = Math.max(1, p.height * 0.2);
        if (gap > space && !s.endsWith(" ") && !p.str.startsWith(" "))
          s += gap > p.height * 3 ? "\t" : " ";
      }
      s += p.str;
      lastEnd = p.x + p.width;
    }
    // linha em branco quando o salto vertical é grande (novo parágrafo)
    if (prevY !== null && prevY - l.y > Math.max(prevH, l.h) * 1.9) textLines.push("");
    textLines.push(s.replace(/[ \t]+$/g, ""));
    prevY = l.y;
    prevH = l.h;
  }
  return textLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
