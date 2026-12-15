// In-memory cached JSON fetch with one retry on timeout.
// The cache lives per process (not shared across serverless instances).

const cache = new Map();
const inflight = new Map(); // url -> Promise: identical parallel requests share one provider call
const MAX_ENTRIES = 150;

export class ProviderError extends Error {
  constructor(message, provider = '') {
    super(message);
    this.provider = provider;
  }
}

/**
 * @param {object} [opts] onFetched(): called once after a successful network fetch
 *   (not for cache hits) — e.g. the SerpApi monthly counter.
 */
export async function cachedFetch(url, ttl, opts = {}) {
  const old = cache.get(url);
  if (old && Date.now() - old.at < ttl) return old.data;
  const running = inflight.get(url);
  if (running) return running;
  const p = fetchOnce(url, opts);
  inflight.set(url, p);
  try { return await p; } finally { inflight.delete(url); }
}

async function fetchOnce(url, { onFetched } = {}) {
  let r, j;
  for (let i = 0; i < 2; i++) {
    try {
      r = await fetch(url, { signal: AbortSignal.timeout(i ? 20000 : 30000) });
      j = await r.json();
      break;
    } catch (e) {
      if (i || e.name !== 'TimeoutError') throw e;
    }
  }
  if (j.error && /hasn't returned any results|no results/i.test(String(j.error))) return {};
  if (!r.ok || j.error || j.success === false) {
    throw new ProviderError(
      'Provedor recusou a consulta ou a franquia foi atingida. Verifique a conta e a chave.',
      typeof j.error === 'string' ? j.error : '');
  }
  if (onFetched) await onFetched();
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(url, { at: Date.now(), data: j });
  return j;
}

export function clearCache() { cache.clear(); inflight.clear(); }
