import {
  PDFDocument,
  PDFNumber,
  PDFOperator,
  PDFOperatorNames,
  StandardFonts,
  TextRenderingMode,
  beginText,
  endText,
  popGraphicsState,
  pushGraphicsState,
  setFontAndSize,
  setTextMatrix,
  setTextRenderingMode,
  showText,
  type PDFFont,
  type PDFPage,
} from "pdf-lib";
import { loadPdf, savePdf } from "./pdf";
import { embedUnicodeFont, isWinAnsi } from "./fonts";
import { throwIfAborted, UserError } from "@/lib/errors";

/**
 * Camada de texto invisível para PDFs pesquisáveis (OCR).
 *
 * Isomórfico (sem DOM): recebe as palavras reconhecidas com caixas em PIXELS da imagem
 * que foi enviada ao OCR e escreve cada palavra em modo de renderização 3 (invisível)
 * exatamente sobre a área correspondente da página. A imagem original não é tocada,
 * então a qualidade do documento escaneado é preservada.
 */

export interface OcrBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrWordBox {
  text: string;
  /** caixa da palavra em pixels (origem no canto superior esquerdo da imagem) */
  bbox: OcrBox;
  /** linha da palavra (palavras da mesma linha recebem espaço entre si) */
  line?: number;
  /** y da linha de base em pixels, quando conhecido (melhora o alinhamento da seleção) */
  baseline?: number;
}

export interface OcrPageWords {
  /** dimensões em pixels da imagem reconhecida (a página renderizada inteira) */
  imageWidth: number;
  imageHeight: number;
  words: OcrWordBox[];
}

export interface TextLayerStats {
  words: number;
  /** "helvetica" (WinAnsi) ou "unicode" (Roboto incorporada) */
  font: "helvetica" | "unicode";
}

/** Normaliza o texto e troca caracteres fora do WinAnsi por equivalentes sem acento (ou remove). */
export function sanitizeForWinAnsi(text: string): string {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    if (isWinAnsi(ch)) {
      out += ch;
      continue;
    }
    // tenta decompor (ex.: "ő" → "o") antes de descartar
    const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (base && isWinAnsi(base)) out += base;
    else if (/\s/.test(ch)) out += " ";
    // caracteres sem equivalente são descartados
  }
  // eslint-disable-next-line no-control-regex -- remove controles que não fazem sentido em texto
  return out.replace(/[\u0000-\u001f\u007f]/g, "");
}

/** Rotação da página normalizada para 0, 90, 180 ou 270. */
function normRotation(angle: number): 0 | 90 | 180 | 270 {
  const r = (((Math.round(angle / 90) * 90) % 360) + 360) % 360;
  return r as 0 | 90 | 180 | 270;
}

/**
 * Converte um ponto da imagem exibida (pixels, origem superior esquerda, já com a rotação
 * da página aplicada — como o pdf.js renderiza) para o espaço de usuário do PDF.
 */
export function displayToUser(
  page: PDFPage,
  imageWidth: number,
  imageHeight: number,
): (px: number, py: number) => [number, number] {
  const crop = page.getCropBox();
  const rot = normRotation(page.getRotation().angle);
  const { x: cx, y: cy, width: cw, height: ch } = crop;
  const viewW = rot === 90 || rot === 270 ? ch : cw;
  const viewH = rot === 90 || rot === 270 ? cw : ch;
  const sx = viewW / imageWidth;
  const sy = viewH / imageHeight;
  return (px, py) => {
    const dx = px * sx;
    const dy = py * sy;
    switch (rot) {
      case 90:
        return [cx + dy, cy + dx];
      case 180:
        return [cx + cw - dx, cy + dy];
      case 270:
        return [cx + cw - dy, cy + ch - dx];
      default:
        return [cx + dx, cy + ch - dy];
    }
  };
}

const ROT_VECTORS: Record<0 | 90 | 180 | 270, [number, number]> = {
  0: [1, 0],
  90: [0, 1],
  180: [-1, 0],
  270: [0, -1],
};

/** Escolhe a fonte: Helvetica (leve) quando todo o texto cabe no WinAnsi; senão Roboto. */
export async function pickOcrFont(
  doc: PDFDocument,
  texts: string[],
): Promise<{ font: PDFFont; kind: TextLayerStats["font"] }> {
  if (texts.some((t) => !isWinAnsi(t.normalize("NFC")))) {
    try {
      return { font: await embedUnicodeFont(doc), kind: "unicode" };
    } catch {
      // sem a fonte Unicode: cai para Helvetica com o texto adaptado ao WinAnsi
    }
  }
  return { font: await doc.embedFont(StandardFonts.Helvetica), kind: "helvetica" };
}

/**
 * Adiciona a camada de texto invisível a uma página existente.
 * `font` precisa ter sido incorporada no mesmo documento.
 */
export function addInvisibleTextLayer(
  page: PDFPage,
  ocr: OcrPageWords,
  font: PDFFont,
  fontKind: TextLayerStats["font"] = "helvetica",
): number {
  if (!ocr.words.length || ocr.imageWidth <= 0 || ocr.imageHeight <= 0) return 0;
  const toUser = displayToUser(page, ocr.imageWidth, ocr.imageHeight);
  const rot = normRotation(page.getRotation().angle);
  const [cos, sin] = ROT_VECTORS[rot];
  const fontKey = page.node.newFontDictionary(font.name, font.ref);
  // escala pixel → ponto ao longo do texto (independe da rotação: mesma razão nos dois eixos
  // quando a imagem preserva a proporção da página)
  const [ax, ay] = toUser(0, 0);
  const [bx, by] = toUser(1, 0);
  const [cx2, cy2] = toUser(0, 1);
  const kx = Math.hypot(bx - ax, by - ay);
  const ky = Math.hypot(cx2 - ax, cy2 - ay);

  const ops: PDFOperator[] = [
    pushGraphicsState(),
    beginText(),
    setTextRenderingMode(TextRenderingMode.Invisible),
  ];
  let count = 0;
  const words = ocr.words;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const raw = fontKind === "helvetica" ? sanitizeForWinAnsi(w.text) : w.text.normalize("NFC");
    const text = raw.trim();
    if (!text) continue;
    const { x0, y0, x1, y1 } = w.bbox;
    const wPx = Math.max(1, x1 - x0);
    const hPx = Math.max(1, y1 - y0);
    const widthPt = wPx * kx;
    const heightPt = hPx * ky;
    // tamanho da fonte pela altura da caixa (ascendentes + descendentes ≈ 1,15 em)
    const size = Math.max(1, Math.min(400, heightPt / 1.15));
    const baselinePx =
      w.baseline !== undefined && w.baseline > y0 && w.baseline <= y1 + 1
        ? w.baseline
        : y1 - hPx * 0.18;
    const [ox, oy] = toUser(x0, baselinePx);
    const next = words[i + 1];
    const sameLine = next && w.line !== undefined && next.line === w.line;
    const shown = sameLine ? `${text} ` : text;
    let natural = 0;
    try {
      natural = font.widthOfTextAtSize(text, size);
    } catch {
      natural = 0;
    }
    const scale = natural > 0 ? Math.max(1, Math.min(1000, (widthPt / natural) * 100)) : 100;
    let encoded;
    try {
      encoded = font.encodeText(shown);
    } catch {
      continue;
    }
    ops.push(
      setFontAndSize(fontKey, size),
      PDFOperator.of(PDFOperatorNames.SetTextHorizontalScaling, [PDFNumber.of(round(scale))]),
      setTextMatrix(cos, sin, -sin, cos, round(ox), round(oy)),
      showText(encoded),
    );
    count++;
  }
  ops.push(endText(), popGraphicsState());
  if (count > 0) page.pushOperators(...ops);
  return count;
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export interface SearchablePdfPage {
  /** índice 0-based da página no PDF original */
  index: number;
  ocr: OcrPageWords;
}

export interface SearchablePdfOptions {
  name?: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

export interface SearchablePdfResult {
  bytes: Uint8Array;
  pageCount: number;
  words: number;
  font: TextLayerStats["font"];
}

/**
 * Recebe o PDF original e as palavras reconhecidas por página; devolve o mesmo PDF
 * (páginas, imagens, marcadores e metadados preservados) com o texto invisível por cima.
 */
export async function buildSearchablePdf(
  original: Uint8Array,
  pages: SearchablePdfPage[],
  opts: SearchablePdfOptions = {},
): Promise<SearchablePdfResult> {
  const doc = await loadPdf(original, { name: opts.name });
  const total = doc.getPageCount();
  const { font, kind } = await pickOcrFont(
    doc,
    pages.flatMap((p) => p.ocr.words.map((w) => w.text)),
  );
  let words = 0;
  for (let i = 0; i < pages.length; i++) {
    throwIfAborted(opts.signal);
    const p = pages[i];
    if (p.index < 0 || p.index >= total)
      throw new UserError(`A página ${p.index + 1} não existe neste PDF.`, "OCR_PAGE");
    words += addInvisibleTextLayer(doc.getPage(p.index), p.ocr, font, kind);
    opts.onProgress?.((i + 1) / pages.length);
  }
  return { bytes: await savePdf(doc), pageCount: total, words, font: kind };
}

export interface ImagePageInput {
  bytes: Uint8Array;
  format: "jpg" | "png";
  /** dimensões em pixels (iguais às da imagem enviada ao OCR) */
  width: number;
  height: number;
  ocr: OcrPageWords;
}

/** Lado maior da página gerada a partir de imagem (A4 = 842 pt). */
export const IMAGE_PAGE_MAX_SIDE = 842;

/**
 * Monta um PDF pesquisável a partir de imagens: uma página por imagem (mantendo a proporção,
 * lado maior com até 842 pt ≈ A4) e o texto reconhecido invisível por cima.
 */
export async function buildSearchablePdfFromImages(
  images: ImagePageInput[],
  opts: { signal?: AbortSignal; onProgress?: (f: number) => void; title?: string } = {},
): Promise<SearchablePdfResult> {
  if (images.length === 0) throw new UserError("Nenhuma imagem para gerar o PDF.", "NO_IMAGES");
  const doc = await PDFDocument.create();
  if (opts.title) doc.setTitle(opts.title);
  doc.setProducer("OCR local (tesseract.js) + pdf-lib");
  const { font, kind } = await pickOcrFont(
    doc,
    images.flatMap((p) => p.ocr.words.map((w) => w.text)),
  );
  let words = 0;
  for (let i = 0; i < images.length; i++) {
    throwIfAborted(opts.signal);
    const img = images[i];
    const embedded =
      img.format === "png" ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes);
    const k = Math.min(1, IMAGE_PAGE_MAX_SIDE / Math.max(img.width, img.height));
    const pw = Math.max(1, img.width * k);
    const ph = Math.max(1, img.height * k);
    const page = doc.addPage([pw, ph]);
    page.drawImage(embedded, { x: 0, y: 0, width: pw, height: ph });
    words += addInvisibleTextLayer(page, img.ocr, font, kind);
    opts.onProgress?.((i + 1) / images.length);
  }
  return { bytes: await savePdf(doc), pageCount: images.length, words, font: kind };
}

/** Lê /Rotate e a caixa visível de uma página (útil para testes e diagnósticos). */
export function pageGeometry(page: PDFPage): { rotation: number; width: number; height: number } {
  const crop = page.getCropBox();
  return {
    rotation: normRotation(page.getRotation().angle),
    width: crop.width,
    height: crop.height,
  };
}

/**
 * Considera que a página "já tem texto" quando a extração encontra pelo menos
 * `minChars` letras ou dígitos (ignora números de página soltos e lixo de 1–2 caracteres).
 */
export function hasMeaningfulText(text: string, minChars = 12): boolean {
  const n = (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
  return n >= minChars;
}

/** Média simples das confianças (0–100), ignorando valores inválidos. */
export function meanConfidence(values: number[]): number | null {
  const ok = values.filter((v) => Number.isFinite(v) && v >= 0);
  if (!ok.length) return null;
  return ok.reduce((s, v) => s + v, 0) / ok.length;
}

/** Junta o texto das páginas em um .txt legível, com separadores "— Página N —". */
export function ocrPagesToText(pages: { page: number; text: string }[]): string {
  if (pages.length === 1) return pages[0].text.trim();
  return pages
    .map((p) => `— Página ${p.page} —\n${p.text.trim()}`)
    .join("\n\n")
    .trim();
}
