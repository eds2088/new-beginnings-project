/**
 * PDF → Excel (XLSX) local. Recebe o layout de texto extraído pelo pdf.js (ver pdf-layout.ts)
 * e reconstrói tabelas:
 *  - linhas: trechos agrupados pela linha de base (tolerância vertical);
 *  - colunas: vãos horizontais vazios que se repetem em todas as linhas com 2+ blocos de texto
 *    (funciona com colunas alinhadas à esquerda e à direita, como em extratos bancários);
 *  - números no formato brasileiro ("1.234,56", "R$ 10,00", "-3,5%", "(1.200,00)") viram
 *    células numéricas e datas dd/mm/aaaa viram datas de verdade (opcional).
 *
 * Isomórfico: roda no navegador e no Node (Vitest). Nada aqui depende de DOM.
 */
import ExcelJS from "exceljs";
import { BRAND } from "@/config/brand";
import { throwIfAborted } from "@/lib/errors";
import { buildLines, type LayoutItem, type LayoutPage, type Line } from "./pdf-layout";

// ---------------------------------------------------------------------------
// Números e datas no formato brasileiro
// ---------------------------------------------------------------------------

export interface ParsedNumber {
  value: number;
  /** código de formato do Excel (sempre na notação invariante: ponto decimal, vírgula de milhar) */
  numFmt: string;
  kind: "number" | "currency" | "percent";
}

const CURRENCY_RE = /^(R\$|US\$|U\$|\$|€|£)\s*/i;

/**
 * Interpreta um número escrito no padrão brasileiro. Retorna null quando o texto não é
 * claramente um número (ex.: CPF, CEP, telefone, códigos com zero à esquerda, "1.5").
 */
export function parseBrNumber(raw: string): ParsedNumber | null {
  let s = raw.replace(/[\u00a0\u202f]/g, " ").trim();
  if (!s || s.length > 40) return null;
  let negative = false;
  // (1.234,56) → negativo (padrão contábil)
  const paren = /^\((.*)\)$/.exec(s);
  if (paren) {
    negative = true;
    s = paren[1].trim();
  }
  // sinal antes da moeda: "-R$ 19,90"
  if (/^[-−–]\s*/.test(s)) {
    negative = !negative;
    s = s.replace(/^[-−–]\s*/, "");
  } else if (/^\+\s*/.test(s)) s = s.replace(/^\+\s*/, "");
  let currency: string | null = null;
  const cur = CURRENCY_RE.exec(s);
  if (cur) {
    currency = cur[1].toUpperCase() === "U$" ? "US$" : cur[1];
    s = s.slice(cur[0].length);
    // sinal depois da moeda: "R$ -19,90"
    if (/^[-−–]\s*/.test(s)) {
      negative = !negative;
      s = s.replace(/^[-−–]\s*/, "");
    }
  }
  // sinal no fim: "1.200,00-" (comum em extratos)
  if (/\s*[-−–]$/.test(s) && !paren) {
    negative = !negative;
    s = s.replace(/\s*[-−–]$/, "");
  }
  let percent = false;
  if (/\s*%$/.test(s)) {
    percent = true;
    s = s.replace(/\s*%$/, "");
  }
  if (currency && percent) return null;
  // parte numérica: milhar com ponto (grupos de 3) e decimal com vírgula
  const m = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?$/.exec(s);
  if (!m) return null;
  const intPart = m[1];
  const dec = m[2] ?? "";
  const grouped = intPart.includes(".");
  // zero à esquerda sem decimal (ex.: "0012", códigos) não é número
  if (!grouped && !dec && intPart.length > 1 && intPart.startsWith("0")) return null;
  // inteiros longos sem separador (ex.: códigos de barras, contas) ficam como texto
  if (!grouped && !dec && intPart.length > 12 && !currency) return null;
  const digits = intPart.replace(/\./g, "");
  let value = Number(`${digits}${dec ? `.${dec}` : ""}`);
  if (!Number.isFinite(value)) return null;
  if (negative) value = -value;
  const decimals = Math.min(dec.length, 10);
  const zeros = decimals ? `.${"0".repeat(decimals)}` : "";
  if (percent) {
    // guarda a fração (3,5% → 0,035) para cálculos corretos no Excel
    const v = value / 100;
    return { value: Number(v.toPrecision(15)), numFmt: `0${zeros}%`, kind: "percent" };
  }
  if (currency) {
    const sym = `"${currency}"`;
    const body = `#,##0${zeros || ".00"}`;
    return { value, numFmt: `${sym} ${body};-${sym} ${body}`, kind: "currency" };
  }
  return { value, numFmt: grouped ? `#,##0${zeros}` : `0${zeros}`, kind: "number" };
}

/** Data dd/mm/aaaa (ou dd/mm/aa, dd-mm-aaaa, dd.mm.aaaa). Retorna Date em UTC, ou null. */
export function parseBrDate(raw: string): Date | null {
  const m = /^(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[3]);
  let y = Number(m[4]);
  if (m[4].length === 2) y += y < 70 ? 2000 : 1900;
  if (mo < 1 || mo > 12 || d < 1 || y < 1900 || y > 2200) return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCDate() !== d || date.getUTCMonth() !== mo - 1) return null;
  return date;
}

// ---------------------------------------------------------------------------
// Grade (linhas × colunas)
// ---------------------------------------------------------------------------

export interface Segment {
  text: string;
  x0: number;
  x1: number;
  bold: boolean;
  size: number;
}

export type CellValue =
  | { type: "text"; text: string }
  | { type: "number"; value: number; numFmt: string; text: string }
  | { type: "date"; value: Date; text: string };

export interface GridCell {
  value: CellValue;
  bold: boolean;
}

export interface SheetGrid {
  name: string;
  /** páginas de origem (1-based) */
  pages: number[];
  rows: (GridCell | null)[][];
  columns: number;
  /** larguras sugeridas (em caracteres) */
  widths: number[];
  /** linhas (índice 0-based) tratadas como cabeçalho */
  headerRows: number[];
}

export interface XlsxOptions {
  /** "1.234,56", "R$ 10,00", "-3,5%" viram números (padrão: sim) */
  convertNumbers: boolean;
  /** dd/mm/aaaa viram datas do Excel (padrão: sim) */
  convertDates: boolean;
  /** todas as páginas em uma única planilha (padrão: uma planilha por página) */
  singleSheet: boolean;
  signal?: AbortSignal;
  title?: string;
}

export const DEFAULT_XLSX_OPTIONS: XlsxOptions = {
  convertNumbers: true,
  convertDates: true,
  singleSheet: false,
};

/** Divide uma linha em blocos separados por vãos largos (≥ ~1 em). */
export function lineSegments(line: Line): Segment[] {
  const segs: Segment[] = [];
  let cur: Segment | null = null;
  let boldChars = 0;
  let chars = 0;
  const flush = () => {
    if (cur) {
      cur.bold = chars > 0 && boldChars / chars >= 0.5;
      cur.text = cur.text.replace(/\s+/g, " ").trim();
      if (cur.text) segs.push(cur);
    }
    cur = null;
    boldChars = 0;
    chars = 0;
  };
  for (const it of line.items as LayoutItem[]) {
    const gap = cur ? it.x - cur.x1 : 0;
    const split = Math.max(it.size, cur?.size ?? 0) * 0.95;
    if (cur && gap > split) flush();
    const n = it.str.trim().length;
    if (!cur) {
      cur = { text: it.str, x0: it.x, x1: it.x + it.w, bold: false, size: it.size };
    } else {
      const space = gap > it.size * 0.15 && !/\s$/.test(cur.text) && !/^\s/.test(it.str);
      cur.text += (space ? " " : "") + it.str;
      cur.x1 = Math.max(cur.x1, it.x + it.w);
      cur.size = Math.max(cur.size, it.size);
    }
    chars += n;
    if (it.bold) boldChars += n;
  }
  flush();
  return segs;
}

interface SegLine {
  y: number;
  size: number;
  segs: Segment[];
  page: number;
}

/**
 * Fronteiras de coluna: faixas do eixo x que nenhuma (ou quase nenhuma) linha com 2+ blocos
 * ocupa. Retorna os intervalos [início, fim] de cada coluna, da esquerda para a direita.
 */
export function detectColumns(lines: { segs: Segment[] }[]): [number, number][] {
  const multi = lines.filter((l) => l.segs.length >= 2);
  if (multi.length === 0) return [];
  const minX = Math.floor(Math.min(...multi.map((l) => l.segs[0].x0)));
  const maxX = Math.ceil(Math.max(...multi.map((l) => l.segs[l.segs.length - 1].x1)));
  const width = Math.max(1, maxX - minX);
  const cover = new Uint16Array(width + 1);
  for (const l of multi)
    for (const s of l.segs) {
      const a = Math.max(0, Math.floor(s.x0 - minX));
      const b = Math.min(width, Math.ceil(s.x1 - minX));
      for (let x = a; x < b; x++) cover[x]++;
    }
  // tolerância para linhas avulsas fora da tabela (ex.: "Agência: 1234   Conta: 5678")
  const tol = multi.length >= 7 ? Math.floor(multi.length * 0.12) : 0;
  const cols: [number, number][] = [];
  let start: number | null = null;
  for (let x = 0; x <= width; x++) {
    const busy = x < width && cover[x] > tol;
    if (busy && start === null) start = x;
    if (!busy && start !== null) {
      cols.push([start + minX, x + minX]);
      start = null;
    }
  }
  return cols;
}

function columnOf(seg: Segment, cols: [number, number][]): number {
  if (cols.length === 0) return 0;
  // coluna que contém o início do bloco; senão, a de maior sobreposição; senão, a mais próxima
  let best = -1;
  let bestOverlap = 0;
  for (let i = 0; i < cols.length; i++) {
    const [a, b] = cols[i];
    if (seg.x0 >= a - 0.5 && seg.x0 < b) return i;
    const ov = Math.min(b, seg.x1) - Math.max(a, seg.x0);
    if (ov > bestOverlap) {
      bestOverlap = ov;
      best = i;
    }
  }
  if (best >= 0) return best;
  let nearest = 0;
  let dist = Infinity;
  for (let i = 0; i < cols.length; i++) {
    const [a, b] = cols[i];
    const d = seg.x1 <= a ? a - seg.x1 : seg.x0 - b;
    if (d < dist) {
      dist = d;
      nearest = i;
    }
  }
  return nearest;
}

function toCell(text: string, bold: boolean, o: XlsxOptions): GridCell {
  if (o.convertDates) {
    const d = parseBrDate(text);
    if (d) return { value: { type: "date", value: d, text }, bold };
  }
  if (o.convertNumbers) {
    const n = parseBrNumber(text);
    if (n) return { value: { type: "number", value: n.value, numFmt: n.numFmt, text }, bold };
  }
  return { value: { type: "text", text }, bold };
}

function cellText(c: GridCell | null): string {
  return c ? c.value.text : "";
}

const looksNumeric = (t: string) => !!parseBrNumber(t) || !!parseBrDate(t);

/** Monta a grade de uma planilha a partir das linhas (de uma ou mais páginas). */
function buildGrid(name: string, segLines: SegLine[], o: XlsxOptions): SheetGrid {
  const cols = detectColumns(segLines);
  const ncols = Math.max(1, cols.length);
  const pages = [...new Set(segLines.map((l) => l.page))];

  // distância típica entre linhas da tabela (para juntar descrições quebradas em 2 linhas)
  const pitches: number[] = [];
  for (let i = 1; i < segLines.length; i++) {
    const a = segLines[i - 1];
    const b = segLines[i];
    if (a.page === b.page && a.segs.length >= 2 && b.segs.length >= 2) pitches.push(b.y - a.y);
  }
  pitches.sort((a, b) => a - b);
  const rowPitch = pitches.length >= 2 ? pitches[Math.floor(pitches.length / 2)] : 0;

  const texts: { text: string; bold: boolean }[][] = [];
  const rowMeta: { y: number; page: number; filled: number }[] = [];
  for (const l of segLines) {
    const row: { text: string; bold: boolean }[] = Array.from({ length: ncols }, () => ({
      text: "",
      bold: false,
    }));
    for (const s of l.segs) {
      const c = columnOf(s, cols);
      const cell = row[c];
      cell.text = cell.text ? `${cell.text} ${s.text}` : s.text;
      cell.bold = cell.text === s.text ? s.bold : cell.bold && s.bold;
    }
    const filled = row.filter((c) => c.text).length;
    // continuação de uma descrição longa: só 1 célula de texto, numa coluna que não é a
    // primeira, mais perto da linha anterior do que o espaçamento normal entre linhas da tabela
    const prev = texts[texts.length - 1];
    const prevMeta = rowMeta[rowMeta.length - 1];
    if (prev && prevMeta && filled === 1 && rowPitch > 0 && prevMeta.page === l.page) {
      const ci = row.findIndex((c) => c.text);
      const gap = l.y - prevMeta.y;
      if (
        ci > 0 &&
        prevMeta.filled >= 2 &&
        prev[ci].text &&
        !looksNumeric(prev[ci].text) &&
        !looksNumeric(row[ci].text) &&
        gap > 0 &&
        gap < rowPitch * 0.8
      ) {
        prev[ci].text += ` ${row[ci].text}`;
        prevMeta.y = l.y;
        continue;
      }
    }
    texts.push(row);
    rowMeta.push({ y: l.y, page: l.page, filled });
  }

  // cabeçalho: primeira linha com 2+ células, todas de texto, logo antes de linhas com números
  const headerRows: number[] = [];
  for (let i = 0; i < texts.length; i++) {
    const r = texts[i];
    const filled = r.filter((c) => c.text);
    if (filled.length < 2) continue;
    if (filled.some((c) => looksNumeric(c.text))) break;
    const next = texts.slice(i + 1, i + 4);
    if (next.some((n) => n.some((c) => c.text && looksNumeric(c.text)))) headerRows.push(i);
    break;
  }
  // cabeçalho repetido no topo de cada página (modo planilha única)
  if (headerRows.length && pages.length > 1) {
    const key = texts[headerRows[0]].map((c) => c.text).join("\u0001");
    texts.forEach((r, i) => {
      if (i !== headerRows[0] && r.map((c) => c.text).join("\u0001") === key) headerRows.push(i);
    });
  }

  const headerSet = new Set(headerRows);
  const rows = texts.map((r, i) =>
    r.map((c) =>
      c.text
        ? headerSet.has(i)
          ? { value: { type: "text" as const, text: c.text }, bold: true }
          : toCell(c.text, c.bold, o)
        : null,
    ),
  );
  const widths = Array.from({ length: ncols }, (_, c) => {
    let w = 0;
    for (const r of rows) {
      const cell = r[c];
      if (!cell) continue;
      const len = cell.value.type === "date" ? 10 : cellText(cell).length;
      // títulos que ocupam uma linha inteira não alargam a coluna
      const lone = r.filter(Boolean).length === 1 && cols.length > 1;
      if (!lone || c > 0) w = Math.max(w, len);
    }
    return Math.min(60, Math.max(8, w + 2));
  });
  return { name, pages, rows, columns: ncols, widths, headerRows };
}

function segLinesOf(page: LayoutPage): SegLine[] {
  return buildLines(page.items)
    .map((l) => ({ y: l.y, size: l.size, segs: lineSegments(l), page: page.page }))
    .filter((l) => l.segs.length > 0);
}

/** Nome de planilha válido no Excel (até 31 caracteres, sem []:*?/\). */
export function sheetName(name: string, used: Set<string>): string {
  const base =
    name
      .replace(/[[\]:*?/\\]/g, " ")
      .replace(/^'+|'+$/g, "")
      .trim()
      .slice(0, 31) || "Planilha";
  let n = base;
  let i = 2;
  while (used.has(n.toLowerCase())) n = `${base.slice(0, 27)} (${i++})`;
  used.add(n.toLowerCase());
  return n;
}

/** Monta as grades (uma por página ou uma única) a partir do layout extraído. */
export function buildGrids(pages: LayoutPage[], opts: Partial<XlsxOptions> = {}): SheetGrid[] {
  const o = { ...DEFAULT_XLSX_OPTIONS, ...opts };
  const used = new Set<string>();
  if (o.singleSheet) {
    const all: SegLine[] = [];
    for (const p of pages) {
      throwIfAborted(o.signal);
      all.push(...segLinesOf(p));
    }
    return [buildGrid(sheetName(o.title || "Planilha", used), all, o)];
  }
  return pages.map((p) => {
    throwIfAborted(o.signal);
    return buildGrid(sheetName(`Página ${p.page}`, used), segLinesOf(p), o);
  });
}

export interface XlsxStats {
  sheets: number;
  rows: number;
  numbers: number;
  dates: number;
  /** maior número de colunas detectado numa planilha */
  maxColumns: number;
}

export interface XlsxResult {
  bytes: Uint8Array;
  grids: SheetGrid[];
  stats: XlsxStats;
}

/** Escreve as grades num arquivo .xlsx (exceljs). */
export async function gridsToXlsx(
  grids: SheetGrid[],
  opts: { title?: string; signal?: AbortSignal } = {},
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  wb.creator = BRAND.name;
  wb.created = new Date();
  if (opts.title) wb.title = opts.title;
  for (const g of grids) {
    throwIfAborted(opts.signal);
    const ws = wb.addWorksheet(g.name);
    g.rows.forEach((r, ri) => {
      r.forEach((cell, ci) => {
        if (!cell) return;
        const c = ws.getCell(ri + 1, ci + 1);
        const v = cell.value;
        if (v.type === "number") {
          c.value = v.value;
          c.numFmt = v.numFmt;
        } else if (v.type === "date") {
          c.value = v.value;
          c.numFmt = "dd/mm/yyyy";
        } else c.value = v.text;
        if (cell.bold) c.font = { bold: true };
      });
    });
    g.widths.forEach((w, i) => {
      ws.getColumn(i + 1).width = w;
    });
    if (g.headerRows.length === 1 && g.headerRows[0] < 10)
      ws.views = [{ state: "frozen", ySplit: g.headerRows[0] + 1, xSplit: 0 }];
  }
  if (grids.length === 0) wb.addWorksheet("Planilha 1");
  return new Uint8Array(await wb.xlsx.writeBuffer());
}

/** Converte o layout extraído em um arquivo .xlsx. */
export async function layoutToXlsx(
  pages: LayoutPage[],
  opts: Partial<XlsxOptions> = {},
): Promise<XlsxResult> {
  const grids = buildGrids(pages, opts);
  const bytes = await gridsToXlsx(grids, opts);
  const stats: XlsxStats = { sheets: grids.length, rows: 0, numbers: 0, dates: 0, maxColumns: 0 };
  for (const g of grids) {
    stats.rows += g.rows.length;
    stats.maxColumns = Math.max(stats.maxColumns, g.rows.length ? g.columns : 0);
    for (const r of g.rows)
      for (const c of r) {
        if (c?.value.type === "number") stats.numbers++;
        if (c?.value.type === "date") stats.dates++;
      }
  }
  return { bytes, grids, stats };
}
