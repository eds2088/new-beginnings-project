import type { InputFile, OutputFile, RunContext } from "@/tools/types";
import { throwIfAborted } from "./errors";

/**
 * Processa cada arquivo de forma independente (lote), dividindo a barra de progresso.
 * Erros de um arquivo interrompem o lote com o nome do arquivo na mensagem.
 */
export async function runEach(
  files: InputFile[],
  ctx: RunContext,
  fn: (file: InputFile, sub: RunContext, index: number) => Promise<OutputFile[]>,
): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  for (let i = 0; i < files.length; i++) {
    throwIfAborted(ctx.signal);
    const base = i / files.length;
    const span = 1 / files.length;
    const prefix = files.length > 1 ? `(${i + 1}/${files.length}) ` : "";
    const sub: RunContext = {
      signal: ctx.signal,
      onProgress: (f, label) =>
        ctx.onProgress(
          base + Math.min(1, Math.max(0, f)) * span,
          label ? `${prefix}${label}` : undefined,
        ),
    };
    sub.onProgress(0, `Processando ${files[i].name}`);
    out.push(...(await fn(files[i], sub, i)));
  }
  ctx.onProgress(1);
  return out;
}

/** Cede a vez ao navegador (mantém a interface responsiva em laços pesados). */
export function yieldToBrowser(): Promise<void> {
  return new Promise((r) => setTimeout(r, 0));
}
