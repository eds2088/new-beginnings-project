// "Preços e moedas": pure money logic, baggage estimates, chart geometry, cost plans,
// exchange rates, booking options and the opt-in multi-search backends (mock provider).
import test from 'node:test';
import assert from 'node:assert/strict';
import { CURRENCIES, isSupportedCurrency, defaultAltCurrency, payers, priceSplit, convert, cardSim, tripVerdict, IOF_DEFAULT } from '../public/js/lib/money-core.js';
import { BAG_FEES, feeRow, bagEstimate, withOverrides, directions } from '../public/js/lib/baggage.js';
import { priceChart, historyStats, niceTicks, cleanHistory, nearestPoint } from '../public/js/lib/price-chart.js';
import { calendarPlan, onewaysPlan, spread, heatTier, CALENDAR_HARD_MAX } from '../public/js/lib/price-plan.js';
import { getRates, clearRatesCache, rebase, pickRates, RATES_TTL } from '../api/lib/rates.js';
import { bookingOptions, bookingBaggage, bookingRequest } from '../api/lib/booking.js';
import { runOneWays } from '../api/lib/oneways.js';
import { runPriceCalendar, calendarMax } from '../api/lib/price-calendar.js';
import { params } from '../api/lib/params.js';
import { mockSerp } from '../api/lib/providers/mock.js';
import ratesFn from '../netlify/functions/rates.mjs';
import onewaysFn from '../netlify/functions/oneways.mjs';
import calendarFn from '../netlify/functions/price-calendar.mjs';
import searchFn from '../netlify/functions/search.mjs';

process.env.VOA_MOCK = '1';
delete process.env.SERPAPI_KEY;
delete process.env.VOA_ACCESS_CODE;

const iso = d => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
const TODAY = iso(0);
const D = iso(30), B = iso(37);
const base = { mode: 'single', type: 'round', slices: [{ origin: 'GRU', destination: 'MIA', departure_date: D }], back: B, adults: 2, ages: [], cabin: 'economy', infantSeat: false, provider: 'google', currency: 'BRL' };
const post = (fn, path, body, method = 'POST') => fn(new Request('http://localhost' + path, { method, headers: { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body) }));

// ---------- money-core ----------
test('currencies: at least the 14 required, ISO codes, defaults', () => {
  for (const c of ['BRL', 'USD', 'EUR', 'GBP', 'ARS', 'CLP', 'UYU', 'PYG', 'COP', 'MXN', 'CAD', 'JPY', 'CHF', 'AUD']) assert.ok(isSupportedCurrency(c), c);
  assert.ok(CURRENCIES.every(c => /^[A-Z]{3}$/.test(c.code) && c.name));
  assert.equal(isSupportedCurrency('XXX'), false);
  assert.equal(defaultAltCurrency('BRL'), 'USD');
  assert.equal(defaultAltCurrency('EUR'), 'BRL');
});

test('payers follow Google categories (teens pay as adults, lap infants not counted)', () => {
  assert.deepEqual(payers({ adults: 2, ages: [] }), { adults: 2, children: 0, lap: 0, seat: 0, seats: 2, people: 2 });
  const p = payers({ adults: 1, ages: [15, 5, 1], infantSeat: false });
  assert.equal(p.adults, 2); assert.equal(p.children, 1); assert.equal(p.lap, 1); assert.equal(p.seats, 3); assert.equal(p.people, 4);
  assert.equal(payers({ adults: 1, ages: [0], infantSeat: true }).seats, 2);
  assert.equal(payers(null).seats, 1);
});

test('priceSplit: Google price is the group total; cache price is per person', () => {
  const q = { adults: 2, ages: [8] };
  assert.deepEqual(priceSplit({ price: 3000, kind: 'flight' }, q), { total: 3000, perPerson: 1000, seats: 3, lap: 0, estimate: false });
  const c = priceSplit({ price: 1000, kind: 'cache' }, q);
  assert.equal(c.total, 3000); assert.equal(c.perPerson, 1000); assert.equal(c.estimate, true);
  assert.equal(priceSplit({ price: null }, q), null);
});

test('convert uses direct and cross rates; unknown -> null', () => {
  const tbl = { base: 'USD', rates: { USD: 1, BRL: 5, EUR: 0.9 } };
  assert.equal(convert(10, 'USD', 'BRL', tbl), 50);
  assert.equal(convert(50, 'BRL', 'USD', tbl), 10);
  assert.ok(Math.abs(convert(50, 'BRL', 'EUR', tbl) - 9) < 1e-9);
  assert.equal(convert(5, 'BRL', 'BRL', null), 5);
  assert.equal(convert(5, 'BRL', 'JPY', tbl), null);
  assert.equal(convert(5, 'BRL', 'USD', null), null);
});

test('cardSim: IOF only for international, installments with and without interest', () => {
  assert.equal(IOF_DEFAULT, 3.5);
  const a = cardSim({ price: 1000, international: true });
  assert.equal(a.iof, 35); assert.equal(a.totalPaid, 1035); assert.equal(a.installment, 1035);
  const b = cardSim({ price: 1000, international: false, installments: 10 });
  assert.equal(b.iof, 0); assert.equal(b.installment, 100); assert.equal(b.interest, 0);
  // Price table: 1000 at 2% a.m. in 12x -> 94.56
  const c = cardSim({ price: 1000, installments: 12, interestPct: 2 });
  assert.ok(Math.abs(c.installment - 94.56) < 0.01, c.installment);
  assert.ok(Math.abs(c.totalPaid - 1134.72) < 0.1);
  assert.ok(c.extraPct > 13 && c.extraPct < 14);
  const d = cardSim({ price: 1000, international: true, iofPct: 6.38, installments: 99 });
  assert.equal(d.installments, 12); assert.ok(Math.abs(d.iof - 63.8) < 1e-9);
});

test('tripVerdict: round vs two one-ways', () => {
  assert.equal(tripVerdict(2000, 1200, 1100).cheaper, 'round');
  const v = tripVerdict(3000, 1200, 1100);
  assert.equal(v.cheaper, 'oneways'); assert.equal(v.sum, 2300); assert.equal(v.diff, -700);
  assert.equal(tripVerdict(2300, 1200, 1100).cheaper, 'tie');
  assert.equal(tripVerdict(2300, null, 1100).cheaper, 'unknown');
});

// ---------- baggage ----------
test('baggage: table rows have fees, codes and names', () => {
  for (const r of BAG_FEES) {
    assert.ok(r.id && r.name && r.codes.length && r.match.length, r.id);
    assert.ok(r.included || (r.intl && r.intl.amount > 0 && /^[A-Z]{3}$/.test(r.intl.currency)), r.id);
  }
});

test('baggage: matches by flight number, then airline name', () => {
  assert.equal(feeRow({ segments: [{ flight: 'LA 8064', airline: 'LATAM' }] }).id, 'LA');
  assert.equal(feeRow({ segments: [{ flight: '', airline: 'Copa Airlines' }] }).id, 'CM');
  assert.equal(feeRow({ airline: 'GOL / American' }).id, 'G3');
  assert.equal(feeRow({ segments: [{ flight: 'ZZ 1', airline: 'Unknown Air' }] }), null);
});

test('baggage: estimate = bags × seats × directions × fee; included first bag; overrides', () => {
  const o = { segments: [{ flight: 'LA 3000', airline: 'LATAM' }], features: [] };
  const dom = bagEstimate(o, { bags: 1, seats: 2, dirs: 2, domestic: true });
  assert.deepEqual([dom.amount, dom.currency, dom.count, dom.included], [640, 'BRL', 4, false]);
  const intl = bagEstimate(o, { bags: 2, seats: 1, dirs: 1, domestic: false });
  assert.deepEqual([intl.amount, intl.currency], [120, 'USD']);
  // provider says a checked bag is included -> only extra bags are charged
  const inc = bagEstimate({ ...o, features: ['1 bagagem despachada incluída'] }, { bags: 1, seats: 2, dirs: 2 });
  assert.equal(inc.amount, 0); assert.equal(inc.included, true);
  const ek = bagEstimate({ segments: [{ flight: 'EK 262', airline: 'Emirates' }] }, { bags: 1, seats: 1, dirs: 2 });
  assert.equal(ek.amount, 0);
  const none = bagEstimate({ segments: [{ flight: 'EK 262', airline: 'Emirates' }], features: ['Sem bagagem despachada'] }, { bags: 1, seats: 1, dirs: 1 });
  assert.ok(none.amount > 0);
  const generic = bagEstimate({ segments: [{ flight: 'ZZ 1', airline: 'Unknown' }] }, { bags: 1, seats: 1, dirs: 1 });
  assert.equal(generic.generic, true); assert.equal(generic.currency, 'USD');
  assert.equal(bagEstimate(o, { bags: 0 }), null);
  const t2 = withOverrides(BAG_FEES, { LA: { dom: 99 } });
  assert.equal(bagEstimate(o, { bags: 1, seats: 1, dirs: 1, domestic: true, table: t2 }).amount, 99);
  assert.equal(t2.find(r => r.id === 'LA').intl.amount, 60);
  assert.deepEqual([directions({ type: 'one' }), directions({ type: 'round' }), directions({ type: 'multi', slices: [1, 2, 3] })], [1, 2, 3]);
});

// ---------- chart ----------
test('price chart: cleans history, stats, ticks, svg + hover points', () => {
  const h = [[300, 10], [100, 30], [200, 20], [200, 25], ['x', 1]];
  assert.deepEqual(cleanHistory(h), [[100, 30], [200, 25], [300, 10]]);
  const st = historyStats([[0, 100], [86400 * 10, 80], [86400 * 20, 90]]);
  assert.equal(st.min, 80); assert.equal(st.days, 20); assert.equal(Math.round(st.changePct), -10);
  const ticks = niceTicks(2312, 3480);
  assert.ok(ticks[0] <= 2312 && ticks.at(-1) >= 3480 && ticks.length <= 7, ticks.join());
  const c = priceChart([[0, 100], [86400, 120], [172800, 90]], { range: [95, 110], width: 400, height: 200, fmtPrice: v => 'R$' + v, fmtDate: () => 'd', title: 'a "b"' });
  assert.match(c.svg, /^<svg class="price-chart" viewBox="0 0 400 200"/);
  assert.match(c.svg, /pc-band/); assert.match(c.svg, /aria-label="a &quot;b&quot;"/);
  assert.equal(c.points.length, 3);
  assert.ok(c.points.every(p => p.x >= c.box.left && p.x <= c.box.right && p.y >= c.box.top && p.y <= c.box.bottom));
  assert.equal(nearestPoint(c.points, c.points[1].x + 3).v, 120);
  assert.equal(priceChart([[0, 1]]), null);
});

// ---------- plans ----------
test('calendar plan: spread samples, keep trip length, cap', () => {
  assert.deepEqual(spread(['a', 'b', 'c', 'd', 'e'], 3), ['a', 'c', 'e']);
  const month = iso(60).slice(0, 7);
  const p = calendarPlan(base, { month, samples: 6 }, TODAY);
  assert.equal(p.error, ''); assert.equal(p.calls, 6); assert.equal(p.tripDays, 7);
  assert.ok(p.items.every(i => i.depart.startsWith(month) && i.depart > TODAY));
  assert.equal(new Date(p.items[0].back) - new Date(p.items[0].depart), 7 * 86400000);
  assert.ok(calendarPlan(base, { month, samples: 9 }, TODAY).error);
  assert.ok(calendarPlan(base, { month, samples: 6 }, TODAY, 4).error);
  assert.ok(calendarPlan({ ...base, provider: 'cache' }, { month, samples: 4 }, TODAY).error);
  assert.ok(calendarPlan(base, { month: '2001-01', samples: 4 }, TODAY).error);
  const one = calendarPlan({ ...base, type: 'one' }, { month, samples: 4 }, TODAY);
  assert.equal(one.tripDays, null); assert.ok(one.items.every(i => i.back === null));
  assert.equal(CALENDAR_HARD_MAX, 8);
  assert.deepEqual([heatTier(10, 10, 20), heatTier(20, 10, 20), heatTier(15, 10, 20), heatTier(5, 5, 5), heatTier(null, 1, 2)], [0, 4, 2, 0, null]);
});

test('oneways plan: only round trips, 2 calls', () => {
  assert.deepEqual(onewaysPlan(base), { calls: 2, error: '' });
  assert.ok(onewaysPlan({ ...base, type: 'one' }).error);
  assert.ok(onewaysPlan({ ...base, mode: 'br' }).error);
});

// ---------- rates ----------
test('rates: mock fixture rebased, supported currencies only, cache', async () => {
  clearRatesCache();
  const r = await getRates('BRL');
  assert.equal(r.base, 'BRL'); assert.equal(r.rates.BRL, 1);
  assert.ok(Math.abs(r.rates.USD - 1 / 5.4) < 1e-9);
  assert.equal(r.rates.CNY, undefined);
  assert.equal(r.cached, false);
  assert.equal((await getRates('BRL')).cached, true);
  await assert.rejects(getRates('XXX'), e => e.status === 400);
  assert.deepEqual(rebase({ USD: 1, BRL: 5 }, 'USD', 'BRL'), { USD: 0.2, BRL: 1 });
  assert.deepEqual(pickRates({ USD: 2, BRL: -1, ZZZ: 3 }, 'EUR'), { USD: 2, EUR: 1 });
});

test('rates: real upstream shape, 6h cache, stale fallback, failure -> 502', async () => {
  clearRatesCache();
  const env = {};
  let calls = 0;
  const ok = async url => {
    calls++;
    assert.equal(url, 'https://open.er-api.com/v6/latest/EUR');
    return { ok: true, json: async () => ({ result: 'success', base_code: 'EUR', time_last_update_unix: 1, rates: { EUR: 1, BRL: 6, USD: 1.1 } }) };
  };
  const t0 = 1_000_000;
  const a = await getRates('EUR', { env, fetchImpl: ok, now: t0 });
  assert.deepEqual([a.rates.BRL, a.updated, a.source], [6, 1000, 'open.er-api.com']);
  await getRates('EUR', { env, fetchImpl: ok, now: t0 + RATES_TTL - 1 });
  assert.equal(calls, 1);
  const fail = async () => { throw new Error('offline'); };
  const stale = await getRates('EUR', { env, fetchImpl: fail, now: t0 + RATES_TTL + 1 });
  assert.equal(stale.stale, true); assert.equal(stale.rates.BRL, 6);
  await assert.rejects(getRates('GBP', { env, fetchImpl: fail }), e => e.status === 502);
  const bad = async () => ({ ok: true, json: async () => ({ result: 'error', 'error-type': 'unsupported-code' }) });
  await assert.rejects(getRates('JPY', { env, fetchImpl: bad }), e => e.status === 502);
  clearRatesCache();
});

test('GET /api/rates (mock) works without access code and validates base', async () => {
  process.env.VOA_ACCESS_CODE = 'segredo';
  try {
    const r = await post(ratesFn, '/api/rates?base=usd', null, 'GET');
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.base, 'USD'); assert.equal(j.rates.BRL, 5.4);
    assert.match(r.headers.get('cache-control'), /max-age/);
    assert.equal((await post(ratesFn, '/api/rates?base=XYZ', null, 'GET')).status, 400);
    assert.equal((await post(ratesFn, '/api/rates', {})).status, 405);
  } finally { delete process.env.VOA_ACCESS_CODE; }
});

// ---------- booking options ----------
test('params: bookingToken -> booking_token (and never with departure_token)', () => {
  const p = params({ ...base, departureToken: 'dep', bookingToken: 'book' });
  assert.equal(p.booking_token, 'book'); assert.equal(p.departure_token, undefined);
  assert.equal(params({ ...base, bookingToken: 'x'.repeat(13000) }).booking_token, undefined);
  assert.equal(params({ ...base, mode: 'br', bookingToken: 'b' }).booking_token, undefined);
  assert.equal(params({ ...base, currency: 'JPY' }).currency, 'JPY');
});

test('bookingOptions: sellers sorted by price, Google-only POST forms, separate tickets', async () => {
  const j = await mockSerp({ engine: 'google_flights', booking_token: 'mock', outbound_date: D });
  const opts = bookingOptions(j);
  assert.equal(opts.length, 4);
  assert.deepEqual(opts.map(o => o.seller), ['Kiwi.com', 'Decolar', 'LATAM', 'LATAM']);
  assert.ok(opts.every((o, i) => !i || o.price >= opts[i - 1].price));
  assert.deepEqual(opts[0].requests[0].fields, [['u', 'mock-kiwi']]);
  assert.equal(opts[2].title, 'Light');
  assert.deepEqual(bookingBaggage(j), ['1 bagagem de mão grátis', '1ª bagagem despachada: R$ 290']);
  assert.equal(bookingRequest({ url: 'https://evil.example/x', post_data: 'a=1' }), null);
  const sep = bookingOptions({ booking_options: [{ departing: { book_with: 'A', price: 100, booking_request: { url: 'https://www.google.com/travel/clk/f', post_data: 'u=1' } }, returning: { book_with: 'B', price: 150 } }, { together: { price: 'x' } }] });
  assert.equal(sep[0].seller, 'A + B'); assert.equal(sep[0].price, 250); assert.equal(sep[0].separate, true);
  assert.equal(sep[0].requests.length, 1); assert.equal(sep[1].price, null);
});

test('POST /api/search with bookingToken returns sellers (mock)', async () => {
  const r = await post(searchFn, '/api/search', { ...base, type: 'one', back: undefined, bookingToken: 'mock-booking-la8064' });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.offers.length, 0);
  assert.equal(j.bookingOptions.length, 4);
  assert.equal(j.currency, 'BRL'); assert.equal(j.mock, true);
  assert.ok(j.baggage.length);
});

test('POST /api/search returns the requested currency and insights', async () => {
  const r = await post(searchFn, '/api/search', { ...base, type: 'one', back: undefined, currency: 'USD' });
  const j = await r.json();
  assert.equal(j.currency, 'USD');
  assert.ok(j.offers.every(o => o.currency === 'USD'));
  assert.ok(['low', 'typical', 'high'].includes(j.insights.level));
  assert.ok(j.insights.history.length > 10 && j.insights.range.length === 2);
});

// ---------- round trip vs two one-ways ----------
test('runOneWays: 2 searches (out + back), cost confirmation', async () => {
  await assert.rejects(runOneWays({ ...base }), e => e.status === 409 && e.extra.calls === 2);
  await assert.rejects(runOneWays({ ...base, type: 'one', confirmCalls: 2 }), e => e.status === 400);
  const seen = [];
  const search = async (p, env) => { seen.push(p); return mockSerp(p, env); };
  const r = await runOneWays({ ...base, currency: 'EUR', confirmCalls: 2 }, { search });
  assert.equal(seen.length, 2);
  assert.deepEqual(seen.map(p => [p.type, p.departure_id, p.arrival_id, p.outbound_date, p.return_date]), [[2, 'GRU', 'MIA', D, undefined], [2, 'MIA', 'GRU', B, undefined]]);
  assert.ok(r.outbound.price > 0 && r.inbound.price > 0);
  assert.equal(r.total, r.outbound.price + r.inbound.price);
  assert.equal(r.currency, 'EUR'); assert.equal(r.calls, 2);
  const res = await post(onewaysFn, '/api/oneways', { ...base, confirmCalls: 2 });
  assert.equal(res.status, 200);
  assert.equal((await post(onewaysFn, '/api/oneways', { ...base, confirmCalls: 1 })).status, 409);
});

// ---------- month price calendar ----------
test('runPriceCalendar: capped sample, confirmation, cells with prices', async () => {
  const month = iso(60).slice(0, 7);
  const body = { ...base, calendar: { month, samples: 4 } };
  await assert.rejects(runPriceCalendar(body), e => e.status === 409 && e.extra.calls === 4);
  let n = 0;
  const r = await runPriceCalendar({ ...body, confirmCalls: 4 }, { search: async (p, env) => { n++; return mockSerp(p, env); } });
  assert.equal(n, 4); assert.equal(r.days.length, 4); assert.equal(r.tripDays, 7);
  assert.ok(r.days.every(d => d.price > 0 && d.depart.startsWith(month)));
  assert.ok(new Set(r.days.map(d => d.price)).size > 1, 'mock prices vary by date');
  assert.equal(calendarMax({ VOA_CALENDAR_MAX_CALLS: '5' }), 5);
  assert.equal(calendarMax({ VOA_CALENDAR_MAX_CALLS: '50' }), 8);
  await assert.rejects(runPriceCalendar({ ...base, calendar: { month, samples: 6 }, confirmCalls: 6 }, { env: { VOA_MOCK: '1', VOA_CALENDAR_MAX_CALLS: '4' } }), e => e.status === 400);
  const res = await post(calendarFn, '/api/price-calendar', { ...body, confirmCalls: 4 });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).days.length, 4);
  // provider errors on every date -> 502
  const err = await post(calendarFn, '/api/price-calendar', { ...body, slices: [{ ...base.slices[0], destination: 'ERR' }], confirmCalls: 4 });
  assert.equal(err.status, 502);
});
