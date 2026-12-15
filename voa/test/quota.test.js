import test from 'node:test';
import assert from 'node:assert/strict';
import {
  monthKey, quotaLimit, recordSearch, readUsed, memoryQuotaStore, setQuotaStore,
  pickAccount, combine, accountInfo, clearAccountCache, quotaStatus, DEFAULT_LIMIT,
} from '../api/lib/quota.js';
import { serpSearch } from '../api/lib/providers/serpapi.js';

const MOCK = { VOA_MOCK: '1' };

test('monthKey is the UTC month', () => {
  assert.equal(monthKey(new Date('2026-12-31T23:59:59Z')), '2026-12');
  assert.equal(monthKey(new Date('2027-01-01T00:00:00Z')), '2027-01');
});

test('quotaLimit defaults to 250 and accepts SERPAPI_MONTHLY_LIMIT', () => {
  assert.equal(quotaLimit({}), DEFAULT_LIMIT);
  assert.equal(quotaLimit({ SERPAPI_MONTHLY_LIMIT: '1000' }), 1000);
  assert.equal(quotaLimit({ SERPAPI_MONTHLY_LIMIT: 'x' }), 250);
  assert.equal(quotaLimit({ SERPAPI_MONTHLY_LIMIT: '-3' }), 250);
});

test('recordSearch counts per month with conditional writes', async () => {
  const s = memoryQuotaStore();
  setQuotaStore(s);
  try {
    const dec = new Date('2026-12-10T12:00:00Z'), jan = new Date('2027-01-02T12:00:00Z');
    assert.equal(await recordSearch(1, {}, dec), 1);
    assert.equal(await recordSearch(2, {}, dec), 3);
    assert.equal(await recordSearch(1, {}, jan), 1);
    assert.equal(await readUsed({}, dec), 3);
    assert.equal(await readUsed({}, jan), 1);
    assert.deepEqual([...s._map.keys()].sort(), ['m/2026-12', 'm/2027-01']);
    // concurrent increments are not lost
    await Promise.all(Array.from({ length: 10 }, () => recordSearch(1, {}, dec)));
    assert.equal(await readUsed({}, dec), 13);
  } finally { setQuotaStore(null); }
});

test('recordSearch never throws when the store fails', async () => {
  setQuotaStore({ async getWithMetadata() { throw new Error('down'); }, async setJSON() { throw new Error('down'); } });
  const orig = console.error; console.error = () => {};
  try { assert.equal(await recordSearch(1, {}), null); } finally { console.error = orig; setQuotaStore(null); }
});

test('pickAccount keeps only non-secret fields', () => {
  const a = pickAccount({ api_key: 'SECRET', account_email: 'x@y', plan_name: 'Free Plan', searches_per_month: 250, plan_searches_left: 200, this_month_usage: 50, extra_credits: 0 });
  assert.deepEqual(a, { plan: 'Free Plan', perMonth: 250, thisMonthUsage: 50, searchesLeft: 200, extraCredits: 0 });
  assert.ok(!JSON.stringify(a).includes('SECRET'));
  assert.equal(pickAccount({ error: 'Invalid API key' }), null);
  assert.equal(pickAccount(null), null);
});

test('combine: counter only, and account snapshot + searches since', () => {
  assert.deepEqual(combine({ used: 10, limit: 250, month: '2026-12', account: null }), { used: 10, limit: 250, month: '2026-12', left: 240, source: 'contador' });
  const acct = { perMonth: 250, thisMonthUsage: 19, searchesLeft: 231 };
  assert.deepEqual(combine({ used: 5, limit: 250, month: '2026-12', account: acct, counterAtSnapshot: 5 }), { used: 19, limit: 250, month: '2026-12', left: 231, source: 'serpapi' });
  assert.deepEqual(combine({ used: 8, limit: 250, month: '2026-12', account: acct, counterAtSnapshot: 5 }), { used: 22, limit: 250, month: '2026-12', left: 228, source: 'serpapi' });
  assert.equal(combine({ used: 300, limit: 250, month: 'm', account: null }).left, 0);
});

test('accountInfo: real endpoint shape, never forwards api_key, cached', async () => {
  clearAccountCache();
  let calls = 0, url = '';
  const fake = async u => { calls++; url = u; return { ok: true, json: async () => ({ api_key: 'K', searches_per_month: 250, plan_searches_left: 240, this_month_usage: 10, plan_name: 'Free Plan' }) }; };
  const a = await accountInfo({ SERPAPI_KEY: 'K' }, fake);
  assert.equal(a.searchesLeft, 240);
  assert.match(url, /^https:\/\/serpapi\.com\/account\.json\?api_key=K$/);
  await accountInfo({ SERPAPI_KEY: 'K' }, fake);
  assert.equal(calls, 1, 'cached');
  clearAccountCache();
  assert.equal(await accountInfo({}, fake), null, 'no key -> null');
  clearAccountCache();
  const orig = console.error; console.error = () => {};
  try { assert.equal(await accountInfo({ SERPAPI_KEY: 'K' }, async () => { throw new Error('net'); }), null); } finally { console.error = orig; }
  clearAccountCache();
});

test('mock: serpSearch counts calls and /quota status combines the account fixture', async () => {
  const s = memoryQuotaStore();
  setQuotaStore(s);
  clearAccountCache();
  try {
    const st0 = await quotaStatus(MOCK);
    assert.equal(st0.mock, true);
    assert.equal(st0.source, 'serpapi');
    assert.equal(st0.used, 19);
    assert.equal(st0.account.searchesLeft, 231);
    const d = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
    await serpSearch({ engine: 'google_flights', departure_id: 'GRU', arrival_id: 'MIA', outbound_date: d, type: '2', currency: 'BRL' }, MOCK);
    const st1 = await quotaStatus(MOCK);
    assert.equal(st1.counter, st0.counter + 1);
    assert.equal(st1.used, 20);
    assert.equal(st1.left, 230);
    await assert.rejects(serpSearch({ engine: 'google_flights', departure_id: 'GRU', arrival_id: 'ERR', outbound_date: d, type: '2' }, MOCK));
    assert.equal((await quotaStatus(MOCK)).counter, st1.counter, 'failed calls are not counted');
  } finally { setQuotaStore(null); clearAccountCache(); }
});

test('GET /api/quota through the dev server (no access code needed) + PWA files served', async () => {
  const { createServer } = await import('../server.js');
  const prev = { mock: process.env.VOA_MOCK, code: process.env.VOA_ACCESS_CODE };
  process.env.VOA_MOCK = '1';
  process.env.VOA_ACCESS_CODE = 'segredo';
  clearAccountCache();
  const server = await createServer(0);
  const base = `http://localhost:${server.address().port}`;
  try {
    const r = await fetch(base + '/api/quota');
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const j = await r.json();
    assert.equal(j.limit, 250);
    assert.match(j.month, /^\d{4}-\d{2}$/);
    assert.ok(Number.isFinite(j.used) && Number.isFinite(j.left));
    assert.ok(!JSON.stringify(j).includes('MOCK_KEY'), 'api_key never forwarded');
    assert.equal((await fetch(base + '/api/quota', { method: 'POST' })).status, 405);
    const m = await fetch(base + '/manifest.webmanifest');
    assert.match(m.headers.get('content-type'), /manifest\+json/);
    const sw = await fetch(base + '/sw.js');
    assert.equal(sw.status, 200);
    assert.match(sw.headers.get('content-type'), /javascript/);
    assert.equal((await fetch(base + '/icons/icon-512.png')).headers.get('content-type'), 'image/png');
    assert.match((await fetch(base + '/fonts/plus-jakarta-sans-latin-wght-normal.woff2')).headers.get('content-type'), /font\/woff2/);
  } finally {
    server.close();
    if (prev.mock === undefined) delete process.env.VOA_MOCK; else process.env.VOA_MOCK = prev.mock;
    if (prev.code === undefined) delete process.env.VOA_ACCESS_CODE; else process.env.VOA_ACCESS_CODE = prev.code;
    clearAccountCache();
  }
});
