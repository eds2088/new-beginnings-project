/**
 * Geração da imagem da assinatura no navegador (canvas): desenho à mão, nome digitado em
 * fonte cursiva e foto/escaneamento com remoção do fundo branco.
 * O resultado é sempre um PNG transparente recortado rente à tinta.
 * As partes puras (fundo, recorte) ficam em src/engine/sign.ts.
 */
import "@fontsource/dancing-script/latin-400.css";
import "@fontsource/dancing-script/latin-ext-400.css";
import "@fontsource/great-vibes/latin-400.css";
import "@fontsource/great-vibes/latin-ext-400.css";
import "@fontsource/caveat/latin-400.css";
import "@fontsource/caveat/latin-ext-400.css";
import { alphaBounds, removeWhiteBackground } from "@/engine/sign";
import { smoothPath, type Pt } from "@/engine/overlay";
import { canvasBytes, decodeImage, drawToCanvas, makeCanvas } from "./image";
import { releaseCanvas } from "./pdf/pdfjs";
import { imageUrl } from "./overlay-image";
import { UserError } from "./errors";

export interface SignatureImage {
  /** PNG com fundo transparente */
  bytes: Uint8Array;
  /** object URL para exibir */
  url: string;
  width: number;
  height: number;
}

export const SIGNATURE_FONTS = [
  { id: "dancing", family: "Dancing Script", label: "Dancing Script" },
  { id: "vibes", family: "Great Vibes", label: "Great Vibes" },
  { id: "caveat", family: "Caveat", label: "Caveat" },
] as const;
export type SignatureFontId = (typeof SIGNATURE_FONTS)[number]["id"];

export const INK_COLORS = [
  { value: "#1e3a8a", label: "Azul" },
  { value: "#111111", label: "Preto" },
] as const;

export function fontFamily(id: SignatureFontId): string {
  return SIGNATURE_FONTS.find((f) => f.id === id)?.family ?? "Dancing Script";
}

/** Recorta o canvas na área com tinta (+ margem) e exporta PNG. null se estiver vazio. */
export async function trimToSignature(
  canvas: HTMLCanvasElement,
  pad = 6,
): Promise<SignatureImage | null> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const b = alphaBounds(data, canvas.width, canvas.height, 12);
  if (!b) return null;
  const x = Math.max(0, b.x - pad);
  const y = Math.max(0, b.y - pad);
  const w = Math.min(canvas.width - x, b.w + pad * 2);
  const h = Math.min(canvas.height - y, b.h + pad * 2);
  const out = makeCanvas(w, h);
  out.getContext("2d")!.drawImage(canvas, x, y, w, h, 0, 0, w, h);
  try {
    const bytes = await canvasBytes(out, "image/png");
    return { bytes, url: imageUrl(bytes, "png"), width: w, height: h };
  } finally {
    releaseCanvas(out);
  }
}

/** Desenha traços (coordenadas em px CSS do quadro) com a mesma suavização do editor. */
export function drawStrokes(
  ctx: CanvasRenderingContext2D,
  strokes: Pt[][],
  color: string,
  width: number,
  k = 1,
): void {
  ctx.save();
  ctx.scale(k, k);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const s of strokes) {
    if (s.length === 0) continue;
    if (s.length === 1) {
      ctx.beginPath();
      ctx.arc(s[0].x, s[0].y, width / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.stroke(new Path2D(smoothPath(s)));
  }
  ctx.restore();
}

/** Assinatura desenhada → PNG (renderizada em resolução maior para ficar nítida no PDF). */
export async function strokesToSignature(
  strokes: Pt[][],
  size: { width: number; height: number },
  color: string,
  width: number,
): Promise<SignatureImage | null> {
  if (!strokes.some((s) => s.length > 0)) return null;
  const k = 3;
  const canvas = makeCanvas(size.width * k, size.height * k);
  try {
    drawStrokes(canvas.getContext("2d")!, strokes, color, width, k);
    return await trimToSignature(canvas, 3 * k);
  } finally {
    releaseCanvas(canvas);
  }
}

/** Garante que a fonte cursiva carregou antes de desenhar no canvas. */
export async function ensureFont(family: string, text: string): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await document.fonts.load(`96px "${family}"`, text || "Assinatura");
  } catch {
    /* segue com a fonte disponível */
  }
}

/** Nome digitado em fonte cursiva → PNG. */
export async function typedSignature(
  text: string,
  font: SignatureFontId,
  color: string,
): Promise<SignatureImage | null> {
  const t = text.normalize("NFC").trim();
  if (!t) return null;
  const family = fontFamily(font);
  await ensureFont(family, t);
  const px = 160;
  const probe = makeCanvas(10, 10).getContext("2d")!;
  probe.font = `${px}px "${family}"`;
  const w = Math.ceil(probe.measureText(t).width + px * 0.8);
  const h = Math.ceil(px * 1.9);
  const canvas = makeCanvas(Math.min(w, 8000), h);
  try {
    const ctx = canvas.getContext("2d")!;
    ctx.font = `${px}px "${family}"`;
    ctx.fillStyle = color;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(t, px * 0.4, px * 1.3);
    return await trimToSignature(canvas, 8);
  } finally {
    releaseCanvas(canvas);
  }
}

export interface PhotoSource {
  bitmap: ImageBitmap;
  width: number;
  height: number;
}

export async function loadSignaturePhoto(file: File): Promise<PhotoSource> {
  if (!/^image\/(png|jpe?g|webp)$/i.test(file.type) && !/\.(png|jpe?g|webp)$/i.test(file.name))
    throw new UserError("Envie uma foto ou imagem em PNG, JPG ou WEBP.", "BAD_IMAGE");
  return decodeImage(file, file.name);
}

/**
 * Foto/escaneamento → PNG. Com `removeBackground`, pixels claros (papel) ficam
 * transparentes; `threshold` (0–255) controla a partir de qual claridade.
 */
export async function photoSignature(
  src: PhotoSource,
  opts: { removeBackground: boolean; threshold: number },
): Promise<SignatureImage | null> {
  const canvas = drawToCanvas(src.bitmap, { maxSide: 1600, background: null });
  try {
    if (opts.removeBackground) {
      const ctx = canvas.getContext("2d")!;
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      removeWhiteBackground(img.data, opts.threshold, 40);
      ctx.putImageData(img, 0, 0);
    }
    return await trimToSignature(canvas, 4);
  } finally {
    releaseCanvas(canvas);
  }
}
