import {
  BlendMode,
  LineCapStyle,
  LineJoinStyle,
  StandardFonts,
  concatTransformationMatrix,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setLineJoin,
  type Color,
  type PDFDocument,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import { loadPdf, savePdf } from "./pdf";
import { embedUnicodeFont, isWinAnsi } from "./fonts";
import { UserError, throwIfAborted } from "@/lib/errors";

/**
 * Objetos desenhados POR CIMA de páginas de PDF (editor e assinatura).
 *
 * Coordenadas "visuais": pontos PDF (1/72 pol.), origem no canto SUPERIOR esquerdo da
 * página COMO ELA APARECE na tela — já considerando /Rotate e a área visível
 * (CropBox ∩ MediaBox), exatamente como o viewport do pdf.js com escala 1.
 * Ao salvar, uma matriz (cm) converte essas coordenadas para o espaço do usuário
 * da página, então o desenho fica no lugar certo mesmo em páginas giradas ou recortadas.
 *
 * Nada aqui depende de DOM (testável no Node).
 */

export interface Pt {
  x: number;
  y: number;
}

interface BaseObj {
  id: string;
  /** índice da página (0-based) */
  page: number;
}

export interface TextObj extends BaseObj {
  type: "text";
  /** canto superior esquerdo da caixa (ou centro horizontal, com align "center") */
  x: number;
  y: number;
  text: string;
  /** tamanho da fonte em pontos */
  size: number;
  color: string;
  bold?: boolean;
  align?: "left" | "center";
}

export interface StrokeObj extends BaseObj {
  type: "stroke";
  points: Pt[];
  color: string;
  width: number;
  /** 0..1 (marca-texto usa ~0,4) */
  opacity?: number;
  /** marca-texto: mistura "multiplicar" para o texto de baixo continuar legível */
  highlight?: boolean;
}

export interface ShapeObj extends BaseObj {
  type: "rect" | "ellipse";
  x: number;
  y: number;
  w: number;
  h: number;
  stroke: string | null;
  strokeWidth: number;
  fill: string | null;
  /** opacidade do preenchimento */
  fillOpacity?: number;
  highlight?: boolean;
  /** corretivo (retângulo branco que cobre o conteúdo) */
  whiteout?: boolean;
}

export interface LineObj extends BaseObj {
  type: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  arrow?: boolean;
}

export interface ImageObj extends BaseObj {
  type: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  imageId: string;
}

export interface MarkObj extends BaseObj {
  type: "mark";
  kind: "check" | "cross";
  x: number;
  y: number;
  size: number;
  color: string;
}

export type OverlayObject = TextObj | StrokeObj | ShapeObj | LineObj | ImageObj | MarkObj;

export interface OverlayImage {
  bytes: Uint8Array;
  format: "png" | "jpg";
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

// ───────────────────────── texto ─────────────────────────

/** Altura de linha (× tamanho da fonte) e posição da linha de base da 1ª linha. */
export const TEXT_LINE_HEIGHT = 1.2;
export const TEXT_ASCENT = 0.92;

export function textLines(text: string): string[] {
  return text.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
}

/** Largura aproximada (Helvetica) — usada só quando não há medição real. */
export function estimateTextWidth(text: string, size: number, bold = false): number {
  let w = 0;
  for (const ch of text) {
    if (ch === " ") w += 0.278;
    else if (/[iljI.,;:'!|]/.test(ch)) w += 0.26;
    else if (/[mwMW]/.test(ch)) w += 0.85;
    else if (/[A-Z]/.test(ch)) w += 0.68;
    else w += 0.54;
  }
  return w * size * (bold ? 1.06 : 1);
}

export type MeasureText = (line: string, size: number, bold: boolean) => number;

// ───────────────────────── geometria ─────────────────────────

export interface PageGeom {
  /** área visível no espaço do usuário */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  rotation: 0 | 90 | 180 | 270;
  /** tamanho visual (após girar) */
  width: number;
  height: number;
}

export function normalizeRotation(angle: number): 0 | 90 | 180 | 270 {
  if (!Number.isFinite(angle) || angle % 90 !== 0) return 0;
  return (((angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;
}

type Rect4 = [number, number, number, number];

function norm(r: Rect4): Rect4 {
  return [Math.min(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[0], r[2]), Math.max(r[1], r[3])];
}

/** Área visível = CropBox ∩ MediaBox (como o pdf.js), com fallback para a MediaBox. */
export function pageGeom(page: PDFPage): PageGeom {
  const mb = page.getMediaBox();
  const media = norm([mb.x, mb.y, mb.x + mb.width, mb.y + mb.height]);
  let box = media;
  if (page.node.CropBox()) {
    const cb = page.getCropBox();
    const crop = norm([cb.x, cb.y, cb.x + cb.width, cb.y + cb.height]);
    const inter: Rect4 = [
      Math.max(crop[0], media[0]),
      Math.max(crop[1], media[1]),
      Math.min(crop[2], media[2]),
      Math.min(crop[3], media[3]),
    ];
    if (inter[2] - inter[0] > 0 && inter[3] - inter[1] > 0) box = inter;
  }
  const rotation = normalizeRotation(page.getRotation().angle);
  const w = box[2] - box[0];
  const h = box[3] - box[1];
  const swap = rotation === 90 || rotation === 270;
  return {
    x0: box[0],
    y0: box[1],
    x1: box[2],
    y1: box[3],
    rotation,
    width: swap ? h : w,
    height: swap ? w : h,
  };
}

/**
 * Matriz [a b c d e f] que leva coordenadas visuais com Y PARA CIMA
 * (X = vx, Y = altura − vy) ao espaço do usuário da página.
 */
export function visualMatrix(g: PageGeom): [number, number, number, number, number, number] {
  switch (g.rotation) {
    case 90:
      return [0, 1, -1, 0, g.x1, g.y0];
    case 180:
      return [-1, 0, 0, -1, g.x1, g.y1];
    case 270:
      return [0, -1, 1, 0, g.x0, g.y1];
    default:
      return [1, 0, 0, 1, g.x0, g.y0];
  }
}

/** Converte um ponto visual (origem no topo) para o espaço do usuário. */
export function visualToUser(g: PageGeom, vx: number, vy: number): [number, number] {
  const [a, b, c, d, e, f] = visualMatrix(g);
  const X = vx;
  const Y = g.height - vy;
  return [a * X + c * Y + e, b * X + d * Y + f];
}

// ───────────────────────── traços ─────────────────────────

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Remove pontos muito próximos (ruído do toque) mantendo o primeiro e o último. */
export function simplifyPoints(points: Pt[], minDist = 0.6): Pt[] {
  if (points.length <= 2) return points.slice();
  const out: Pt[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const last = out[out.length - 1];
    if (Math.hypot(points[i].x - last.x, points[i].y - last.y) >= minDist) out.push(points[i]);
  }
  out.push(points[points.length - 1]);
  return out;
}

/**
 * Caminho SVG suavizado (curvas quadráticas pelos pontos médios), em coordenadas
 * visuais (Y para baixo). O mesmo caminho é usado na tela e no PDF salvo.
 */
export function smoothPath(points: Pt[]): string {
  if (points.length === 0) return "";
  const p = points;
  if (p.length === 1) return `M${r2(p[0].x)} ${r2(p[0].y)} L${r2(p[0].x + 0.01)} ${r2(p[0].y)}`;
  if (p.length === 2) return `M${r2(p[0].x)} ${r2(p[0].y)} L${r2(p[1].x)} ${r2(p[1].y)}`;
  let d = `M${r2(p[0].x)} ${r2(p[0].y)}`;
  for (let i = 1; i < p.length - 1; i++) {
    const mx = (p[i].x + p[i + 1].x) / 2;
    const my = (p[i].y + p[i + 1].y) / 2;
    d += ` Q${r2(p[i].x)} ${r2(p[i].y)} ${r2(mx)} ${r2(my)}`;
  }
  const last = p[p.length - 1];
  d += ` L${r2(last.x)} ${r2(last.y)}`;
  return d;
}

/** Caminho do ✓ ou ✗ dentro de um quadrado (x, y, lado), Y para baixo. */
export function markPath(kind: "check" | "cross", x: number, y: number, s: number): string {
  const P = (fx: number, fy: number) => `${r2(x + fx * s)} ${r2(y + fy * s)}`;
  return kind === "check"
    ? `M${P(0.12, 0.55)} L${P(0.4, 0.82)} L${P(0.9, 0.16)}`
    : `M${P(0.18, 0.18)} L${P(0.82, 0.82)} M${P(0.82, 0.18)} L${P(0.18, 0.82)}`;
}

export function markStrokeWidth(size: number): number {
  return Math.max(1.2, size * 0.13);
}

/** Geometria da seta: linha encurtada até a base e triângulo da ponta. */
export function arrowGeometry(o: LineObj): { shaft: [Pt, Pt]; head: Pt[] } | null {
  const dx = o.x2 - o.x1;
  const dy = o.y2 - o.y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return null;
  const ux = dx / len;
  const uy = dy / len;
  const L = Math.min(len * 0.6, Math.max(8, o.width * 4));
  const half = L * 0.5;
  const bx = o.x2 - ux * L;
  const by = o.y2 - uy * L;
  return {
    shaft: [
      { x: o.x1, y: o.y1 },
      { x: bx + ux * 0.5, y: by + uy * 0.5 },
    ],
    head: [
      { x: o.x2, y: o.y2 },
      { x: bx - uy * half, y: by + ux * half },
      { x: bx + uy * half, y: by - ux * half },
    ],
  };
}

// ───────────────────────── caixas (seleção, mover, redimensionar) ─────────────────────────

export function objectBounds(o: OverlayObject, measure?: MeasureText): Box {
  switch (o.type) {
    case "text": {
      const lines = textLines(o.text || " ");
      const m = measure ?? ((l, s, b) => estimateTextWidth(l, s, b));
      const w = Math.max(o.size * 0.6, ...lines.map((l) => m(l, o.size, !!o.bold)));
      const h = o.size * TEXT_LINE_HEIGHT * lines.length;
      const x = o.align === "center" ? o.x - w / 2 : o.x;
      return { x, y: o.y, w, h };
    }
    case "stroke": {
      const xs = o.points.map((p) => p.x);
      const ys = o.points.map((p) => p.y);
      const pad = o.width / 2;
      const minX = Math.min(...xs) - pad;
      const minY = Math.min(...ys) - pad;
      return { x: minX, y: minY, w: Math.max(...xs) + pad - minX, h: Math.max(...ys) + pad - minY };
    }
    case "line": {
      const pad = o.width / 2;
      const minX = Math.min(o.x1, o.x2) - pad;
      const minY = Math.min(o.y1, o.y2) - pad;
      return {
        x: minX,
        y: minY,
        w: Math.max(o.x1, o.x2) + pad - minX,
        h: Math.max(o.y1, o.y2) + pad - minY,
      };
    }
    case "mark":
      return { x: o.x, y: o.y, w: o.size, h: o.size };
    default:
      return { x: o.x, y: o.y, w: o.w, h: o.h };
  }
}

export function translateObject<T extends OverlayObject>(o: T, dx: number, dy: number): T {
  switch (o.type) {
    case "stroke":
      return { ...o, points: o.points.map((p) => ({ x: p.x + dx, y: p.y + dy })) };
    case "line":
      return { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy };
    default:
      return { ...o, x: (o as { x: number }).x + dx, y: (o as { y: number }).y + dy };
  }
}

/** Mapeia o objeto da caixa `from` para a caixa `to` (redimensionar). */
export function resizeObject<T extends OverlayObject>(o: T, from: Box, to: Box): T {
  const sx = from.w > 0.5 ? to.w / from.w : 1;
  const sy = from.h > 0.5 ? to.h / from.h : 1;
  const mx = (x: number) => to.x + (x - from.x) * sx;
  const my = (y: number) => to.y + (y - from.y) * sy;
  switch (o.type) {
    case "text": {
      const size = Math.max(4, Math.min(300, o.size * sy));
      return { ...o, size, x: o.align === "center" ? to.x + to.w / 2 : to.x, y: to.y };
    }
    case "stroke":
      return { ...o, points: o.points.map((p) => ({ x: mx(p.x), y: my(p.y) })) };
    case "line":
      return { ...o, x1: mx(o.x1), y1: my(o.y1), x2: mx(o.x2), y2: my(o.y2) };
    case "mark":
      return { ...o, x: to.x, y: to.y, size: Math.max(4, Math.min(to.w, to.h)) };
    default:
      return { ...o, x: to.x, y: to.y, w: Math.max(2, to.w), h: Math.max(2, to.h) };
  }
}

// ───────────────────────── cores ─────────────────────────

export function hexToRgb(hex: string | null | undefined): Color | null {
  if (!hex) return null;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return rgb(0, 0, 0);
  let h = m[1];
  if (h.length === 3)
    h = h
      .split("")
      .map((c) => c + c)
      .join("");
  const n = parseInt(h, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

const clamp01 = (n: number | undefined, d: number) =>
  n === undefined || !Number.isFinite(n) ? d : Math.min(1, Math.max(0, n));

/** Data de hoje no formato brasileiro dd/mm/aaaa. */
export function formatDateBR(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

// ───────────────────────── aplicar no PDF ─────────────────────────

export interface ApplyOptions {
  name?: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

export interface ApplyResult {
  bytes: Uint8Array;
  pagesChanged: number;
  objectsDrawn: number;
}

/** Verifica se o objeto tem conteúdo desenhável. */
export function isDrawable(o: OverlayObject): boolean {
  const finite = (...n: number[]) => n.every(Number.isFinite);
  switch (o.type) {
    case "text":
      return o.text.trim().length > 0 && finite(o.x, o.y, o.size) && o.size > 0;
    case "stroke":
      return o.points.length > 0 && o.points.every((p) => finite(p.x, p.y)) && o.width > 0;
    case "line":
      return finite(o.x1, o.y1, o.x2, o.y2) && o.width > 0;
    case "mark":
      return finite(o.x, o.y, o.size) && o.size > 0;
    case "image":
      return finite(o.x, o.y, o.w, o.h) && o.w > 0 && o.h > 0;
    default:
      return finite(o.x, o.y, o.w, o.h) && o.w > 0 && o.h > 0 && !!(o.stroke || o.fill);
  }
}

class FontSet {
  private cache = new Map<string, Promise<PDFFont>>();
  constructor(private doc: PDFDocument) {}
  get(text: string, bold: boolean): Promise<PDFFont> {
    const unicode = !isWinAnsi(text);
    const key = `${unicode ? "u" : "w"}${bold ? "b" : "r"}`;
    let p = this.cache.get(key);
    if (!p) {
      p = unicode
        ? embedUnicodeFont(this.doc, bold ? "bold" : "regular")
        : this.doc.embedFont(bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
      this.cache.set(key, p);
    }
    return p;
  }
}

async function embedImage(doc: PDFDocument, img: OverlayImage): Promise<PDFImage> {
  try {
    return img.format === "png" ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes);
  } catch {
    throw new UserError(
      "Uma das imagens inseridas não pôde ser lida. Use um arquivo PNG ou JPG válido.",
      "BAD_IMAGE",
    );
  }
}

async function drawObject(
  page: PDFPage,
  g: PageGeom,
  o: OverlayObject,
  fonts: FontSet,
  getImage: (id: string) => Promise<PDFImage>,
): Promise<void> {
  const H = g.height;
  switch (o.type) {
    case "text": {
      const color = hexToRgb(o.color) ?? rgb(0, 0, 0);
      const lines = textLines(o.text);
      const font = await fonts.get(lines.join(""), !!o.bold);
      lines.forEach((line, i) => {
        if (!line.trim()) return;
        const baseline = o.y + o.size * (TEXT_ASCENT + i * TEXT_LINE_HEIGHT);
        const width = o.align === "center" ? font.widthOfTextAtSize(line, o.size) : 0;
        page.drawText(line, {
          x: o.align === "center" ? o.x - width / 2 : o.x,
          y: H - baseline,
          size: o.size,
          font,
          color,
        });
      });
      return;
    }
    case "stroke":
      page.drawSvgPath(smoothPath(simplifyPoints(o.points)), {
        x: 0,
        y: H,
        borderColor: hexToRgb(o.color) ?? rgb(0, 0, 0),
        borderWidth: o.width,
        borderLineCap: LineCapStyle.Round,
        borderOpacity: clamp01(o.opacity, 1),
        blendMode: o.highlight ? BlendMode.Multiply : undefined,
      });
      return;
    case "rect":
    case "ellipse": {
      const fill = hexToRgb(o.fill);
      const stroke = o.strokeWidth > 0 ? hexToRgb(o.stroke) : null;
      if (!fill && !stroke) return;
      const opts = {
        ...(fill ? { color: fill, opacity: clamp01(o.fillOpacity, 1) } : {}),
        ...(stroke ? { borderColor: stroke, borderWidth: o.strokeWidth } : {}),
        blendMode: o.highlight ? BlendMode.Multiply : undefined,
      };
      if (o.type === "rect")
        page.drawRectangle({ x: o.x, y: H - o.y - o.h, width: o.w, height: o.h, ...opts });
      else
        page.drawEllipse({
          x: o.x + o.w / 2,
          y: H - o.y - o.h / 2,
          xScale: o.w / 2,
          yScale: o.h / 2,
          ...opts,
        });
      return;
    }
    case "line": {
      const color = hexToRgb(o.color) ?? rgb(0, 0, 0);
      const arrow = o.arrow ? arrowGeometry(o) : null;
      const [a, b] = arrow
        ? arrow.shaft
        : [
            { x: o.x1, y: o.y1 },
            { x: o.x2, y: o.y2 },
          ];
      page.drawLine({
        start: { x: a.x, y: H - a.y },
        end: { x: b.x, y: H - b.y },
        thickness: o.width,
        color,
        lineCap: LineCapStyle.Round,
      });
      if (arrow) {
        const [t, l, r] = arrow.head;
        page.drawSvgPath(`M${r2(t.x)} ${r2(t.y)} L${r2(l.x)} ${r2(l.y)} L${r2(r.x)} ${r2(r.y)} Z`, {
          x: 0,
          y: H,
          color,
        });
      }
      return;
    }
    case "mark":
      page.drawSvgPath(markPath(o.kind, o.x, o.y, o.size), {
        x: 0,
        y: H,
        borderColor: hexToRgb(o.color) ?? rgb(0, 0, 0),
        borderWidth: markStrokeWidth(o.size),
        borderLineCap: LineCapStyle.Round,
      });
      return;
    case "image": {
      const img = await getImage(o.imageId);
      page.drawImage(img, { x: o.x, y: H - o.y - o.h, width: o.w, height: o.h });
      return;
    }
  }
}

/** Desenha os objetos sobre as páginas e devolve o novo PDF. */
export async function applyOverlay(
  bytes: Uint8Array,
  objects: OverlayObject[],
  images: Record<string, OverlayImage> = {},
  opts: ApplyOptions = {},
): Promise<ApplyResult> {
  const doc = await loadPdf(bytes, { name: opts.name });
  const pages = doc.getPages();
  const byPage = new Map<number, OverlayObject[]>();
  let total = 0;
  for (const o of objects) {
    if (!Number.isInteger(o.page) || o.page < 0 || o.page >= pages.length) continue;
    if (!isDrawable(o)) continue;
    if (o.type === "image" && !images[o.imageId]) continue;
    const list = byPage.get(o.page) ?? [];
    list.push(o);
    byPage.set(o.page, list);
    total++;
  }
  if (total === 0)
    throw new UserError(
      "Nada foi adicionado ao PDF ainda. Inclua pelo menos um item.",
      "EMPTY_EDIT",
    );

  const fonts = new FontSet(doc);
  const embedded = new Map<string, Promise<PDFImage>>();
  const getImage = (id: string) => {
    let p = embedded.get(id);
    if (!p) {
      p = embedImage(doc, images[id]);
      embedded.set(id, p);
    }
    return p;
  };

  const entries = [...byPage.entries()].sort((a, b) => a[0] - b[0]);
  let done = 0;
  for (const [index, list] of entries) {
    throwIfAborted(opts.signal);
    const page = pages[index];
    const g = pageGeom(page);
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(...visualMatrix(g)),
      setLineJoin(LineJoinStyle.Round),
    );
    for (const o of list) await drawObject(page, g, o, fonts, getImage);
    page.pushOperators(popGraphicsState());
    done++;
    opts.onProgress?.(done / entries.length);
  }
  throwIfAborted(opts.signal);
  return { bytes: await savePdf(doc), pagesChanged: entries.length, objectsDrawn: total };
}
