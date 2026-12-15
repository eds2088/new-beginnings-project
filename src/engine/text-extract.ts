/**
 * Montagem do texto extraído de PDFs (isomórfico, sem DOM).
 * Recebe o texto de cada página já reconstruído em linhas (pdf.js + itemsToText)
 * e gera o .txt final: com ou sem marcadores de página, linhas originais ou parágrafos.
 */

export type TextLayout = "paragrafos" | "linhas";

export interface BuildTextOptions {
  /** Insere "--- Página N ---" antes do texto de cada página. */
  markPages: boolean;
  layout: TextLayout;
}

/** Normaliza o texto de uma página: NFC, quebras \n, sem caracteres invisíveis/de controle. */
export function cleanPageText(s: string): string {
  return (
    s
      .normalize("NFC")
      .replace(/\r\n?/g, "\n")
      .replace(/[\u00a0\u2007\u202f]/g, " ")
      // hífen condicional, espaços de largura zero e BOM
      .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "")
      // eslint-disable-next-line no-control-regex -- remove controles, exceto \t e \n
      .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
      .replace(/[ ]+$/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

/** Início de item de lista: "•", "-", "1.", "2)", "a)", "IV." … */
const LIST_START =
  /^(?:[•·▪◦‣●○■□➢►✓✔*–—-]\s|\(?\d{1,3}[.)]\s|\(?[a-zA-Z][.)]\s|[IVXLC]{1,6}[.)-]\s)/;

function typicalWidth(lines: string[]): number {
  const lens = lines
    .map((l) => l.trim().length)
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  if (lens.length === 0) return 0;
  return lens[Math.min(lens.length - 1, Math.floor(lens.length * 0.8))];
}

function joinLine(paragraph: string, line: string): string {
  // palavra hifenizada no fim da linha: junta sem espaço e mantém o hífen
  // (em português o hífen pode ser parte da palavra: "guarda-chuva", "faça-se")
  if (/\p{L}-$/u.test(paragraph) && /^\p{Ll}/u.test(line)) return paragraph + line;
  return `${paragraph} ${line}`;
}

/**
 * Junta as linhas quebradas pelo layout em parágrafos. Uma linha é emendada na anterior
 * quando a anterior ocupa quase toda a largura (quebra automática). Linhas curtas
 * (fim de parágrafo, endereços, títulos), itens de lista e linhas com colunas (tabulação)
 * ficam separadas. Parágrafos são separados por uma linha em branco.
 */
export function joinParagraphs(text: string): string {
  const lines = text.split("\n");
  const width = typicalWidth(lines);
  const out: string[] = [];
  let para: string | null = null;
  let prev = "";
  const flush = () => {
    if (para !== null && para.trim()) out.push(para.trim());
    para = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flush();
      prev = "";
      continue;
    }
    const prevFull = width >= 40 && prev.length >= width * 0.7;
    const table = raw.includes("\t") || prev.includes("\t");
    if (para !== null && prevFull && !table && !LIST_START.test(line)) para = joinLine(para, line);
    else {
      flush();
      para = raw.includes("\t") ? raw.replace(/^\s+|\s+$/g, "") : line;
    }
    prev = line;
  }
  flush();
  return out.join("\n\n");
}

/** Texto final do .txt a partir do texto de cada página. */
export function buildText(pages: string[], opts: BuildTextOptions): string {
  const blocks: string[] = [];
  pages.forEach((raw, i) => {
    let t = cleanPageText(raw);
    if (opts.layout === "paragrafos") t = joinParagraphs(t);
    if (opts.markPages)
      blocks.push(t ? `--- Página ${i + 1} ---\n\n${t}` : `--- Página ${i + 1} ---`);
    else if (t) blocks.push(t);
  });
  return blocks.join("\n\n").concat(blocks.length ? "\n" : "");
}

export interface TextAnalysis {
  /** caracteres visíveis (sem espaços) */
  chars: number;
  words: number;
  pages: number;
  /** páginas (1-based) praticamente sem texto selecionável */
  emptyPages: number[];
  /** nenhum caractere encontrado */
  noText: boolean;
  /** muito pouco texto por página: provavelmente digitalizado (imagem) */
  likelyScanned: boolean;
}

/** Avalia se o PDF tem texto de verdade ou é uma digitalização (precisa de OCR). */
export function analyzeText(pages: string[]): TextAnalysis {
  let chars = 0;
  let words = 0;
  const emptyPages: number[] = [];
  pages.forEach((t, i) => {
    const visible = t.replace(/\s+/g, "").length;
    chars += visible;
    words += t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    if (visible < 3) emptyPages.push(i + 1);
  });
  const n = Math.max(1, pages.length);
  return {
    chars,
    words,
    pages: pages.length,
    emptyPages,
    noText: chars === 0,
    likelyScanned: chars > 0 && chars / n < 25,
  };
}
