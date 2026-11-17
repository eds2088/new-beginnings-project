import fontkit from "@pdf-lib/fontkit";
import type { PDFDocument, PDFFont } from "pdf-lib";

/**
 * Fonte Unicode (Roboto) para textos gerados com acentos e símbolos que a
 * Helvetica padrão (WinAnsi) não cobre. No navegador vem de /vendor/fonts;
 * nos testes (Node) o loader é substituído em tests/unit/setup.ts.
 */
export type FontStyle = "regular" | "bold" | "italic" | "boldItalic";

const FILES: Record<FontStyle, string> = {
  regular: "Roboto-Regular.ttf",
  bold: "Roboto-Medium.ttf",
  italic: "Roboto-Italic.ttf",
  boldItalic: "Roboto-MediumItalic.ttf",
};

let fontLoader: (file: string) => Promise<ArrayBuffer | Uint8Array> = async (file) => {
  const res = await fetch(`/vendor/fonts/${file}`);
  if (!res.ok) throw new Error(`Fonte indisponível: ${file}`);
  return res.arrayBuffer();
};
const cache = new Map<string, Promise<ArrayBuffer | Uint8Array>>();

export function setFontLoader(loader: (file: string) => Promise<ArrayBuffer | Uint8Array>): void {
  fontLoader = loader;
  cache.clear();
}

export function fontBytes(style: FontStyle = "regular"): Promise<ArrayBuffer | Uint8Array> {
  const file = FILES[style];
  let p = cache.get(file);
  if (!p) {
    p = fontLoader(file);
    p.catch(() => cache.delete(file));
    cache.set(file, p);
  }
  return p;
}

/** Incorpora a Roboto (subconjunto) no documento. */
export async function embedUnicodeFont(doc: PDFDocument, style: FontStyle = "regular"): Promise<PDFFont> {
  doc.registerFontkit(fontkit);
  return doc.embedFont(await fontBytes(style), { subset: true });
}

/** Verdadeiro se o texto cabe na codificação WinAnsi (Helvetica padrão). */
export function isWinAnsi(text: string): boolean {
  // Latin-1 + caracteres extras do cp1252 (aspas tipográficas, travessão, €, …)
  // eslint-disable-next-line no-control-regex -- validação de faixa de caracteres
  return /^[\u0000-ÿ–—‘’‚“”„†‡•…‰‹›€™ŒœŠšŸŽžƒˆ˜]*$/.test(
    text,
  );
}
