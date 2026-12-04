import { PDFDocument } from "pdf-lib";
import { Errors, UserError } from "@/lib/errors";

/**
 * Funções isomórficas (navegador e Node) sobre pdf-lib.
 * Nada aqui pode depender de DOM — isso permite testar o motor no Vitest.
 */

const PDF_HEADER = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

export function looksLikePdf(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length - PDF_HEADER.length, 1024);
  for (let i = 0; i <= limit; i++) {
    let ok = true;
    for (let j = 0; j < PDF_HEADER.length; j++) {
      if (bytes[i + j] !== PDF_HEADER[j]) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

export interface LoadOptions {
  /** Nome do arquivo para mensagens de erro. */
  name?: string;
  /** Carregar mesmo se criptografado (somente leitura de estrutura; conteúdo continua cifrado). */
  ignoreEncryption?: boolean;
  /** Atualizar metadados de modificação ao salvar (padrão: false, preserva os originais). */
  updateMetadata?: boolean;
}

/** Carrega um PDF com erros traduzidos para o usuário. */
export async function loadPdf(bytes: Uint8Array, opts: LoadOptions = {}): Promise<PDFDocument> {
  if (bytes.length === 0) throw Errors.empty(opts.name);
  if (!looksLikePdf(bytes)) throw Errors.notPdf(opts.name);
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, {
      ignoreEncryption: opts.ignoreEncryption ?? false,
      updateMetadata: opts.updateMetadata ?? false,
      throwOnInvalidObject: false,
    });
  } catch (err) {
    const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
    if (/encrypt/i.test(msg)) throw Errors.encrypted(opts.name);
    if (err instanceof UserError) throw err;
    throw Errors.invalidPdf(opts.name);
  }
  // o parser do pdf-lib é tolerante: um arquivo sem páginas válidas é tratado como corrompido
  let pages = 0;
  try {
    pages = doc.getPageCount();
  } catch {
    pages = 0;
  }
  if (pages === 0) throw Errors.invalidPdf(opts.name);
  return doc;
}

/** Verifica se o PDF está criptografado sem lançar erro. */
export async function isEncrypted(bytes: Uint8Array): Promise<boolean> {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    return doc.isEncrypted;
  } catch {
    return false;
  }
}

export async function savePdf(
  doc: PDFDocument,
  opts: { objectStreams?: boolean } = {},
): Promise<Uint8Array> {
  return doc.save({ useObjectStreams: opts.objectStreams ?? true, addDefaultPage: false });
}

export async function pageCount(bytes: Uint8Array, name?: string): Promise<number> {
  const doc = await loadPdf(bytes, { name, ignoreEncryption: true });
  return doc.getPageCount();
}

/** Copia um subconjunto de páginas (índices 0-based, na ordem dada) para um novo documento. */
export async function copyPagesToNew(src: PDFDocument, indices: number[]): Promise<PDFDocument> {
  const out = await PDFDocument.create();
  const pages = await out.copyPages(src, indices);
  for (const p of pages) out.addPage(p);
  return out;
}
