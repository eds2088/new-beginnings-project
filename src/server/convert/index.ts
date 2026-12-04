/**
 * Conversão de documentos em servidor, por adaptadores substituíveis.
 * OFFICE_PROVIDER = gotenberg | convertapi | cloudconvert
 * - gotenberg: auto-hospedado (LibreOffice + Chromium). Office/HTML → PDF. Sem custo por arquivo.
 * - convertapi / cloudconvert: comerciais (pagos por conversão). Também PDF → DOCX/XLSX/PPTX.
 * Nada é armazenado: o arquivo vai ao provedor e o resultado volta direto ao usuário.
 */
import { serverEnv } from "../env";
import type { FileKind } from "@/tools/types";

export type Target = "pdf" | "docx" | "xlsx" | "pptx";

export interface ConvertInput {
  bytes: Uint8Array;
  name: string;
  kind: FileKind;
  to: Target;
  signal?: AbortSignal;
}

export interface Converter {
  readonly name: string;
  supports(kind: FileKind, to: Target): boolean;
  convert(input: ConvertInput): Promise<Uint8Array>;
}

export class ConvertError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
    this.name = "ConvertError";
  }
}

const OFFICE_IN: FileKind[] = [
  "docx",
  "doc",
  "odt",
  "xlsx",
  "xls",
  "ods",
  "pptx",
  "ppt",
  "odp",
  "txt",
  "html",
];

function filePart(bytes: Uint8Array, name: string): Blob {
  return new Blob([bytes.slice().buffer as ArrayBuffer], { type: "application/octet-stream" });
}

export class GotenbergConverter implements Converter {
  readonly name = "gotenberg";
  constructor(
    private readonly baseUrl: string,
    private readonly basicAuth?: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}
  supports(kind: FileKind, to: Target) {
    return to === "pdf" && OFFICE_IN.includes(kind);
  }
  async convert(i: ConvertInput): Promise<Uint8Array> {
    const form = new FormData();
    const isHtml = i.kind === "html";
    form.append("files", filePart(i.bytes, i.name), isHtml ? "index.html" : i.name);
    const endpoint = isHtml ? "/forms/chromium/convert/html" : "/forms/libreoffice/convert";
    const headers: Record<string, string> = {};
    if (this.basicAuth) headers.Authorization = `Basic ${btoa(this.basicAuth)}`;
    const res = await this.fetchImpl(`${this.baseUrl.replace(/\/+$/, "")}${endpoint}`, {
      method: "POST",
      body: form,
      headers,
      signal: i.signal,
    });
    if (!res.ok)
      throw new ConvertError(`Gotenberg respondeu ${res.status}`, res.status >= 500 ? 502 : 422);
    return new Uint8Array(await res.arrayBuffer());
  }
}

const CONVERTAPI_FROM: Partial<Record<FileKind, string>> = {
  pdf: "pdf",
  docx: "docx",
  doc: "doc",
  odt: "odt",
  xlsx: "xlsx",
  xls: "xls",
  ods: "ods",
  pptx: "pptx",
  ppt: "ppt",
  odp: "odp",
  html: "html",
  txt: "txt",
};

export class ConvertApiConverter implements Converter {
  readonly name = "convertapi";
  constructor(
    private readonly secret: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}
  supports(kind: FileKind, to: Target) {
    if (kind === "pdf") return to !== "pdf";
    return to === "pdf" && Boolean(CONVERTAPI_FROM[kind]);
  }
  async convert(i: ConvertInput): Promise<Uint8Array> {
    const from = CONVERTAPI_FROM[i.kind];
    if (!from) throw new ConvertError("Formato não suportado", 415);
    const form = new FormData();
    form.append("File", filePart(i.bytes, i.name), i.name);
    form.append("StoreFile", "false");
    const res = await this.fetchImpl(`https://v2.convertapi.com/convert/${from}/to/${i.to}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.secret}` },
      body: form,
      signal: i.signal,
    });
    if (!res.ok)
      throw new ConvertError(`ConvertAPI respondeu ${res.status}`, res.status >= 500 ? 502 : 422);
    const data = (await res.json()) as { Files?: { FileName: string; FileData?: string }[] };
    const file = data.Files?.[0];
    if (!file?.FileData) throw new ConvertError("ConvertAPI não devolveu arquivo");
    return Uint8Array.from(atob(file.FileData), (c) => c.charCodeAt(0));
  }
}

export class CloudConvertConverter implements Converter {
  readonly name = "cloudconvert";
  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}
  supports(kind: FileKind, to: Target) {
    if (kind === "pdf") return to !== "pdf";
    return to === "pdf" && OFFICE_IN.includes(kind);
  }
  private async api<T>(url: string, init: RequestInit = {}): Promise<T> {
    const res = await this.fetchImpl(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });
    if (!res.ok)
      throw new ConvertError(`CloudConvert respondeu ${res.status}`, res.status >= 500 ? 502 : 422);
    return (await res.json()) as T;
  }
  async convert(i: ConvertInput): Promise<Uint8Array> {
    type Task = {
      id: string;
      name: string;
      operation: string;
      status: string;
      result?: {
        form?: { url: string; parameters: Record<string, string> };
        files?: { url: string }[];
      };
    };
    const job = await this.api<{ data: { id: string; tasks: Task[] } }>(
      "https://api.cloudconvert.com/v2/jobs",
      {
        method: "POST",
        body: JSON.stringify({
          tasks: {
            "import-1": { operation: "import/upload" },
            "convert-1": { operation: "convert", input: "import-1", output_format: i.to },
            "export-1": { operation: "export/url", input: "convert-1" },
          },
        }),
        signal: i.signal,
      },
    );
    const upload = job.data.tasks.find((t) => t.name === "import-1")?.result?.form;
    if (!upload) throw new ConvertError("CloudConvert sem formulário de upload");
    const form = new FormData();
    for (const [k, v] of Object.entries(upload.parameters)) form.append(k, v);
    form.append("file", filePart(i.bytes, i.name), i.name);
    const up = await this.fetchImpl(upload.url, { method: "POST", body: form, signal: i.signal });
    if (!up.ok) throw new ConvertError(`Upload ao CloudConvert falhou (${up.status})`);
    const done = await this.api<{ data: { status: string; tasks: Task[] } }>(
      `https://sync.api.cloudconvert.com/v2/jobs/${job.data.id}`,
      { signal: i.signal },
    );
    if (done.data.status !== "finished")
      throw new ConvertError("A conversão no CloudConvert não terminou");
    const url = done.data.tasks.find((t) => t.name === "export-1")?.result?.files?.[0]?.url;
    if (!url) throw new ConvertError("CloudConvert sem arquivo de saída");
    const file = await this.fetchImpl(url, { signal: i.signal });
    if (!file.ok) throw new ConvertError("Falha ao baixar o resultado do CloudConvert");
    return new Uint8Array(await file.arrayBuffer());
  }
}

export function getConverter(): Converter | null {
  const p = serverEnv("OFFICE_PROVIDER");
  if (p === "gotenberg") {
    const url = serverEnv("GOTENBERG_URL");
    return url ? new GotenbergConverter(url, serverEnv("GOTENBERG_BASIC_AUTH")) : null;
  }
  if (p === "convertapi") {
    const s = serverEnv("CONVERTAPI_SECRET");
    return s ? new ConvertApiConverter(s) : null;
  }
  if (p === "cloudconvert") {
    const k = serverEnv("CLOUDCONVERT_API_KEY");
    return k ? new CloudConvertConverter(k) : null;
  }
  return null;
}
