/**
 * Cliente Supabase do navegador (segue a convenção de pastas do Lovable Cloud).
 * Retorna null quando o Supabase não está configurado — o site funciona sem contas.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./types";
import { PUBLIC_ENV } from "@/lib/env";

let client: SupabaseClient<Database> | null | undefined;

export function getSupabase(): SupabaseClient<Database> | null {
  if (client !== undefined) return client;
  if (!PUBLIC_ENV.supabaseUrl || !PUBLIC_ENV.supabaseKey) {
    client = null;
    return client;
  }
  client = createClient<Database>(PUBLIC_ENV.supabaseUrl, PUBLIC_ENV.supabaseKey, {
    auth: {
      storage: typeof window !== "undefined" ? window.localStorage : undefined,
      persistSession: typeof window !== "undefined",
      autoRefreshToken: typeof window !== "undefined",
    },
  });
  return client;
}
