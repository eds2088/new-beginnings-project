/**
 * Tarja — partes que só rodam no navegador (pdf.js + canvas):
 * leitura do texto posicionado de cada página, renderização das páginas tarjadas com
 * as caixas pintadas de preto e extração do texto do PDF final para a verificação.
 * A lógica (detecção, caixas, montagem do PDF, verificação) fica em src/engine/redact.ts.
 */
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  boxToPixels,
  buildPageLayout,
  toTextItems,
  type PageTextLike,
  type RasterPage,
  type RawTextItem,
  type ViewBox,
} from "@/engine/redact";
import { canvasToBlob, openPdfjs, releaseCanvas, renderPage } from "@/lib/pdf/pdfjs";
import { Errors, throwIfAborted } from "@/lib/errors";

export interface RedactPageInfo extends PageTextLike {
  /** tamanho visual (pontos, já girado e recortado) */
  width: number;
  height: number;
  /** matriz do viewport do pdf.js em escala 1 (espaço do usuário → pontos visuais) */
  view: number[];
}

/** Lê tamanho, matriz de visualização e itens de texto de todas as páginas. */
export async function readRedactPages(
  doc: PDFDocumentProxy,
  opts: { signal?: AbortSignal; onProgress?: (f: number) => void } = {},
): Promise<RedactPageInfo[]> {
  const out: RedactPageInfo[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    throwIfAborted(opts.signal);
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const raw: RawTextItem[] = [];
    for (const it of tc.items)
      if ("str" in it)
        raw.push({
          str: it.str,
          transform: it.transform as number[],
          width: it.width,
          height: it.height,
          hasEOL: it.hasEOL,
        });
    out.push({
      page: i,
      items: toTextItems(raw),
      width: vp.width,
      height: vp.height,
      view: vp.transform as number[],
    });
    page.cleanup();
    opts.onProgress?.(i / doc.numPages);
  }
  return out;
}

/**
 * Renderiza cada página com caixas na resolução pedida, pinta as caixas de preto
 * opaco (com 1 px extra de folga) e devolve a imagem JPEG da página inteira.
 */
export async function rasterizeRedacted(
  doc: PDFDocumentProxy,
  boxes: Map<number, ViewBox[]>,
  sizes: { width: number; height: number }[],
  dpi: number,
  opts: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<RasterPage[]> {
  const out: RasterPage[] = [];
  const entries = [...boxes.entries()].filter(([, b]) => b.length > 0).sort((a, b) => a[0] - b[0]);
  // celulares têm pouca memória para canvas: limite de pixels menor em telas de toque
  const coarse =
    typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;
  const maxPixels = coarse ? 16_000_000 : 36_000_000;
  let done = 0;
  for (const [index, list] of entries) {
    throwIfAborted(opts.signal);
    const size = sizes[index];
    const canvas = await renderPage(doc, index + 1, { dpi, maxPixels });
    try {
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D indisponível");
      const sx = canvas.width / size.width;
      const sy = canvas.height / size.height;
      ctx.fillStyle = "#000000";
      for (const b of list) {
        const px = boxToPixels(b, sx, sy);
        ctx.fillRect(px.x - 1, px.y - 1, px.w + 2, px.h + 2);
      }
      const blob = await canvasToBlob(canvas, "image/jpeg", 0.92);
      out.push({
        index,
        image: new Uint8Array(await blob.arrayBuffer()),
        format: "jpeg",
        width: size.width,
        height: size.height,
      });
    } finally {
      releaseCanvas(canvas);
    }
    opts.onProgress?.(++done, entries.length);
  }
  return out;
}

/** Texto de cada página de um PDF (mesma montagem usada na detecção). */
export async function pageTextsOf(bytes: Uint8Array, signal?: AbortSignal): Promise<string[]> {
  const doc = await openPdfjs(bytes);
  try {
    const pages = await readRedactPages(doc, { signal });
    return pages.map((p) => buildPageLayout(p.items).text);
  } catch (e) {
    if ((e as { code?: string }).code === "ABORTED") throw e;
    throw Errors.invalidPdf();
  } finally {
    await doc.loadingTask.destroy();
  }
}
