// "Milhas": pure miles logic (public/js/lib/miles-core.js) and /api/awards (seats.aero, mock).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROGRAMS, resolveProgram, programValues, verdict, milesCost, region, zone, awardEstimate, tripAwardEstimate,
  reachable, bestEstimate, accrual, airlineCode, deepLink, buyMiles, transferPoints, worthIt, SEATS_SOURCES,
} from '../public/js/lib/miles-core.js';
import { awardQuery, seatsUrl, normalizeAwards, bestByProgram, runAwards, status, clearAwardsCache, NOT_CONFIGURED } from '../api/lib/awards.js';
import { loadFixture } from '../api/lib/providers/mock.js';
import awardsFn from '../netlify/functions/awards.mjs';

const iso = d => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);
const D = iso(40), B = iso(47);
const req = (method, body, headers = {}) => new Request('http://localhost/api/awards', {
  method, headers: { 'content-type': 'application/json', ...headers }, body: method === 'GET' ? undefined : JSON.stringify(body),
});
const withEnv = async (vars, fn) => {
  const old = {};
  for (const k of Object.keys(vars)) { old[k] = process.env[k]; if (vars[k] == null) delete process.env[k]; else process.env[k] = vars[k]; }
  try { return await fn(); } finally { for (const k of Object.keys(old)) { if (old[k] == null) delete process.env[k]; else process.env[k] = old[k]; } }
};

test('programs: the 8 names asked for, TudoAzul legacy resolves to Azul Fidelidade', () => {
  const names = PROGRAMS.map(p => p.name).join('|');
  for (const n of ['LATAM Pass', 'Smiles', 'Azul Fidelidade', 'TAP Miles&Go', 'AAdvantage', 'Iberia', 'Flying Blue']) assert.match(names, new RegExp(n.replace(/[&]/g, '\\&')));
  assert.equal(resolveProgram('TudoAzul').id, 'azul');
  assert.equal(resolveProgram('tudo azul').id, 'azul');
  assert.equal(resolveProgram('Multiplus').id, 'latam');
  assert.equal(resolveProgram('Avios').id, 'iberia');
  assert.equal(resolveProgram('Miles&Go').id, 'tap');
  assert.equal(resolveProgram('nada'), null);
  assert.ok(PROGRAMS.every(p => p.value > 0 && p.home.startsWith('https://')));
});

test('program values: defaults + valid overrides only', () => {
  const v = programValues({ latam: 30, smiles: -1, azul: 'x', aa: 5000 });
  assert.equal(v.latam, 30);
  assert.equal(v.smiles, PROGRAMS.find(p => p.id === 'smiles').value);
  assert.equal(v.azul, PROGRAMS.find(p => p.id === 'azul').value);
  assert.equal(v.aa, PROGRAMS.find(p => p.id === 'aa').value);
});

test('verdict: use miles / pay cash / tie and savings', () => {
  assert.equal(milesCost({ miles: 50000, taxes: 100, valuePerThousand: 25 }), 1350);
  const a = verdict({ cash: 3000, miles: 50000, taxes: 100, valuePerThousand: 25 });
  assert.equal(a.choice, 'miles'); assert.equal(a.savings, 1650); assert.equal(a.milesCost, 1350); assert.equal(a.obtained, 58);
  const b = verdict({ cash: 1000, miles: 50000, taxes: 100, valuePerThousand: 25 });
  assert.equal(b.choice, 'cash'); assert.equal(b.savings, 350);
  assert.equal(verdict({ cash: 1350, miles: 50000, taxes: 100, valuePerThousand: 25 }).choice, 'tie');
  assert.equal(verdict({ cash: 0, miles: 1, valuePerThousand: 1 }), null);
  assert.equal(verdict({ cash: 10, miles: 0, valuePerThousand: 1 }), null);
});

test('regions and zones are order-independent', () => {
  assert.equal(region('BR'), 'BR'); assert.equal(region('AR'), 'SA'); assert.equal(region('US'), 'NA');
  assert.equal(region('PT'), 'EU'); assert.equal(region('JP'), 'OT'); assert.equal(region(''), null);
  assert.equal(zone('US', 'BR'), 'BR-NA'); assert.equal(zone('BR', 'US'), 'BR-NA'); assert.equal(zone('FR', 'CL'), 'SA-EU');
});

test('award estimates: cabin multiplier, legs, seats, unknown zones', () => {
  assert.equal(awardEstimate('latam', 'BR', 'US'), 45000);
  assert.equal(awardEstimate('latam', 'BR', 'US', 'business'), 117000);
  assert.equal(awardEstimate('aa', 'BR', 'BR'), null);
  const legs = [{ from: 'BR', to: 'US' }, { from: 'US', to: 'BR' }];
  assert.equal(tripAwardEstimate('smiles', legs, { seats: 2 }), 180000);
  assert.equal(tripAwardEstimate('aa', [{ from: 'BR', to: 'BR' }]), null);
  const r = reachable({ smiles: 200000, latam: 50000, aa: 130000 }, legs, { seats: 2 });
  assert.deepEqual(r.map(x => x.id), ['smiles', 'aa']);
  const best = bestEstimate(legs, { seats: 1 });
  assert.ok(best.need > 0 && best.brl > 0);
});

test('accrual: own airline revenue-based, partner distance-based, unknown airline ignored', () => {
  assert.equal(airlineCode('LA 8064'), 'LA'); assert.equal(airlineCode('G31004'), 'G3'); assert.equal(airlineCode(''), null);
  const r = accrual([{ code: 'LA', km: 6550 }], { pricePerPerson: 1560, currency: 'BRL', domestic: false });
  const latam = r.find(x => x.id === 'latam');
  assert.equal(latam.units, Math.round(1560 * 0.7 / 10) * 10);
  assert.equal(latam.method, 'revenue');
  const smiles = accrual([{ code: 'AA', km: 6550 }], { pricePerPerson: 1700 }).find(x => x.id === 'smiles');
  assert.equal(smiles.method, 'partner');
  assert.equal(smiles.units, Math.round(6550 * 0.621371 * 0.5 / 10) * 10);
  assert.deepEqual(accrual([{ code: 'ZZ', km: 1000 }], { pricePerPerson: 100 }), []);
  const tap = accrual([{ code: 'TP', km: 7900 }], { pricePerPerson: 3000, cabin: 'business' }).find(x => x.id === 'tap');
  assert.equal(tap.units, Math.round(7900 * 0.621371 * 1.5 / 10) * 10);
  // no price (unknown FX) -> own airline falls back to distance
  const noFx = accrual([{ code: 'LA', km: 1000 }], { pricePerPerson: 100, currency: 'JPY', fx: {} }).find(x => x.id === 'latam');
  assert.equal(noFx.method, 'distance');
});

test('deep links: prefilled for known formats, home otherwise', () => {
  const q = { origin: 'GRU,CGH', destination: 'MIA', date: '2027-03-10', back: '2027-03-17', adults: 2, children: 1, infants: 0, cabin: 'economy' };
  const l = deepLink('latam', q);
  assert.equal(l.prefilled, true);
  const u = new URL(l.url);
  assert.equal(u.hostname, 'www.latamairlines.com');
  assert.equal(u.searchParams.get('origin'), 'GRU');
  assert.equal(u.searchParams.get('trip'), 'RT');
  assert.equal(u.searchParams.get('redemption'), 'true');
  assert.equal(u.searchParams.get('adt'), '2');
  const s = new URL(deepLink('smiles', q).url);
  assert.equal(s.searchParams.get('originAirport'), 'GRU');
  assert.equal(s.searchParams.get('tripType'), '1');
  assert.equal(s.searchParams.get('departureDate'), String(Date.parse('2027-03-10T12:00:00Z')));
  assert.match(deepLink('azul', q).url, /c\[0\]\.std=03\/10\/2027.*c\[1\]\.ds=MIA.*cc=PTS/);
  const aa = new URL(deepLink('aa', { ...q, back: null }).url);
  assert.equal(aa.searchParams.get('searchType'), 'Award');
  assert.equal(JSON.parse(aa.searchParams.get('slices'))[0].dest, 'MIA');
  for (const id of ['tap', 'iberia', 'flyingblue']) assert.equal(deepLink(id, q).prefilled, false);
  assert.equal(deepLink('latam', { origin: 'GRU' }).prefilled, false);
});

test('simulator: buy miles with bonus, transfer points with bonus, worth it', () => {
  assert.deepEqual(buyMiles({ pricePerThousand: 70, bonusPct: 100, discountPct: 0, quantity: 10000 }), { effective: 35, paidPerThousand: 70, received: 20000, total: 700 });
  assert.equal(buyMiles({ pricePerThousand: 70, discountPct: 50, bonusPct: 0 }).effective, 35);
  assert.equal(buyMiles({ pricePerThousand: 0 }), null);
  const t = transferPoints({ pointCost: 36, ratio: 1, bonusPct: 80, points: 20000 });
  assert.equal(t.effective, 20); assert.equal(t.received, 36000); assert.equal(t.milesPerPoint, 1.8);
  assert.equal(transferPoints({ pointCost: 0, ratio: 1 }).effective, 0);
  assert.equal(transferPoints({ pointCost: 10, ratio: 0 }), null);
  assert.deepEqual(worthIt(20, 25), { good: true, diffPct: 20 });
  assert.equal(worthIt(30, 25).good, false);
});

// ---------- /api/awards ----------
test('awards: query validation and seats.aero URL', () => {
  const q = awardQuery({ origin: 'gru,cgh', destination: 'MIA', date: D, back: B, cabin: 'business', flexDays: 9 });
  assert.deepEqual(q.origins, ['GRU', 'CGH']); assert.equal(q.flex, 3); assert.equal(q.cabin, 'business');
  const u = new URL(seatsUrl(q));
  assert.equal(u.origin + u.pathname, 'https://seats.aero/partnerapi/search');
  assert.equal(u.searchParams.get('origin_airport'), 'GRU,CGH');
  assert.equal(u.searchParams.get('cabin'), 'business');
  assert.ok(u.searchParams.get('end_date') > u.searchParams.get('start_date'));
  assert.throws(() => awardQuery({ origin: 'GRU', destination: 'MIA', date: '2000-01-01' }), /Data/);
  assert.throws(() => awardQuery({ origin: 'GRU', destination: 'MI', date: D }), /IATA/);
  assert.throws(() => awardQuery({ origin: 'GRU,CGH,VCP,SDU', destination: 'MIA', date: D }), /máximo/);
});

test('awards: normalize seats.aero availability (cabin, taxes in cents, programs)', async () => {
  const j = await loadFixture('seats_aero_search.json');
  const y = normalizeAwards(j, 'economy');
  assert.equal(y.length, 7, 'unavailable rows dropped');
  assert.equal(y[0].miles, 30000); assert.equal(y[0].program, 'aa'); assert.equal(y[0].taxes, 56.1); assert.equal(y[0].taxesCurrency, 'USD');
  assert.ok(y.every((r, i) => !i || y[i - 1].miles <= r.miles));
  assert.equal(y.find(r => r.source === 'aeroplan').program, null);
  const best = bestByProgram(y);
  assert.equal(best.filter(r => r.source === 'smiles').length, 1);
  assert.equal(best.find(r => r.source === 'smiles').miles, 35000);
  assert.equal(normalizeAwards(j, 'business').length, 3);
  assert.deepEqual(normalizeAwards({}, 'economy'), []);
  assert.ok(SEATS_SOURCES.american.program === 'aa');
});

test('awards: 501 with explanation when SEATS_AERO_KEY is missing', async () => {
  await withEnv({ SEATS_AERO_KEY: null, VOA_MOCK: '1', VOA_ACCESS_CODE: null }, async () => {
    assert.equal(status().enabled, false);
    await assert.rejects(runAwards({ origin: 'GRU', destination: 'MIA', date: D }), e => e.status === 501);
    const g = await awardsFn(req('GET'));
    assert.equal(g.status, 200);
    assert.deepEqual(await g.json(), { enabled: false, provider: null, reason: NOT_CONFIGURED, reasonCode: 'awards_not_configured' });
    const p = await awardsFn(req('POST', { origin: 'GRU', destination: 'MIA', date: D }));
    assert.equal(p.status, 501);
    const pj = await p.json();
    assert.match(pj.error, /SEATS_AERO_KEY/);
    assert.equal(pj.code, 'awards_not_configured', 'stable code for the UI dictionary');
  });
});

test('awards: with key (mock) returns normalized outbound + inbound; access code enforced', async () => {
  clearAwardsCache();
  await withEnv({ SEATS_AERO_KEY: 'test-key', VOA_MOCK: '1', VOA_ACCESS_CODE: 'segredo' }, async () => {
    assert.equal(status().enabled, true);
    const denied = await awardsFn(req('POST', { origin: 'GRU', destination: 'LIS', date: D }));
    assert.equal(denied.status, 401);
    const r = await awardsFn(req('POST', { origin: 'GRU', destination: 'LIS', date: D, back: B }, { 'x-voa-code': ' SEGREDO ' }));
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.provider, 'seats.aero'); assert.equal(j.calls, 2); assert.equal(j.mock, true);
    assert.equal(j.outbound.rows[0].date, D);
    assert.equal(j.outbound.rows[0].destination, 'LIS');
    assert.equal(j.inbound.rows[0].origin, 'LIS');
    assert.equal(j.inbound.rows[0].date, B);
    const bad = await awardsFn(req('POST', { origin: 'GRU', destination: 'LIS', date: 'x' }, { 'x-voa-code': 'segredo' }));
    assert.equal(bad.status, 400);
  });
});

test('awards: real provider path uses Partner-Authorization header and maps errors', async () => {
  clearAwardsCache();
  const calls = [];
  const ok = async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify({ data: [] }), { status: 200 }); };
  const env = { SEATS_AERO_KEY: ' abc ' };
  const r = await runAwards({ origin: 'GRU', destination: 'MIA', date: D }, { env, fetchImpl: ok });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.headers['Partner-Authorization'], 'abc');
  assert.match(calls[0].url, /^https:\/\/seats\.aero\/partnerapi\/search\?/);
  assert.deepEqual(r.outbound.rows, []);
  await runAwards({ origin: 'GRU', destination: 'MIA', date: D }, { env, fetchImpl: ok });
  assert.equal(calls.length, 1, 'cached');
  clearAwardsCache();
  await assert.rejects(runAwards({ origin: 'GRU', destination: 'MIA', date: D }, { env, fetchImpl: async () => new Response('{}', { status: 401 }) }), e => e.status === 502 && /chave/.test(e.message));
  clearAwardsCache();
  await assert.rejects(runAwards({ origin: 'GRU', destination: 'MIA', date: D }, { env, fetchImpl: async () => new Response('{}', { status: 429 }) }), e => e.status === 429);
  clearAwardsCache();
  await assert.rejects(runAwards({ origin: 'GRU', destination: 'MIA', date: D }, { env, fetchImpl: async () => { throw new Error('net'); } }), e => e.status === 502);
});
