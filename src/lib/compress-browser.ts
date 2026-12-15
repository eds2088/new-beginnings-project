/**
 * Implementações de navegador para a compressão (src/engine/compress.ts):
 * - codec de imagem: createImageBitmap + canvas → JPEG;
 * - rasterizador de páginas (nível Extremo): pdf.js → canvas → JPEG.
 * Somente navegador (usa DOM). Canvases são liberados a cada imagem/página.
 */
import type { CodecInput, ImageCodec, PageRasterizer } from "@/engine/compress";
import { fitSize } from "@/engine/compress";
import { stripJpegExif } from "@/engine/exif";
import { throwIfAborted } from "./errors";
import { canvasBytes, makeCanvas } from "./image";
import { openPdfjs, releaseCanvas, renderPage } from "./pdf/pdfjs";
import { yieldToBrowser } from "./batch";

async function toBitmap(input: CodecInput): Promise<ImageBitmap | null> {
  if (input.kind === "jpeg") {
    // sem o bloco EXIF, o navegador não aplica a orientação de câmera (o PDF não usa EXIF)
    const bytes = stripJpegExif(input.bytes);
    const bmp = await createImageBitmap(new Blob([bytes.slice().buffer], { type: "image/jpeg" }));
    if (bmp.width !== input.width || bmp.height !== input.height) {
      bmp.close();
      return null;
    }
    return bmp;
  }
  const { width, height, components, pixels } = input;
  const rgba = new Uint8ClampedArray(width * height * 4);
  if (components === 3) {
    for (let i = 0, j = 0; i < width * height; i++, j += 3) {
      rgba[i * 4] = pixels[j];
      rgba[i * 4 + 1] = pixels[j + 1];
      rgba[i * 4 + 2] = pixels[j + 2];
      rgba[i * 4 + 3] = 255;
    }
  } else {
    for (let i = 0; i < width * height; i++) {
      const v = pixels[i];
      rgba[i * 4] = v;
      rgba[i * 4 + 1] = v;
      rgba[i * 4 + 2] = v;
      rgba[i * 4 + 3] = 255;
    }
  }
  return createImageBitmap(new ImageData(rgba, width, height));
}

/** Codec de navegador: decodifica, reduz para o maior lado e grava JPEG. */
export function createBrowserCodec(): ImageCodec {
  return {
    async encodeJpeg(input, settings) {
      const bmp = await toBitmap(input);
      if (!bmp) return null;
      const [w, h] = fitSize(input.width, input.height, settings.maxSide);
      const canvas = makeCanvas(w, h);
      try {
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return null;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(bmp, 0, 0, w, h);
        const bytes = await canvasBytes(canvas, "image/jpeg", settings.quality);
        return { bytes, width: canvas.width, height: canvas.height, components: 3 };
      } finally {
        bmp.close();
        releaseCanvas(canvas);
        await yieldToBrowser();
      }
    },
  };
}

/** Rasterizador de navegador (pdf.js): uma página por vez, canvas liberado em seguida. */
export function createBrowserRasterizer(): PageRasterizer {
  return {
    async *rasterize(bytes, settings, opts) {
      const doc = await openPdfjs(bytes);
      try {
        for (let i = 1; i <= doc.numPages; i++) {
          throwIfAborted(opts.signal);
          const page = await doc.getPage(i);
          const vp = page.getViewport({ scale: 1 });
          const canvas = await renderPage(doc, i, { dpi: settings.dpi, maxPixels: 16_000_000 });
          let jpeg: Uint8Array;
          try {
            jpeg = await canvasBytes(canvas, "image/jpeg", settings.quality);
          } finally {
            releaseCanvas(canvas);
          }
          yield { jpeg, widthPt: vp.width, heightPt: vp.height };
          opts.onProgress?.(i / doc.numPages);
          await yieldToBrowser();
        }
      } finally {
        await doc.loadingTask.destroy();
      }
    },
  };
}
