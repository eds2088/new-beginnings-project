/**
 * Preparação de imagens para o PDF (somente navegador).
 * - JPEG e PNG comuns vão direto (sem decodificar nem recomprimir).
 * - WEBP, GIF (1º quadro), BMP e JPEGs incomuns são decodificados pelo navegador
 *   (createImageBitmap aplica a orientação EXIF) e regravados em PNG ou JPEG.
 * - "Reduzir fotos": lado maior acima de REDUCE_MAX_SIDE é reduzido e salvo em JPEG.
 */
import type { InputFile } from "@/tools/types";
import { directEmbeddable, displaySize, type EmbeddableImage } from "@/engine/images-pdf";
import { canvasBytes, decodeImage, drawToCanvas, hasTransparency } from "./image";
import { readBytes } from "./files";
import { UserError } from "./errors";

export const REDUCE_MAX_SIDE = 2000;
export const REDUCE_QUALITY = 0.85;
/** Qualidade ao converter WEBP para JPEG (sem a opção de reduzir). */
export const CONVERT_QUALITY = 0.92;

export interface PreparedImage {
  image: EmbeddableImage;
  /** Foi reduzida pela opção "Reduzir tamanho". */
  reduced: boolean;
  /** Foi decodificada e regravada (formato não suportado direto no PDF). */
  converted: boolean;
}

function release(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

export async function prepareImage(
  file: InputFile,
  opts: { reduce: boolean },
): Promise<PreparedImage> {
  const bytes = await readBytes(file.file);
  const direct = directEmbeddable(bytes, file.name);
  if (direct) {
    const shown = displaySize(direct);
    if (!opts.reduce || Math.max(shown.width, shown.height) <= REDUCE_MAX_SIDE)
      return { image: direct, reduced: false, converted: false };
  }

  const decoded = await decodeImage(file.file, file.name);
  const big = Math.max(decoded.width, decoded.height) > REDUCE_MAX_SIDE;
  const shrink = opts.reduce && big;
  let canvas: HTMLCanvasElement;
  try {
    canvas = drawToCanvas(decoded.bitmap, {
      maxSide: shrink ? REDUCE_MAX_SIDE : undefined,
      background: null,
    });
  } finally {
    decoded.bitmap.close();
  }
  try {
    const transparent = file.kind !== "jpg" && hasTransparency(canvas);
    // fotos (JPG/WEBP, ou qualquer imagem reduzida sem transparência que não seja PNG/GIF) → JPEG
    const asJpeg =
      !transparent &&
      (file.kind === "jpg" || file.kind === "webp" || (shrink && file.kind === "bmp"));
    let out: Uint8Array;
    if (asJpeg) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        // fundo branco atrás de pixels semitransparentes (JPEG não tem transparência)
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = "source-over";
      }
      out = await canvasBytes(canvas, "image/jpeg", shrink ? REDUCE_QUALITY : CONVERT_QUALITY);
    } else {
      out = await canvasBytes(canvas, "image/png");
    }
    // se a "redução" não diminuiu o arquivo, fica o original
    if (direct && out.length >= bytes.length)
      return { image: direct, reduced: false, converted: false };
    return {
      image: {
        name: file.name,
        format: asJpeg ? "jpg" : "png",
        bytes: out,
        width: canvas.width,
        height: canvas.height,
        orientation: 1,
      },
      reduced: shrink,
      converted: !direct,
    };
  } catch (e) {
    if (e instanceof UserError) throw e;
    throw new UserError(
      `Não foi possível converter a imagem "${file.name}". Tente salvá-la como JPG ou PNG.`,
      "BAD_IMAGE",
    );
  } finally {
    release(canvas);
  }
}
