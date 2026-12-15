/**
 * Erro com mensagem pronta para o usuário (em português).
 * Qualquer outro erro é mostrado como mensagem genérica e registrado no console.
 */
export class UserError extends Error {
  readonly code: string;
  constructor(message: string, code = "USER_ERROR") {
    super(message);
    this.name = "UserError";
    this.code = code;
  }
}

export const Errors = {
  empty: (name?: string) =>
    new UserError(`${name ? `"${name}"` : "O arquivo"} está vazio (0 bytes).`, "EMPTY_FILE"),
  notPdf: (name?: string) =>
    new UserError(
      `${name ? `"${name}"` : "O arquivo"} não é um PDF válido. Verifique se o arquivo não foi renomeado de outro formato.`,
      "NOT_PDF",
    ),
  invalidPdf: (name?: string) =>
    new UserError(
      `Não foi possível ler ${name ? `"${name}"` : "o PDF"}: o arquivo parece estar corrompido. Tente a ferramenta "Reparar PDF".`,
      "INVALID_PDF",
    ),
  encrypted: (name?: string) =>
    new UserError(
      `${name ? `"${name}"` : "Este PDF"} está protegido por senha. Use "Desbloquear PDF" (com a senha correta) antes de continuar.`,
      "ENCRYPTED_PDF",
    ),
  wrongPassword: () =>
    new UserError("Senha incorreta. Confira maiúsculas, minúsculas e espaços.", "WRONG_PASSWORD"),
  tooLarge: (name: string, limit: string) =>
    new UserError(
      `"${name}" é grande demais para processar no navegador (limite: ${limit}).`,
      "TOO_LARGE",
    ),
  unsupported: (name: string) =>
    new UserError(`O formato de "${name}" não é aceito por esta ferramenta.`, "UNSUPPORTED"),
  aborted: () => new UserError("Processamento cancelado.", "ABORTED"),
  noPages: () => new UserError("Selecione pelo menos uma página.", "NO_PAGES"),
};

export function toUserMessage(err: unknown): string {
  if (err instanceof UserError) return err.message;
  if (err instanceof DOMException && err.name === "AbortError") return "Processamento cancelado.";
  if (
    err instanceof Error &&
    /out of memory|allocation failed|array buffer allocation/i.test(err.message)
  ) {
    return "O navegador ficou sem memória. Tente um arquivo menor, feche outras abas ou use um computador.";
  }
  return "Algo deu errado ao processar o arquivo. Tente novamente; se persistir, o arquivo pode estar danificado.";
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw Errors.aborted();
}
