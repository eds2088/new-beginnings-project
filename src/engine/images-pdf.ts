import { PDFDocument, type PDFImage } from "pdf-lib";
import { savePdf } from "./pdf";
import { drawImageOriented } from "./stamp";
import {
  isJpeg,
  isPdfCompatibleJpeg,
  isPng,
  jpegInfo,
  orientedSize,
  pngInfo,
  stripJpegExif,
} from "./exif";
import { UserError, throwIfAborted } from "@/lib/errors";

/**
 * Imagens → PDF (isomórfico, sem DOM).
 * JPEGs entram no PDF byte a byte (sem recomprimir); a orientação EXIF das fotos de
 * celular é aplicada na hora de desenhar (matriz de transformação) e o bloco EXIF
 * (que pode ter a localização GPS) é removido. PNGs mantêm a transparência.
 * Outros formatos (WEBP, GIF, BMP) são convertidos antes, no navegador.
 */

export type ImagePageSize = "A4" | "Carta" | "ajustar";
export type ImageOrientation = "auto" | "retrato" | "paisagem";
export type ImageMargin = "sem" | "pequena" | "grande";

const CM = 72 / 2.54;

export const IMAGE_PAGE_SIZES: Record<Exclude<ImagePageSize, "ajustar">, [number, number]> = {
  A4: [595.28, 841.89],
  Carta: [612, 792],
};

/** Margens em pontos: pequena = 1 cm, grande = 2,5 cm. */
export const IMAGE_MARGINS: Record<ImageMargin, number> = {
  sem: 0,
  pequena: CM,
  grande: 2.5 * CM,
};

/** "Ajustar à imagem": 1 pixel = 0,75 pt (96 pixels por polegada). */
export const PX_TO_PT = 0.75;
/** Maior lado de página aceito pela especificação PDF (200 polegadas). */
export const MAX_PAGE_PT = 14400;

export interface EmbeddableImage {
  name: string;
  format: "jpg" | "png";
  bytes: Uint8Array;
  /** Pixels como estão gravados no arquivo (antes da orientação EXIF). */
  width: number;
  height: number;
  /** Orientação EXIF (1 a 8); 1 para PNG e imagens já convertidas. */
  orientation: number;
}

/** Tamanho como a imagem deve ser vista (após a orientação EXIF). */
export function displaySize(img: Pick<EmbeddableImage, "width" | "height" | "orientation">) {
  return orientedSize(img.orientation, img.width, img.height);
}

/**
 * Reconhece JPEG/PNG que podem ir direto para o PDF. Retorna null quando a imagem
 * precisa ser decodificada e convertida antes (outro formato ou JPEG incomum).
 */
export function directEmbeddable(bytes: Uint8Array, name: string): EmbeddableImage | null {
  if (isJpeg(bytes)) {
    const info = jpegInfo(bytes);
    if (!info || !isPdfCompatibleJpeg(info)) return null;
    return {
      name,
      format: "jpg",
      bytes,
      width: info.width,
      height: info.height,
      orientation: info.orientation,
    };
  }
  if (isPng(bytes)) {
    const info = pngInfo(bytes);
    if (!info) return null;
    return { name, format: "png", bytes, width: info.width, height: info.height, orientation: 1 };
  }
  return null;
}

export interface ImageLayoutOptions {
  pageSize?: ImagePageSize;
  orientation?: ImageOrientation;
  margin?: ImageMargin;
}

export interface PageLayout {
  pageWidth: number;
  pageHeight: number;
  /** Retângulo da imagem (já orientada) na página. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Calcula a página e a posição da imagem (centralizada, sem distorcer). */
export function layoutImage(
  displayW: number,
  displayH: number,
  opts: ImageLayoutOptions = {},
): PageLayout {
  const m = IMAGE_MARGINS[opts.margin ?? "pequena"];
  const size = opts.pageSize ?? "A4";
  if (size === "ajustar") {
    let w = displayW * PX_TO_PT;
    let h = displayH * PX_TO_PT;
    // imagens minúsculas (ícones) ficam com pelo menos 1 polegada no menor lado
    const minSide = 72;
    if (Math.min(w, h) < minSide) {
      const k = minSide / Math.min(w, h);
      w *= k;
      h *= k;
    }
    // e nenhuma página passa do limite do formato PDF
    if (Math.max(w, h) + 2 * m > MAX_PAGE_PT) {
      const k = (MAX_PAGE_PT - 2 * m) / Math.max(w, h);
      w *= k;
      h *= k;
    }
    return { pageWidth: w + 2 * m, pageHeight: h + 2 * m, x: m, y: m, width: w, height: h };
  }
  const [a, b] = IMAGE_PAGE_SIZES[size];
  const orient = opts.orientation ?? "auto";
  const landscape = orient === "paisagem" || (orient === "auto" && displayW > displayH);
  const pageWidth = landscape ? b : a;
  const pageHeight = landscape ? a : b;
  const cw = pageWidth - 2 * m;
  const ch = pageHeight - 2 * m;
  const k = Math.min(cw / displayW, ch / displayH);
  const width = displayW * k;
  const height = displayH * k;
  return {
    pageWidth,
    pageHeight,
    x: (pageWidth - width) / 2,
    y: (pageHeight - height) / 2,
    width,
    height,
  };
}

export interface ImagesToPdfOptions extends ImageLayoutOptions {
  title?: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

export interface ImagesToPdfResult {
  bytes: Uint8Array;
  pageCount: number;
}

async function embed(doc: PDFDocument, img: EmbeddableImage): Promise<PDFImage> {
  try {
    return img.format === "jpg"
      ? await doc.embedJpg(stripJpegExif(img.bytes))
      : await doc.embedPng(img.bytes);
  } catch {
    throw new UserError(
      `Não foi possível ler a imagem "${img.name}". O arquivo pode estar corrompido.`,
      "BAD_IMAGE",
    );
  }
}

function tick(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

/** Uma imagem por página, na ordem dada. */
export async function imagesToPdf(
  images: EmbeddableImage[],
  opts: ImagesToPdfOptions = {},
): Promise<ImagesToPdfResult> {
  if (images.length === 0) throw new UserError("Escolha pelo menos uma imagem.", "NO_IMAGES");
  const doc = await PDFDocument.create();
  if (opts.title) doc.setTitle(opts.title);
  for (let i = 0; i < images.length; i++) {
    throwIfAborted(opts.signal);
    const img = images[i];
    const shown = displaySize(img);
    const layout = layoutImage(shown.width, shown.height, opts);
    const embedded = await embed(doc, img);
    const page = doc.addPage([layout.pageWidth, layout.pageHeight]);
    drawImageOriented(page, embedded, {
      x: layout.x,
      y: layout.y,
      width: layout.width,
      height: layout.height,
      orientation: img.orientation,
    });
    opts.onProgress?.((i + 1) / images.length);
    if (i % 5 === 4) await tick();
  }
  throwIfAborted(opts.signal);
  return { bytes: await savePdf(doc), pageCount: doc.getPageCount() };
}
