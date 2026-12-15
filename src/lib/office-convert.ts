/**
 * Apoio comum das ferramentas Office → PDF no navegador: estado atual dos recursos de
 * servidor (para validações síncronas) e conversão de alta fidelidade via /api/convert.
 */
import type { InputFile, OutputFile, RunContext } from "@/tools/types";
import { NO_CAPABILITIES, fetchCapabilities, type Capabilities } from "./capabilities";
import { serverConvert } from "./server-convert";
import { outputName } from "./files";
import { throwIfAborted } from "./errors";

let current: Capabilities = NO_CAPABILITIES;
if (typeof window !== "undefined") void fetchCapabilities().then((c) => (current = c));

/** Último estado conhecido dos recursos de servidor (atualizado ao carregar a página). */
export function capsNow(): Capabilities {
  return current;
}

/** Converte um arquivo em PDF no servidor configurado (Gotenberg/LibreOffice etc.). */
export async function convertOnServer(f: InputFile, ctx: RunContext): Promise<OutputFile> {
  throwIfAborted(ctx.signal);
  ctx.onProgress(0.1, "Enviando para conversão em servidor…");
  const blob = await serverConvert(f.file, "pdf", ctx.signal);
  ctx.onProgress(1);
  const pdf =
    blob.type === "application/pdf" ? blob : new Blob([blob], { type: "application/pdf" });
  return { name: outputName(f.name, "", "pdf"), blob: pdf, note: "alta fidelidade (servidor)" };
}

/** Número de páginas de um PDF gerado (para a observação do resultado). */
export async function countPdfPages(bytes: Uint8Array): Promise<number> {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return doc.getPageCount();
}

export function pagesLabel(n: number): string {
  return `${n} ${n === 1 ? "página" : "páginas"}`;
}
