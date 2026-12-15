// /api/awards — real award (miles) prices.
//   GET  -> {enabled, provider, reason?}   capability probe (no access code, no quota)
//   POST {origin, destination, date, back?, cabin?, flexDays?(0..3)}
//        -> 501 + explanation unless SEATS_AERO_KEY is configured;
//           otherwise seats.aero Cached Search (1 call per direction, cached 30 min).
// Never spends SerpApi quota.
import { json, readJson, requireAccess } from '../../api/lib/netlify.js';
import { status, runAwards, awardsEnabled, NOT_CONFIGURED } from '../../api/lib/awards.js';

export default async request => {
  if (request.method === 'GET') return json(status());
  if (request.method !== 'POST') return json({ error: 'Use GET ou POST' }, 405);
  if (!awardsEnabled()) return json({ error: NOT_CONFIGURED, enabled: false }, 501);
  const denied = await requireAccess(request);
  if (denied) return denied;
  const body = await readJson(request);
  if (!body) return json({ error: 'Requisição inválida.' }, 400);
  try {
    return json(await runAwards(body));
  } catch (e) {
    if (e.status) return json({ error: e.message, ...e.extra }, e.status);
    console.error('[voa] awards failed', e);
    return json({ error: 'Consulta de milhas indisponível. Tente novamente mais tarde.' }, 502);
  }
};

export const config = { path: '/api/awards' };
