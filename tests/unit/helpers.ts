import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { fileURLToPath } from "node:url";

export const STD_FONTS = fileURLToPath(
  new URL("../../node_modules/pdfjs-dist/standard_fonts/", import.meta.url),
);

/** Gera um PDF de teste com N páginas, cada uma com o texto "Página i" (Helvetica). */
export async function makePdf(
  pages: number,
  opts: { size?: [number, number]; label?: string; title?: string; author?: string } = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const page = doc.addPage(opts.size ?? [595, 842]);
    page.drawText(`${opts.label ?? "Pagina"} ${i}`, {
      x: 72,
      y: page.getHeight() - 100,
      size: 24,
      font,
      color: rgb(0, 0, 0),
    });
  }
  if (opts.title) doc.setTitle(opts.title);
  if (opts.author) doc.setAuthor(opts.author);
  return doc.save();
}

/** Lê o texto "label N" desenhado por makePdf, via conteúdo bruto (sem pdf.js). */
export async function pageLabels(bytes: Uint8Array): Promise<string[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: bytes.slice(),
    standardFontDataUrl: STD_FONTS,
  });
  const doc = await task.promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    out.push(
      tc.items
        .map((it) => ("str" in it ? it.str : ""))
        .join("")
        .trim(),
    );
  }
  await task.destroy();
  return out;
}
