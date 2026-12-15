import { getSupabaseAdmin } from "@/integrations/supabase/client.server";

export interface Reservation {
  ok: boolean;
  remaining: number;
  limit: number;
  already: boolean;
}

/** Reserva créditos (atômico e idempotente — ver migração SQL reserve_credits). */
export async function reserveCredits(
  userId: string,
  requestId: string,
  operation: string,
  cost: number,
): Promise<Reservation> {
  const admin = getSupabaseAdmin();
  if (!admin) throw new Error("Supabase não configurado");
  const { data, error } = await admin.rpc("reserve_credits", {
    p_user: userId,
    p_request_id: requestId,
    p_operation: operation,
    p_cost: cost,
  });
  if (error) throw new Error(`reserve_credits: ${error.message}`);
  const row = (Array.isArray(data) ? data[0] : data) as {
    ok: boolean;
    remaining: number;
    daily_limit: number;
    already: boolean;
  };
  return { ok: row.ok, remaining: row.remaining, limit: row.daily_limit, already: row.already };
}

export async function commitCredits(requestId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) return;
  await admin.rpc("commit_credits", { p_request_id: requestId });
}

export async function refundCredits(requestId: string): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) return;
  await admin.rpc("refund_credits", { p_request_id: requestId });
}

export async function planOf(userId: string): Promise<string> {
  const admin = getSupabaseAdmin();
  if (!admin) return "free";
  const { data } = await admin.rpc("effective_plan", { p_user: userId });
  return typeof data === "string" ? data : "free";
}

/** Histórico mínimo (sem conteúdo do documento). */
export async function recordHistory(
  userId: string,
  entry: { name: string; operation: string; bytes: number },
): Promise<void> {
  const admin = getSupabaseAdmin();
  if (!admin) return;
  await admin.from("documentos").insert({
    user_id: userId,
    nome_original: entry.name.slice(0, 200),
    tipo_operacao: entry.operation,
    tamanho_bytes: entry.bytes,
    status: "concluido",
  });
}
