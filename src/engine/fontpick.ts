import fontkit from "@pdf-lib/fontkit";
import { StandardFonts, type PDFDocument, type PDFFont } from "pdf-lib";
import { embedUnicodeFont, fontBytes, isWinAnsi, type FontStyle } from "./fonts";

/**
 * Escolha de fonte para textos gerados (carimbos, numeração, texto para PDF):
 * fontes padrão do PDF (Helvetica/Courier, sem incorporar nada) quando o texto cabe
 * na codificação WinAnsi; caso contrário, Roboto incorporada (subconjunto) com
 * suporte a Unicode. Caracteres que nem a Roboto tem (ex.: emojis) são trocados.
 */

export type FontFamily = "Helvetica" | "Courier" | "Roboto";

export interface PickedFont {
  font: PDFFont;
  family: FontFamily;
  /** Caracteres sem desenho na fonte escolhida (precisam ser substituídos). */
  missing: Set<string>;
  /** Monoespaçada foi pedida mas não pôde ser usada (texto fora do WinAnsi). */
  monospaceUnavailable: boolean;
}

/** Remove caracteres de controle (mantém \n, \t e \f). */
export function stripControlChars(text: string): string {
  // eslint-disable-next-line no-control-regex -- remoção intencional de caracteres de controle
  return text.replace(/[\u0000-\u0008\u000b\u000e-\u001f\u007f-\u009f\u200b\ufeff]/g, "");
}

const glyphCache = new Map<FontStyle, Promise<{ has: (cp: number) => boolean }>>();

function unicodeGlyphs(style: FontStyle) {
  let p = glyphCache.get(style);
  if (!p) {
    p = fontBytes(style).then((bytes) => {
      const f = fontkit.create(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
      return { has: (cp: number) => f.hasGlyphForCodePoint(cp) };
    });
    p.catch(() => glyphCache.delete(style));
    glyphCache.set(style, p);
  }
  return p;
}

function standardFor(style: FontStyle, monospace: boolean): StandardFonts {
  if (monospace) return style === "bold" ? StandardFonts.CourierBold : StandardFonts.Courier;
  switch (style) {
    case "bold":
      return StandardFonts.HelveticaBold;
    case "italic":
      return StandardFonts.HelveticaOblique;
    case "boldItalic":
      return StandardFonts.HelveticaBoldOblique;
    default:
      return StandardFonts.Helvetica;
  }
}

/**
 * Escolhe e incorpora a fonte adequada para `text` (pode ser a concatenação de todos os
 * textos que serão desenhados com ela).
 */
export async function pickFont(
  doc: PDFDocument,
  text: string,
  opts: { style?: FontStyle; monospace?: boolean } = {},
): Promise<PickedFont> {
  const style = opts.style ?? "regular";
  const monospace = !!opts.monospace;
  const clean = text.replace(/[\n\t\f]/g, "");
  if (isWinAnsi(clean)) {
    const font = await doc.embedFont(standardFor(style, monospace));
    try {
      font.encodeText(clean);
      return {
        font,
        family: monospace ? "Courier" : "Helvetica",
        missing: new Set(),
        monospaceUnavailable: false,
      };
    } catch {
      // algum caractere não é codificável na fonte padrão: cai para a Roboto
    }
  }
  const font = await embedUnicodeFont(doc, style);
  const glyphs = await unicodeGlyphs(style);
  const missing = new Set<string>();
  for (const ch of new Set(Array.from(clean))) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0x20 || cp === 0xa0) continue;
    if (!glyphs.has(cp)) missing.add(ch);
  }
  return { font, family: "Roboto", missing, monospaceUnavailable: monospace };
}

/** Partes invisíveis de emojis: "zero width joiner" e seletores de variação. */
const INVISIBLE_JOINERS = new Set(["\u200d", "\ufe0e", "\ufe0f"]);

/** Substitui caracteres sem desenho na fonte por `replacement`. */
export function replaceMissing(text: string, missing: Set<string>, replacement = "?"): string {
  if (missing.size === 0) return text;
  let out = "";
  for (const ch of text) {
    if (!missing.has(ch)) out += ch;
    // seletores de variação e "zero width joiner" (partes de emojis) somem sem deixar "?"
    else if (!INVISIBLE_JOINERS.has(ch)) out += replacement;
  }
  return out;
}
