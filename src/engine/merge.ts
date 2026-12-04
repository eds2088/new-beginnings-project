import { PDFDocument, PDFName, PDFNumber, PDFHexString, type PDFRef, type PDFDict } from "pdf-lib";
import { loadPdf, savePdf } from "./pdf";
import { throwIfAborted } from "@/lib/errors";

export interface MergeInput {
  bytes: Uint8Array;
  name: string;
  /** páginas (1-based) a incluir; padrão: todas */
  pages?: number[];
}

export interface MergeOptions {
  /** insere uma página em branco após arquivos com nº ímpar de páginas (impressão frente e verso) */
  padOddForDuplex?: boolean;
  /** cria marcadores (sumário lateral) com o nome de cada arquivo */
  bookmarks?: boolean;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

export interface MergeResult {
  bytes: Uint8Array;
  pageCount: number;
  /** índice da primeira página de cada arquivo no resultado */
  starts: number[];
}

/** Junta PDFs na ordem dada. */
export async function mergePdfs(
  inputs: MergeInput[],
  opts: MergeOptions = {},
): Promise<MergeResult> {
  const out = await PDFDocument.create();
  const starts: number[] = [];
  for (let i = 0; i < inputs.length; i++) {
    throwIfAborted(opts.signal);
    const src = await loadPdf(inputs[i].bytes, { name: inputs[i].name });
    const indices = inputs[i].pages ? inputs[i].pages!.map((p) => p - 1) : src.getPageIndices();
    starts.push(out.getPageCount());
    const pages = await out.copyPages(src, indices);
    for (const p of pages) out.addPage(p);
    if (opts.padOddForDuplex && indices.length % 2 === 1 && i < inputs.length - 1) {
      const last = pages[pages.length - 1];
      const { width, height } = last.getSize();
      out.addPage([width, height]);
    }
    opts.onProgress?.((i + 1) / inputs.length);
  }
  if (opts.bookmarks)
    addFileBookmarks(
      out,
      inputs.map((f) => f.name.replace(/\.pdf$/i, "")),
      starts,
    );
  return { bytes: await savePdf(out), pageCount: out.getPageCount(), starts };
}

/** Cria um sumário (outline) plano: um item por arquivo, apontando para a primeira página dele. */
export function addFileBookmarks(doc: PDFDocument, titles: string[], starts: number[]): void {
  const ctx = doc.context;
  const pageRefs = doc.getPages().map((p) => p.ref);
  const outlinesRef = ctx.nextRef();
  const itemRefs: PDFRef[] = titles.map(() => ctx.nextRef());
  titles.forEach((title, i) => {
    const dict: Record<string, unknown> = {
      Title: PDFHexString.fromText(title),
      Parent: outlinesRef,
      Dest: [pageRefs[starts[i]], PDFName.of("XYZ"), null, null, null],
    };
    if (i > 0) dict.Prev = itemRefs[i - 1];
    if (i < titles.length - 1) dict.Next = itemRefs[i + 1];
    ctx.assign(itemRefs[i], ctx.obj(dict as never) as unknown as PDFDict);
  });
  ctx.assign(
    outlinesRef,
    ctx.obj({
      Type: "Outlines",
      First: itemRefs[0],
      Last: itemRefs[itemRefs.length - 1],
      Count: PDFNumber.of(titles.length),
    } as never) as unknown as PDFDict,
  );
  doc.catalog.set(PDFName.of("Outlines"), outlinesRef);
  doc.catalog.set(PDFName.of("PageMode"), PDFName.of("UseOutlines"));
}
