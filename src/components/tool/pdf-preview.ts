import type { PDFDocumentProxy } from "pdfjs-dist";
import { openPdfjs, renderPage, canvasToBlob, releaseCanvas } from "@/lib/pdf/pdfjs";
import { readBytes } from "@/lib/files";

/** Cache de documentos pdf.js por arquivo (miniaturas reutilizam o mesmo documento). */
const docs = new Map<string, Promise<PDFDocumentProxy>>();
const thumbs = new Map<string, Promise<string>>();

export function getPreviewDoc(
  key: string,
  blob: Blob,
  password?: string,
): Promise<PDFDocumentProxy> {
  let p = docs.get(key);
  if (!p) {
    p = readBytes(blob).then((b) => openPdfjs(b, { password }));
    p.catch(() => docs.delete(key));
    docs.set(key, p);
  }
  return p;
}

/** URL (object URL) da miniatura de uma página (1-based). */
export function getThumbnail(key: string, blob: Blob, page: number, width = 220): Promise<string> {
  const tk = `${key}#${page}@${width}`;
  let p = thumbs.get(tk);
  if (!p) {
    p = getPreviewDoc(key, blob).then(async (doc) => {
      const canvas = await renderPage(doc, page, {
        maxWidth: width * (window.devicePixelRatio > 1 ? 2 : 1),
      });
      const out = await canvasToBlob(canvas, "image/jpeg", 0.8);
      releaseCanvas(canvas);
      return URL.createObjectURL(out);
    });
    p.catch(() => thumbs.delete(tk));
    thumbs.set(tk, p);
  }
  return p;
}

export function releasePreview(key: string): void {
  const d = docs.get(key);
  if (d) {
    void d.then((doc) => doc.loadingTask.destroy()).catch(() => undefined);
    docs.delete(key);
  }
  for (const [k, v] of thumbs) {
    if (k.startsWith(`${key}#`)) {
      void v.then((url) => URL.revokeObjectURL(url)).catch(() => undefined);
      thumbs.delete(k);
    }
  }
}
