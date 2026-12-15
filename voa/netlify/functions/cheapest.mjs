// POST /api/cheapest — opt-in multi-search tool (see api/lib/cheapest.js). Spends up to the
// capped number of SerpApi searches the user confirmed in the UI ("+N consultas").
import { json, readJson, requireAccess } from '../../api/lib/netlify.js';
import { runCheapest } from '../../api/lib/cheapest.js';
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
    const out = await runCheapest(body);
    return json({ ...out, ...(mockEnabled() && { mock: true }) });
  } catch (e) {
    if (e.status) return json({ error: e.message, ...e.extra }, e.status);
    console.error('[voa] cheapest failed', e);
    return json({ error: 'Consulta indisponível. Tente novamente mais tarde.' }, 502);
  }
};

export const config = { path: '/api/cheapest' };
