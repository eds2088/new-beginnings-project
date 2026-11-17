/**
 * Cabeçalho de autenticação para chamadas às rotas /api (token da sessão Supabase).
 * Retorna {} quando contas não estão configuradas ou não há sessão.
 */
import { ACCOUNTS_ENABLED } from "./env";

export async function authHeaders(): Promise<Record<string, string>> {
  if (!ACCOUNTS_ENABLED) return {};
  try {
    const { getSupabase } = await import("@/integrations/supabase/client");
    const sb = getSupabase();
    if (!sb) return {};
    const { data } = await sb.auth.getSession();
    return data.session?.access_token
      ? { Authorization: `Bearer ${data.session.access_token}` }
      : {};
  } catch {
    return {};
  }
}
