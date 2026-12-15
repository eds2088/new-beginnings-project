// POST /api/price-calendar — opt-in month price calendar: a capped sample of dates
// (2..8 SerpApi searches; the UI shows "+N consultas" and asks for confirmation).
import { json, readJson, requireAccess } from '../../api/lib/netlify.js';
import { runPriceCalendar } from '../../api/lib/price-calendar.js';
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
    return json({ ...(await runPriceCalendar(body)), ...(mockEnabled() && { mock: true }) });
  } catch (e) {
    if (e.status) return json({ error: e.message, ...e.extra }, e.status);
    console.error('[voa] price-calendar failed', e);
    return json({ error: 'Consulta indisponível. Tente novamente mais tarde.' }, 502);
  }
};

export const config = { path: '/api/price-calendar' };
