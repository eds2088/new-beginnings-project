// Edge Function "precos": recebe nomes de produtos e devolve o preço de referência no Oba Hortifruti
// (Carrefour como reserva), com o produto mais parecido. Guarda o resultado por 3 dias.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { findRef, norm } from './match.js';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const TTL = 3 * 864e5;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let body: { names?: unknown } = {};
  try { body = await req.json(); } catch { /* corpo inválido */ }
  if (!Array.isArray(body.names)) return json({ error: 'Envie { names: [...] }' }, 400);
  const names = [...new Set(body.names.map((n) => String(n ?? '').trim().slice(0, 60)).filter(Boolean))].slice(0, 60);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const keys = names.map((n) => norm(n));
  const { data: cached } = await sb.from('feira_precos').select('term,data,fetched_at').in('term', keys);
  const hit = new Map((cached || []).filter((c) => Date.now() - new Date(c.fetched_at).getTime() < TTL).map((c) => [c.term, c.data]));
  const todo = names.filter((n) => !hit.has(norm(n)));
  const found = new Map<string, unknown>();
  for (let i = 0; i < todo.length; i += 4) { // 4 buscas por vez, para não sobrecarregar a loja
    await Promise.all(todo.slice(i, i + 4).map(async (n) => {
      try { found.set(n, await findRef(n)); } catch { found.set(n, undefined); }
    }));
  }
  const rows = [...found].filter(([, v]) => v !== undefined).map(([n, v]) => ({ term: norm(n), data: v, fetched_at: new Date().toISOString() }));
  if (rows.length) await sb.from('feira_precos').upsert(rows);
  const results: Record<string, unknown> = {};
  for (const n of names) results[n] = hit.has(norm(n)) ? hit.get(norm(n)) : (found.get(n) ?? null);
  return json({ results, at: Date.now() });
});
