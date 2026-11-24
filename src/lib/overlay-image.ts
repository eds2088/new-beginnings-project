/**
 * Imagens inseridas sobre o PDF (editor e assinatura) — somente navegador.
 * Mantém PNG/JPG originais quando possível (sem perda) e reduz fotos enormes
 * para não inchar o PDF nem estourar a memória do celular.
 */
import { detectKindFromBytes } from "./files";
import { canvasBytes, decodeImage, drawToCanvas, hasTransparency } from "./image";
import { releaseCanvas } from "./pdf/pdfjs";
import { UserError } from "./errors";

export interface PlaceableImage {
  bytes: Uint8Array;
  format: "png" | "jpg";
  /** object URL para mostrar na tela (revogar com URL.revokeObjectURL) */
  url: string;
  width: number;
  height: number;
}

export function imageUrl(bytes: Uint8Array, format: "png" | "jpg"): string {
  const blob = new Blob([bytes.slice().buffer as ArrayBuffer], {
    type: format === "png" ? "image/png" : "image/jpeg",
  });
  return URL.createObjectURL(blob);
}

/** Lê PNG, JPG ou WEBP e devolve bytes prontos para o pdf-lib (PNG ou JPG). */
export async function loadPlaceableImage(file: File, maxSide = 2000): Promise<PlaceableImage> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectKindFromBytes(bytes.subarray(0, 4096), file.name);
  if (!["png", "jpg", "webp", "gif", "bmp"].includes(kind))
    throw new UserError(
      `"${file.name}" não é uma imagem PNG ou JPG. Escolha uma foto ou imagem nesses formatos.`,
      "BAD_IMAGE",
    );
  const img = await decodeImage(file, file.name);
  try {
    const big = Math.max(img.width, img.height) > maxSide;
    if ((kind === "png" || kind === "jpg") && !big) {
      return {
        bytes,
        format: kind,
        url: imageUrl(bytes, kind),
        width: img.width,
        height: img.height,
      };
    }
    const canvas = drawToCanvas(img.bitmap, { maxSide, background: null });
    try {
      const transparent = hasTransparency(canvas);
      const format = transparent ? "png" : "jpg";
      const out = await canvasBytes(canvas, transparent ? "image/png" : "image/jpeg", 0.9);
      return {
        bytes: out,
        format,
        url: imageUrl(out, format),
        width: canvas.width,
        height: canvas.height,
      };
    } finally {
      releaseCanvas(canvas);
    }
  } finally {
    img.bitmap.close();
  }
}
