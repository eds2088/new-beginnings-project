/**
 * Etapas de navegador das conversões PDF → Word / Excel / PowerPoint:
 * abrir o PDF com pdf.js pedindo os nomes reais das fontes, extrair o layout de texto
 * e renderizar páginas em JPEG (liberando cada canvas para não estourar a memória do celular).
 * A montagem dos arquivos OOXML fica em src/engine (isomórfica e testada no Node).
 */
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  extractLayout,
  openPdfForLayout,
  pageText,
  type LayoutPage,
  type PdfjsLib,
} from "@/engine/pdf-layout";
import type { SlideInput } from "@/engine/pdf2pptx";
import { throwIfAborted } from "./errors";
import { canvasToBlob, getPdfjs, releaseCanvas, renderPage } from "./pdf/pdfjs";
import { yieldToBrowser } from "./batch";
import { fetchCapabilities } from "./capabilities";
import { serverConvert, type ServerTarget } from "./server-convert";

const ASSETS = "/vendor/pdfjs";

/** Abre o PDF no navegador com `fontExtraProperties` (nomes reais das fontes → negrito/itálico). */
export async function openPdfForOffice(
  bytes: Uint8Array,
  opts: { name?: string; password?: string } = {},
): Promise<PDFDocumentProxy> {
  const lib = (await getPdfjs()) as unknown as PdfjsLib;
  return openPdfForLayout(lib, bytes, {
    ...opts,
    extra: {
      cMapUrl: `${ASSETS}/cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${ASSETS}/standard_fonts/`,
      wasmUrl: `${ASSETS}/wasm/`,
      iccUrl: `${ASSETS}/iccs/`,
    },
  });
}

/** Abre e extrai o layout de texto de todas as páginas. */
export async function readLayout(
  bytes: Uint8Array,
  opts: {
    name?: string;
    signal?: AbortSignal;
    onProgress?: (f: number) => void;
    resolveFonts?: boolean;
  } = {},
): Promise<LayoutPage[]> {
  const doc = await openPdfForOffice(bytes, { name: opts.name });
  try {
    return await extractLayout(doc, {
      signal: opts.signal,
      onProgress: opts.onProgress,
      resolveFonts: opts.resolveFonts,
    });
  } finally {
    void doc.loadingTask.destroy();
  }
}

export interface RenderSlidesOptions {
  name?: string;
  /** resolução da imagem de cada página */
  dpi: number;
  /** qualidade JPEG 0..1 */
  quality?: number;
  /** colocar o texto da página nas anotações do slide */
  notes: boolean;
  signal?: AbortSignal;
  onProgress?: (f: number, label?: string) => void;
}

/** Renderiza cada página em JPEG e extrai o texto para as anotações. */
export async function renderSlides(
  bytes: Uint8Array,
  o: RenderSlidesOptions,
): Promise<SlideInput[]> {
  const doc = await openPdfForOffice(bytes, { name: o.name });
  try {
    const n = doc.numPages;
    const out: SlideInput[] = [];
    for (let i = 1; i <= n; i++) {
      throwIfAborted(o.signal);
      o.onProgress?.((i - 1) / n, `Renderizando página ${i} de ${n}…`);
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 1 });
      let notes = "";
      if (o.notes) {
        const [layout] = await extractLayout(doc, { pages: [i], resolveFonts: false });
        notes = pageText(layout);
      }
      // limite de pixels menor que o padrão: lotes no celular
      const canvas = await renderPage(doc, i, { dpi: o.dpi, maxPixels: 9_000_000 });
      try {
        const blob = await canvasToBlob(canvas, "image/jpeg", o.quality ?? 0.85);
        out.push({
          image: new Uint8Array(await blob.arrayBuffer()),
          mime: "image/jpeg",
          widthPt: vp.width,
          heightPt: vp.height,
          notes,
          page: i,
        });
      } finally {
        releaseCanvas(canvas);
      }
      await yieldToBrowser();
    }
    o.onProgress?.(1);
    return out;
  } finally {
    void doc.loadingTask.destroy();
  }
}

/**
 * Conversão de alta fidelidade no servidor, só se o serviço estiver ativo de verdade.
 * Retorna null quando não está (quem chama faz a conversão local e avisa o usuário).
 */
export async function convertOnServerIfActive(
  file: File,
  to: ServerTarget,
  signal?: AbortSignal,
): Promise<Blob | null> {
  const caps = await fetchCapabilities();
  if (!caps.office) return null;
  return serverConvert(file, to, signal);
}

export const SERVER_FALLBACK_WARNING =
  "O conversor em servidor não está disponível agora; a conversão foi feita no seu aparelho.";
