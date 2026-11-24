import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import { savePdf } from "./pdf";
import { pickFont, replaceMissing, stripControlChars, type FontFamily } from "./fontpick";
import { UserError, throwIfAborted } from "@/lib/errors";

/**
 * Texto simples → PDF (isomórfico, sem DOM).
 * Quebra de linha por palavra (palavras longas demais são partidas), tabulações,
 * linhas em branco preservadas, quebra de página automática e por caractere de
 * "nova página" (\f). Fonte padrão do PDF (Helvetica/Courier) quando o texto cabe no
 * WinAnsi; caso contrário, Roboto incorporada com suporte a Unicode.
 */

export type TextPageSize = "A4" | "Carta";

/** Tamanhos em pontos (1 pt = 1/72 pol.). */
export const TEXT_PAGE_SIZES: Record<TextPageSize, [number, number]> = {
  A4: [595.28, 841.89],
  Carta: [612, 792],
};

export const CM = 72 / 2.54;

export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface TextToPdfOptions {
  pageSize?: TextPageSize;
  /** Margens em pontos (um número = todas iguais). */
  margins?: number | Margins;
  /** Tamanho da fonte em pontos. */
  fontSize?: number;
  /** Espaçamento entre linhas (múltiplo do tamanho da fonte). */
  lineHeight?: number;
  /** Fonte monoespaçada (Courier) — bom para código e tabelas feitas com espaços. */
  monospace?: boolean;
  /** Largura da tabulação, em espaços. */
  tabSize?: number;
  /** Título gravado nas propriedades do PDF. */
  title?: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

export interface TextToPdfResult {
  bytes: Uint8Array;
  pageCount: number;
  /** Linhas desenhadas (após a quebra automática). */
  lineCount: number;
  font: FontFamily;
  warnings: string[];
}

/** Limite de caracteres para não travar o navegador. */
export const MAX_TEXT_CHARS = 5_000_000;

/** Normaliza quebras de linha (\r\n, \r → \n) e remove BOM e caracteres de controle. */
export function normalizeText(text: string): string {
  return stripControlChars(
    text
      .replace(/^\ufeff/, "")
      .replace(/\r\n?/g, "\n")
      .replace(/[\u2028\u2029]/g, "\n"),
  );
}

/** Troca tabulações por espaços até a próxima parada (múltiplo de `tabSize` colunas). */
export function expandTabs(line: string, tabSize = 4): string {
  if (!line.includes("\t")) return line;
  let out = "";
  let col = 0;
  for (const ch of line) {
    if (ch === "\t") {
      const n = tabSize - (col % tabSize);
      out += " ".repeat(n);
      col += n;
    } else {
      out += ch;
      col++;
    }
  }
  return out;
}

/**
 * Quebra uma linha (sem \n) para caber em `maxWidth`. Preserva o recuo inicial e
 * os espaços internos; descarta espaços no ponto de quebra; parte palavras maiores que
 * a linha. `measure` devolve a largura de um trecho.
 */
export function wrapLine(line: string, maxWidth: number, measure: (s: string) => number): string[] {
  if (line.trim() === "") return [""];
  const tokens = line.match(/\s+|\S+/g) ?? [];
  const lines: string[] = [];
  let cur = "";
  let curW = 0;
  let pending = ""; // espaços aguardando a próxima palavra
  let pendingW = 0;
  const flush = () => {
    lines.push(cur);
    cur = "";
    curW = 0;
  };
  tokens.forEach((tok, idx) => {
    if (/^\s/.test(tok)) {
      if (idx === 0) {
        // recuo do começo da linha (limitado a metade da largura útil). Mede caractere a
        // caractere (linear): recuos enormes não podem travar o navegador.
        const chars = Array.from(tok);
        let keep = chars.length;
        let w = 0;
        while (keep > 0) {
          const cw = measure(chars[keep - 1]);
          if (w + cw > maxWidth / 2) break;
          w += cw;
          keep--;
        }
        cur = chars.slice(keep).join("");
        curW = w;
      } else if (cur !== "") {
        pending = tok;
        pendingW = measure(tok);
      }
      return;
    }
    const w = measure(tok);
    if (curW + pendingW + w <= maxWidth + 0.01) {
      cur += pending + tok;
      curW += pendingW + w;
      pending = "";
      pendingW = 0;
      return;
    }
    pending = "";
    pendingW = 0;
    if (cur.trim() !== "") flush();
    else if (cur !== "" && curW + w > maxWidth) {
      // só havia recuo e a palavra não cabe junto: começa sem recuo
      cur = "";
      curW = 0;
    }
    if (curW + w <= maxWidth + 0.01) {
      cur += tok;
      curW += w;
      return;
    }
    // palavra maior que a linha inteira: parte por caractere
    for (const ch of Array.from(tok)) {
      const cw = measure(ch);
      if (curW + cw > maxWidth + 0.01 && cur !== "") flush();
      cur += ch;
      curW += cw;
    }
  });
  if (cur !== "" || lines.length === 0) lines.push(cur);
  return lines.map((l) => l.trimEnd());
}

function resolveMargins(m: TextToPdfOptions["margins"]): Margins {
  if (typeof m === "number") return { top: m, right: m, bottom: m, left: m };
  return m ?? { top: 2.5 * CM, right: 2.5 * CM, bottom: 2.5 * CM, left: 2.5 * CM };
}

function tick(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}

/** Medidor com cache (a fonte Unicode mede via fontkit, que é mais lento). */
function measurer(font: PDFFont, size: number): (s: string) => number {
  const cache = new Map<string, number>();
  return (s) => {
    let w = cache.get(s);
    if (w === undefined) {
      w = font.widthOfTextAtSize(s, size);
      if (cache.size < 50_000) cache.set(s, w);
    }
    return w;
  };
}

export async function textToPdf(
  input: string,
  opts: TextToPdfOptions = {},
): Promise<TextToPdfResult> {
  if (input.length > MAX_TEXT_CHARS)
    throw new UserError(
      `O texto é grande demais para converter no navegador (mais de ${(MAX_TEXT_CHARS / 1_000_000).toLocaleString("pt-BR")} milhões de caracteres). Divida em partes menores.`,
      "TEXT_TOO_LARGE",
    );
  const text = normalizeText(input);
  if (text.replace(/[\s\f]/g, "") === "")
    throw new UserError("Não há texto para converter: o conteúdo está vazio.", "NO_TEXT");

  const [pw, ph] = TEXT_PAGE_SIZES[opts.pageSize ?? "A4"];
  const margins = resolveMargins(opts.margins);
  const size = Math.max(6, Math.min(48, opts.fontSize ?? 11));
  const leading = size * Math.max(1, Math.min(3, opts.lineHeight ?? 1.4));
  const tabSize = Math.max(1, Math.min(16, Math.trunc(opts.tabSize ?? 4)));
  const maxWidth = pw - margins.left - margins.right;
  if (maxWidth < size * 4 || ph - margins.top - margins.bottom < leading)
    throw new UserError("As margens são grandes demais para o tamanho da página.", "MARGINS");

  const doc = await PDFDocument.create();
  if (opts.title) doc.setTitle(opts.title);
  doc.setLanguage("pt-BR");
  const picked = await pickFont(doc, text, { monospace: opts.monospace });
  const warnings: string[] = [];
  if (picked.monospaceUnavailable)
    warnings.push(
      "O texto tem caracteres que a fonte monoespaçada padrão não cobre; usamos a Roboto, que não é monoespaçada (alinhamentos feitos com espaços podem mudar).",
    );
  if (picked.missing.size)
    warnings.push(
      `Alguns caracteres (${Array.from(picked.missing).slice(0, 12).join(" ")}) não existem na fonte e foram trocados por “?”.`,
    );
  const font = picked.font;
  const measure = measurer(font, size);
  const ascent = font.heightAtSize(size, { descender: false });
  const color = rgb(0, 0, 0);

  const top = ph - margins.top - ascent;
  const bottom = margins.bottom + (font.heightAtSize(size) - ascent);
  let page = doc.addPage([pw, ph]);
  let y = top;
  let lineCount = 0;
  let pageHasContent = false;

  const newPage = () => {
    page = doc.addPage([pw, ph]);
    y = top;
    pageHasContent = false;
  };

  // linhas em branco no fim não geram páginas vazias
  // (trimEnd é linear; a regex /\s+$/ é quadrática em sequências longas de espaços)
  const source = replaceMissing(text, picked.missing).trimEnd().split("\n");
  for (let i = 0; i < source.length; i++) {
    if (i % 400 === 399) {
      throwIfAborted(opts.signal);
      opts.onProgress?.(i / source.length);
      await tick();
    }
    // \f (nova página) dentro da linha: quebra a página nesse ponto
    const segments = source[i].split("\f");
    for (let s = 0; s < segments.length; s++) {
      if (s > 0 && pageHasContent) newPage();
      if (segments.length > 1 && segments[s] === "") continue;
      const wrapped = wrapLine(expandTabs(segments[s], tabSize), maxWidth, measure);
      for (const line of wrapped) {
        // uma única linha gigante (sem \n) também precisa ceder a vez e aceitar cancelamento
        if (lineCount % 2000 === 1999) {
          throwIfAborted(opts.signal);
          await tick();
        }
        if (y < bottom - 0.01 && pageHasContent) newPage();
        if (line !== "") page.drawText(line, { x: margins.left, y, size, font, color });
        pageHasContent = true;
        y -= leading;
        lineCount++;
      }
    }
  }
  throwIfAborted(opts.signal);
  const bytes = await savePdf(doc);
  opts.onProgress?.(1);
  return { bytes, pageCount: doc.getPageCount(), lineCount, font: picked.family, warnings };
}

// ───────────────────────── leitura de .txt ─────────────────────────

export type TextEncodingName = "utf-8" | "utf-16le" | "utf-16be" | "windows-1252";

export interface DecodedText {
  text: string;
  encoding: TextEncodingName;
}

/**
 * Decodifica bytes de um .txt: BOM UTF-8/UTF-16, depois UTF-8 estrito e, se houver
 * sequência inválida, Windows-1252 (arquivos antigos do Bloco de Notas no Brasil).
 */
export function decodeTextBytes(bytes: Uint8Array): DecodedText {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf)
    return { text: new TextDecoder("utf-8").decode(bytes.subarray(3)), encoding: "utf-8" };
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe)
    return { text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), encoding: "utf-16le" };
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff)
    return { text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), encoding: "utf-16be" };
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "utf-8" };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(bytes), encoding: "windows-1252" };
  }
}
