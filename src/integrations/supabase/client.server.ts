/**
 * Clientes Supabase do servidor (convenção Lovable Cloud).
 * - admin: service role, ignora RLS — use somente após validar o usuário.
 * - forUser: cliente com o token do usuário (RLS aplicada).
 * Retornam null se o Supabase não estiver configurado.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";
import { serverEnv } from "@/server/env";

let admin: SupabaseClient<Database> | null | undefined;

export function getSupabaseAdmin(): SupabaseClient<Database> | null {
  if (admin !== undefined) return admin;
  const url = serverEnv("SUPABASE_URL");
  const key = serverEnv("SUPABASE_SERVICE_ROLE_KEY");
  admin =
    url && key
      ? createClient<Database>(url, key, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;
  return admin;
}

export function getSupabaseForToken(token: string): SupabaseClient<Database> | null {
  const url = serverEnv("SUPABASE_URL");
  const key = serverEnv("SUPABASE_PUBLISHABLE_KEY");
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
