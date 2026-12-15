/**
 * Excel (.xlsx) → tabelas do pdfmake (isomórfico, sem DOM).
 *
 * Cada aba vira uma seção com o nome como título e quebra de página entre abas.
 * Valores formatados no padrão brasileiro (R$ 1.234,56 · 12,5% · dd/mm/aaaa), respeitando
 * o formato numérico da célula quando possível. Linhas/colunas ocultas são puladas, bordas
 * vazias são cortadas, células mescladas viram colSpan/rowSpan e a área de impressão
 * definida na planilha é respeitada.
 */
import ExcelJS from "exceljs";
import {
  PDF_CREATOR,
  contentBox,
  pageDimensions,
  pdfmakeMargins,
  type DocOrientation,
  type DocPageSize,
  type PdfNode,
} from "./pdfmake-doc";
import { CM, type Margins } from "./text-pdf";
import { UserError, throwIfAborted } from "@/lib/errors";

// ---------------------------------------------------------------- formatação de valores

const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

const pad = (n: number, len = 2) => String(n).padStart(len, "0");

/** Separa as seções de um formato numérico (";"), ignorando ";" entre aspas. */
export function splitSections(fmt: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < fmt.length; i++) {
    const ch = fmt[i];
    if (ch === '"') quoted = !quoted;
    if (ch === "\\" && !quoted) {
      cur += ch + (fmt[i + 1] ?? "");
      i++;
      continue;
    }
    if (ch === ";" && !quoted) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Parte do formato sem textos literais (para detectar o tipo). */
function codesOnly(section: string): string {
  return section
    .replace(/"[^"]*"/g, "")
    .replace(/\\./g, "")
    .replace(/\[[^\]]*\]/g, "")
    .replace(/[_*]./g, "");
}

export function isDateFormat(fmt?: string): boolean {
  if (!fmt) return false;
  const codes = codesOnly(splitSections(fmt)[0]).toLowerCase().replace(/s\.0+/g, "s");
  return /[dymhs]/.test(codes.replace(/general|geral/g, "")) && !/[0#?]/.test(codes);
}

/** Data/hora no padrão brasileiro, seguindo o que o formato mostra (dia, mês, ano, hora). */
export function formatDate(d: Date, fmt = ""): string {
  const codes = codesOnly(splitSections(fmt)[0]).toLowerCase();
  const day = d.getUTCDate();
  const month = d.getUTCMonth();
  const year = d.getUTCFullYear();
  const hasDay = /d/.test(codes);
  const hasYear = /y/.test(codes);
  const hasTime = /h/.test(codes) || /s/.test(codes);
  const hasSeconds = /s/.test(codes);
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}${hasSeconds ? `:${pad(d.getUTCSeconds())}` : ""}`;
  // só hora (ex.: "h:mm")
  if (hasTime && !hasDay && !hasYear) return time;
  // mês por extenso sem dia (ex.: "mmmm/yyyy", "mmm-yy")
  if (/mmm/.test(codes) && !hasDay) return `${MONTHS[month]} de ${year}`;
  if (/mmm/.test(codes) && hasDay && hasYear) return `${day} de ${MONTHS[month]} de ${year}`;
  let date: string;
  if (fmt && !hasYear && hasDay) date = `${pad(day)}/${pad(month + 1)}`;
  else if (fmt && !hasDay && hasYear) date = `${pad(month + 1)}/${year}`;
  else date = `${pad(day)}/${pad(month + 1)}/${year}`;
  return hasTime ? `${date} ${time}` : date;
}

/** Número de série do Excel → Date (UTC). */
export function excelSerialToDate(serial: number, date1904 = false): Date {
  const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  return new Date(epoch + Math.round(serial * 86400000));
}

function groupThousands(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Número com casas decimais fixas/variáveis, vírgula decimal e ponto de milhar opcional. */
function formatFixed(n: number, minDec: number, maxDec: number, grouping: boolean): string {
  const fixed = Math.abs(n).toFixed(maxDec);
  let [int, dec = ""] = fixed.split(".");
  while (dec.length > minDec && dec.endsWith("0")) dec = dec.slice(0, -1);
  if (grouping) int = groupThousands(int);
  return dec ? `${int},${dec}` : int;
}

/** Formato "Geral" do Excel em pt-BR (sem separador de milhar, até ~11 dígitos). */
export function formatGeneral(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Number.isInteger(n) && Math.abs(n) < 1e11) return String(n);
  const abs = Math.abs(n);
  if (abs !== 0 && (abs >= 1e11 || abs < 1e-9))
    return n
      .toExponential(5)
      .replace(".", ",")
      .replace(/0+e/, "e")
      .replace(/,e/, "e")
      .toUpperCase();
  const s = n.toLocaleString("en-US", { maximumSignificantDigits: 11, useGrouping: false });
  return s.replace(".", ",");
}

/** Formata um número segundo uma seção do formato numérico do Excel. */
function formatNumberSection(n: number, section: string, signed: boolean): string {
  const codes = codesOnly(section);
  if (/general|geral/i.test(codes) && !/[0#?]/.test(codes)) {
    const g = formatGeneral(Math.abs(n));
    return renderLiterals(section, g, signed && n < 0);
  }
  // seção só com texto (ex.: "-" para zero): mostra o texto, sem o número
  if (!/[0#?]/.test(codes)) return renderLiterals(section, "", false).trim() || "";
  const percent = codes.includes("%");
  let v = percent ? n * 100 : n;
  // vírgulas depois do último dígito dividem por mil (ex.: #,##0,)
  const scaleCommas = /[0#?](,+)(?![0#?])/.exec(codes);
  if (scaleCommas) v /= 1000 ** scaleCommas[1].length;
  const numPart =
    /[0#?,]*\.?[0#?]*(?:[eE][+-][0#]+)?/.exec(codes.match(/[0#?].*/)?.[0] ?? "")?.[0] ?? "0";
  const decPart = numPart.split(".")[1]?.replace(/[eE].*$/, "") ?? "";
  const minDec = (decPart.match(/0/g) ?? []).length;
  const maxDec = decPart.length;
  let body: string;
  if (/[eE][+-]/.test(numPart)) {
    const expDigits = /[eE][+-]([0#]+)/.exec(numPart)?.[1].length ?? 1;
    const [mant, exp] = Math.abs(v).toExponential(maxDec).split("e");
    const e = Number(exp);
    body = `${mant.replace(".", ",")}E${e < 0 ? "-" : "+"}${String(Math.abs(e)).padStart(expDigits, "0")}`;
  } else {
    const grouping = /[0#?],[0#?]/.test(numPart);
    body = formatFixed(v, minDec, maxDec, grouping);
    // zeros à esquerda obrigatórios (ex.: 000)
    const intZeros = (numPart.split(".")[0].match(/0/g) ?? []).length;
    const [int, ...rest] = body.split(",");
    if (intZeros > 1 && int.replace(/\./g, "").length < intZeros)
      body = [int.replace(/\./g, "").padStart(intZeros, "0"), ...rest].join(",");
    if (intZeros === 0 && /^0(,|$)/.test(body)) body = body.replace(/^0/, "");
  }
  return renderLiterals(section, body, signed && n < 0);
}

/** Troca o trecho numérico do formato pelo número já formatado e mantém os literais. */
function renderLiterals(section: string, number: string, negative: boolean): string {
  let out = "";
  let placed = false;
  for (let i = 0; i < section.length; i++) {
    const ch = section[i];
    if (ch === '"') {
      const end = section.indexOf('"', i + 1);
      out += section.slice(i + 1, end < 0 ? undefined : end);
      i = end < 0 ? section.length : end;
    } else if (ch === "\\") {
      out += section[i + 1] ?? "";
      i++;
    } else if (ch === "[") {
      const end = section.indexOf("]", i);
      const inner = section.slice(i + 1, end < 0 ? undefined : end);
      const cur = /^\$([^-\]]*)/.exec(inner);
      if (cur && cur[1]) out += cur[1];
      i = end < 0 ? section.length : end;
    } else if (ch === "_") {
      out += " ";
      i++;
    } else if (ch === "*") {
      i++;
    } else if (
      /[0#?.,]/.test(ch) ||
      ((ch === "E" || ch === "e") && /[+-]/.test(section[i + 1] ?? ""))
    ) {
      if (!placed) {
        out += number;
        placed = true;
      }
      if (ch === "E" || ch === "e") i++;
    } else if (/^(general|geral)/i.test(section.slice(i))) {
      if (!placed) {
        out += number;
        placed = true;
      }
      i += /^general/i.test(section.slice(i)) ? 6 : 4;
    } else if (ch === "%") {
      out += "%";
    } else out += ch;
  }
  if (!placed) out += number;
  out = out.replace(/\s+$/, "").replace(/^\s+/, "");
  return negative ? `-${out}` : out;
}

/** Número formatado segundo o formato do Excel (seções positivo;negativo;zero;texto). */
export function formatNumber(n: number, fmt?: string, date1904 = false): string {
  if (!Number.isFinite(n)) return String(n);
  if (!fmt || /^(general|geral)$/i.test(fmt.trim())) return formatGeneral(n);
  if (fmt.trim() === "@") return formatGeneral(n);
  if (isDateFormat(fmt)) return formatDate(excelSerialToDate(n, date1904), fmt);
  const sections = splitSections(fmt).map((s) => s.replace(/^\[(?:[<>=]+[\d.]+)\]/, ""));
  // cores ([Red], [Vermelho], [Color10]) não afetam o texto
  const clean = sections.map((s) =>
    s.replace(
      /\[(?:red|black|blue|green|white|yellow|cyan|magenta|vermelho|preto|azul|verde|branco|amarelo|color\s*\d+|cor\s*\d+)\]/gi,
      "",
    ),
  );
  if (n < 0 && clean.length >= 2) return formatNumberSection(-n, clean[1], false);
  if (n === 0 && clean.length >= 3) return formatNumberSection(0, clean[2], false);
  return formatNumberSection(n, clean[0], true);
}

export interface FormattedValue {
  text: string;
  numeric: boolean;
  boolean?: boolean;
  link?: string;
  /** Trechos com negrito/itálico (texto rico). */
  rich?: { text: string; bold?: boolean; italics?: boolean }[];
}

/** Texto exibido de uma célula do ExcelJS. */
export function formatCellValue(value: unknown, numFmt?: string, date1904 = false): FormattedValue {
  if (value === null || value === undefined) return { text: "", numeric: false };
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return { text: "", numeric: false };
    return { text: formatDate(value, numFmt && isDateFormat(numFmt) ? numFmt : ""), numeric: true };
  }
  if (typeof value === "number")
    return { text: formatNumber(value, numFmt, date1904), numeric: true };
  if (typeof value === "boolean")
    return { text: value ? "VERDADEIRO" : "FALSO", numeric: false, boolean: true };
  if (typeof value === "string") return { text: value, numeric: false };
  if (typeof value === "object") {
    const v = value as Record<string, unknown>;
    if (Array.isArray(v.richText)) {
      const rich = (
        v.richText as { text: string; font?: { bold?: boolean; italic?: boolean } }[]
      ).map((r) => ({
        text: String(r.text ?? ""),
        bold: !!r.font?.bold,
        italics: !!r.font?.italic,
      }));
      return { text: rich.map((r) => r.text).join(""), numeric: false, rich };
    }
    if ("error" in v) return { text: String(v.error ?? ""), numeric: false };
    if ("hyperlink" in v) {
      const inner = formatCellValue(v.text, numFmt, date1904);
      const href = String(v.hyperlink ?? "");
      return { ...inner, link: /^(https?:|mailto:)/i.test(href) ? href : undefined };
    }
    if ("formula" in v || "sharedFormula" in v || "result" in v) {
      if (v.result === undefined) return { text: "", numeric: false };
      return formatCellValue(v.result, numFmt, date1904);
    }
  }
  return { text: String(value), numeric: false };
}

// ---------------------------------------------------------------- leitura da planilha

export interface SheetCell {
  text: string;
  numeric?: boolean;
  bold?: boolean;
  italics?: boolean;
  color?: string;
  fill?: string;
  align?: "left" | "center" | "right";
  link?: string;
  rich?: FormattedValue["rich"];
  colSpan?: number;
  rowSpan?: number;
  /** Coberta por uma célula mesclada (só ocupa espaço). */
  covered?: boolean;
}

export interface SheetData {
  name: string;
  /** Aba oculta no Excel. */
  hidden: boolean;
  rows: SheetCell[][];
  /** Larguras das colunas em "caracteres" do Excel. */
  colWidths: number[];
  /** Endereço do intervalo convertido (ex.: "A1:D20"), vazio se a aba estiver vazia. */
  range: string;
  /** Letra de cada coluna convertida (colunas ocultas não aparecem). */
  colLetters: string[];
  usedPrintArea: boolean;
  /** A aba tem imagens/gráficos (não convertidos). */
  hasImages: boolean;
}

export interface WorkbookData {
  sheets: SheetData[];
}

/** Limite de células para manter o navegador responsivo. */
export const MAX_CELLS = 60_000;

function argbToHex(argb?: string): string | undefined {
  if (!argb || !/^[0-9a-f]{6,8}$/i.test(argb)) return undefined;
  return `#${argb.slice(-6).toUpperCase()}`;
}

export function colLetter(n: number): string {
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function parseRef(ref: string): { row: number; col: number } | null {
  const m = /^\$?([A-Z]{1,3})\$?(\d+)$/i.exec(ref.trim());
  if (!m) return null;
  let col = 0;
  for (const ch of m[1].toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
  return { row: Number(m[2]), col };
}

/** "Planilha1!$A$1:$D$20" → limites (1-based, inclusivos). Só o primeiro intervalo. */
export function parseRange(
  area?: string,
): { top: number; left: number; bottom: number; right: number } | null {
  if (!area) return null;
  const first = area.split(/&&|,/)[0];
  const part = first.includes("!") ? first.slice(first.lastIndexOf("!") + 1) : first;
  const [a, b] = part.split(":");
  const p1 = parseRef(a ?? "");
  const p2 = parseRef(b ?? a ?? "");
  if (!p1 || !p2) return null;
  return {
    top: Math.min(p1.row, p2.row),
    left: Math.min(p1.col, p2.col),
    bottom: Math.max(p1.row, p2.row),
    right: Math.max(p1.col, p2.col),
  };
}

interface MergeBox {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

function sheetMerges(ws: ExcelJS.Worksheet): MergeBox[] {
  const raw = (ws as unknown as { _merges?: Record<string, MergeBox> })._merges ?? {};
  return Object.values(raw)
    .filter((m) => m && typeof m.top === "number")
    .map((m) => ({ top: m.top, left: m.left, bottom: m.bottom, right: m.right }));
}

const IS_ZIP = (b: Uint8Array) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b;

/** Carrega o .xlsx com o ExcelJS (mensagens de erro amigáveis). */
export async function loadWorkbook(bytes: Uint8Array, name?: string): Promise<ExcelJS.Workbook> {
  const label = name ? `"${name}"` : "O arquivo";
  if (bytes.length === 0) throw new UserError(`${label} está vazio (0 bytes).`, "EMPTY_FILE");
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf)
    throw new UserError(
      `${label} está protegido por senha ou é um .xls antigo. Remova a senha (ou use “Salvar como” .xlsx) no Excel ou no LibreOffice e tente de novo.`,
      "ENCRYPTED_OR_XLS",
    );
  if (!IS_ZIP(bytes)) throw new UserError(`${label} não é uma planilha .xlsx válida.`, "NOT_XLSX");
  const wb = new ExcelJS.Workbook();
  const invalid = () =>
    new UserError(
      `Não foi possível ler ${name ? `"${name}"` : "a planilha"}: o arquivo .xlsx parece estar corrompido.`,
      "INVALID_XLSX",
    );
  try {
    await wb.xlsx.load(bytes.slice().buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
  } catch {
    throw invalid();
  }
  // um .xlsx válido sempre tem ao menos uma aba
  if (!wb.worksheets.length) throw invalid();
  return wb;
}

/** Lê todas as abas já formatadas (o limite de células é verificado depois da escolha das abas). */
export async function readWorkbook(
  bytes: Uint8Array,
  opts: { name?: string; signal?: AbortSignal; ignorePrintArea?: boolean } = {},
): Promise<WorkbookData> {
  const wb = await loadWorkbook(bytes, opts.name);
  throwIfAborted(opts.signal);
  const date1904 = !!(wb.properties as { date1904?: boolean } | undefined)?.date1904;
  const sheets: SheetData[] = [];
  for (const ws of wb.worksheets) {
    throwIfAborted(opts.signal);
    sheets.push(readSheet(ws, date1904, !!opts.ignorePrintArea));
  }
  return { sheets };
}

/** Garante que a conversão cabe no navegador. */
export function assertCellLimit(sheets: SheetData[]): number {
  const total = sheets.reduce((n, s) => n + s.rows.reduce((m, r) => m + r.length, 0), 0);
  if (total > MAX_CELLS)
    throw new UserError(
      `As abas escolhidas têm ${total.toLocaleString("pt-BR")} células; o limite no navegador é ${MAX_CELLS.toLocaleString("pt-BR")}. Escolha menos abas, defina uma área de impressão ou divida a planilha.`,
      "TOO_MANY_CELLS",
    );
  return total;
}

function readSheet(ws: ExcelJS.Worksheet, date1904: boolean, ignorePrintArea: boolean): SheetData {
  const hidden = ws.state !== undefined && ws.state !== "visible";
  const merges = sheetMerges(ws);
  const area = ignorePrintArea ? null : parseRange(ws.pageSetup?.printArea);
  const maxRow = area?.bottom ?? ws.rowCount;
  const maxCol = area?.right ?? ws.columnCount;
  const minRow = area?.top ?? 1;
  const minCol = area?.left ?? 1;

  const visibleRows: number[] = [];
  for (let r = minRow; r <= maxRow; r++) if (!ws.getRow(r).hidden) visibleRows.push(r);
  const visibleCols: number[] = [];
  for (let c = minCol; c <= maxCol; c++) if (!ws.getColumn(c).hidden) visibleCols.push(c);

  // grade de texto para achar as bordas preenchidas
  const masterOf = new Map<string, MergeBox>();
  for (const m of merges) masterOf.set(`${m.top}:${m.left}`, m);
  const coveredBy = new Map<string, MergeBox>();
  for (const m of merges)
    for (let r = m.top; r <= m.bottom; r++)
      for (let c = m.left; c <= m.right; c++)
        if (r !== m.top || c !== m.left) coveredBy.set(`${r}:${c}`, m);

  const grid: (SheetCell | null)[][] = visibleRows.map((r) => {
    const row = ws.getRow(r);
    return visibleCols.map((c) => {
      if (coveredBy.has(`${r}:${c}`)) return null;
      const cell = row.getCell(c);
      const f = formatCellValue(cell.value, cell.numFmt, date1904);
      const font = cell.font ?? {};
      const fill = cell.fill as
        | { type?: string; pattern?: string; fgColor?: { argb?: string } }
        | undefined;
      const horiz = cell.alignment?.horizontal;
      const align: SheetCell["align"] =
        horiz === "center" || horiz === "centerContinuous"
          ? "center"
          : horiz === "right"
            ? "right"
            : horiz === "left" || horiz === "justify" || horiz === "distributed"
              ? "left"
              : f.boolean
                ? "center"
                : f.numeric
                  ? "right"
                  : undefined;
      const out: SheetCell = { text: f.text };
      if (f.numeric) out.numeric = true;
      if (font.bold) out.bold = true;
      if (font.italic) out.italics = true;
      const color = argbToHex(font.color?.argb);
      if (color && color !== "#000000") out.color = color;
      if (fill?.type === "pattern" && fill.pattern === "solid") {
        const hex = argbToHex(fill.fgColor?.argb);
        if (hex && hex !== "#FFFFFF") out.fill = hex;
      }
      if (align) out.align = align;
      if (f.link) out.link = f.link;
      if (f.rich && f.rich.some((p) => p.bold || p.italics)) out.rich = f.rich;
      return out;
    });
  });

  // spans considerando só linhas/colunas visíveis
  const rowIdx = new Map(visibleRows.map((r, i) => [r, i]));
  const colIdx = new Map(visibleCols.map((c, i) => [c, i]));
  for (const m of merges) {
    const ri = rowIdx.get(m.top);
    const ci = colIdx.get(m.left);
    if (ri === undefined || ci === undefined) continue;
    const cell = grid[ri][ci];
    if (!cell) continue;
    const rs = visibleRows.filter((r) => r >= m.top && r <= m.bottom).length;
    const cs = visibleCols.filter((c) => c >= m.left && c <= m.right).length;
    if (cs > 1) cell.colSpan = cs;
    if (rs > 1) cell.rowSpan = rs;
    if (!cell.align && (cs > 1 || rs > 1) && !cell.numeric) cell.align = "center";
  }

  // bordas vazias (linhas e colunas sem nada visível)
  const filled = (cell: SheetCell | null) => !!cell && cell.text.trim() !== "";
  let top = 0;
  let bottom = grid.length - 1;
  while (top <= bottom && !grid[top].some(filled)) top++;
  while (bottom >= top && !grid[bottom].some(filled)) bottom--;
  let left = 0;
  let right = visibleCols.length - 1;
  const colFilled = (c: number) => grid.slice(top, bottom + 1).some((row) => filled(row[c]));
  while (left <= right && !colFilled(left)) left++;
  while (right >= left && !colFilled(right)) right--;
  // inclui a extensão das mesclas que começam dentro do recorte
  for (let r = top; r <= bottom; r++)
    for (let c = left; c <= right; c++) {
      const cell = grid[r][c];
      if (!cell) continue;
      if (cell.rowSpan) bottom = Math.min(grid.length - 1, Math.max(bottom, r + cell.rowSpan - 1));
      if (cell.colSpan)
        right = Math.min(visibleCols.length - 1, Math.max(right, c + cell.colSpan - 1));
    }

  const rows: SheetCell[][] = [];
  if (top <= bottom && left <= right) {
    for (let r = top; r <= bottom; r++) {
      const out: SheetCell[] = [];
      for (let c = left; c <= right; c++) {
        const cell = grid[r][c];
        if (!cell) {
          out.push({ text: "", covered: true });
          continue;
        }
        const copy = { ...cell };
        if (copy.colSpan) copy.colSpan = Math.min(copy.colSpan, right - c + 1);
        if (copy.rowSpan) copy.rowSpan = Math.min(copy.rowSpan, bottom - r + 1);
        if (copy.colSpan === 1) delete copy.colSpan;
        if (copy.rowSpan === 1) delete copy.rowSpan;
        out.push(copy);
      }
      rows.push(out);
    }
    // células cobertas cujo mestre ficou fora do recorte viram células vazias normais
    fixOrphanCovered(rows);
  }

  const colWidths = visibleCols.slice(left, right + 1).map((c) => {
    const w = ws.getColumn(c).width;
    return typeof w === "number" && w > 0 ? w : 8.43;
  });
  const range =
    rows.length > 0
      ? `${colLetter(visibleCols[left])}${visibleRows[top]}:${colLetter(visibleCols[right])}${visibleRows[bottom]}`
      : "";
  let hasImages = false;
  try {
    hasImages = ws.getImages().length > 0;
  } catch {
    hasImages = false;
  }
  const colLetters = rows.length ? visibleCols.slice(left, right + 1).map(colLetter) : [];
  return {
    name: ws.name,
    hidden,
    rows,
    colWidths: rows.length ? colWidths : [],
    range,
    colLetters,
    usedPrintArea: !!area,
    hasImages,
  };
}

/** Marca como cobertas exatamente as células dentro de um span; o resto fica normal. */
function fixOrphanCovered(rows: SheetCell[][]): void {
  const shouldCover = rows.map((r) => r.map(() => false));
  rows.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell.covered) return;
      const rs = cell.rowSpan ?? 1;
      const cs = cell.colSpan ?? 1;
      for (let i = r; i < r + rs && i < rows.length; i++)
        for (let j = c; j < c + cs && j < row.length; j++)
          if (i !== r || j !== c) shouldCover[i][j] = true;
    }),
  );
  rows.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell.covered && !shouldCover[r][c]) row[c] = { text: "" };
      else if (!cell.covered && shouldCover[r][c]) row[c] = { text: "", covered: true };
    }),
  );
}

// ---------------------------------------------------------------- layout no PDF

export type SheetOrientation = "auto" | DocOrientation;

export interface SheetLayoutOptions {
  pageSize: DocPageSize;
  orientation: SheetOrientation;
  margins: Margins;
  /** Tamanho da fonte em pontos. */
  fontSize: number;
  /** Reduz a fonte para a tabela caber na largura da página. */
  fitWidth: boolean;
  /** Primeira linha em negrito, com fundo e repetida em cada página. */
  headerRow: boolean;
  gridLines: boolean;
  /** Nome da aba como título. */
  sheetTitles: boolean;
  title?: string;
}

export const SHEET_MARGINS = {
  // margens "Normal" do Excel: 1,9 cm em cima/embaixo, 1,8 cm nas laterais
  normais: { top: 1.9 * CM, bottom: 1.9 * CM, left: 1.8 * CM, right: 1.8 * CM },
  // "Estreita": 1,9 cm em cima/embaixo, 0,6 cm nas laterais
  estreitas: { top: 1.9 * CM, bottom: 1.9 * CM, left: 0.64 * CM, right: 0.64 * CM },
} satisfies Record<string, Margins>;

const PAD_X = 3;
const PAD_Y = 1.5;
const MIN_FONT = 4;

/** Largura de uma coluna em pontos (largura do Excel em caracteres, na fonte dada). */
export function columnWidthPt(chars: number, fontSize: number): number {
  return Math.max(6, chars * fontSize * 0.56 + 2);
}

function tableWidth(widths: number[]): number {
  return widths.reduce((s, w) => s + w + 2 * PAD_X, 0) + widths.length * 0.5;
}

export interface SheetPlan {
  sheet: SheetData;
  orientation: DocOrientation;
  fontSize: number;
  /** Blocos de colunas [início, fim) quando a tabela não cabe e o ajuste está desligado. */
  blocks: [number, number][];
  widths: number[];
}

/** Decide orientação, fonte e blocos de colunas de uma aba. */
export function planSheet(sheet: SheetData, o: SheetLayoutOptions): SheetPlan {
  const natural = sheet.colWidths.map((w) => columnWidthPt(w, o.fontSize));
  const naturalW = tableWidth(natural);
  const portrait = contentBox(o.pageSize, "retrato", o.margins).width;
  const landscape = contentBox(o.pageSize, "paisagem", o.margins).width;
  const orientation: DocOrientation =
    o.orientation === "auto" ? (naturalW > portrait ? "paisagem" : "retrato") : o.orientation;
  const avail = orientation === "paisagem" ? landscape : portrait;
  let fontSize = o.fontSize;
  let widths = natural;
  if (o.fitWidth && naturalW > avail) {
    const k = Math.max(MIN_FONT / o.fontSize, avail / naturalW);
    fontSize = Math.round(o.fontSize * k * 10) / 10;
    widths = sheet.colWidths.map((w) => columnWidthPt(w, fontSize));
    // a fonte mínima pode não bastar: encolhe as colunas o que faltar
    const w2 = tableWidth(widths);
    if (w2 > avail) {
      const pads = widths.length * (2 * PAD_X + 0.5);
      const k2 = (avail - pads) / (w2 - pads);
      widths = widths.map((w) => Math.max(4, w * k2));
    }
  }
  const blocks: [number, number][] = [];
  if (tableWidth(widths) <= avail + 0.5) blocks.push([0, widths.length]);
  else {
    let start = 0;
    while (start < widths.length) {
      let end = start + 1;
      while (end < widths.length && tableWidth(widths.slice(start, end + 1)) <= avail) end++;
      blocks.push([start, end]);
      start = end;
    }
    // uma coluna sozinha maior que a página é encolhida
    widths = widths.map((w) => Math.min(w, avail - 2 * PAD_X - 1));
  }
  return { sheet, orientation, fontSize, blocks, widths };
}

function cellNode(cell: SheetCell, header: boolean, fontSize: number): PdfNode {
  if (cell.covered) return {};
  const node: PdfNode = {
    text: cell.rich
      ? cell.rich.map((r) => ({
          text: r.text,
          bold: r.bold || undefined,
          italics: r.italics || undefined,
        }))
      : cell.text,
    fontSize,
  };
  if (cell.bold || header) node.bold = true;
  if (cell.italics) node.italics = true;
  if (cell.color) node.color = cell.color;
  if (cell.fill) node.fillColor = cell.fill;
  else if (header) node.fillColor = "#E8EEF5";
  if (cell.align) node.alignment = cell.align;
  if (cell.link) {
    node.link = cell.link;
    node.color = node.color ?? "#0B57D0";
    node.decoration = "underline";
  }
  if (cell.colSpan) node.colSpan = cell.colSpan;
  if (cell.rowSpan) node.rowSpan = cell.rowSpan;
  return node;
}

function tableNode(plan: SheetPlan, block: [number, number], o: SheetLayoutOptions): PdfNode {
  const [start, end] = block;
  const rows = plan.sheet.rows;
  const sliced = rows.map((row) =>
    row.slice(start, end).map((cell, i) => {
      const c = start + i;
      // span que atravessa o limite do bloco é cortado
      if (cell.colSpan && c + cell.colSpan > end) {
        const copy = { ...cell };
        if (end - c > 1) copy.colSpan = end - c;
        else delete copy.colSpan;
        return copy;
      }
      return { ...cell };
    }),
  );
  // células cobertas por um mestre que ficou em outro bloco viram células vazias
  fixOrphanCovered(sliced);
  const body = sliced.map((row, r) =>
    row.map((cell) => cellNode(cell, o.headerRow && r === 0, plan.fontSize)),
  );
  const firstRowSpan = Math.max(1, ...rows[0].slice(start, end).map((c) => c.rowSpan ?? 1));
  const line = o.gridLines ? 0.5 : 0;
  return {
    table: {
      headerRows: o.headerRow && firstRowSpan <= 3 && rows.length > firstRowSpan ? firstRowSpan : 0,
      dontBreakRows: true,
      widths: plan.widths.slice(start, end),
      body,
    },
    layout: {
      hLineWidth: () => line,
      vLineWidth: () => line,
      hLineColor: () => "#B7BDC6",
      vLineColor: () => "#B7BDC6",
      paddingLeft: () => PAD_X,
      paddingRight: () => PAD_X,
      paddingTop: () => PAD_Y,
      paddingBottom: () => PAD_Y,
    },
    margin: [0, 0, 0, 8],
  };
}

export interface SheetsDocResult {
  docDefinition: PdfNode;
  plans: SheetPlan[];
}

/** Abas já lidas → definição de documento do pdfmake. */
export function sheetsDocDefinition(sheets: SheetData[], o: SheetLayoutOptions): SheetsDocResult {
  const withData = sheets.filter((s) => s.rows.length > 0);
  if (!withData.length)
    throw new UserError(
      "As abas escolhidas estão vazias: não há células preenchidas para converter.",
      "EMPTY_SHEETS",
    );
  const plans = withData.map((s) => planSheet(s, o));
  const content: PdfNode[] = [];
  plans.forEach((plan, i) => {
    const multi = plan.blocks.length > 1;
    plan.blocks.forEach((block, b) => {
      const first = b === 0;
      const heading: string[] = [];
      if (o.sheetTitles) heading.push(plan.sheet.name);
      if (multi)
        heading.push(`colunas ${colLetterRange(plan, block)}${first ? "" : " (continuação)"}`);
      const startsPage = i > 0 || b > 0;
      const head: PdfNode = heading.length
        ? { text: heading.join(" — "), bold: true, fontSize: 12, margin: [0, 0, 0, 6] }
        : { text: "", fontSize: 1 };
      if (startsPage) {
        head.pageBreak = "before";
        head.pageOrientation = plan.orientation;
      }
      content.push(head, tableNode(plan, block, o));
    });
  });
  const first = plans[0];
  const { width, height } = pageDimensions(o.pageSize, "retrato");
  const docDefinition: PdfNode = {
    pageSize: { width, height },
    pageOrientation: first.orientation === "paisagem" ? "landscape" : "portrait",
    pageMargins: pdfmakeMargins(o.margins),
    content,
    defaultStyle: { font: "Roboto", fontSize: o.fontSize, lineHeight: 1.1 },
    info: { title: o.title || undefined, creator: PDF_CREATOR, producer: PDF_CREATOR },
    footer: (current: number, total: number) => ({
      text: `${current} de ${total}`,
      alignment: "center",
      fontSize: 8,
      color: "#666666",
      margin: [0, Math.max(4, o.margins.bottom / 2 - 4), 0, 0],
    }),
  };
  // o pdfmake espera "landscape"/"portrait" nas trocas de orientação
  for (const n of content)
    if (n.pageOrientation)
      n.pageOrientation = n.pageOrientation === "paisagem" ? "landscape" : "portrait";
  return { docDefinition, plans };
}

function colLetterRange(plan: SheetPlan, block: [number, number]): string {
  const l = plan.sheet.colLetters;
  return `${l[block[0]] ?? ""}–${l[block[1] - 1] ?? ""}`;
}
