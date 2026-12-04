import type { ImageObj, TextObj } from "./overlay";
import { formatDateBR } from "./overlay";

/**
 * Funções puras da assinatura (sem DOM): fundo transparente, recorte, rubrica em
 * todas as páginas e legendas (nome/data). O desenho no canvas fica em src/lib/signature.ts.
 */

/**
 * Torna transparente o fundo claro de uma foto/escaneamento de assinatura.
 * Pixels com luminância ≥ `threshold` somem; numa faixa de `soft` níveis abaixo dele a
 * transparência é gradual (borda suave). Altera `data` (RGBA) no lugar.
 * Retorna quantos pixels ficaram totalmente transparentes.
 */
export function removeWhiteBackground(
  data: Uint8ClampedArray | Uint8Array,
  threshold = 205,
  soft = 40,
): number {
  let cleared = 0;
  const t = Math.max(1, Math.min(255, threshold));
  const lo = Math.max(0, t - Math.max(1, soft));
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum >= t) {
      data[i + 3] = 0;
      cleared++;
    } else if (lum > lo) {
      const keep = (t - lum) / (t - lo);
      data[i + 3] = Math.round(data[i + 3] * keep);
    }
  }
  return cleared;
}

/** Retângulo mínimo com pixels visíveis (alfa > minAlpha). null se tudo transparente. */
export function alphaBounds(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  minAlpha = 8,
): { x: number; y: number; w: number; h: number } | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (data[row + x * 4 + 3] > minAlpha) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

const PARTICLES = new Set(["da", "de", "do", "das", "dos", "e", "di", "du", "del", "van", "von"]);

/** Iniciais para a rubrica: "Maria da Silva Souza" → "MSS". */
export function initialsFromName(name: string): string {
  const words = name
    .normalize("NFC")
    .trim()
    .split(/\s+/)
    .filter((w) => w && !PARTICLES.has(w.toLowerCase()));
  return words
    .map((w) => Array.from(w)[0] ?? "")
    .join("")
    .toUpperCase()
    .slice(0, 4);
}

export interface PageSize {
  width: number;
  height: number;
}

/** Posição relativa (frações da página) da rubrica, igual em todas as páginas. */
export interface RelativePlacement {
  /** canto superior esquerdo (0..1) */
  rx: number;
  ry: number;
  /** largura relativa à largura da página (0..1) */
  rw: number;
}

/** Posição padrão da rubrica: canto inferior direito, com margem. */
export function defaultRubricaPlacement(aspect: number, page: PageSize): RelativePlacement {
  const rw = 0.14;
  const wPt = rw * page.width;
  const hPt = wPt / Math.max(0.05, aspect);
  return {
    rx: 1 - 0.06 - rw,
    ry: Math.max(0, 1 - 0.04 - hPt / page.height),
    rw,
  };
}

export function clampRelative(
  p: RelativePlacement,
  aspect: number,
  page: PageSize,
): RelativePlacement {
  const rw = Math.min(0.9, Math.max(0.02, p.rw));
  const rh = (rw * page.width) / Math.max(0.05, aspect) / page.height;
  return {
    rw,
    rx: Math.min(1 - rw, Math.max(0, p.rx)),
    ry: Math.min(Math.max(0, 1 - rh), Math.max(0, p.ry)),
  };
}

/** Converte a posição relativa em um objeto de imagem para uma página. */
export function placeRelative(
  rel: RelativePlacement,
  aspect: number,
  page: PageSize,
  pageIndex: number,
  imageId: string,
  id: string,
): ImageObj {
  let w = rel.rw * page.width;
  let h = w / Math.max(0.05, aspect);
  // páginas de outro formato (ex.: paisagem): mantém a rubrica inteira dentro da página
  if (h > page.height) {
    h = page.height;
    w = h * Math.max(0.05, aspect);
  }
  const x = Math.max(0, Math.min(rel.rx * page.width, page.width - w));
  const y = Math.max(0, Math.min(rel.ry * page.height, page.height - h));
  return { id, type: "image", page: pageIndex, imageId, x, y, w, h };
}

/** Rubrica na mesma posição relativa em todas as páginas (menos as de `skip`). */
export function rubricaObjects(
  pages: PageSize[],
  rel: RelativePlacement,
  aspect: number,
  imageId: string,
  skip: Set<number> = new Set(),
): ImageObj[] {
  const out: ImageObj[] = [];
  pages.forEach((p, i) => {
    if (skip.has(i)) return;
    out.push(placeRelative(rel, aspect, p, i, imageId, `rubrica-${i}`));
  });
  return out;
}

export interface CaptionOptions {
  name?: string;
  showName?: boolean;
  showDate?: boolean;
  date?: Date;
  color?: string;
}

/** Linhas de legenda abaixo da assinatura (nome e/ou data). */
export function captionLines(opts: CaptionOptions): string[] {
  const lines: string[] = [];
  const name = opts.name?.trim();
  if (opts.showName && name) lines.push(name);
  if (opts.showDate) lines.push(formatDateBR(opts.date));
  return lines;
}

/** Tamanho da fonte da legenda, proporcional à largura da assinatura. */
export function captionSize(sigWidth: number): number {
  return Math.round(Math.min(12, Math.max(7, sigWidth * 0.07)) * 10) / 10;
}

/** Objeto de texto (centralizado) logo abaixo da assinatura. */
export function captionObject(sig: ImageObj, lines: string[], color = "#111827"): TextObj | null {
  if (lines.length === 0) return null;
  const size = captionSize(sig.w);
  return {
    id: `${sig.id}-legenda`,
    type: "text",
    page: sig.page,
    x: sig.x + sig.w / 2,
    y: sig.y + sig.h + size * 0.3,
    text: lines.join("\n"),
    size,
    color,
    align: "center",
  };
}
