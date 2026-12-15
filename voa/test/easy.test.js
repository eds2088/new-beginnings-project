// "Busca mais fácil": catalog, metros, share URL, calendar, flexible plans,
// recent searches and the /api/flex + /api/cheapest backends (mock provider).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { METROS, expandMetros, collapseMetros, isMetro } from '../public/js/lib/metros.js';
import { parseCatalog, searchCatalog, resolveText, haversineKm, nearestAirports, fold } from '../public/js/lib/airports.js';
import { encodeQuery, decodeQuery, shareUrl, describeQuery } from '../public/js/lib/query-url.js';
import { monthGrid, rangeClick, fridaysOf, addDays, addMonths, isIso, weekday } from '../public/js/lib/calendar.js';
import { flexPlan, cheapestPlan, selectableMonths, FLEX_HARD_MAX } from '../public/js/lib/flex-plan.js';
import { pushRecent, datesValid, slimQuery, RECENT_MAX } from '../public/js/lib/recent-core.js';
import { params } from '../api/lib/params.js';
import { runFlex, flexMax } from '../api/lib/flex.js';
import { runCheapest, exploreBest, exploreMonthParams } from '../api/lib/cheapest.js';
import { mockSerp } from '../api/lib/providers/mock.js';
import flexFn from '../netlify/functions/flex.mjs';
import cheapestFn from '../netlify/functions/cheapest.mjs';

process.env.VOA_MOCK = '1';
delete process.env.SERPAPI_KEY;
delete process.env.VOA_ACCESS_CODE;

const cat = parseCatalog(JSON.parse(fs.readFileSync(new URL('../public/data/airports.json', import.meta.url))));
const iso = d => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
const TODAY = iso(0);
const D = iso(30), B = iso(37);
const base = { mode: 'single', type: 'round', slices: [{ origin: 'GRU', destination: 'MIA', departure_date: D }], back: B, adults: 2, ages: [], cabin: 'economy', infantSeat: false, provider: 'google' };

// ---------- catalog ----------
test('catalog: 400+ airports, valid fields, unique codes, every metro airport present', () => {
  assert.ok(cat.list.length >= 400, 'airports: ' + cat.list.length);
  assert.ok(cat.list.filter(a => a.cc === 'BR').length >= 100);
  assert.equal(new Set(cat.list.map(a => a.iata)).size, cat.list.length);
  for (const a of cat.list) {
    assert.match(a.iata, /^[A-Z]{3}$/);
    assert.ok(a.city && a.name && a.country && a.tz.includes('/'), a.iata);
    assert.ok(Math.abs(a.lat) <= 90 && Math.abs(a.lon) <= 180, a.iata);
    if (a.cc === 'BR') assert.match(a.uf, /^[A-Z]{2}$/, a.iata);
    assert.ok(!METROS[a.iata], 'metro code clashes with airport ' + a.iata);
  }
  for (const m of Object.values(METROS)) for (const c of m.airports) assert.ok(cat.byCode.has(c), c);
  for (const c of ['GRU', 'CGH', 'VCP', 'GIG', 'SDU', 'BSB', 'CNF', 'SSA', 'REC', 'FOR', 'POA', 'CWB', 'FLN', 'MAO', 'BEL', 'FEN', 'IGU', 'NVT', 'JPA', 'THE'])
    assert.ok(cat.byCode.has(c), c);
});

test('catalog search: accent-insensitive, metro groups first, code match', () => {
  assert.equal(fold('  São   Paulo!'), 'sao paulo');
  assert.equal(searchCatalog(cat, 'sao paulo')[0].iata, 'SAO');
  assert.deepEqual(searchCatalog(cat, 'São Paulo').slice(1, 3).map(a => a.iata).sort(), ['CGH', 'GRU']);
  assert.equal(searchCatalog(cat, 'gru')[0].iata, 'GRU');
  assert.equal(searchCatalog(cat, 'brasilia')[0].iata, 'BSB');
  assert.equal(searchCatalog(cat, 'FLORIANÓPOLIS')[0].iata, 'FLN');
  assert.equal(searchCatalog(cat, 'nova york')[0].iata, 'NYC');
  assert.equal(searchCatalog(cat, 'londres')[0].iata, 'LON');
  assert.equal(searchCatalog(cat, 'guarulhos')[0].iata, 'GRU');
  assert.ok(searchCatalog(cat, 'portugal', 20).some(a => a.iata === 'LIS'));
  assert.ok(searchCatalog(cat, 'rio').some(a => a.iata === 'RIO'));
  assert.equal(searchCatalog(cat, 'x').length, 0, 'needs at least 2 characters');
  assert.deepEqual(searchCatalog(cat, ''), []);
  assert.ok(searchCatalog(cat, 'an', 5).length === 5);
});

test('resolveText: exact code or unambiguous city only', () => {
  assert.equal(resolveText(cat, 'mia'), 'MIA');
  assert.equal(resolveText(cat, 'Miami'), 'MIA');
  assert.equal(resolveText(cat, 'são paulo'), 'SAO');
  assert.equal(resolveText(cat, 'sao'), 'SAO');
  assert.equal(resolveText(cat, 'Lisboa'), 'LIS');
  assert.equal(resolveText(cat, 'Paul'), null);
  assert.equal(resolveText(cat, 'qqq'), null);
});

test('haversine and nearest airport', () => {
  const gru = cat.byCode.get('GRU'), gig = cat.byCode.get('GIG');
  const d = haversineKm(gru.lat, gru.lon, gig.lat, gig.lon);
  assert.ok(d > 320 && d < 360, String(d));
  assert.equal(haversineKm(1, 1, 1, 1), 0);
  const near = nearestAirports(cat, -23.561, -46.656, 3); // Av. Paulista
  assert.equal(near[0].airport.iata, 'CGH');
  assert.ok(near[0].km < near[1].km && near[1].km <= near[2].km);
  assert.equal(nearestAirports(cat, -22.97, -43.18, 1)[0].airport.iata, 'SDU'); // Copacabana
  assert.deepEqual(nearestAirports(cat, NaN, 0), []);
});

// ---------- metros ----------
test('metros expand and collapse', () => {
  assert.deepEqual(expandMetros('SAO,MIA'), ['GRU', 'CGH', 'VCP', 'MIA']);
  assert.deepEqual(expandMetros(['GRU', 'SAO']), ['GRU', 'CGH', 'VCP']);
  assert.deepEqual(collapseMetros('GRU,CGH,VCP,MIA'), ['SAO', 'MIA']);
  assert.deepEqual(collapseMetros('MIA,JFK,EWR,LGA'), ['MIA', 'NYC']);
  assert.deepEqual(collapseMetros('GRU,CGH'), ['GRU', 'CGH']);
  assert.ok(isMetro('lon') && !isMetro('LHR'));
});

test('params() expands metro codes before calling SerpApi', () => {
  const p = params({ ...base, slices: [{ origin: 'SAO', destination: 'NYC', departure_date: D }] });
  assert.equal(p.departure_id, 'GRU,CGH,VCP');
  assert.equal(p.arrival_id, 'JFK,EWR,LGA');
  assert.throws(() => params({ ...base, slices: [{ origin: 'LON,PAR,SAO', destination: 'MIA', departure_date: D }] }), /Confira/);
});

// ---------- share URL ----------
test('share URL round trip with metro collapse and passengers', () => {
  const q = { ...base, slices: [{ origin: 'GRU,CGH,VCP', destination: 'MIA', departure_date: D }], ages: [5, 1], infantSeat: true, cabin: 'business' };
  const p = encodeQuery(q);
  assert.equal(p.get('o'), 'SAO');
  assert.equal(p.get('idades'), '5,1');
  assert.equal(p.get('bebe'), 'assento');
  const back = decodeQuery('?' + p);
  assert.equal(back.type, 'round');
  assert.equal(back.slices[0].origin, 'GRU,CGH,VCP');
  assert.deepEqual(back.slices[0].display.origin, ['SAO']);
  assert.equal(back.slices[0].destination, 'MIA');
  assert.equal(back.back, B);
  assert.deepEqual(back.ages, [5, 1]);
  assert.equal(back.infantSeat, true);
  assert.equal(back.cabin, 'business');
  const u = shareUrl(q, 'https://voa.example/?old=1#x');
  assert.ok(u.startsWith('https://voa.example/?v=1&tipo=round&o=SAO&d=MIA'), u);
  assert.ok(!u.includes('old=1') && !u.includes('#x'));
});

test('share URL: multi-city, explore and hostile input', () => {
  const multi = { ...base, type: 'multi', slices: [{ origin: 'GRU', destination: 'LIS', departure_date: D }, { origin: 'LIS', destination: 'CDG', departure_date: B }] };
  const m = decodeQuery(encodeQuery(multi));
  assert.equal(m.slices.length, 2);
  assert.equal(m.slices[1].destination, 'CDG');
  const ex = decodeQuery(encodeQuery({ ...base, mode: 'br', slices: [{ origin: 'GRU', destination: '', departure_date: D }] }));
  assert.equal(ex.mode, 'br');
  assert.equal(decodeQuery('?foo=1'), null);
  assert.equal(decodeQuery('?tipo=round'), null);
  assert.equal(decodeQuery('?tipo=round&o=GRU<script>&d=MIA'), null, 'invalid origin -> no search');
  const bad = decodeQuery('?tipo=round&o=GRU&d=MI"><img&ida=2027-13-45&ad=99&idades=1,1,1,40,x&cabine=luxo&fonte=evil&modo=hack');
  assert.equal(bad.slices[0].destination, '');
  assert.equal(bad.slices[0].departure_date, '');
  assert.equal(bad.adults, 1);
  assert.deepEqual(bad.ages, [1], 'babies capped to adults, invalid ages dropped');
  assert.equal(bad.cabin, 'economy');
  assert.equal(bad.provider, 'google');
  assert.equal(bad.mode, 'single');
  assert.match(describeQuery(base), /^GRU → MIA · \d\d\/\d\d–\d\d\/\d\d · 2 pessoas$/);
});

// ---------- calendar ----------
test('calendar helpers', () => {
  const g = monthGrid('2027-03-15');
  assert.equal(g[0].indexOf('2027-03-01'), 1); // March 1st 2027 is a Monday
  assert.equal(g.flat().filter(Boolean).length, 31);
  assert.ok(g.every(w => w.length === 7));
  assert.equal(addMonths('2027-01-31', 1), '2027-02-01');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.ok(isIso('2028-02-29') && !isIso('2027-02-29'));
  assert.deepEqual(rangeClick({ start: '', end: '' }, '2027-03-10'), { start: '2027-03-10', end: '', done: false });
  assert.deepEqual(rangeClick({ start: '2027-03-10', end: '' }, '2027-03-17'), { start: '2027-03-10', end: '2027-03-17', done: true });
  assert.deepEqual(rangeClick({ start: '2027-03-10', end: '' }, '2027-03-05'), { start: '2027-03-05', end: '', done: false });
  assert.deepEqual(fridaysOf('2027-03-01'), ['2027-03-05', '2027-03-12', '2027-03-19', '2027-03-26']);
  assert.deepEqual(fridaysOf('2027-03-01', '2027-03-13'), ['2027-03-19', '2027-03-26']);
  assert.equal(weekday('2027-03-05'), 5);
});

// ---------- plans (cost shown before spending) ----------
test('flexPlan: costs per shape, past dates skipped, cap', () => {
  const one = { ...base, type: 'one', back: '' };
  assert.equal(flexPlan(one, { days: 3 }).calls, 7);
  assert.equal(flexPlan(base, { days: 2, shape: 'diagonal' }).calls, 5);
  const mtx = flexPlan(base, { days: 1, shape: 'matrix' });
  assert.equal(mtx.calls, 9);
  assert.ok(mtx.pairs.every(p => p.back >= p.depart));
  assert.match(flexPlan(base, { days: 2, shape: 'matrix' }).error, /±1/);
  assert.match(flexPlan(one, { days: 1, shape: 'matrix' }).error, /inválido/);
  const soon = { ...one, slices: [{ ...one.slices[0], departure_date: iso(1) }] };
  assert.equal(flexPlan(soon, { days: 3 }).calls, 5, 'yesterday and before are not charged');
  assert.match(flexPlan({ ...base, mode: 'br' }, { days: 1 }).error, /destino específico/);
  assert.match(flexPlan({ ...base, type: 'multi' }, { days: 1 }).error, /só ida/);
  assert.match(flexPlan({ ...base, provider: 'cache' }, { days: 1, shape: 'diagonal' }).error, /Google/);
  assert.match(flexPlan(one, { days: 4 }).error, /±1 a ±3/);
  assert.match(flexPlan(base, { days: 1, shape: 'matrix' }, TODAY, 5).error, /Limite de 5/);
  assert.equal(FLEX_HARD_MAX, 9);
});

test('cheapestPlan: weekend = 1, months = N (2..4), sample ≤ 4', () => {
  const m = selectableMonths(TODAY, 12);
  assert.equal(m.length, 12);
  assert.equal(cheapestPlan(base, { kind: 'weekend', month: m[2] }, TODAY).calls, 1);
  assert.equal(cheapestPlan(base, { kind: 'months', months: 3, month: m[1] }, TODAY).calls, 3);
  assert.match(cheapestPlan(base, { kind: 'months', months: 5 }, TODAY).error, /2 a 4/);
  assert.match(cheapestPlan(base, { kind: 'weekend', month: '2001-01' }, TODAY).error, /11 meses/);
  const s = cheapestPlan(base, { kind: 'weekend-sample', month: m[3] }, TODAY);
  assert.ok(s.calls >= 4 && s.calls <= 4, String(s.calls));
  assert.ok(s.items.every(x => weekday(x.depart) === 5 && x.back === addDays(x.depart, 2)));
  assert.match(cheapestPlan({ ...base, mode: 'all' }, { kind: 'weekend', month: m[1] }, TODAY).error, /destino/);
  assert.match(cheapestPlan(base, { kind: 'nope' }, TODAY).error, /inválido/);
});

// ---------- recent searches ----------
test('recent searches: dedupe, newest first, max, slim', () => {
  let list = [];
  for (let i = 0; i < 10; i++) list = pushRecent(list, { ...base, adults: (i % 9) + 1 }, i);
  assert.equal(list.length, RECENT_MAX);
  list = pushRecent(list, { ...base, adults: 3, departureToken: 'secret', currency: 'USD' }, 99);
  assert.equal(list[0].q.adults, 3);
  assert.equal(list.filter(e => e.q.adults === 3).length, 1);
  assert.equal(list[0].q.departureToken, undefined);
  assert.equal(slimQuery({ ...base, type: 'one', back: B }).back, '');
  assert.equal(datesValid(base), true);
  assert.equal(datesValid({ ...base, back: '2020-01-01' }), false);
});

// ---------- backend: flexible dates ----------
const counting = () => {
  const calls = [];
  const search = async (p, env) => { calls.push(p); return mockSerp(p, env); };
  return { calls, search };
};

test('runFlex: spends exactly the confirmed calls and returns the cheapest per date', async () => {
  const { calls, search } = counting();
  const r = await runFlex({ ...base, flex: { days: 1, shape: 'matrix' }, confirmCalls: 9 }, { search });
  assert.equal(calls.length, 9);
  assert.equal(r.cells.length, 9);
  assert.ok(r.cells.every(c => c.price > 0 && c.airline));
  assert.equal(new Set(calls.map(p => p.outbound_date + p.return_date)).size, 9);
  assert.ok(calls.every(p => p.engine === 'google_flights' && p.type === 1 && !p.departure_token));
  assert.ok(new Set(r.cells.map(c => c.price)).size > 1, 'mock varies prices by date');
  assert.deepEqual(r.base, { depart: D, back: B });
});

test('runFlex: refuses unconfirmed cost, over-cap and invalid input before spending', async () => {
  const { calls, search } = counting();
  await assert.rejects(runFlex({ ...base, flex: { days: 1, shape: 'diagonal' } }, { search }), e => e.status === 409 && e.extra.calls === 3);
  await assert.rejects(runFlex({ ...base, flex: { days: 1, shape: 'diagonal' }, confirmCalls: 9 }, { search }), e => e.status === 409);
  await assert.rejects(runFlex({ ...base, flex: { days: 1, shape: 'matrix' }, confirmCalls: 9 }, { search, env: { VOA_FLEX_MAX_CALLS: '5' } }), e => e.status === 400);
  await assert.rejects(runFlex({ ...base, adults: 0, flex: { days: 1, shape: 'diagonal' }, confirmCalls: 3 }, { search }), e => e.status === 400);
  assert.equal(calls.length, 0);
  assert.equal(flexMax({ VOA_FLEX_MAX_CALLS: '50' }), 9);
  assert.equal(flexMax({}), 9);
});

test('runFlex: one-way row with metro origin, provider errors per cell', async () => {
  const one = { ...base, type: 'one', back: '', slices: [{ origin: 'SAO', destination: 'MIA', departure_date: D }] };
  const { calls, search } = counting();
  const r = await runFlex({ ...one, flex: { days: 2 }, confirmCalls: 5 }, { search });
  assert.equal(r.cells.length, 5);
  assert.equal(calls[0].departure_id, 'GRU,CGH,VCP');
  let n = 0;
  const flaky = async (p, env) => { if (n++ === 0) throw Object.assign(new Error('x'), { name: 'TimeoutError' }); return mockSerp(p, env); };
  const r2 = await runFlex({ ...one, flex: { days: 1 }, confirmCalls: 3 }, { search: flaky });
  assert.equal(r2.cells.filter(c => c.error).length, 1);
  await assert.rejects(runFlex({ ...one, flex: { days: 1 }, confirmCalls: 3 }, { search: async () => { throw Error('down'); } }), e => e.status === 502);
});

// ---------- backend: cheapest weekend / month ----------
test('runCheapest weekend: one Explore call with month + weekend duration, estimate', async () => {
  const month = selectableMonths(TODAY)[2];
  const { calls, search } = counting();
  const r = await runCheapest({ ...base, cheapest: { kind: 'weekend', month }, confirmCalls: 1 }, { search });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].engine, 'google_travel_explore');
  assert.equal(calls[0].arrival_id, 'MIA');
  assert.equal(calls[0].month, Number(month.slice(5)));
  assert.equal(calls[0].travel_duration, 1);
  assert.equal(calls[0].adults, 2);
  assert.equal(r.estimate, true);
  const row = r.results[0];
  assert.ok(row.price > 0 && row.depart.startsWith(month));
  assert.equal(weekday(row.depart), 5);
  assert.equal(row.back, addDays(row.depart, 2));
  assert.match(r.note, /Estimativa/);
});

test('runCheapest months: N Explore calls; sample: real Google Flights quotes', async () => {
  const months = selectableMonths(TODAY);
  const a = counting();
  const r = await runCheapest({ ...base, cheapest: { kind: 'months', months: 3, month: months[1] }, confirmCalls: 3 }, { search: a.search });
  assert.equal(a.calls.length, 3);
  assert.deepEqual(r.results.map(x => x.month), months.slice(1, 4));
  assert.ok(a.calls.every(p => p.travel_duration === 2));
  const b = counting();
  const s = await runCheapest({ ...base, type: 'one', cheapest: { kind: 'weekend-sample', month: months[3] }, confirmCalls: 4 }, { search: b.search });
  assert.equal(b.calls.length, 4);
  assert.ok(b.calls.every(p => p.engine === 'google_flights' && p.type === 1));
  assert.equal(s.estimate, false);
  assert.ok(s.results.every(x => x.price > 0));
  await assert.rejects(runCheapest({ ...base, cheapest: { kind: 'months', months: 4, month: months[1] }, confirmCalls: 3 }, { search: b.search }), e => e.status === 409);
  await assert.rejects(runCheapest({ ...base, cheapest: { kind: 'months', months: 4, month: months[1] }, confirmCalls: 4 }, { search: b.search, env: { VOA_CHEAPEST_MAX_CALLS: '2' } }), e => e.status === 400);
  assert.equal(b.calls.length, 4);
});

test('exploreBest ignores other destinations and other months; ZZZ gives no rows', async () => {
  const j = { destinations: [
    { destination_airport: { code: 'MIA' }, flight_price: 900, start_date: '2027-05-02', end_date: '2027-05-04' },
    { destination_airport: { code: 'MIA' }, flight_price: 500, start_date: '2027-06-02' },
    { destination_airport: { code: 'JFK' }, flight_price: 100, start_date: '2027-05-02' },
  ] };
  assert.equal(exploreBest(j, ['MIA'], '2027-05').price, 900);
  assert.equal(exploreBest(j, ['GIG'], '2027-05'), null);
  const p = exploreMonthParams({ ...base, slices: [{ origin: 'SAO', destination: 'NYC', departure_date: D }] }, '2027-05', 1);
  assert.equal(p.departure_id, 'GRU,CGH,VCP');
  assert.equal(p.arrival_id, 'JFK');
  const month = selectableMonths(TODAY)[1];
  const r = await runCheapest({ ...base, slices: [{ origin: 'GRU', destination: 'ZZZ', departure_date: D }], cheapest: { kind: 'weekend', month }, confirmCalls: 1 });
  assert.equal(r.results[0].price, null);
});

test('Netlify functions /api/flex and /api/cheapest (mock)', async () => {
  const post = (fn, body, headers = {}) => fn(new Request('http://x/api/f', { method: 'POST', headers, body: JSON.stringify(body) }));
  let res = await post(flexFn, { ...base, flex: { days: 1, shape: 'diagonal' }, confirmCalls: 3 });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.cells.length, 3);
  assert.equal(j.mock, true);
  res = await post(flexFn, { ...base, flex: { days: 1, shape: 'diagonal' } });
  assert.equal(res.status, 409);
  assert.equal((await res.json()).calls, 3);
  res = await flexFn(new Request('http://x/api/flex', { method: 'POST', body: '{bad' }));
  assert.equal(res.status, 400);
  res = await flexFn(new Request('http://x/api/flex'));
  assert.equal(res.status, 405);
  process.env.VOA_ACCESS_CODE = 'Segredo';
  try {
    res = await post(cheapestFn, { ...base, cheapest: { kind: 'weekend', month: selectableMonths()[1] }, confirmCalls: 1 });
    assert.equal(res.status, 401);
    res = await post(cheapestFn, { ...base, cheapest: { kind: 'weekend', month: selectableMonths()[1] }, confirmCalls: 1 }, { 'x-voa-code': ' segredo ' });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).kind, 'weekend');
  } finally { delete process.env.VOA_ACCESS_CODE; }
});
