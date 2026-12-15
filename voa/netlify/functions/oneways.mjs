// POST /api/oneways — opt-in: round trip vs two one-way tickets (2 SerpApi searches,
// the UI shows "+2 consultas" and asks for confirmation; confirmCalls must be 2).
import { json, readJson, requireAccess } from '../../api/lib/netlify.js';
import { runOneWays } from '../../api/lib/oneways.js';
import { serpAvailable } from '../../api/lib/providers/serpapi.js';
import { mockEnabled } from '../../api/lib/providers/mock.js';

export default async request => {
  if (request.method !== 'POST') return json({ error: 'Use POST' }, 405);
  const denied = await requireAccess(request);
  if (denied) return denied;
  const body = await readJson(request);
  if (!body) return json({ error: 'Requisição inválida.' }, 400);
  if (!serpAvailable()) return json({ error: 'Configure SERPAPI_KEY (plano Free) para consultar Google Flights e Explore.' }, 503);
  try {
    return json({ ...(await runOneWays(body)), ...(mockEnabled() && { mock: true }) });
  } catch (e) {
    if (e.status) return json({ error: e.message, ...e.extra }, e.status);
    console.error('[voa] oneways failed', e);
    return json({ error: 'Consulta indisponível. Tente novamente mais tarde.' }, 502);
  }
};

export const config = { path: '/api/oneways' };
