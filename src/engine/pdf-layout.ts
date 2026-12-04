/**
 * Extração de layout de texto (isomórfica): recebe um documento já aberto pelo pdf.js
 * (navegador ou build "legacy" no Node) e devolve, por página, os trechos de texto com
 * posição, tamanho de fonte, nome real da fonte e estilo (negrito/itálico).
 *
 * Usado pelas conversões PDF → Word / Excel / PowerPoint. Nada aqui depende de DOM.
 *
 * Sobre o nome real da fonte: `textContent.styles` só traz a família genérica
 * ("sans-serif"). O nome de verdade (ex.: "ABCDEF+Arial-BoldMT") fica em `page.commonObjs`,
 * e só é preenchido depois de `getOperatorList()` e se o documento foi aberto com
 * `fontExtraProperties: true`. Sem isso, caímos na família genérica (sem negrito/itálico).
 */
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { Errors, UserError, throwIfAborted } from "@/lib/errors";
import { looksLikePdf } from "./pdf";

export interface LayoutItem {
  str: string;
  /** borda esquerda, em pontos, com origem no canto superior esquerdo da página exibida */
  x: number;
  /** linha de base, em pontos a partir do topo */
  y: number;
  /** largura (avanço) em pontos */
  w: number;
  /** tamanho da fonte em pontos */
  size: number;
  /** nome da fonte sem o prefixo de subconjunto (ex.: "Arial-BoldMT"); "" se desconhecido */
  font: string;
  /** família para o Word (ex.: "Arial", "Times New Roman") */
  family: string;
  bold: boolean;
  italic: boolean;
}

export interface LayoutPage {
  /** número da página (1-based) */
  page: number;
  width: number;
  height: number;
  items: LayoutItem[];
  /** trechos ignorados por estarem girados/verticais */
  rotated: number;
}

export interface ExtractLayoutOptions {
  pages?: number[];
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
  /** carregar as fontes (getOperatorList) para descobrir nomes reais; padrão true */
  resolveFonts?: boolean;
}

interface FontInfo {
  font: string;
  family: string;
  bold: boolean;
  italic: boolean;
}

const GENERIC_FAMILY: Record<string, string> = {
  serif: "Times New Roman",
  monospace: "Courier New",
  "sans-serif": "Arial",
};

/** Mapeia famílias PostScript comuns para nomes que o Word conhece. */
const FAMILY_ALIASES: Record<string, string> = {
  helvetica: "Arial",
  helveticaneue: "Arial",
  arialmt: "Arial",
  arial: "Arial",
  times: "Times New Roman",
  timesroman: "Times New Roman",
  timesnewroman: "Times New Roman",
  timesnewromanps: "Times New Roman",
  courier: "Courier New",
  couriernew: "Courier New",
  couriernewps: "Courier New",
  symbol: "Symbol",
  zapfdingbats: "Wingdings",
  wingdings: "Wingdings",
  trebuchetms: "Trebuchet MS",
  segoeui: "Segoe UI",
  calibri: "Calibri",
  calibrilight: "Calibri Light",
  cambria: "Cambria",
  verdana: "Verdana",
  georgia: "Georgia",
  tahoma: "Tahoma",
  garamond: "Garamond",
  bookantiqua: "Book Antiqua",
  centurygothic: "Century Gothic",
  opensans: "Open Sans",
  dejavusans: "DejaVu Sans",
  dejavuserif: "DejaVu Serif",
  liberationsans: "Arial",
  liberationserif: "Times New Roman",
  liberationmono: "Courier New",
};

const BOLD_RE =
  /bold|black|heavy|semibold|demibold|demi\b|extrabold|ultrabold|,bd\b|-bd\b|\bw[6-9]\b/i;
const ITALIC_RE = /italic|oblique|kursiv|,it\b|-it\b|-bi\b|-bdit\b|slanted/i;

/** Negrito/itálico a partir do nome PostScript da fonte (ex.: "Arial-BoldItalicMT"). */
export function styleFromFontName(name: string): { bold: boolean; italic: boolean } {
  const n = stripSubset(name);
  // Computer Modern (LaTeX): CMBX = negrito, CMTI/CMSL = itálico
  const tex = /^(?:cm|lm)/i.test(n);
  return {
    bold: BOLD_RE.test(n) || (tex && /^(?:cm|lm\w*?)b(x|\d)/i.test(n)),
    italic: ITALIC_RE.test(n) || (tex && /^(?:cm|lm\w*?)(ti|sl|mi)\d/i.test(n)),
  };
}

export function stripSubset(name: string): string {
  return name.replace(/^[A-Z]{6}\+/, "");
}

/** Família amigável a partir do nome PostScript; "" quando o nome não diz nada (ex.: "F1"). */
export function familyFromFontName(name: string): string {
  const n = stripSubset(name).trim();
  if (!n) return "";
  // tira estilo: "Arial-BoldMT" → "Arial"; "Arial,Bold" → "Arial"
  let fam = n.split(/[-,]/)[0];
  fam = fam.replace(/(PSMT|PS|MT)$/, "");
  if (!fam || /^(?:[A-Z]{1,3}\d+(?:_\d+)?|font\d*|unnamed.*|g_d\d+.*)$/i.test(fam)) return "";
  if (fam.length < 3) return "";
  const alias = FAMILY_ALIASES[fam.toLowerCase()];
  if (alias) return alias;
  // CamelCase → palavras ("OpenSans" → "Open Sans")
  return fam.replace(/([a-z])([A-Z])/g, "$1 $2");
}

function readFontInfo(
  page: PDFPageProxy,
  key: string,
  genericFamily: string | undefined,
): FontInfo {
  let real = "";
  let flagBold: boolean | undefined;
  let flagItalic: boolean | undefined;
  try {
    const objs = page.commonObjs as unknown as {
      has: (k: string) => boolean;
      get: (k: string) => { name?: string; bold?: boolean; italic?: boolean } | null;
    };
    if (objs.has(key)) {
      const f = objs.get(key);
      real = typeof f?.name === "string" ? f.name : "";
      flagBold = f?.bold;
      flagItalic = f?.italic;
    }
  } catch {
    // fonte não carregada: segue com a família genérica
  }
  const st = styleFromFontName(real);
  const fam = familyFromFontName(real) || GENERIC_FAMILY[genericFamily ?? ""] || "";
  return {
    font: stripSubset(real),
    family: fam,
    bold: st.bold || flagBold === true,
    italic: st.italic || flagItalic === true,
  };
}

/** Multiplica matrizes afins [a b c d e f] (igual a pdf.js Util.transform). */
function mul(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

/** Caracteres que quebram XML (Word/Excel recusam o arquivo) e símbolos de fontes Symbol/Wingdings. */
const PUA_MAP: Record<string, string> = {
  "\uf0b7": "•",
  "\uf0a7": "▪",
  "\uf0d8": "➢",
  "\uf0fc": "✓",
  "\uf076": "❖",
  "\uf0e0": "→",
  "\uf06c": "●",
  "\uf06e": "■",
  "\uf0a8": "□",
  "\uf0b2": "◆",
};
export function cleanText(s: string): string {
  return (
    s
      // eslint-disable-next-line no-control-regex -- remove caracteres de controle inválidos em XML
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
      .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
      .replace(/[\uf000-\uf0ff]/g, (c) => PUA_MAP[c] ?? c)
      .replace(/\u00a0/g, " ")
      .normalize("NFC")
  );
}

/** O mínimo do módulo pdf.js de que precisamos (navegador ou build "legacy" do Node). */
export interface PdfjsLib {
  getDocument: (src: Record<string, unknown>) => {
    promise: Promise<PDFDocumentProxy>;
    destroy: () => Promise<void>;
  };
}

/**
 * Abre um PDF com pdf.js já pedindo os nomes reais das fontes (`fontExtraProperties`),
 * com mensagens de erro amigáveis. `extra` recebe as URLs de recursos (cMaps, fontes padrão).
 */
export async function openPdfForLayout(
  lib: PdfjsLib,
  bytes: Uint8Array,
  opts: { name?: string; password?: string; extra?: Record<string, unknown> } = {},
): Promise<PDFDocumentProxy> {
  if (bytes.length === 0) throw Errors.empty(opts.name);
  if (!looksLikePdf(bytes)) throw Errors.notPdf(opts.name);
  const task = lib.getDocument({
    data: bytes.slice(),
    password: opts.password,
    fontExtraProperties: true,
    enableXfa: false,
    ...opts.extra,
  });
  try {
    return await task.promise;
  } catch (err) {
    void task.destroy().catch(() => undefined);
    const name = (err as { name?: string })?.name;
    if (name === "PasswordException") {
      const code = (err as { code?: number }).code;
      throw code === 2 ? Errors.wrongPassword() : Errors.encrypted(opts.name);
    }
    throw Errors.invalidPdf(opts.name);
  }
}

/** Extrai o layout de texto das páginas. */
export async function extractLayout(
  doc: PDFDocumentProxy,
  opts: ExtractLayoutOptions = {},
): Promise<LayoutPage[]> {
  const pages = opts.pages ?? Array.from({ length: doc.numPages }, (_, i) => i + 1);
  const out: LayoutPage[] = [];
  for (let i = 0; i < pages.length; i++) {
    throwIfAborted(opts.signal);
    const page = await doc.getPage(pages[i]);
    const vp = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const textItems = content.items.filter(
      (it): it is Extract<(typeof content.items)[number], { str: string }> => "str" in it,
    );
    const hasText = textItems.some((it) => it.str.trim() !== "");
    if (hasText && opts.resolveFonts !== false) {
      try {
        await page.getOperatorList();
      } catch {
        // sem nomes reais de fonte; o texto continua disponível
      }
    }
    const fonts = new Map<string, FontInfo>();
    const items: LayoutItem[] = [];
    let rotated = 0;
    const m = vp.transform as number[];
    for (const it of textItems) {
      const str = cleanText(it.str);
      if (!str.trim()) continue;
      const t = mul(m, it.transform as number[]);
      // texto "em pé" na página exibida: a > 0, b ≈ 0 e d < 0 (y cresce para baixo)
      const upright = t[0] > 0 && Math.abs(t[1]) <= Math.abs(t[0]) * 0.05 && t[3] < 0;
      if (!upright) {
        rotated++;
        continue;
      }
      let fi = fonts.get(it.fontName);
      if (!fi) {
        fi = readFontInfo(page, it.fontName, content.styles[it.fontName]?.fontFamily);
        fonts.set(it.fontName, fi);
      }
      const size = Math.abs(t[3]);
      // itálico sintético (texto inclinado pela matriz)
      const skew = Math.abs(t[2]) > size * 0.12;
      items.push({
        str,
        x: t[4],
        y: t[5],
        w: Math.max(0, it.width),
        size: Math.round(size * 100) / 100,
        font: fi.font,
        family: fi.family,
        bold: fi.bold,
        italic: fi.italic || skew,
      });
    }
    out.push({ page: pages[i], width: vp.width, height: vp.height, items, rotated });
    page.cleanup();
    opts.onProgress?.((i + 1) / pages.length);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Linhas
// ---------------------------------------------------------------------------

export interface Line {
  /** linha de base (pontos a partir do topo) */
  y: number;
  x0: number;
  x1: number;
  /** tamanho de fonte predominante (por número de caracteres) */
  size: number;
  /** trechos ordenados da esquerda para a direita */
  items: LayoutItem[];
}

/** Tamanho predominante, ponderado pelo número de caracteres. */
export function dominantSize(items: LayoutItem[]): number {
  const w = new Map<number, number>();
  for (const it of items) {
    const k = Math.round(it.size * 2) / 2;
    w.set(k, (w.get(k) ?? 0) + it.str.trim().length);
  }
  let best = items[0]?.size ?? 0;
  let bestW = -1;
  for (const [k, v] of w)
    if (v > bestW || (v === bestW && k > best)) {
      best = k;
      bestW = v;
    }
  return best;
}

/** Mediana ponderada por caracteres do tamanho de fonte (o "corpo" do texto). */
export function bodySize(pages: LayoutPage[]): number {
  const w = new Map<number, number>();
  let total = 0;
  for (const p of pages)
    for (const it of p.items) {
      const k = Math.round(it.size * 2) / 2;
      const n = it.str.trim().length;
      w.set(k, (w.get(k) ?? 0) + n);
      total += n;
    }
  if (total === 0) return 11;
  const sorted = [...w.entries()].sort((a, b) => a[0] - b[0]);
  let acc = 0;
  for (const [k, v] of sorted) {
    acc += v;
    if (acc >= total / 2) return k;
  }
  return sorted[sorted.length - 1][0];
}

/**
 * Agrupa trechos em linhas pela linha de base. Remove duplicatas de "negrito falso"
 * (o mesmo texto desenhado duas vezes com deslocamento mínimo) e marca o trecho como negrito.
 */
export function buildLines(items: LayoutItem[]): Line[] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: Line[] = [];
  let cur: Line | null = null;
  for (const it of sorted) {
    const tol = Math.max(1, 0.4 * Math.max(it.size, cur?.size ?? 0));
    if (cur && Math.abs(it.y - cur.y) <= tol) {
      const dup = cur.items.find(
        (o) => o.str === it.str && Math.abs(o.x - it.x) < Math.max(1, it.size * 0.15),
      );
      if (dup) {
        dup.bold = true;
      } else {
        cur.items.push({ ...it });
        // a base da linha segue o texto maior (sobrescritos não puxam a linha)
        if (it.size > cur.size) cur.y = it.y;
        cur.size = Math.max(cur.size, it.size);
      }
    } else {
      cur = { y: it.y, x0: 0, x1: 0, size: it.size, items: [{ ...it }] };
      lines.push(cur);
    }
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    l.x0 = l.items[0].x;
    l.x1 = Math.max(...l.items.map((i) => i.x + i.w));
    l.size = dominantSize(l.items);
  }
  return lines.sort((a, b) => a.y - b.y);
}

/** Texto simples de uma linha (espaço entre trechos afastados, tabulação em vãos grandes). */
export function lineText(line: Line, tabGap = 2.5): string {
  let s = "";
  let lastEnd: number | null = null;
  for (const it of line.items) {
    if (lastEnd !== null) {
      const gap = it.x - lastEnd;
      if (gap > it.size * tabGap) s = s.replace(/ +$/, "") + "\t";
      else if (gap > it.size * 0.15 && !/\s$/.test(s) && !/^\s/.test(it.str)) s += " ";
    }
    s += it.str;
    lastEnd = Math.max(lastEnd ?? -Infinity, it.x + it.w);
  }
  return s.replace(/\s+$/, "");
}

/** Texto da página reconstruído (linhas e parágrafos aproximados) — para anotações e buscas. */
export function pageText(page: LayoutPage): string {
  const lines = buildLines(page.items);
  const out: string[] = [];
  let prev: Line | null = null;
  for (const l of lines) {
    if (prev && l.y - prev.y > Math.max(prev.size, l.size) * 1.9) out.push("");
    out.push(lineText(l).replace(/\t/g, "   "));
    prev = l;
  }
  return out.join("\n").trim();
}

/** Número de caracteres visíveis no documento. */
export function countChars(pages: LayoutPage[]): number {
  let n = 0;
  for (const p of pages) for (const it of p.items) n += it.str.replace(/\s+/g, "").length;
  return n;
}

/**
 * PDF digitalizado (imagem sem camada de texto)? Considera "quase sem texto" quando há
 * menos de ~25 caracteres por página em média.
 */
export function looksScanned(pages: LayoutPage[]): boolean {
  if (pages.length === 0) return true;
  return countChars(pages) < 25 * pages.length;
}

/** Erro amigável para PDFs sem texto. */
export function scannedMessage(name?: string): string {
  return `${name ? `"${name}"` : "Este PDF"} parece ser digitalizado (as páginas são imagens, sem texto selecionável). Passe o arquivo antes pela ferramenta "OCR em PDF" e depois converta o resultado.`;
}

export function scannedError(name?: string): UserError {
  return new UserError(scannedMessage(name), "SCANNED_PDF");
}
