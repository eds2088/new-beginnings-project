/**
 * Extração de texto no navegador para as ferramentas de IA (o arquivo não é enviado).
 * PDF: pdf.js por página. DOCX: mammoth (texto bruto, dividido em blocos). TXT: UTF-8/Windows-1252.
 */
import type { PageText } from "./contract";
import type { InputFile } from "@/tools/types";
import { readBytes } from "@/lib/files";
import { UserError } from "@/lib/errors";

export function decodeText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^\ufeff/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Divide um texto longo em "páginas" de ~3.000 caracteres (para DOCX/TXT, que não têm páginas fixas). */
export function splitPseudoPages(text: string, size = 3000): PageText[] {
  const out: PageText[] = [];
  const paras = text.split(/\n/);
  let cur = "";
  for (const p of paras) {
    if ((cur + "\n" + p).length > size && cur) {
      out.push({ page: out.length + 1, text: cur });
      cur = "";
    }
    cur = cur ? `${cur}\n${p}` : p;
  }
  if (cur.trim()) out.push({ page: out.length + 1, text: cur });
  return out;
}

export async function extractDocumentText(
  f: InputFile,
  onProgress?: (x: number) => void,
  signal?: AbortSignal,
): Promise<{ pages: PageText[]; realPages: boolean }> {
  const bytes = await readBytes(f.file);
  if (f.kind === "pdf") {
    const { openPdfjs, extractText } = await import("@/lib/pdf/pdfjs");
    const doc = await openPdfjs(bytes, { name: f.name });
    try {
      const pages = await extractText(doc, { onProgress, signal });
      return { pages: pages.map((p) => ({ page: p.page, text: p.text })), realPages: true };
    } finally {
      void doc.loadingTask.destroy();
    }
  }
  if (f.kind === "docx") {
    const mammoth = await import("mammoth");
    const r = await mammoth.extractRawText({ arrayBuffer: bytes.slice().buffer });
    return { pages: splitPseudoPages(r.value), realPages: false };
  }
  if (f.kind === "txt") return { pages: splitPseudoPages(decodeText(bytes)), realPages: false };
  throw new UserError(`O formato de "${f.name}" não é aceito aqui.`, "UNSUPPORTED");
}
