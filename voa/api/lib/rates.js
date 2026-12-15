// Exchange rates for the secondary-currency display (GET /api/rates?base=BRL).
// Source: free https://open.er-api.com/v6/latest/<BASE> (no key, daily updates).
// In-memory cache per base for 6 hours (per serverless instance). On upstream
// failure a stale cached table is returned (stale: true) when available.
// VOA_MOCK=1 answers from test/fixtures/er_api_latest_USD.json (cross rates).
import { CURRENCY_CODES, isSupportedCurrency } from '../../public/js/lib/money-core.js';
import { HttpError } from './errors.js';
import { mockEnabled, loadFixture } from './providers/mock.js';

export const RATES_TTL = 6 * 60 * 60 * 1000;
export const RATES_URL = 'https://open.er-api.com/v6/latest/';
const cache = new Map();

export const clearRatesCache = () => cache.clear();

/** Keep only the supported currencies (small payload) with positive numbers. */
export function pickRates(rates, base) {
  const out = {};
  for (const c of CURRENCY_CODES) {
    const v = rates?.[c];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[c] = v;
  }
  out[base] = 1;
  return out;
}

/** Rebase a table {CODE: units per 1 from} to another base. */
export function rebase(rates, from, to) {
  const k = to === from ? 1 : rates[to];
  if (!(k > 0)) return null;
  return Object.fromEntries(Object.entries(rates).map(([c, v]) => [c, v / k]));
}

async function upstream(base, { env, fetchImpl }) {
  if (mockEnabled(env)) {
    const j = await loadFixture('er_api_latest_USD.json');
    const r = rebase(j.rates, j.base_code, base);
    if (!r) throw new Error('mock: unknown base');
    return { ...j, base_code: base, rates: r };
  }
  const r = await fetchImpl(RATES_URL + base, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  if (j?.result !== 'success' || !j.rates) throw new Error('rates: ' + (j?.['error-type'] || 'invalid response'));
  return j;
}

/**
 * @returns {Promise<{base:string, rates:object, updated:number|null, next:number|null, source:string, cached:boolean, stale?:boolean}>}
 */
export async function getRates(base, { env = process.env, fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  if (!isSupportedCurrency(base)) throw new HttpError(400, 'Moeda não suportada.');
  const hit = cache.get(base);
  if (hit && now - hit.at < RATES_TTL) return { ...hit.data, cached: true };
  try {
    const j = await upstream(base, { env, fetchImpl });
    const data = {
      base,
      rates: pickRates(j.rates, base),
      updated: Number.isFinite(j.time_last_update_unix) ? j.time_last_update_unix * 1000 : null,
      next: Number.isFinite(j.time_next_update_unix) ? j.time_next_update_unix * 1000 : null,
      source: 'open.er-api.com',
      ...(mockEnabled(env) && { mock: true }),
    };
    cache.set(base, { at: now, data });
    return { ...data, cached: false };
  } catch (e) {
    if (hit) return { ...hit.data, cached: true, stale: true };
    throw new HttpError(502, 'Cotações indisponíveis no momento.');
  }
}
