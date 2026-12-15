// GET /api/rates?base=BRL — exchange rates for the secondary-currency display.
// Free upstream (open.er-api.com), cached 6 h in memory. Spends NO SerpApi quota,
// so it does not require the access code; only supported currencies are accepted.
import { json } from '../../api/lib/netlify.js';
import { getRates } from '../../api/lib/rates.js';

export default async request => {
  if (request.method !== 'GET') return json({ error: 'Use GET' }, 405);
  const base = String(new URL(request.url).searchParams.get('base') || 'BRL').toUpperCase();
  try {
    const out = await getRates(base);
    return json(out, 200, { 'Cache-Control': 'public, max-age=3600' });
  } catch (e) {
    if (e.status) return json({ error: e.message }, e.status);
    return json({ error: 'Cotações indisponíveis no momento.' }, 502);
  }
};

export const config = { path: '/api/rates' };
