import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFParser,
  PDFRef,
  type PDFContext,
} from "pdf-lib";
import { Errors, UserError } from "@/lib/errors";
import { looksLikePdf } from "./pdf";
import { repairPdf as qpdfRewrite } from "./qpdf";

export interface RepairResult {
  bytes: Uint8Array;
  pages: number;
  method: "qpdf" | "reparse" | "rebuild";
  notes: string[];
}

function isType(dict: PDFDict, type: string): boolean {
  const t = dict.get(PDFName.of("Type"));
  return t instanceof PDFName && t.asString() === `/${type}`;
}

/** Faz o parse objeto a objeto (sem depender da tabela xref) e devolve o contexto. */
async function reparse(bytes: Uint8Array): Promise<PDFContext> {
  const parser = PDFParser.forBytesWithOptions(bytes, 100, false, false);
  return parser.parseDocument();
}

/**
 * Tenta recuperar um PDF danificado.
 * 1) qpdf reescreve o arquivo (corrige problemas leves de estrutura);
 * 2) se falhar, o parser tolerante do pdf-lib lê os objetos em sequência, ignorando a xref;
 * 3) se o catálogo/árvore de páginas estiver perdido, reconstrói a partir dos objetos /Page.
 */
export async function repairDocument(input: Uint8Array): Promise<RepairResult> {
  if (input.length === 0) throw Errors.empty();
  if (!looksLikePdf(input)) throw Errors.notPdf();
  const notes: string[] = [];

  // 1) qpdf
  try {
    const { bytes, warnings } = await qpdfRewrite(input);
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    if (doc.getPageCount() > 0) {
      if (warnings) notes.push("Problemas leves de estrutura foram corrigidos.");
      return { bytes, pages: doc.getPageCount(), method: "qpdf", notes };
    }
  } catch (e) {
    if (e instanceof UserError && e.code === "WRONG_PASSWORD") throw e;
  }

  // 2) reparse tolerante
  let context: PDFContext;
  try {
    context = await reparse(input);
  } catch {
    throw new UserError("O arquivo está danificado demais para ser recuperado.", "UNREPAIRABLE");
  }

  const rootRef = context.trailerInfo.Root;
  let usable = false;
  if (rootRef instanceof PDFRef) {
    const root = context.lookupMaybe(rootRef, PDFDict);
    const pages = root?.lookupMaybe(PDFName.of("Pages"), PDFDict);
    const kids = pages?.lookupMaybe(PDFName.of("Kids"), PDFArray);
    usable = !!kids && kids.size() > 0;
  }
  let method: RepairResult["method"] = "reparse";
  if (!usable) {
    const rebuilt = await rebuildCatalog(context);
    if (!rebuilt)
      throw new UserError("Nenhuma página recuperável foi encontrada no arquivo.", "UNREPAIRABLE");
    method = "rebuild";
    notes.push("A estrutura de páginas foi reconstruída; confira a ordem das páginas.");
  }
  const salvaged = await saveContext(context);
  // valida e normaliza com o qpdf
  let bytes = salvaged;
  try {
    bytes = (await qpdfRewrite(salvaged)).bytes;
  } catch {
    // mantém a versão do pdf-lib
  }
  const check = await PDFDocument.load(bytes, { updateMetadata: false });
  if (check.getPageCount() === 0)
    throw new UserError("Nenhuma página recuperável foi encontrada no arquivo.", "UNREPAIRABLE");
  notes.unshift("O índice interno do arquivo (tabela xref) estava danificado e foi recriado.");
  return { bytes, pages: check.getPageCount(), method, notes };
}

/** Define um novo catálogo com as páginas encontradas. Retorna false se não houver páginas. */
async function rebuildCatalog(context: PDFContext): Promise<boolean> {
  const pageRefs: PDFRef[] = [];
  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict && isType(obj, "Page")) pageRefs.push(ref);
  }
  if (pageRefs.length === 0) return false;
  const pagesRef = context.register(
    context.obj({ Type: "Pages", Kids: pageRefs, Count: pageRefs.length }),
  );
  for (const ref of pageRefs) {
    const page = context.lookup(ref, PDFDict);
    page.set(PDFName.of("Parent"), pagesRef);
    if (!page.get(PDFName.of("MediaBox")))
      page.set(PDFName.of("MediaBox"), context.obj([0, 0, 595.28, 841.89]));
  }
  context.trailerInfo.Root = context.register(context.obj({ Type: "Catalog", Pages: pagesRef }));
  return true;
}

/** Serializa um PDFContext usando o escritor do pdf-lib. */
async function saveContext(context: PDFContext): Promise<Uint8Array> {
  const { PDFWriter } = await import("pdf-lib");
  return PDFWriter.forContext(context, 50).serializeToBuffer();
}
