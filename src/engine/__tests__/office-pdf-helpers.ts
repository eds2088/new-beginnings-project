/** Utilitários de teste (Node) para as conversões Office/HTML → PDF com pdfmake. */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import type { PdfMakeLike } from "@/engine/pdfmake-doc";
import { STD_FONTS } from "../../../tests/unit/helpers";

const require = createRequire(import.meta.url);
const FONT_DIR = fileURLToPath(
  new URL("../../../node_modules/pdfmake/build/fonts/Roboto/", import.meta.url),
);

let cached: PdfMakeLike | null = null;

/** pdfmake (build de servidor) com as fontes Roboto do pacote e sem acesso a URLs. */
export function nodePdfMake(): PdfMakeLike {
  if (cached) return cached;
  const pdfMake = require("pdfmake");
  pdfMake.setFonts({
    Roboto: {
      normal: `${FONT_DIR}Roboto-Regular.ttf`,
      bold: `${FONT_DIR}Roboto-Medium.ttf`,
      italics: `${FONT_DIR}Roboto-Italic.ttf`,
      bolditalics: `${FONT_DIR}Roboto-MediumItalic.ttf`,
    },
  });
  // nenhum download externo; leitura local só das fontes
  pdfMake.setUrlAccessPolicy(() => false);
  pdfMake.setLocalAccessPolicy((path: string) => path.startsWith(FONT_DIR));
  cached = pdfMake as PdfMakeLike;
  return cached;
}

export function jsdomWindow() {
  return new JSDOM("<!doctype html><html><body></body></html>").window;
}

export interface PdfPageText {
  text: string;
  width: number;
  height: number;
  items: { str: string; x: number; y: number; fontSize: number; fontName: string }[];
}

/** Texto (e posições) de cada página, via pdf.js legacy no Node. */
export async function pdfPages(bytes: Uint8Array): Promise<PdfPageText[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), standardFontDataUrl: STD_FONTS });
  const doc = await task.promise;
  const out: PdfPageText[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = tc.items
      .filter((it) => "str" in it)
      .map((it) => {
        const t = it as { str: string; transform: number[]; fontName: string };
        return {
          str: t.str,
          x: t.transform[4],
          y: t.transform[5],
          fontSize: Math.hypot(t.transform[2], t.transform[3]),
          fontName: t.fontName,
        };
      });
    out.push({
      text: items
        .map((i) => i.str)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim(),
      width: vp.width,
      height: vp.height,
      items,
    });
  }
  await task.destroy();
  return out;
}
