import { getSupabaseAdmin } from "@/integrations/supabase/client.server";

export interface AuthedUser {
  id: string;
  email: string | null;
}

/**
 * Valida o token Bearer com o Supabase Auth (o servidor nunca confia em userId vindo do navegador).
 */
export async function getUserFromRequest(request: Request): Promise<AuthedUser | null> {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  if (!token) return null;
  const admin = getSupabaseAdmin();
  if (!admin) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null };
}
