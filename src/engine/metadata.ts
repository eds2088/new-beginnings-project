import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
} from "pdf-lib";
import { Errors, UserError, throwIfAborted } from "@/lib/errors";
import { loadPdf, looksLikePdf } from "./pdf";
import { optimizeStructure } from "./qpdf";
import { stripJpegExif } from "./exif";
import {
  formatPdfDate,
  nameTreeEntries,
  readDocInfo,
  readXmp,
  textOf,
  type DocInfo,
} from "./inspect";

/**
 * Remover metadados (isomórfico, sem DOM).
 * Apaga o dicionário Info (título, autor, software, datas, campos extras) e os streams XMP,
 * e opcionalmente anexos, JavaScript, comentários, marcadores e dados EXIF das fotos.
 * O arquivo é reescrito pelo qpdf para que objetos órfãos (versões antigas dos metadados
 * deixadas por edições incrementais) não continuem dentro do PDF.
 */

const N = (k: string) => PDFName.of(k);

export interface MetadataSummary {
  info: DocInfo;
  /** há XMP no catálogo ou em outros objetos (páginas, imagens) */
  xmpStreams: number;
  attachments: number;
  javascript: boolean;
  /** anotações de comentário (notas, destaques, desenhos…), sem contar links e campos */
  comments: number;
  bookmarks: boolean;
  /** fotos JPEG com bloco EXIF/XMP embutido */
  jpegWithExif: number;
  pageCount: number;
}

export interface StripOptions {
  attachments?: boolean;
  javascript?: boolean;
  comments?: boolean;
  bookmarks?: boolean;
  /** remove blocos EXIF/XMP (GPS, câmera) de dentro das fotos JPEG, sem recomprimir */
  exif?: boolean;
  name?: string;
  signal?: AbortSignal;
}

export interface StripResult {
  bytes: Uint8Array;
  pageCount: number;
  removed: {
    infoFields: number;
    xmpStreams: number;
    attachments: number;
    javascript: number;
    comments: number;
    bookmarks: boolean;
    exifImages: number;
    pieceInfo: number;
  };
}

/** Anotações que NÃO são comentários (mantidas mesmo com "remover comentários"). */
const NON_COMMENT_ANNOTS = new Set([
  "Link",
  "Widget",
  "Screen",
  "Movie",
  "Sound",
  "3D",
  "RichMedia",
  "PrinterMark",
  "TrapNet",
  "Watermark",
]);

function dictOf(context: PDFContext, obj: PDFObject | undefined): PDFDict | undefined {
  const o = obj instanceof PDFRef ? context.lookup(obj) : obj;
  if (o instanceof PDFDict) return o;
  if (o instanceof PDFStream) return o.dict;
  return undefined;
}

function nameOf(obj: PDFObject | undefined): string | undefined {
  return obj instanceof PDFName ? obj.decodeText() : undefined;
}

/** Todos os dicionários do documento (objetos indiretos e streams). */
function allDicts(context: PDFContext): PDFDict[] {
  const out: PDFDict[] = [];
  for (const [, obj] of context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict) out.push(obj);
    else if (obj instanceof PDFStream) out.push(obj.dict);
  }
  return out;
}

function isJsAction(context: PDFContext, obj: PDFObject | undefined): boolean {
  const d = dictOf(context, obj);
  if (!d) return false;
  return nameOf(d.get(N("S"))) === "JavaScript" || d.get(N("JS")) !== undefined;
}

function hasExif(jpeg: Uint8Array): boolean {
  return stripJpegExif(jpeg).length !== jpeg.length;
}

function jpegImages(context: PDFContext): PDFRawStream[] {
  const out: PDFRawStream[] = [];
  for (const [, obj] of context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    if (nameOf(obj.dict.get(N("Subtype"))) !== "Image") continue;
    const f = obj.dict.get(N("Filter"));
    const filter =
      f instanceof PDFName
        ? f.decodeText()
        : f instanceof PDFArray && f.size() === 1
          ? nameOf(f.get(0))
          : undefined;
    if (filter === "DCTDecode") out.push(obj);
  }
  return out;
}

function commentAnnots(doc: PDFDocument): number {
  let n = 0;
  for (const p of doc.getPages()) {
    const arr = p.node.lookup(N("Annots"));
    if (!(arr instanceof PDFArray)) continue;
    for (const a of arr.asArray()) {
      const st = nameOf(dictOf(doc.context, a)?.get(N("Subtype")));
      if (!st || !NON_COMMENT_ANNOTS.has(st)) n++;
    }
  }
  return n;
}

/** Resumo do que existe no arquivo (para mostrar antes de remover). */
export async function readMetadata(bytes: Uint8Array, name?: string): Promise<MetadataSummary> {
  const doc = await loadPdf(bytes, { name });
  const context = doc.context;
  const names = dictOf(context, doc.catalog.get(N("Names")));
  const attachments = names ? nameTreeEntries(context, names.get(N("EmbeddedFiles"))).length : 0;
  const fileAnnots = doc
    .getPages()
    .flatMap((p) => {
      const arr = p.node.lookup(N("Annots"));
      return arr instanceof PDFArray ? arr.asArray() : [];
    })
    .filter((a) => nameOf(dictOf(context, a)?.get(N("Subtype"))) === "FileAttachment").length;
  const dicts = allDicts(context);
  const javascript =
    (names ? nameTreeEntries(context, names.get(N("JavaScript"))).length > 0 : false) ||
    dicts.some((d) => isJsAction(context, d));
  return {
    info: readDocInfo(doc),
    xmpStreams: dicts.filter((d) => d.get(N("Metadata")) !== undefined).length,
    attachments: attachments + fileAnnots,
    javascript,
    comments: commentAnnots(doc),
    bookmarks: doc.catalog.get(N("Outlines")) !== undefined,
    jpegWithExif: jpegImages(context).filter((s) => hasExif(s.contents)).length,
    pageCount: doc.getPageCount(),
  };
}

/** Campos do Info em pt-BR (para exibição). */
export function describeInfo(info: DocInfo): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  const add = (label: string, value: string | null) => value && rows.push({ label, value });
  add("Título", info.title);
  add("Autor", info.author);
  add("Assunto", info.subject);
  add("Palavras-chave", info.keywords);
  add("Aplicativo de criação", info.creator);
  add("Gerado por", info.producer);
  if (info.creationDate) add("Criado em", formatPdfDate(info.creationDate));
  if (info.modDate) add("Modificado em", formatPdfDate(info.modDate));
  for (const c of info.custom) add(c.key, c.value);
  return rows;
}

/** Remove os metadados e o que mais for pedido. Devolve um PDF novo. */
export async function stripMetadata(
  input: Uint8Array,
  opts: StripOptions = {},
): Promise<StripResult> {
  if (input.length === 0) throw Errors.empty(opts.name);
  if (!looksLikePdf(input)) throw Errors.notPdf(opts.name);
  // updateMetadata: false — senão o pdf-lib grava Producer/ModDate/CreationDate novos ao salvar
  const doc = await loadPdf(input, { name: opts.name, updateMetadata: false });
  const context = doc.context;
  const catalog = doc.catalog;
  const pageCount = doc.getPageCount();
  const removed: StripResult["removed"] = {
    infoFields: 0,
    xmpStreams: 0,
    attachments: 0,
    javascript: 0,
    comments: 0,
    bookmarks: false,
    exifImages: 0,
    pieceInfo: 0,
  };
  const orphan = (obj: PDFObject | undefined) => {
    if (obj instanceof PDFRef) context.delete(obj);
  };

  // 1) dicionário Info
  const infoRef = context.trailerInfo.Info;
  const info = dictOf(context, infoRef);
  if (info) removed.infoFields = info.keys().length;
  orphan(infoRef);
  context.trailerInfo.Info = undefined;

  // 2) XMP (catálogo, páginas, imagens, fontes...) e dados privados de aplicativos
  for (const d of allDicts(context)) {
    const md = d.get(N("Metadata"));
    if (md !== undefined) {
      d.delete(N("Metadata"));
      orphan(md);
      removed.xmpStreams++;
    }
    if (d.get(N("PieceInfo")) !== undefined) {
      d.delete(N("PieceInfo"));
      removed.pieceInfo++;
    }
    d.delete(N("LastModified"));
  }
  throwIfAborted(opts.signal);

  const names = dictOf(context, catalog.get(N("Names")));

  // 3) anexos
  if (opts.attachments) {
    if (names?.get(N("EmbeddedFiles")) !== undefined) {
      removed.attachments += nameTreeEntries(context, names.get(N("EmbeddedFiles"))).length;
      names.delete(N("EmbeddedFiles"));
    }
    for (const k of ["AF", "Collection"]) catalog.delete(N(k));
    for (const p of doc.getPages()) {
      p.node.delete(N("AF"));
      const arr = p.node.lookup(N("Annots"));
      if (!(arr instanceof PDFArray)) continue;
      for (let i = arr.size() - 1; i >= 0; i--) {
        if (nameOf(dictOf(context, arr.get(i))?.get(N("Subtype"))) === "FileAttachment") {
          arr.remove(i);
          removed.attachments++;
        }
      }
    }
  }

  // 4) JavaScript: scripts do documento, ações automáticas (AA) e ações JavaScript
  if (opts.javascript) {
    if (names?.get(N("JavaScript")) !== undefined) {
      removed.javascript += Math.max(
        1,
        nameTreeEntries(context, names.get(N("JavaScript"))).length,
      );
      names.delete(N("JavaScript"));
    }
    for (const d of allDicts(context)) {
      if (d.get(N("AA")) !== undefined) {
        d.delete(N("AA"));
        removed.javascript++;
      }
      for (const k of ["A", "OpenAction", "Next"]) {
        if (isJsAction(context, d.get(N(k)))) {
          d.delete(N(k));
          removed.javascript++;
        }
      }
    }
  }

  // 5) comentários (anotações de marcação), mantendo links e campos de formulário
  if (opts.comments) {
    for (const p of doc.getPages()) {
      const arr = p.node.lookup(N("Annots"));
      if (!(arr instanceof PDFArray)) continue;
      for (let i = arr.size() - 1; i >= 0; i--) {
        const st = nameOf(dictOf(context, arr.get(i))?.get(N("Subtype")));
        if (!st || !NON_COMMENT_ANNOTS.has(st)) {
          arr.remove(i);
          removed.comments++;
        }
      }
      if (arr.size() === 0) p.node.delete(N("Annots"));
    }
  }

  // 6) marcadores
  if (opts.bookmarks && catalog.get(N("Outlines")) !== undefined) {
    catalog.delete(N("Outlines"));
    if (nameOf(catalog.get(N("PageMode"))) === "UseOutlines") catalog.delete(N("PageMode"));
    removed.bookmarks = true;
  }

  if (names && names.keys().length === 0) catalog.delete(N("Names"));

  // 7) EXIF/XMP dentro das fotos (cópia byte a byte, sem recomprimir)
  if (opts.exif) {
    for (const s of jpegImages(context)) {
      const clean = stripJpegExif(s.contents);
      if (clean.length === s.contents.length) continue;
      // PDFRawStream não expõe um setter: substitui o conteúdo mantendo o dicionário
      (s as unknown as { contents: Uint8Array }).contents = clean;
      s.dict.set(N("Length"), context.obj(clean.length));
      removed.exifImages++;
    }
  }
  throwIfAborted(opts.signal);

  // pdf-lib grava todos os objetos do contexto; o qpdf reescreve só o que é alcançável
  const saved = await doc.save({
    useObjectStreams: true,
    addDefaultPage: false,
    updateFieldAppearances: false,
  });
  let bytes = saved;
  try {
    bytes = await optimizeStructure(saved);
  } catch {
    bytes = saved;
  }
  const check = await PDFDocument.load(bytes, { updateMetadata: false }).catch(() => null);
  if (!check || check.getPageCount() !== pageCount)
    throw new UserError(
      "Não foi possível limpar este PDF sem danificá-lo. O arquivo original não foi alterado.",
      "STRIP_FAILED",
    );
  return { bytes, pageCount, removed };
}

/** Verifica (para testes e conferência) se ainda há metadados no arquivo. */
export async function remainingMetadata(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const context = doc.context;
  const info = dictOf(context, context.trailerInfo.Info);
  return {
    infoKeys: info ? info.keys().map((k) => k.decodeText()) : [],
    catalogMetadata: doc.catalog.get(N("Metadata")) !== undefined,
    xmp: readXmp(doc).present,
    anyMetadata: allDicts(context).some((d) => d.get(N("Metadata")) !== undefined),
    producer: info ? textOf(context, info.get(N("Producer"))) : null,
  };
}
