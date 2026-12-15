// Monthly SerpApi usage counter + SerpApi account status.
//
// - recordSearch(n): called by serpSearch() after every real provider call (cache misses
//   only — cached answers cost nothing). Stored in @netlify/blobs store "voa-quota",
//   key "m/<YYYY-MM>" (UTC month), JSON {used, updated}. Writes are conditional
//   (onlyIfMatch etag, 10 tries with jitter) so concurrent function instances do not lose counts.
//   With VOA_MOCK=1 (or VOA_QUOTA_MEMORY=1, or when Blobs is unavailable) an in-memory
//   store is used — mock calls are counted there so the header counter can be tested.
// - accountInfo(): GET https://serpapi.com/account.json?api_key=… (does NOT consume
//   searches), cached 10 min per instance. Only non-secret fields are kept (the
//   upstream response also echoes the api_key — it is never forwarded).
// - quotaStatus(): {used, limit, month, left, source:'serpapi'|'contador', counter, persistent, account|null, mock?}
//
// Env: SERPAPI_MONTHLY_LIMIT (default 250), VOA_QUOTA_MEMORY=1 (force memory store).
import { mockEnabled, loadFixture } from './providers/mock.js';

export const DEFAULT_LIMIT = 250;
export const STORE_NAME = 'voa-quota';
const ACCOUNT_TTL = 10 * 60 * 1000;

/** UTC month key, e.g. "2026-12". */
export const monthKey = (d = new Date()) => new Date(d).toISOString().slice(0, 7);

export function quotaLimit(env = process.env) {
  const n = parseInt(env.SERPAPI_MONTHLY_LIMIT, 10);
  return n > 0 ? n : DEFAULT_LIMIT;
}

/** In-memory store with the subset of the Blobs API used here (incl. etags). */
export function memoryQuotaStore() {
  const m = new Map();
  let v = 0;
  return {
    async getWithMetadata(key) {
      const e = m.get(key);
      return e ? { data: JSON.parse(e.body), etag: e.etag, metadata: {} } : null;
    },
    async get(key) { const e = m.get(key); return e ? JSON.parse(e.body) : null; },
    async setJSON(key, value, opts = {}) {
      const cur = m.get(key);
      if (opts.onlyIfMatch && (!cur || cur.etag !== opts.onlyIfMatch)) return { modified: false };
      if (opts.onlyIfNew && cur) return { modified: false };
      m.set(key, { body: JSON.stringify(value), etag: `"${++v}"` });
      return { modified: true, etag: `"${v}"` };
    },
    _map: m,
  };
}

let mem = null;
let injected = null;
let persistent = false;

/** Tests may inject a store (null restores the default). */
export const setQuotaStore = s => { injected = s; };

export async function quotaStore(env = process.env) {
  if (injected) { persistent = true; return injected; }
  if (mockEnabled(env) || env.VOA_QUOTA_MEMORY === '1') { persistent = false; return (mem ||= memoryQuotaStore()); }
  try {
    const { getStore } = await import('@netlify/blobs');
    const s = getStore({ name: STORE_NAME, consistency: 'strong' });
    persistent = true;
    return s;
  } catch (e) {
    console.error('[voa] quota: @netlify/blobs unavailable, counting in memory', e?.message);
    persistent = false;
    return (mem ||= memoryQuotaStore());
  }
}

const keyFor = month => 'm/' + month;

/** Add n searches to this month's counter. Never throws (a counter must not break a search). */
export async function recordSearch(n = 1, env = process.env, now = new Date()) {
  try {
    const store = await quotaStore(env);
    const key = keyFor(monthKey(now));
    for (let i = 0; i < 10; i++) {
      if (i) await new Promise(r => setTimeout(r, Math.random() * 25 * i)); // jittered backoff after a conflict
      const cur = store.getWithMetadata ? await store.getWithMetadata(key, { type: 'json' }) : null;
      const used = (cur?.data?.used || 0) + n;
      const value = { used, updated: new Date(now).toISOString() };
      const opts = cur?.etag ? { onlyIfMatch: cur.etag } : { onlyIfNew: true };
      const res = await store.setJSON(key, value, opts);
      // Older Blobs versions return undefined (no conditional writes): accept.
      if (!res || res.modified !== false) return used;
    }
    console.error('[voa] quota: counter update conflicted 10 times');
  } catch (e) {
    console.error('[voa] quota: could not record search', e?.message);
  }
  return null;
}

export async function readUsed(env = process.env, now = new Date()) {
  const store = await quotaStore(env);
  const key = keyFor(monthKey(now));
  const cur = store.getWithMetadata ? await store.getWithMetadata(key, { type: 'json' }) : { data: await store.get(key, { type: 'json' }) };
  return cur?.data?.used || 0;
}

/** Keep only non-secret account fields. */
export function pickAccount(j) {
  if (!j || typeof j !== 'object' || j.error) return null;
  const num = v => (Number.isFinite(+v) && v !== null && v !== '' ? +v : null);
  return {
    plan: typeof j.plan_name === 'string' ? j.plan_name.slice(0, 60) : null,
    perMonth: num(j.searches_per_month),
    thisMonthUsage: num(j.this_month_usage),
    searchesLeft: num(j.plan_searches_left ?? j.total_searches_left),
    extraCredits: num(j.extra_credits),
  };
}

let accountCache = null;
export const clearAccountCache = () => { accountCache = null; };

/** SerpApi account status (free endpoint). Returns null when unavailable. */
export async function accountInfo(env = process.env, fetchImpl = fetch) {
  if (accountCache && Date.now() - accountCache.at < ACCOUNT_TTL) return accountCache.data;
  let data = null;
  try {
    if (mockEnabled(env)) data = pickAccount(await loadFixture('serpapi_account.json'));
    else if (env.SERPAPI_KEY) {
      const r = await fetchImpl('https://serpapi.com/account.json?' + new URLSearchParams({ api_key: env.SERPAPI_KEY }), { signal: AbortSignal.timeout(8000) });
      data = r.ok ? pickAccount(await r.json()) : null;
    }
  } catch (e) {
    console.error('[voa] quota: account.json unavailable', e?.message);
    data = null;
  }
  accountCache = { at: Date.now(), data };
  return data;
}

/**
 * Combine Voa's counter with the SerpApi account snapshot.
 * The snapshot is up to 10 min old, so searches counted by Voa after it was taken
 * (counter - counterAtSnapshot) are added to it. Pure; exported for tests.
 */
export function combine({ used, limit, month, account, counterAtSnapshot }) {
  const base = { used, limit, month, left: Math.max(0, limit - used), source: 'contador' };
  if (!account || account.thisMonthUsage == null) return base;
  const since = Math.max(0, used - (counterAtSnapshot ?? used));
  const perMonth = account.perMonth || limit;
  const acctUsed = account.thisMonthUsage + since;
  const left = account.searchesLeft != null ? Math.max(0, account.searchesLeft - since) : Math.max(0, perMonth - acctUsed);
  return { used: acctUsed, limit: perMonth, month, left, source: 'serpapi' };
}

export async function quotaStatus(env = process.env, { now = new Date(), fetchImpl = fetch } = {}) {
  const limit = quotaLimit(env);
  let used = 0, counterOk = true;
  try { used = await readUsed(env, now); } catch (e) { counterOk = false; console.error('[voa] quota: read failed', e?.message); }
  const fresh = !accountCache || Date.now() - accountCache.at >= ACCOUNT_TTL;
  const account = await accountInfo(env, fetchImpl);
  if (fresh) accountCache.counter = used;
  const out = {
    ...combine({ used, limit, month: monthKey(now), account, counterAtSnapshot: accountCache?.counter }),
    counter: used,
    persistent: persistent && counterOk,
    account,
  };
  if (mockEnabled(env)) out.mock = true;
  return out;
}
