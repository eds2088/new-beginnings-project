// SerpApi client (Google Flights / Google Travel Explore).
// FREE PLAN: 250 searches/month. Every call here spends quota unless cached
// or VOA_MOCK=1. Features that need several calls must be opt-in and capped.
import { cachedFetch } from '../fetch.js';
import { mockEnabled, mockSerp } from './mock.js';
import { recordSearch } from '../quota.js';

export const SERP_TTL = 15 * 60 * 1000;

export class MissingKeyError extends Error {}

/** True when a real or mock SerpApi call is possible. */
export const serpAvailable = (env = process.env) => mockEnabled(env) || !!env.SERPAPI_KEY;

/**
 * Run one SerpApi search. `p` are SerpApi params (without api_key).
 * Returns raw SerpApi JSON. Throws MissingKeyError when not configured.
 */
export async function serpSearch(p, env = process.env) {
  if (mockEnabled(env)) {
    const j = await mockSerp(p, env);
    await recordSearch(1, env); // mock calls are counted in memory (header counter is testable)
    return j;
  }
  if (!env.SERPAPI_KEY) throw new MissingKeyError('Configure SERPAPI_KEY (plano Free) para consultar Google Flights e Explore.');
  return cachedFetch('https://serpapi.com/search.json?' + new URLSearchParams({ ...p, api_key: env.SERPAPI_KEY }), SERP_TTL, { onFetched: () => recordSearch(1, env) });
}
