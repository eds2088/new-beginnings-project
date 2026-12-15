import type { FileKind, InputFile } from "@/tools/types";

/** Formata bytes em pt-BR (ex.: "1,4 MB"). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString("pt-BR", { maximumFractionDigits: v < 10 ? 1 : 0 })} ${units[i]}`;
}

/** Remove caracteres problemáticos de nomes de arquivos, preservando acentos. */
export function sanitizeFilename(name: string, fallback = "arquivo"): string {
  const cleaned = name
    .normalize("NFC")
    // eslint-disable-next-line no-control-regex -- remove caracteres de controle de nomes de arquivo
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, "_")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 180);
  return cleaned || fallback;
}

/** Nome sem extensão. */
export function baseName(name: string): string {
  const n = sanitizeFilename(name);
  const i = n.lastIndexOf(".");
  return i > 0 ? n.slice(0, i) : n;
}

/** Gera nome de saída: "contrato.pdf" + "comprimido" + "pdf" => "contrato-comprimido.pdf". */
export function outputName(inputName: string, suffix: string, ext: string): string {
  const b = baseName(inputName);
  return `${b}${suffix ? `-${suffix}` : ""}.${ext.replace(/^\./, "")}`;
}

/** Garante nomes únicos dentro de um ZIP/lista. */
export function uniqueNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const key = n.toLowerCase();
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count === 0) return n;
    const i = n.lastIndexOf(".");
    return i > 0 ? `${n.slice(0, i)} (${count + 1})${n.slice(i)}` : `${n} (${count + 1})`;
  });
}

export async function readBytes(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

const EXT_KIND: Record<string, FileKind> = {
  pdf: "pdf",
  jpg: "jpg",
  jpeg: "jpg",
  jfif: "jpg",
  png: "png",
  webp: "webp",
  gif: "gif",
  bmp: "bmp",
  docx: "docx",
  xlsx: "xlsx",
  pptx: "pptx",
  doc: "doc",
  xls: "xls",
  ppt: "ppt",
  odt: "odt",
  ods: "ods",
  odp: "odp",
  html: "html",
  htm: "html",
  txt: "txt",
  text: "txt",
  csv: "txt",
  md: "txt",
};

export function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

function startsWith(b: Uint8Array, sig: number[], offset = 0): boolean {
  if (b.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) if (b[offset + i] !== sig[i]) return false;
  return true;
}

function asciiIncludes(b: Uint8Array, needle: string): boolean {
  const s = new TextDecoder("latin1").decode(b);
  return s.includes(needle);
}

/**
 * Detecta o tipo real do arquivo pela assinatura binária (não confia só na extensão).
 * `head` deve conter pelo menos os primeiros ~4 KB do arquivo.
 */
export function detectKindFromBytes(head: Uint8Array, name = ""): FileKind {
  const ext = extensionOf(name);
  // PDF: "%PDF-" pode aparecer nos primeiros 1024 bytes
  const first1k = head.subarray(0, 1024);
  if (asciiIncludes(first1k, "%PDF-")) return "pdf";
  if (startsWith(head, [0xff, 0xd8, 0xff])) return "jpg";
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8))
    return "webp";
  if (startsWith(head, [0x47, 0x49, 0x46, 0x38])) return "gif";
  if (startsWith(head, [0x42, 0x4d])) return ext === "bmp" ? "bmp" : "unknown";
  // ZIP (OOXML / OpenDocument)
  if (startsWith(head, [0x50, 0x4b, 0x03, 0x04])) {
    const latin = new TextDecoder("latin1").decode(head);
    if (latin.includes("word/")) return "docx";
    if (latin.includes("xl/")) return "xlsx";
    if (latin.includes("ppt/")) return "pptx";
    if (latin.includes("application/vnd.oasis.opendocument.text")) return "odt";
    if (latin.includes("application/vnd.oasis.opendocument.spreadsheet")) return "ods";
    if (latin.includes("application/vnd.oasis.opendocument.presentation")) return "odp";
    // ordem dos itens do ZIP varia: confia na extensão se for um formato OOXML/ODF
    if (["docx", "xlsx", "pptx", "odt", "ods", "odp"].includes(ext)) return EXT_KIND[ext];
    return "unknown";
  }
  // OLE2 (formatos Office antigos)
  if (startsWith(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    if (ext === "doc" || ext === "xls" || ext === "ppt") return EXT_KIND[ext];
    return "unknown";
  }
  // Texto: sem bytes nulos e decodificável como UTF-8
  if (head.length === 0) return ext === "txt" ? "txt" : "unknown";
  if (!head.includes(0)) {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(
        head.subarray(0, Math.min(head.length, 4096 - 4)),
      );
      const lower = text.slice(0, 2048).toLowerCase();
      if (ext === "html" || ext === "htm" || /<!doctype html|<html[\s>]/.test(lower)) return "html";
      return "txt";
    } catch {
      // pode ter cortado um caractere multibyte no fim; tenta como latin1 se a extensão for texto
      if (ext === "txt" || ext === "csv" || ext === "md") return "txt";
    }
  }
  return "unknown";
}

export async function detectKind(file: File): Promise<FileKind> {
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  return detectKindFromBytes(head, file.name);
}

let idCounter = 0;
export function newId(prefix = "f"): string {
  idCounter++;
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${idCounter}_${rnd}`;
}

/** Converte File em InputFile identificando o tipo real. */
export async function toInputFile(file: File): Promise<InputFile> {
  return {
    id: newId(),
    file,
    name: sanitizeFilename(file.name || "arquivo"),
    size: file.size,
    kind: await detectKind(file),
  };
}

export const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  txt: "text/plain;charset=utf-8",
  csv: "text/csv;charset=utf-8",
  json: "application/json",
  md: "text/markdown;charset=utf-8",
  html: "text/html;charset=utf-8",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export function blobFrom(data: Uint8Array | string, ext: string): Blob {
  const type = MIME_BY_EXT[ext.toLowerCase()] ?? "application/octet-stream";
  // copia para um ArrayBuffer próprio (evita SharedArrayBuffer/visões com offset)
  const part = typeof data === "string" ? data : data.slice().buffer;
  return new Blob([part as BlobPart], { type });
}

/** Dispara o download de um Blob no navegador. */
export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = sanitizeFilename(name);
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Atributo `accept` para inputs de arquivo a partir dos tipos aceitos. */
export function acceptAttribute(kinds: FileKind[]): string {
  const map: Record<FileKind, string[]> = {
    pdf: [".pdf", "application/pdf"],
    jpg: [".jpg", ".jpeg", "image/jpeg"],
    png: [".png", "image/png"],
    webp: [".webp", "image/webp"],
    gif: [".gif", "image/gif"],
    bmp: [".bmp", "image/bmp"],
    docx: [".docx"],
    xlsx: [".xlsx"],
    pptx: [".pptx"],
    doc: [".doc"],
    xls: [".xls"],
    ppt: [".ppt"],
    odt: [".odt"],
    ods: [".ods"],
    odp: [".odp"],
    html: [".html", ".htm", "text/html"],
    txt: [".txt", ".csv", ".md", "text/plain"],
    unknown: [],
  };
  return Array.from(new Set(kinds.flatMap((k) => map[k]))).join(",");
}
