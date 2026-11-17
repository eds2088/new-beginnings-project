import createModule from "@neslinesli93/qpdf-wasm";
import { Errors, UserError } from "@/lib/errors";

/**
 * qpdf (Apache-2.0) compilado para WebAssembly.
 * Usado para: criptografia AES-256, remoção de senha, reparo, linearização e
 * compressão estrutural (object streams, recompressão Flate).
 * Funciona no navegador e no Node (testes) — o binário wasm é injetado.
 */

let wasmLoader: () => Promise<ArrayBuffer | Uint8Array> = async () => {
  const res = await fetch("/vendor/qpdf/qpdf.wasm");
  if (!res.ok) throw new Error(`qpdf.wasm indisponível (${res.status})`);
  return res.arrayBuffer();
};
let wasmCache: Promise<ArrayBuffer | Uint8Array> | null = null;

/** Permite aos testes (Node) fornecer o binário. */
export function setQpdfWasmLoader(loader: () => Promise<ArrayBuffer | Uint8Array>): void {
  wasmLoader = loader;
  wasmCache = null;
}

export interface QpdfResult {
  code: number;
  output?: Uint8Array;
  stdout: string;
  stderr: string;
}

interface QpdfInstanceLike {
  callMain: (args: string[]) => number;
  FS: {
    writeFile: (path: string, data: Uint8Array) => void;
    readFile: (path: string) => Uint8Array;
    unlink: (path: string) => void;
  };
}

/**
 * Executa o qpdf com /in.pdf como entrada. Use "@in" e "@out" nos argumentos.
 * Retorna o arquivo /out.pdf se gerado.
 * Códigos de saída do qpdf: 0 = ok, 2 = erros, 3 = avisos (arquivo gerado).
 */
export async function runQpdf(input: Uint8Array, args: string[]): Promise<QpdfResult> {
  if (!wasmCache) wasmCache = wasmLoader();
  const wasmBinary = await wasmCache;
  const stdout: string[] = [];
  const stderr: string[] = [];
  // Este build do qpdf liga console.log/console.error no momento em que o módulo é criado
  // (de forma síncrona). Trocamos temporariamente para capturar a saída do qpdf.
  const origLog = console.log;
  const origErr = console.error;
  console.log = (...a: unknown[]) => stdout.push(a.map(String).join(" "));
  console.error = (...a: unknown[]) => stderr.push(a.map(String).join(" "));
  let modPromise: Promise<QpdfInstanceLike>;
  try {
    modPromise = (
      createModule as unknown as (o: Record<string, unknown>) => Promise<QpdfInstanceLike>
    )({
      wasmBinary,
      noInitialRun: true,
    });
  } finally {
    console.log = origLog;
    console.error = origErr;
  }
  const mod = await modPromise;
  mod.FS.writeFile("/in.pdf", input);
  const finalArgs = args.map((a) => (a === "@in" ? "/in.pdf" : a === "@out" ? "/out.pdf" : a));
  let code: number;
  const proc = (globalThis as { process?: { exitCode?: number | string } }).process;
  const prevExit = proc?.exitCode;
  try {
    code = mod.callMain(finalArgs);
  } catch (e) {
    const status = (e as { status?: number })?.status;
    code = typeof status === "number" ? status : 2;
  } finally {
    // no Node, o runtime do Emscripten altera process.exitCode ao sair com erro
    if (proc) proc.exitCode = prevExit;
  }
  let output: Uint8Array | undefined;
  if (finalArgs.includes("/out.pdf")) {
    try {
      output = mod.FS.readFile("/out.pdf");
    } catch {
      output = undefined;
    }
  }
  return { code, output, stdout: stdout.join("\n"), stderr: stderr.join("\n") };
}

function requireOutput(r: QpdfResult): Uint8Array {
  if ((r.code === 0 || r.code === 3) && r.output && r.output.length > 0) return r.output;
  if (/invalid password/i.test(r.stderr)) throw Errors.wrongPassword();
  throw new UserError(
    "Não foi possível processar este PDF (estrutura inválida ou recurso não suportado).",
    "QPDF_FAILED",
  );
}

export interface EncryptOptions {
  userPassword: string;
  ownerPassword?: string;
  allowPrint?: boolean;
  allowCopy?: boolean;
  allowModify?: boolean;
  allowAnnotate?: boolean;
  allowFillForms?: boolean;
}

/** Criptografa com AES-256 (PDF 2.0 / R6). */
export async function encryptPdf(input: Uint8Array, opts: EncryptOptions): Promise<Uint8Array> {
  if (!opts.userPassword && !opts.ownerPassword)
    throw new UserError("Informe uma senha.", "NO_PASSWORD");
  const owner = opts.ownerPassword || opts.userPassword;
  const args = [
    "@in",
    "--encrypt",
    opts.userPassword,
    owner,
    "256",
    `--print=${opts.allowPrint === false ? "none" : "full"}`,
    `--extract=${opts.allowCopy === false ? "n" : "y"}`,
    `--modify=${opts.allowModify === false ? (opts.allowFillForms === false ? "none" : "form") : "all"}`,
    `--annotate=${opts.allowAnnotate === false ? "n" : "y"}`,
    "--",
    "@out",
  ];
  return requireOutput(await runQpdf(input, args));
}

/** Remove a criptografia. Exige a senha (de usuário ou proprietário) quando houver. */
export async function decryptPdf(input: Uint8Array, password = ""): Promise<Uint8Array> {
  const args = ["@in", ...(password ? [`--password=${password}`] : []), "--decrypt", "@out"];
  const r = await runQpdf(input, args);
  if (/invalid password/i.test(r.stderr))
    throw password ? Errors.wrongPassword() : Errors.encrypted();
  return requireOutput(r);
}

/** Reescreve o arquivo recuperando a tabela xref e streams danificados quando possível. */
export async function repairPdf(
  input: Uint8Array,
): Promise<{ bytes: Uint8Array; warnings: string }> {
  const r = await runQpdf(input, [
    "@in",
    "--object-streams=generate",
    "--compress-streams=y",
    "@out",
  ]);
  return { bytes: requireOutput(r), warnings: r.stderr };
}

/** Compressão estrutural sem perdas (não altera imagens). */
export async function optimizeStructure(
  input: Uint8Array,
  opts: { linearize?: boolean } = {},
): Promise<Uint8Array> {
  const args = [
    "@in",
    "--object-streams=generate",
    "--compress-streams=y",
    "--recompress-flate",
    "--compression-level=9",
    "--remove-unreferenced-resources=yes",
    ...(opts.linearize ? ["--linearize"] : []),
    "@out",
  ];
  return requireOutput(await runQpdf(input, args));
}

/** Relatório de integridade estrutural (`qpdf --check`). */
export async function checkPdf(
  input: Uint8Array,
  password = "",
): Promise<{ ok: boolean; report: string; encrypted: boolean }> {
  const r = await runQpdf(input, [
    "--check",
    ...(password ? [`--password=${password}`] : []),
    "@in",
  ]);
  const report = [r.stdout, r.stderr].filter(Boolean).join("\n");
  return {
    ok: r.code === 0,
    report,
    encrypted: /R = \d|encrypt/i.test(r.stdout) && !/File is not encrypted/i.test(r.stdout),
  };
}

/** Indica se o PDF exige senha para abrir. */
export async function requiresPassword(input: Uint8Array): Promise<boolean> {
  const r = await runQpdf(input, ["--check", "@in"]);
  return /invalid password/i.test(r.stderr);
}
