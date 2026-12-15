// GET /api/destino?iata=MIA&date=YYYY-MM-DD&back=YYYY-MM-DD — destination panel:
// catalog data + reference notes (visa / vaccines / plugs / currency / language,
// "confirme em fontes oficiais") + weather from Open-Meteo (free, no key).
// Spends NO SerpApi quota. Requires the access code like the other functions.
import { json, requireAccess } from '../../api/lib/netlify.js';
import { destinoInfo } from '../../api/lib/destino.js';

export default async request => {
  if (request.method !== 'GET') return json({ error: 'Use GET' }, 405);
  const denied = await requireAccess(request);
  if (denied) return denied;
  const u = new URL(request.url).searchParams;
  const iata = String(u.get('iata') || '').toUpperCase();
  if (!/^[A-Z]{3}$/.test(iata)) return json({ error: 'Informe um código IATA (ex.: MIA).' }, 400);
  try {
    return json(await destinoInfo({ iata, date: u.get('date') || '', back: u.get('back') || '' }), 200, { 'Cache-Control': 'private, max-age=1800' });
  } catch (e) {
    if (e.status) return json({ error: e.message }, e.status);
    console.error('[voa] destino failed', e);
    return json({ error: 'Informações do destino indisponíveis.' }, 502);
  }
};

export const config = { path: '/api/destino' };
