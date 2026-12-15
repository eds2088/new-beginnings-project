import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { normalize, insights } from '../api/search.js';
import { mockSerp, mockTravelpayouts, shiftDates, mockEnabled } from '../api/lib/providers/mock.js';
import { serpSearch } from '../api/lib/providers/serpapi.js';

process.env.VOA_MOCK = '1';
delete process.env.SERPAPI_KEY;
delete process.env.VOA_ACCESS_CODE;

const iso = d => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
const date = iso(30), back = iso(37);
const base = { mode: 'single', type: 'one', slices: [{ origin: 'GRU', destination: 'MIA', departure_date: date }], adults: 1, ages: [], cabin: 'economy' };

async function call(body, headers = {}) {
  let out, code;
  const res = { status(n) { code = n; return res; }, json(x) { out = x; return res; } };
  await handler({ method: 'POST', headers, body: JSON.stringify(body) }, res);
  return { code, out };
}

test('mockEnabled reads env', () => {
  assert.equal(mockEnabled({ VOA_MOCK: '1' }), true);
  assert.equal(mockEnabled({}), false);
});

test('shiftDates moves every ISO date', () => {
  assert.deepEqual(shiftDates({ a: '2027-03-10 23:55', b: ['2027-03-31'] }, 1), { a: '2027-03-11 23:55', b: ['2027-04-01'] });
});

test('serpSearch uses mock without key and never fetches', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = () => { throw Error('network call attempted'); };
  try {
    const j = await serpSearch({ engine: 'google_flights', departure_id: 'GRU', arrival_id: 'MIA', outbound_date: date, type: 2, currency: 'BRL' });
    assert.ok(j.best_flights.length && j.other_flights.length);
    assert.equal(j.search_metadata.mock, true);
  } finally { globalThis.fetch = orig; }
});

test('one-way mock: dates shifted, airports relabeled, currency labeled, logos offline', async () => {
  const { code, out } = await call({ ...base, slices: [{ origin: 'CGH', destination: 'JFK', departure_date: date }], currency: 'USD' });
  assert.equal(code, 200);
  assert.equal(out.mock, true);
  assert.equal(out.currency, 'USD');
  assert.ok(out.offers.length >= 5);
  for (const o of out.offers) {
    assert.equal(o.currency, 'USD');
    assert.equal(o.segments[0].from, 'CGH');
    assert.equal(o.segments.at(-1).to, 'JFK');
    assert.equal(o.destination, 'JFK');
    assert.ok(o.segments[0].depart.startsWith(date));
    assert.ok(o.bookingToken);
    assert.equal(o.departureToken, null);
    assert.ok(!o.logo || o.logo.startsWith('data:image/svg+xml'));
  }
  const withEmissions = out.offers.find(o => o.emissions);
  assert.ok(withEmissions.emissions.grams > 0 && withEmissions.emissions.typical > 0);
  assert.ok(out.offers.some(o => o.layovers.length));
  assert.equal(out.insights.level, 'typical');
  assert.equal(out.insights.range.length, 2);
  assert.ok(out.insights.history.length > 10);
  assert.ok(Math.abs(out.insights.history.at(-1)[0] - Date.now() / 1000) < 120);
});

test('round trip mock: outbound has departure tokens, return leg uses return fixture', async () => {
  const q = { ...base, type: 'round', back };
  const first = await call(q);
  assert.equal(first.code, 200);
  assert.ok(first.out.offers.every(o => o.departureToken && o.partial));
  const ret = await call({ ...q, departureToken: first.out.offers[0].departureToken });
  assert.equal(ret.code, 200);
  assert.ok(ret.out.offers.length >= 2);
  for (const o of ret.out.offers) {
    assert.equal(o.returnLeg, true);
    assert.equal(o.segments[0].from, 'MIA');
    assert.equal(o.destination, 'MIA');
    assert.equal(o.segments.at(-1).to, 'GRU');
    assert.ok(o.segments[0].depart.startsWith(back));
  }
});

test('explore mock: Brazil vs world, coordinates and images', async () => {
  const br = await call({ ...base, mode: 'br', type: 'round', back, slices: [{ origin: 'GRU', departure_date: date }] });
  assert.equal(br.code, 200);
  assert.ok(br.out.offers.length >= 5);
  assert.ok(br.out.offers.every(o => /^bra[sz]il$/i.test(o.country) && o.lat !== null && o.lng !== null && o.image.startsWith('data:')));
  const world = await call({ ...base, mode: 'world', slices: [{ origin: 'GRU', departure_date: date }] });
  assert.ok(world.out.offers.length >= 3);
  assert.ok(world.out.offers.every(o => !/^bra[sz]il$/i.test(o.country)));
});

test('booking options fixture via booking_token', async () => {
  const j = await mockSerp({ engine: 'google_flights', booking_token: 'mock-booking-la8064', outbound_date: date, currency: 'EUR' });
  assert.equal(j.search_parameters.currency, 'EUR');
  assert.ok(j.booking_options.length >= 3);
  for (const b of j.booking_options) {
    assert.ok(b.together.book_with && b.together.price > 0 && b.together.booking_request.url);
  }
});

test('special codes: ZZZ -> empty, ERR -> 502', async () => {
  const empty = await call({ ...base, slices: [{ origin: 'GRU', destination: 'ZZZ', departure_date: date }] });
  assert.equal(empty.code, 200);
  assert.deepEqual(empty.out.offers, []);
  const err = await call({ ...base, slices: [{ origin: 'GRU', destination: 'ERR', departure_date: date }] });
  assert.equal(err.code, 502);
  assert.match(err.out.error, /Consulta indisponível/);
});

test('travelpayouts mock works without token', async () => {
  const { code, out } = await call({ ...base, provider: 'cache', mode: 'all', type: 'round', back, slices: [{ origin: 'GRU', departure_date: date }] });
  assert.equal(code, 200);
  assert.ok(out.offers.length >= 3);
  assert.ok(out.offers.every(o => o.kind === 'cache' && o.date.startsWith(date) && o.back.startsWith(back)));
  const one = await mockTravelpayouts({ origin: 'GRU', departure_at: date, one_way: 'true', destination: 'MIA' });
  assert.ok(one.data.every(d => d.destination === 'MIA' && !d.return_at));
});

test('access code still enforced in mock mode', async () => {
  process.env.VOA_ACCESS_CODE = 'Segredo';
  try {
    assert.equal((await call(base, { 'x-voa-code': 'nope' })).code, 401);
    assert.equal((await call(base, { 'x-voa-code': '  segredo ' })).code, 200);
  } finally { delete process.env.VOA_ACCESS_CODE; }
});

test('insights() tolerates missing/invalid data', () => {
  assert.equal(insights({}), null);
  assert.deepEqual(insights({ price_insights: { lowest_price: 10, price_level: 'weird', price_history: [[1, 2], ['x', 3]] } }), { lowest: 10, level: null, range: null, history: [[1, 2]] });
  assert.equal(normalize({}, base).length, 0);
});
