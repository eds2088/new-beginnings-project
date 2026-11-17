/**
 * Utilitários de imagem no navegador (decodificar, redimensionar, recodificar).
 * Usam createImageBitmap + canvas; funcionam em JPG, PNG, WEBP, GIF (1º quadro) e BMP.
 */
import { Errors, UserError } from "./errors";

export interface DecodedImage {
  width: number;
  height: number;
  bitmap: ImageBitmap;
}

export async function decodeImage(blob: Blob, name?: string): Promise<DecodedImage> {
  try {
    const bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
    return { width: bitmap.width, height: bitmap.height, bitmap };
  } catch {
    if (blob.size === 0) throw Errors.empty(name);
    throw new UserError(
      `Não foi possível ler a imagem ${name ? `"${name}"` : ""}. O arquivo pode estar corrompido.`,
      "BAD_IMAGE",
    );
  }
}

export function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}

/** Desenha (com fundo branco opcional) e redimensiona para caber em maxSide pixels. */
export function drawToCanvas(
  src: CanvasImageSource & { width: number; height: number },
  opts: { maxSide?: number; background?: string | null } = {},
): HTMLCanvasElement {
  let w = src.width;
  let h = src.height;
  if (opts.maxSide && Math.max(w, h) > opts.maxSide) {
    const k = opts.maxSide / Math.max(w, h);
    w *= k;
    h *= k;
  }
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d")!;
  if (opts.background !== null) {
    ctx.fillStyle = opts.background ?? "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export function canvasBytes(
  canvas: HTMLCanvasElement,
  type: "image/jpeg" | "image/png" | "image/webp",
  quality = 0.85,
): Promise<Uint8Array> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      async (b) => {
        if (!b) return reject(new Error("Falha ao codificar imagem"));
        resolve(new Uint8Array(await b.arrayBuffer()));
      },
      type,
      quality,
    ),
  );
}

/** Verifica se a imagem tem pixels transparentes (para decidir PNG x JPG). */
export function hasTransparency(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const step = Math.max(1, Math.floor((canvas.width * canvas.height) / 40000));
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < data.length; i += 4 * step) if (data[i] < 250) return true;
  return false;
}
