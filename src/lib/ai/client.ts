import type { AiResultFor, AiRunRequest, AiRunResponse, AiTask } from "./contract";
import { authHeaders } from "@/lib/auth-client";
import { UserError } from "@/lib/errors";

/** Chama /api/ai. Mensagens de erro do servidor já vêm em português. */
export async function runAi<T extends AiTask>(
  req: AiRunRequest & { task: T },
  signal?: AbortSignal,
): Promise<AiRunResponse<T> & { result: AiResultFor<T> }> {
  const res = await fetch("/api/ai", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify(req),
    signal,
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (!res.ok)
    throw new UserError(
      body.error ?? "A IA não respondeu. Tente de novo.",
      body.code ?? `HTTP_${res.status}`,
    );
  return body as AiRunResponse<T> & { result: AiResultFor<T> };
}
