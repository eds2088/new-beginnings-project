/**
 * Cliente da conversão em servidor (alta fidelidade, via adaptador configurado no servidor:
 * Gotenberg/LibreOffice, CloudConvert ou ConvertAPI). Ver src/routes/api/convert.ts e INTEGRACOES.md.
 * Só deve ser chamado quando useCapabilities().caps.office === true.
 */
import { UserError } from "./errors";

export type ServerTarget = "pdf" | "docx" | "xlsx" | "pptx";

export async function serverConvert(
  file: File,
  to: ServerTarget,
  signal?: AbortSignal,
): Promise<Blob> {
  const form = new FormData();
  form.append("file", file, file.name);
  form.append("to", to);
  const { authHeaders } = await import("./auth-client");
  const res = await fetch("/api/convert", {
    method: "POST",
    body: form,
    signal,
    headers: await authHeaders(),
  });
  if (!res.ok) {
    let message = "A conversão em servidor falhou. Tente novamente em instantes.";
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // resposta sem JSON
    }
    throw new UserError(message, `SERVER_${res.status}`);
  }
  return res.blob();
}
