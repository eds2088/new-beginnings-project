/**
 * Tipos do banco (gerados a partir das migrações em supabase/migrations).
 * Regenerar com: npx supabase gen types typescript --project-id <id> > src/integrations/supabase/types.ts
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- substituído pelos tipos gerados
export type Database = any;
