import {
  concatTransformationMatrix,
  degrees,
  drawObject,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  setGraphicsState,
  type Color,
  type PDFDocument,
  type PDFFont,
  type PDFImage,
  type PDFName,
  type PDFPage,
  type PDFRef,
} from "pdf-lib";
import { loadPdf, savePdf } from "./pdf";
import { parsePageList } from "./ranges";
import { pickFont, replaceMissing, stripControlChars } from "./fontpick";
import {
  isJpeg,
  isPdfCompatibleJpeg,
  isPng,
  jpegInfo,
  multiply,
  orientationUnitMatrix,
  orientedSize,
  stripJpegExif,
  type Matrix,
} from "./exif";
import { UserError, throwIfAborted } from "@/lib/errors";

/**
 * Carimbos sobre páginas existentes: numeração de páginas e marca d'água.
 *
 * Todas as posições são calculadas no "espaço visual" — a página como o leitor de PDF
 * mostra, já aplicando /Rotate (90/180/270) e a área visível (CropBox ∩ MediaBox, que
 * pode não começar em 0,0). Depois são convertidas para as coordenadas internas do PDF.
 * Assim o carimbo fica sempre de pé e no lugar certo, mesmo em páginas giradas.
 */

// ───────────────────────── geometria ─────────────────────────

export interface PageGeometry {
  /** Área visível no espaço do usuário do PDF. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Rotação de exibição normalizada (sentido horário). */
  rotation: 0 | 90 | 180 | 270;
  /** Largura e altura como o leitor mostra. */
  vw: number;
  vh: number;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function normRect(r: Rect): Rect {
  const x0 = Math.min(r.x, r.x + r.width);
  const y0 = Math.min(r.y, r.y + r.height);
  return { x: x0, y: y0, width: Math.abs(r.width), height: Math.abs(r.height) };
}

function intersect(a: Rect, b: Rect): Rect | null {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.width, b.x + b.width);
  const y1 = Math.min(a.y + a.height, b.y + b.height);
  if (x1 - x0 < 1 || y1 - y0 < 1) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

export function normalizeRotation(angle: number): 0 | 90 | 180 | 270 {
  const r = (((Math.round((angle || 0) / 90) * 90) % 360) + 360) % 360;
  return r as 0 | 90 | 180 | 270;
}

/** Geometria visível da página (considera /Rotate, MediaBox e CropBox, inclusive herdados). */
export function pageGeometry(page: PDFPage): PageGeometry {
  let media: Rect;
  try {
    media = normRect(page.getMediaBox());
  } catch {
    media = { x: 0, y: 0, width: 612, height: 792 };
  }
  let box = media;
  try {
    if (page.node.CropBox()) box = intersect(normRect(page.getCropBox()), media) ?? media;
  } catch {
    box = media;
  }
  const rotation = normalizeRotation(page.getRotation().angle);
  const swap = rotation === 90 || rotation === 270;
  return {
    ...box,
    rotation,
    vw: swap ? box.height : box.width,
    vh: swap ? box.width : box.height,
  };
}

/** Converte um ponto visual (origem no canto inferior esquerdo da página exibida) para o PDF. */
export function visualToUser(g: PageGeometry, vx: number, vy: number): [number, number] {
  switch (g.rotation) {
    case 90:
      return [g.x + g.width - vy, g.y + vx];
    case 180:
      return [g.x + g.width - vx, g.y + g.height - vy];
    case 270:
      return [g.x + vy, g.y + g.height - vx];
    default:
      return [g.x + vx, g.y + vy];
  }
}

/** Caixa de um objeto no seu próprio referencial (origem = ponto de desenho). */
export interface LocalBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Placement {
  /** Origem de desenho no espaço do PDF. */
  x: number;
  y: number;
  /** Ângulo de desenho no espaço do PDF (graus, anti-horário). */
  rotate: number;
}

export type HAlign = "left" | "center" | "right";
export type VAlign = "top" | "middle" | "bottom";

function rot(theta: number, x: number, y: number): [number, number] {
  const r = (theta * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [x * c - y * s, x * s + y * c];
}

function rotatedExtents(box: LocalBox, theta: number) {
  const pts = [
    rot(theta, box.x0, box.y0),
    rot(theta, box.x1, box.y0),
    rot(theta, box.x0, box.y1),
    rot(theta, box.x1, box.y1),
  ];
  return {
    minX: Math.min(...pts.map((p) => p[0])),
    maxX: Math.max(...pts.map((p) => p[0])),
    minY: Math.min(...pts.map((p) => p[1])),
    maxY: Math.max(...pts.map((p) => p[1])),
  };
}

function toPlacement(g: PageGeometry, ox: number, oy: number, theta: number): Placement {
  const [x, y] = visualToUser(g, ox, oy);
  return { x, y, rotate: theta + g.rotation };
}

/**
 * Posiciona uma caixa girada `theta` graus (anti-horário, como o leitor vê) alinhada
 * às bordas da página exibida, respeitando a margem.
 */
export function placeAligned(
  g: PageGeometry,
  box: LocalBox,
  theta: number,
  h: HAlign,
  v: VAlign,
  margin: number,
): Placement {
  const e = rotatedExtents(box, theta);
  const ox =
    h === "left"
      ? margin - e.minX
      : h === "right"
        ? g.vw - margin - e.maxX
        : g.vw / 2 - (e.minX + e.maxX) / 2;
  const oy =
    v === "bottom"
      ? margin - e.minY
      : v === "top"
        ? g.vh - margin - e.maxY
        : g.vh / 2 - (e.minY + e.maxY) / 2;
  return toPlacement(g, ox, oy, theta);
}

/** Posiciona uma caixa girada com o centro no ponto visual (cx, cy). */
export function placeCentered(
  g: PageGeometry,
  box: LocalBox,
  theta: number,
  cx: number,
  cy: number,
): Placement {
  const [mx, my] = rot(theta, (box.x0 + box.x1) / 2, (box.y0 + box.y1) / 2);
  return toPlacement(g, cx - mx, cy - my, theta);
}

/**
 * Centros (visuais) de uma grade de repetição ("mosaico") alinhada à direção do carimbo,
 * com linhas alternadas deslocadas. Só inclui peças que aparecem ao menos em parte.
 */
export function tileCenters(
  vw: number,
  vh: number,
  w: number,
  h: number,
  theta: number,
  maxTiles = 400,
): [number, number][] {
  const stepA = w + Math.max(0.3 * w, 1.2 * h);
  const stepP = h + Math.max(1.5 * h, 0.2 * w);
  const ux = rot(theta, 1, 0);
  const vx = rot(theta, 0, 1);
  const e = rotatedExtents({ x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2 }, theta);
  const reach = Math.hypot(vw, vh) / 2 + Math.max(w, h);
  const n = Math.ceil(reach / stepA) + 1;
  const m = Math.ceil(reach / stepP) + 1;
  const out: [number, number][] = [];
  for (let j = -m; j <= m; j++) {
    for (let i = -n; i <= n; i++) {
      const a = (i + (Math.abs(j) % 2 === 1 ? 0.5 : 0)) * stepA;
      const p = j * stepP;
      const cx = vw / 2 + a * ux[0] + p * vx[0];
      const cy = vh / 2 + a * ux[1] + p * vx[1];
      if (cx + e.maxX < 0 || cx + e.minX > vw || cy + e.maxY < 0 || cy + e.minY > vh) continue;
      out.push([cx, cy]);
      if (out.length >= maxTiles) return out;
    }
  }
  return out;
}

// ───────────────────────── utilidades ─────────────────────────

/** "#1a2b3c" / "#abc" → cor do pdf-lib (preto se inválida). */
export function parseHexColor(hex: string | undefined, fallback: Color = rgb(0, 0, 0)): Color {
  const m = (hex ?? "").trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return fallback;
  let h = m[1];
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function clean(v: number): number {
  return Math.abs(v) < 1e-9 ? 0 : Math.round(v * 1e6) / 1e6;
}

/** Estado gráfico compartilhado com a opacidade (um só objeto para o documento inteiro). */
function opacityState(doc: PDFDocument, opacity: number): PDFRef | null {
  if (opacity >= 1) return null;
  const a = Math.max(0, Math.min(1, opacity));
  return doc.context.register(doc.context.obj({ Type: "ExtGState", ca: a, CA: a }));
}

/**
 * Desenha uma imagem já incorporada com rotação e orientação EXIF (sem recomprimir).
 * `width` × `height` é o tamanho exibido (após a orientação).
 */
export function drawImageOriented(
  page: PDFPage,
  image: PDFImage,
  opts: {
    x: number;
    y: number;
    width: number;
    height: number;
    rotate?: number;
    orientation?: number;
    graphicsState?: PDFName;
  },
): void {
  const key = page.node.newXObject("Image", image.ref);
  const r = ((opts.rotate ?? 0) * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  let m: Matrix = multiply(
    [c, s, -s, c, opts.x, opts.y],
    multiply([opts.width, 0, 0, opts.height, 0, 0], orientationUnitMatrix(opts.orientation ?? 1)),
  );
  m = m.map(clean) as Matrix;
  page.pushOperators(
    pushGraphicsState(),
    ...(opts.graphicsState ? [setGraphicsState(opts.graphicsState)] : []),
    concatTransformationMatrix(...m),
    drawObject(key),
    popGraphicsState(),
  );
}

function textBox(font: PDFFont, text: string, size: number): LocalBox {
  const ascent = font.heightAtSize(size, { descender: false });
  const full = font.heightAtSize(size);
  return { x0: 0, y0: -(full - ascent), x1: font.widthOfTextAtSize(text, size), y1: ascent };
}

function selectPages(total: number, range: string | undefined): number[] {
  const text = (range ?? "").trim();
  if (!text || /^(todas|tudo|all)$/i.test(text))
    return Array.from({ length: total }, (_, i) => i + 1);
  return parsePageList(text, total);
}

function tick(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

export interface StampResult {
  bytes: Uint8Array;
  pageCount: number;
  /** Páginas que receberam o carimbo. */
  stamped: number;
  warnings: string[];
}

interface BaseStampOptions {
  /** Intervalo de páginas (ex.: "1-3, 8-"); vazio = todas. */
  pages?: string;
  /** Nome do arquivo (para mensagens de erro). */
  name?: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

// ───────────────────────── numeração ─────────────────────────

export type NumberPosition =
  | "topo-esquerda"
  | "topo-centro"
  | "topo-direita"
  | "rodape-esquerda"
  | "rodape-centro"
  | "rodape-direita";

export type NumberFormat =
  | "n"
  | "n-de-total"
  | "pagina-n"
  | "pagina-n-de-total"
  | "n-barra-total"
  | "personalizado";

export const NUMBER_TEMPLATES: Record<Exclude<NumberFormat, "personalizado">, string> = {
  n: "{n}",
  "n-de-total": "{n} de {total}",
  "pagina-n": "Página {n}",
  "pagina-n-de-total": "Página {n} de {total}",
  "n-barra-total": "{n}/{total}",
};

/** Texto do número de página a partir do formato (ou modelo com {n} e {total}). */
export function formatPageLabel(
  format: NumberFormat,
  n: number,
  total: number,
  template?: string,
): string {
  const t = format === "personalizado" ? (template ?? "{n}") : NUMBER_TEMPLATES[format];
  return stripControlChars(t)
    .replace(/[\n\t\f]+/g, " ")
    .replace(/\{\s*n\s*\}/gi, String(n))
    .replace(/\{\s*total\s*\}/gi, String(total));
}

export interface PageNumberOptions extends BaseStampOptions {
  position?: NumberPosition;
  format?: NumberFormat;
  /** Modelo para o formato "personalizado", com {n} e {total}. */
  template?: string;
  /** Número mostrado na primeira página numerada. */
  startAt?: number;
  fontSize?: number;
  /** Distância da borda, em pontos (72 pt = 2,54 cm). */
  margin?: number;
  /** Cor em hexadecimal (#000000). */
  color?: string;
  /** Não numerar a primeira página (capa); a contagem começa na seguinte. */
  skipFirst?: boolean;
}

/** Quais páginas recebem número e qual texto cada uma recebe. */
export function planPageNumbers(
  total: number,
  opts: Pick<PageNumberOptions, "pages" | "skipFirst" | "startAt" | "format" | "template">,
): { page: number; label: string }[] {
  let pages = selectPages(total, opts.pages);
  if (opts.skipFirst) pages = pages.filter((p) => p !== 1);
  const start = Math.trunc(opts.startAt ?? 1);
  const last = start + pages.length - 1;
  return pages.map((page, i) => ({
    page,
    label: formatPageLabel(opts.format ?? "n", start + i, last, opts.template),
  }));
}

export async function addPageNumbers(
  bytes: Uint8Array,
  opts: PageNumberOptions = {},
): Promise<StampResult> {
  const doc = await loadPdf(bytes, { name: opts.name });
  const total = doc.getPageCount();
  const plan = planPageNumbers(total, opts);
  if (plan.length === 0)
    throw new UserError(
      `Nenhuma página para numerar${opts.name ? ` em "${opts.name}"` : ""}: confira o intervalo e a opção de pular a capa.`,
      "NO_PAGES",
    );
  if (opts.format === "personalizado" && !/\{\s*n\s*\}/i.test(opts.template ?? ""))
    throw new UserError("O modelo personalizado precisa ter {n} (o número da página).", "TEMPLATE");
  const size = Math.max(4, Math.min(96, opts.fontSize ?? 11));
  const margin = Math.max(0, opts.margin ?? 28);
  const color = parseHexColor(opts.color);
  const [vPos, hPos] = (opts.position ?? "rodape-centro").split("-") as [string, string];
  const v: VAlign = vPos === "topo" ? "top" : "bottom";
  const h: HAlign = hPos === "esquerda" ? "left" : hPos === "direita" ? "right" : "center";

  const picked = await pickFont(doc, plan.map((p) => p.label).join(""));
  const warnings: string[] = [];
  if (picked.missing.size)
    warnings.push(
      `Alguns caracteres do modelo (${Array.from(picked.missing).join(" ")}) não existem na fonte e foram trocados por “?”.`,
    );

  for (let i = 0; i < plan.length; i++) {
    throwIfAborted(opts.signal);
    const page = doc.getPage(plan[i].page - 1);
    const label = replaceMissing(plan[i].label, picked.missing);
    const g = pageGeometry(page);
    const place = placeAligned(g, textBox(picked.font, label, size), 0, h, v, margin);
    page.setFont(picked.font);
    page.drawText(label, {
      x: place.x,
      y: place.y,
      size,
      color,
      rotate: degrees(place.rotate),
    });
    if (i % 25 === 24) {
      opts.onProgress?.((i + 1) / plan.length);
      await tick();
    }
  }
  throwIfAborted(opts.signal);
  const out = await savePdf(doc);
  opts.onProgress?.(1);
  return { bytes: out, pageCount: total, stamped: plan.length, warnings };
}

// ───────────────────────── marca d'água ─────────────────────────

export type WatermarkPlacement =
  | "centro"
  | "mosaico"
  | "superior-esquerdo"
  | "superior-direito"
  | "inferior-esquerdo"
  | "inferior-direito";

export interface WatermarkOptions extends BaseStampOptions {
  /** Texto da marca d'água (usado quando não há imagem). */
  text?: string;
  /** Imagem PNG ou JPG (bytes). Tem prioridade sobre o texto. */
  image?: Uint8Array;
  fontSize?: number;
  bold?: boolean;
  color?: string;
  /** 0 a 1. */
  opacity?: number;
  /** Graus no sentido anti-horário, como o leitor vê (45 = diagonal subindo). */
  rotation?: number;
  placement?: WatermarkPlacement;
  /** Largura da imagem como fração da largura da página (0,05 a 1). */
  imageScale?: number;
  /** Distância das bordas nos cantos, em pontos. */
  margin?: number;
}

interface Stamp {
  box: LocalBox;
  draw: (page: PDFPage, p: Placement) => void;
}

async function embedWatermarkImage(
  doc: PDFDocument,
  bytes: Uint8Array,
): Promise<{ image: PDFImage; orientation: number; width: number; height: number }> {
  try {
    if (isJpeg(bytes)) {
      const info = jpegInfo(bytes);
      if (!info || !isPdfCompatibleJpeg(info)) throw new Error("jpeg");
      const image = await doc.embedJpg(stripJpegExif(bytes));
      const s = orientedSize(info.orientation, info.width, info.height);
      return { image, orientation: info.orientation, ...s };
    }
    if (isPng(bytes)) {
      const image = await doc.embedPng(bytes);
      return { image, orientation: 1, width: image.width, height: image.height };
    }
  } catch {
    throw new UserError(
      "Não foi possível ler a imagem da marca d'água. Tente outro arquivo PNG ou JPG.",
      "BAD_IMAGE",
    );
  }
  throw new UserError("A imagem da marca d'água precisa ser PNG ou JPG.", "BAD_IMAGE");
}

export async function addWatermark(
  bytes: Uint8Array,
  opts: WatermarkOptions = {},
): Promise<StampResult> {
  const doc = await loadPdf(bytes, { name: opts.name });
  const total = doc.getPageCount();
  const pages = selectPages(total, opts.pages);
  const theta = Number.isFinite(opts.rotation) ? opts.rotation! : 45;
  const placement = opts.placement ?? "centro";
  const margin = Math.max(0, opts.margin ?? 28);
  const gsRef = opacityState(doc, opts.opacity ?? 0.3);
  const warnings: string[] = [];

  // Fábrica do carimbo para cada página (o tamanho da imagem depende da página).
  let stampFor: (g: { vw: number; vh: number }) => Stamp;
  const isImage = !!opts.image && opts.image.length > 0;
  if (opts.image && isImage) {
    const img = await embedWatermarkImage(doc, opts.image);
    const scale = Math.max(0.02, Math.min(1, opts.imageScale ?? 0.4));
    stampFor = (g) => {
      let w = g.vw * scale;
      let h = (w * img.height) / img.width;
      const maxH = Math.max(10, g.vh - 2 * margin);
      if (h > maxH) {
        w *= maxH / h;
        h = maxH;
      }
      return {
        box: { x0: 0, y0: 0, x1: w, y1: h },
        draw: (page, p) =>
          drawImageOriented(page, img.image, {
            x: p.x,
            y: p.y,
            width: w,
            height: h,
            rotate: p.rotate,
            orientation: img.orientation,
          }),
      };
    };
  } else {
    const text = stripControlChars(opts.text ?? "")
      .replace(/[\n\t\f]+/g, " ")
      .trim();
    if (!text) throw new UserError("Digite o texto da marca d'água.", "NO_TEXT");
    const picked = await pickFont(doc, text, { style: opts.bold === false ? "regular" : "bold" });
    if (picked.missing.size)
      warnings.push(
        `Alguns caracteres (${Array.from(picked.missing).join(" ")}) não existem na fonte e foram trocados por “?”.`,
      );
    const finalText = replaceMissing(text, picked.missing);
    const fontSize = Math.max(4, Math.min(400, opts.fontSize ?? 60));
    const color = parseHexColor(opts.color, rgb(0.5, 0.5, 0.5));
    const box = textBox(picked.font, finalText, fontSize);
    stampFor = () => ({
      box,
      draw: (page, p) => {
        page.setFont(picked.font);
        page.drawText(finalText, {
          x: p.x,
          y: p.y,
          size: fontSize,
          color,
          rotate: degrees(p.rotate),
        });
      },
    });
  }

  let clipped = false;
  for (let i = 0; i < pages.length; i++) {
    throwIfAborted(opts.signal);
    const page = doc.getPage(pages[i] - 1);
    const g = pageGeometry(page);
    const stamp = stampFor(g);
    const gs = gsRef ? page.node.newExtGState("GS", gsRef) : undefined;
    // opacidade aplicada uma vez por página, em volta de todos os carimbos
    page.pushOperators(pushGraphicsState(), ...(gs ? [setGraphicsState(gs)] : []));
    if (placement === "mosaico") {
      const bw = stamp.box.x1 - stamp.box.x0;
      const bh = stamp.box.y1 - stamp.box.y0;
      for (const [cx, cy] of tileCenters(g.vw, g.vh, bw, bh, theta))
        stamp.draw(page, placeCentered(g, stamp.box, theta, cx, cy));
    } else {
      const [h, v]: [HAlign, VAlign] =
        placement === "centro"
          ? ["center", "middle"]
          : [
              placement.endsWith("esquerdo") ? "left" : "right",
              placement.startsWith("superior") ? "top" : "bottom",
            ];
      const e = rotatedExtents(stamp.box, theta);
      if (e.maxX - e.minX > g.vw + 1 || e.maxY - e.minY > g.vh + 1) clipped = true;
      stamp.draw(page, placeAligned(g, stamp.box, theta, h, v, margin));
    }
    page.pushOperators(popGraphicsState());
    if (i % 25 === 24) {
      opts.onProgress?.((i + 1) / pages.length);
      await tick();
    }
  }
  if (clipped)
    warnings.push(
      !isImage
        ? "O texto ficou maior que a página em algumas páginas e foi cortado nas bordas. Diminua o tamanho da fonte se quiser vê-lo inteiro."
        : "A imagem ficou maior que a página em algumas páginas e foi cortada nas bordas.",
    );
  throwIfAborted(opts.signal);
  const out = await savePdf(doc);
  opts.onProgress?.(1);
  return { bytes: out, pageCount: total, stamped: pages.length, warnings };
}
