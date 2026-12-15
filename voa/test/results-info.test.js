// "Resultados e informações": itinerary timeline, offer keys / CSV / comparison,
// country info, /api/destino (Open-Meteo mock) and price alerts (memory store).
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocal, tzOffset, tzDiffHours, buildItinerary, fmtDuration, utcLabel, segmentMinutes, dayMark, hoursText } from '../public/js/lib/itinerary.js';
import { offerKey, snapshot, initials, hue, safeLogo, toCsv, csvName, compareRows, toggleCapped, CSV_COLUMNS } from '../public/js/lib/offers-core.js';
import { countryInfo, plugAdvice, flag, weatherInfo, COUNTRIES } from '../public/js/lib/country-info.js';
import { weatherPlan, summarizeDaily, destinoInfo, airportFor, timeInfo, weatherUrl } from '../api/lib/destino.js';
import { memoryStore } from '../api/lib/alerts-store.js';
import { validateAlert, createAlert, listAlerts, deleteAlert, checkNow, runChecks, publicAlert, ownerHash, limits, budget, verifyContact } from '../api/lib/alerts.js';
import { notify, message, flightsLink } from '../api/lib/notify.js';

const TZ = { GRU: 'America/Sao_Paulo', MIA: 'America/New_York', PTY: 'America/Panama', LIS: 'Europe/Lisbon', NRT: 'Asia/Tokyo', DXB: 'Asia/Dubai' };
const tzOf = c => TZ[c] || null;

const flight = {
  kind: 'flight', source: 'Google Flights', price: 2994, currency: 'BRL', destination: 'MIA', airline: 'Copa Airlines', minutes: 771, stops: 1,
  segments: [
    { from: 'GRU', to: 'PTY', depart: '2027-03-10 22:50', arrive: '2027-03-11 03:15', airline: 'Copa Airlines', flight: 'CM 702', minutes: 445, legroom: '79 cm', features: ['Wi-Fi por uma taxa', 'Tomada no assento'] },
    { from: 'PTY', to: 'MIA', depart: '2027-03-11 05:00', arrive: '2027-03-11 09:41', airline: 'Copa Airlines', flight: 'CM 430', minutes: 221, legroom: '76 cm', features: ['Wi-Fi por uma taxa'] },
  ],
  layovers: [{ id: 'PTY', name: 'Tocumen', duration: 105, overnight: true }],
  emissions: { grams: 630000 },
  departureToken: 'tok', bookingToken: 'bk',
};
const direct = {
  kind: 'flight', source: 'Google Flights', price: 3120, currency: 'BRL', destination: 'MIA', airline: 'LATAM', minutes: 515, stops: 0,
  segments: [{ from: 'GRU', to: 'MIA', depart: '2027-03-10 23:55', arrive: '2027-03-11 06:30', airline: 'LATAM', flight: 'LA 8064', minutes: 515, legroom: '81 cm', features: ['Wi-Fi por uma taxa', 'Tomada no assento e porta USB'] }],
  layovers: [], emissions: { grams: 480000 },
};

test('itinerary: parse, offsets, durations', () => {
  assert.deepEqual(parseLocal('2027-03-10 23:55'), { date: '2027-03-10', time: '23:55', ms: Date.UTC(2027, 2, 10, 23, 55) });
  assert.equal(parseLocal('xx'), null);
  assert.equal(tzOffset('America/Sao_Paulo', Date.UTC(2027, 0, 1)), -180);
  assert.equal(tzOffset('Asia/Kolkata', Date.UTC(2027, 0, 1)), 330);
  assert.equal(tzOffset('Not/AZone'), null);
  // New York in summer (DST) vs winter
  assert.equal(tzDiffHours('America/Sao_Paulo', 'America/New_York', Date.UTC(2027, 0, 15)), -2);
  assert.equal(tzDiffHours('America/Sao_Paulo', 'America/New_York', Date.UTC(2027, 6, 15)), -1);
  assert.equal(utcLabel(-180), 'UTC−3');
  assert.equal(utcLabel(330), 'UTC+5:30');
  assert.equal(fmtDuration(545), '9h05');
  assert.equal(fmtDuration(50), '50min');
  assert.equal(dayMark(1), '+1');
  assert.equal(dayMark(0), '');
  assert.equal(hoursText(-5.5), '5 h 30');
  // duration computed from local times + zones when the provider omits it
  assert.equal(segmentMinutes({ from: 'GRU', to: 'LIS', depart: '2027-01-10 17:00', arrive: '2027-01-11 06:30' }, tzOf), 10 * 60 + 30);
  assert.equal(segmentMinutes({ from: 'GRU', to: 'XXX', depart: '2027-01-10 17:00', arrive: '2027-01-11 06:30' }, tzOf), null);
});

test('itinerary: parts, proportional widths, +1 day and time-zone note', () => {
  const it = buildItinerary(flight, tzOf);
  assert.equal(it.parts.length, 3);
  assert.deepEqual(it.parts.map(p => p.type), ['flight', 'layover', 'flight']);
  const sum = it.parts.reduce((a, p) => a + p.pct, 0);
  assert.ok(Math.abs(sum - 100) < 0.5, 'widths add up to 100%');
  assert.ok(it.parts[0].pct > it.parts[2].pct && it.parts[2].pct > it.parts[1].pct, 'proportional to minutes');
  assert.equal(it.parts[0].arr.plusDays, 1);
  assert.equal(it.parts[2].dep.plusDays, 1);
  assert.equal(it.end.plusDays, 1);
  assert.equal(it.end.time, '09:41');
  assert.equal(it.parts[1].minutes, 105);
  assert.equal(it.parts[1].overnight, true);
  assert.equal(it.parts[1].changeOfAirport, false);
  assert.equal(it.tz.diffHours, -2); // March 10: NY still on EST? DST starts 2027-03-14
  assert.equal(it.total, 771);
  // no zones known -> no tz note, still a timeline
  assert.equal(buildItinerary(flight).tz, null);
  // airport change between legs
  const sw = { ...flight, segments: [flight.segments[0], { ...flight.segments[1], from: 'PAC' }], layovers: [] };
  const it2 = buildItinerary(sw, tzOf);
  assert.equal(it2.parts[1].changeOfAirport, true);
  assert.equal(it2.parts[1].minutes, 105, 'layover computed from times');
  assert.equal(buildItinerary({ kind: 'explore' }), null);
  // +2 days (long trip to Asia)
  const asia = { segments: [{ from: 'GRU', to: 'DXB', depart: '2027-05-01 01:00', arrive: '2027-05-01 23:00', minutes: 840 }, { from: 'DXB', to: 'NRT', depart: '2027-05-02 02:50', arrive: '2027-05-02 17:35', minutes: 585 }], layovers: [{ id: 'DXB', duration: 230 }] };
  const it3 = buildItinerary(asia, tzOf);
  assert.equal(it3.end.plusDays, 1);
  assert.equal(it3.tz.diffHours, 12);
});

test('offers-core: keys, snapshot, initials, logos', () => {
  assert.equal(offerKey(flight), 'f|O|CM702@2027-03-10 22:50|CM430@2027-03-11 05:00');
  assert.equal(offerKey({ ...flight, price: 1 }), offerKey(flight), 'price is not part of the key');
  assert.notEqual(offerKey({ ...flight, returnLeg: true }), offerKey(flight));
  assert.equal(offerKey({ kind: 'explore', destination: 'SSA', date: '2027-03-10', back: '2027-03-17' }), 'x|SSA|2027-03-10|2027-03-17');
  const s = snapshot(flight);
  assert.equal(s.departureToken, undefined);
  assert.equal(s.bookingToken, undefined);
  assert.equal(s.price, 2994);
  assert.equal(initials('LATAM'), 'LA');
  assert.equal(initials('Copa Airlines'), 'CO');
  assert.equal(initials('American Airlines'), 'AM');
  assert.equal(initials('Aerolíneas Argentinas'), 'AA');
  assert.equal(initials('GOL / American'), 'GA');
  assert.equal(initials(''), '✈');
  assert.equal(hue('LATAM'), hue('LATAM'));
  assert.ok(hue('LATAM') >= 0 && hue('LATAM') < 360);
  assert.equal(safeLogo('https://www.gstatic.com/x.png'), 'https://www.gstatic.com/x.png');
  assert.equal(safeLogo('data:image/svg+xml,%3Csvg'), 'data:image/svg+xml,%3Csvg');
  assert.equal(safeLogo('javascript:alert(1)'), null);
  assert.equal(safeLogo('http://insecure/x.png'), null);
});

test('offers-core: CSV export (pt-BR friendly, injection-safe)', () => {
  const csv = toCsv([flight, { ...direct, airline: '=HYPERLINK("x")', price: 3120.5 }]);
  assert.ok(csv.startsWith('﻿'));
  const lines = csv.slice(1).trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0].split(';').length, CSV_COLUMNS.length);
  const row = lines[1].split(';');
  assert.equal(row[0], 'GRU');
  assert.equal(row[1], 'MIA');
  assert.equal(row[3], '2027-03-10 22:50');
  assert.equal(row[4], '2027-03-11 09:41');
  assert.equal(row[5], '1');
  assert.equal(row[6], '12h51');
  assert.equal(row[9], 'PTY');
  assert.equal(row[11], 'CM 702 CM 430');
  assert.equal(row[12], '2994');
  assert.equal(row[14], '630');
  assert.ok(lines[2].includes('3120,5'));
  assert.ok(lines[2].includes('"\'=HYPERLINK(""x"")"'), 'formula cells are neutralized and quoted');
  assert.equal(csvName({ slices: [{ origin: 'GRU,CGH', destination: 'MIA', departure_date: '2027-03-10' }] }), 'voa-GRU-MIA-2027-03-10.csv');
  assert.equal(csvName({ mode: 'br', slices: [{ origin: 'GRU', destination: '', departure_date: '2027-03-10' }] }), 'voa-GRU-br-2027-03-10.csv');
});

test('offers-core: comparison rows and caps', () => {
  const rows = compareRows([flight, direct], tzOf);
  const r = id => rows.find(x => x.id === id);
  assert.deepEqual(r('price').best, [0]);
  assert.deepEqual(r('minutes').best, [1]);
  assert.deepEqual(r('stops').best, [1]);
  assert.deepEqual(r('co2').best, [1]);
  assert.deepEqual(r('legroom').values, [76, 81]);
  assert.deepEqual(r('legroom').best, [1]);
  assert.deepEqual(r('wifi').values, [true, true]);
  assert.deepEqual(r('power').values, [false, true]);
  assert.equal(r('arrive').values[0].plusDays, 1);
  assert.equal(r('via').values[1], '—');
  // equal values -> nothing highlighted; different currencies -> no price winner
  assert.deepEqual(compareRows([direct, { ...direct }]).find(x => x.id === 'price').best, []);
  assert.deepEqual(compareRows([direct, { ...flight, currency: 'USD' }]).find(x => x.id === 'price').best, []);
  let list = [];
  const key = x => x.k;
  for (let i = 0; i < 4; i++) list = toggleCapped(list, { k: i }, key).list;
  const full = toggleCapped(list, { k: 9 }, key);
  assert.equal(full.full, true);
  assert.equal(full.list.length, 4);
  const removed = toggleCapped(list, { k: 2 }, key);
  assert.equal(removed.added, false);
  assert.deepEqual(removed.list.map(key), [0, 1, 3]);
});

test('country info: visa, plugs, flags, weather codes', () => {
  const us = countryInfo('us');
  assert.equal(us.visa.level, 'visa');
  assert.equal(us.plugAdvice, 'adapter');
  assert.equal(countryInfo('AR').visa.level, 'id');
  assert.equal(countryInfo('PT').visa.level, 'free');
  assert.equal(countryInfo('GB').visa.level, 'eta');
  assert.equal(countryInfo('ZA').yf, 'required');
  assert.equal(countryInfo('BR').plugAdvice, 'same');
  assert.equal(plugAdvice(['C', 'F']), 'some');
  assert.equal(plugAdvice(['G']), 'adapter');
  assert.equal(countryInfo('XX'), null);
  assert.equal(flag('BR'), '🇧🇷');
  assert.equal(flag('x'), '');
  assert.equal(weatherInfo(0).label, 'Céu limpo');
  assert.equal(weatherInfo(95).icon, '⛈️');
  assert.equal(weatherInfo(1234).label, 'Sem descrição');
  for (const [cc, c] of Object.entries(COUNTRIES)) {
    assert.ok(c.langs?.length && /^[A-Z]{3}$/.test(c.currency) && c.plugs?.length && c.visa?.text && c.vaccines, cc + ' complete');
  }
});

test('destino: weather plan (forecast vs last-year climate)', () => {
  assert.deepEqual(weatherPlan('', '', '2027-03-01'), { kind: 'forecast', start: '2027-03-01', end: '2027-03-07' });
  assert.deepEqual(weatherPlan('2027-03-05', '2027-03-30', '2027-03-01'), { kind: 'forecast', start: '2027-03-05', end: '2027-03-16' });
  const c = weatherPlan('2027-06-10', '2027-06-20', '2027-03-01');
  assert.equal(c.kind, 'climate');
  assert.equal(c.start, '2026-06-10');
  assert.equal(c.end, '2026-06-20');
  assert.equal(c.tripStart, '2027-06-10');
  assert.equal(weatherPlan('2028-02-29', '', '2027-03-01').start, '2027-02-28');
  assert.equal(weatherPlan('2027-08-01', '2027-12-01', '2027-03-01').end, '2026-08-14', 'capped at 14 days');
  assert.ok(weatherUrl({ lat: 1, lon: 2 }, c).startsWith('https://archive-api.open-meteo.com/v1/archive?'));
  const s = summarizeDaily({ time: ['a', 'b', 'c'], temperature_2m_max: [30, 28, null], temperature_2m_min: [20, 18, 19], precipitation_sum: [0, 5, 1.2], weather_code: [0, 61, 3] });
  assert.equal(s.summary.avgMax, 29);
  assert.equal(s.summary.rainyDays, 2);
  assert.equal(s.summary.totalRain, 6.2);
  assert.equal(s.days[2].max, null);
  assert.equal(summarizeDaily({}), null);
});

test('destino: catalog + reference data + mock weather; upstream failure keeps static data', async () => {
  assert.equal(airportFor('SAO').iata, 'GRU', 'metro resolves to its first airport');
  assert.equal(airportFor('ZZZ'), null);
  const t = timeInfo('Europe/Lisbon', Date.UTC(2027, 0, 10, 12));
  assert.equal(t.diffBrasilia, 3);
  assert.equal(t.localTime, '12:00');
  const now = Date.UTC(2027, 2, 1, 12);
  const r = await destinoInfo({ iata: 'LIS', date: '2027-03-05', back: '2027-03-09' }, { env: { VOA_MOCK: '1' }, now });
  assert.equal(r.airport.cc, 'PT');
  assert.equal(r.info.currency, 'EUR');
  assert.equal(r.weather.kind, 'forecast');
  assert.equal(r.weather.days.length, 5);
  assert.equal(r.weather.days[0].date, '2027-03-05');
  assert.match(r.disclaimer, /fontes oficiais/);
  const far = await destinoInfo({ iata: 'MIA', date: '2027-09-01' }, { env: { VOA_MOCK: '1' }, now });
  assert.equal(far.weather.kind, 'climate');
  assert.equal(far.weather.start, '2026-09-01');
  let called = 0;
  const down = await destinoInfo({ iata: 'GIG' }, { env: {}, now, fetchImpl: async () => { called++; throw new Error('offline'); } });
  assert.equal(called, 1);
  assert.equal(down.weather, null);
  assert.match(down.weatherError, /indisponível/);
  assert.equal(down.info.visa.level, 'domestic');
  await assert.rejects(destinoInfo({ iata: 'QQQ' }, { env: { VOA_MOCK: '1' } }), e => e.status === 404);
});

/* ---------------------------- alerts ---------------------------- */

const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const OWNER = 'owner_token_abcdefghijklmnop123';
const q = (dest = 'MIA') => ({ mode: 'single', type: 'one', slices: [{ origin: 'GRU', destination: dest, departure_date: day(30) }], adults: 1, ages: [], cabin: 'economy', provider: 'google', currency: 'BRL' });
const body = (extra = {}) => ({ query: q(), target: 2500, contact: { type: 'none' }, ...extra });

test('alerts: validation', () => {
  assert.throws(() => validateAlert({ ...body(), target: 0 }), /preço-alvo/);
  assert.throws(() => validateAlert({ ...body(), query: { ...q(), mode: 'br' } }), /destino específico/);
  assert.throws(() => validateAlert({ ...body(), query: { ...q(), type: 'multi' } }), /destino específico/);
  assert.throws(() => validateAlert({ ...body(), query: { ...q(), slices: [{ origin: 'GRU', destination: 'MIA', departure_date: '2020-01-01' }] } }), /Confira/);
  assert.throws(() => validateAlert(body({ contact: { type: 'email', value: 'nope' } })), /E-mail/);
  assert.throws(() => validateAlert(body({ contact: { type: 'telegram', value: '@user' } })), /Telegram/);
  const v = validateAlert(body({ contact: { type: 'telegram', value: ' 123456789 ' }, query: { ...q(), departureToken: 'x', extra: 1 } }));
  assert.equal(v.contact.value, '123456789');
  assert.equal(v.query.departureToken, undefined, 'only whitelisted query fields are stored');
  assert.deepEqual(limits({}), { maxDaily: 5, perOwner: 5, total: 30, minCheckMinutes: 30 });
  assert.equal(limits({ ALERT_MAX_DAILY: '2' }).maxDaily, 2);
});

test('alerts: create / list / delete with owner isolation and caps', async () => {
  const store = memoryStore();
  const env = { ALERT_MAX_PER_OWNER: '2' };
  const a = await createAlert(store, OWNER, body({ contact: { type: 'email', value: 'ana@example.com' }, currentPrice: 2990 }), { env });
  assert.equal(a.status, 'active');
  assert.equal(a.lastPrice, 2990);
  assert.equal(a.channelReady, false, 'no RESEND_API_KEY');
  assert.ok([...store._map.keys()][0].startsWith('a/' + ownerHash(OWNER) + '/'));
  assert.ok(!JSON.stringify([...store._map.keys()]).includes(OWNER), 'raw token never stored');
  const pub = publicAlert(a);
  assert.equal(pub.owner, undefined);
  assert.equal(pub.contact.masked, 'a•••@example.com');
  assert.equal(pub.contact.value, undefined);
  await assert.rejects(createAlert(store, OWNER, body(), { env }), e => e.status === 409 && /mesma busca/.test(e.message));
  await createAlert(store, OWNER, { ...body(), query: q('MCO') }, { env });
  await assert.rejects(createAlert(store, OWNER, { ...body(), query: q('JFK') }, { env }), e => e.status === 409 && /Limite de 2/.test(e.message));
  assert.equal((await listAlerts(store, OWNER)).length, 2);
  assert.equal((await listAlerts(store, 'another_owner_token_xxxxxxxx')).length, 0);
  await assert.rejects(deleteAlert(store, 'another_owner_token_xxxxxxxx', a.id), e => e.status === 404);
  await deleteAlert(store, OWNER, a.id);
  assert.equal((await listAlerts(store, OWNER)).length, 1);
  await assert.rejects(listAlerts(store, 'short'), e => e.status === 400);
  await assert.rejects(createAlert(store, 'x', body()), e => e.status === 400);
});

test('alerts: checks spend at most ALERT_MAX_DAILY searches, trigger and notify once', async () => {
  const store = memoryStore();
  const env = { ALERT_MAX_DAILY: '2', TELEGRAM_BOT_TOKEN: 'T', ALERT_MIN_CHECK_MINUTES: '0' };
  const ids = [];
  // the contact gets a confirmation code; notifications need it typed back (anti-abuse)
  const codes = [];
  const send = async (c, code) => { codes.push(code); return { sent: true }; };
  for (const d of ['MIA', 'MCO', 'JFK']) ids.push((await createAlert(store, OWNER, { ...body({ contact: { type: 'telegram', value: '1234567' + d.length + d.charCodeAt(0) } }), query: q(d) }, { env: { ...env, ALERT_MAX_PER_OWNER: '5' }, send })).id);
  for (const [i, id] of ids.entries()) await verifyContact(store, OWNER, id, codes[i]);
  let searches = 0;
  const prices = { MIA: [2400], MCO: [3000], JFK: [2000] };
  const search = async query => { searches++; return prices[query.slices[0].destination].map(price => ({ price })); };
  const sent = [];
  const notifyFn = async (a, price) => { sent.push([a.query.slices[0].destination, price]); return { via: 'telegram' }; };
  const now = Date.now();
  const r1 = await runChecks(store, { env, now, search, notify: notifyFn });
  assert.equal(searches, 2, 'daily cap respected');
  assert.equal(r1.checked, 2);
  assert.equal(r1.skipped, 1);
  assert.equal(r1.budget.left, 0);
  const r2 = await runChecks(store, { env, now, search, notify: notifyFn });
  assert.equal(searches, 2, 'no more searches the same day');
  assert.equal(r2.checked, 0);
  await assert.rejects(checkNow(store, OWNER, ids[2], { env, now, search, notify: notifyFn }), e => e.status === 429);
  // next day: the never-checked alert goes first (round robin)
  const tomorrow = now + 86400000;
  await runChecks(store, { env, now: tomorrow, search, notify: notifyFn });
  const all = await listAlerts(store, OWNER);
  const by = d => all.find(a => a.query.slices[0].destination === d);
  assert.equal(by('JFK').lastPrice, 2000);
  assert.equal(by('JFK').status, 'triggered');
  assert.equal(by('MCO').status, 'active');
  assert.equal(by('MIA').status, 'triggered');
  assert.equal(by('MIA').notifiedVia, 'telegram');
  // same price again -> no duplicate notification; lower price -> notify again
  const before = sent.length;
  await checkNow(store, OWNER, by('MIA').id, { env, now: tomorrow + 86400000, search, notify: notifyFn });
  assert.equal(sent.length, before);
  prices.MIA = [2300];
  await checkNow(store, OWNER, by('MIA').id, { env, now: tomorrow + 86400000, search, notify: notifyFn });
  assert.equal(sent.length, before + 1);
  assert.deepEqual(sent.at(-1), ['MIA', 2300]);
  // price back above target -> active again
  prices.MIA = [2600];
  const r = await checkNow(store, OWNER, by('MIA').id, { env: { ...env, ALERT_MAX_DAILY: '9' }, now: tomorrow + 86400000, search, notify: notifyFn });
  assert.equal(r.alert.status, 'active');
  assert.equal(r.alert.lowestPrice, 2300);
  assert.equal((await budget(store, env, tomorrow + 86400000)).used, 3);
});

test('alerts: no channel -> triggered on the site only; expired alerts are not searched', async () => {
  const store = memoryStore();
  const a = await createAlert(store, OWNER, body({ contact: { type: 'email', value: 'a@b.co' } }), { env: {} });
  let searches = 0;
  const r = await runChecks(store, { env: {}, search: async () => { searches++; return [{ price: 2000 }]; } });
  assert.equal(r.triggered, 1);
  assert.equal(r.notified, 0);
  const got = (await listAlerts(store, OWNER))[0];
  assert.equal(got.status, 'triggered');
  assert.equal(got.notifiedVia, null);
  const future = Date.parse(a.query.slices[0].departure_date + 'T00:00:00Z') + 2 * 86400000;
  const r2 = await runChecks(store, { env: {}, now: future, search: async () => { searches++; return []; } });
  assert.equal(r2.expired, 1);
  assert.equal(r2.checked, 0);
  assert.equal(searches, 1);
  const r3 = await runChecks(store, { env: {}, now: future + 40 * 86400000, search: async () => [] });
  assert.equal(r3.total, 1);
  assert.equal((await listAlerts(store, OWNER)).length, 0, 'purged 30 days after the trip');
});

test('notify: Telegram and Resend requests, failures reported', async () => {
  const a = { ...validateAlert(body({ contact: { type: 'telegram', value: '987654321' } })), pax: 1 };
  const calls = [];
  const ok = async (url, init) => { calls.push([url, JSON.parse(init.body), init.headers]); return { ok: true, status: 200 }; };
  assert.deepEqual(await notify(a, 2100, { env: { TELEGRAM_BOT_TOKEN: 'BOT' }, fetchImpl: ok }), { via: 'telegram' });
  assert.equal(calls[0][0], 'https://api.telegram.org/botBOT/sendMessage');
  assert.equal(calls[0][1].chat_id, '987654321');
  assert.match(calls[0][1].text, /GRU → MIA/);
  const e = { ...a, contact: { type: 'email', value: 'x@y.com' } };
  assert.deepEqual(await notify(e, 2100, { env: { RESEND_API_KEY: 'RK' }, fetchImpl: ok }), { via: 'email' });
  assert.equal(calls[1][0], 'https://api.resend.com/emails');
  assert.equal(calls[1][2].Authorization, 'Bearer RK');
  assert.deepEqual(calls[1][1].to, ['x@y.com']);
  assert.deepEqual(await notify(e, 2100, { env: {}, fetchImpl: ok }), { via: null });
  const bad = await notify(a, 1, { env: { TELEGRAM_BOT_TOKEN: 'BOT' }, fetchImpl: async () => ({ ok: false, status: 400 }) });
  assert.equal(bad.via, null);
  assert.match(bad.error, /HTTP 400/);
  assert.match(message(a, 2100).subject, /GRU → MIA/);
  assert.ok(flightsLink(a).startsWith('https://www.google.com/travel/flights?'));
});

test('HTTP: /api/destino and /api/alerts through server.js (mock)', async () => {
  process.env.VOA_MOCK = '1';
  delete process.env.VOA_ACCESS_CODE;
  const { createServer } = await import('../server.js');
  const server = await createServer(0);
  const base = `http://localhost:${server.address().port}`;
  try {
    const d = await fetch(base + '/api/destino?iata=MIA&date=' + day(3));
    assert.equal(d.status, 200);
    const dj = await d.json();
    assert.equal(dj.airport.city, 'Miami');
    assert.equal(dj.weather.kind, 'forecast');
    assert.equal((await fetch(base + '/api/destino?iata=12')).status, 400);
    assert.equal((await fetch(base + '/api/destino?iata=QQQ')).status, 404);

    const cfg = await (await fetch(base + '/api/alerts')).json();
    assert.equal(cfg.config.maxDaily, 5);
    assert.deepEqual(cfg.alerts, []);
    const owner = 'http_owner_token_1234567890abcdef';
    const c = await fetch(base + '/api/alerts', { method: 'POST', body: JSON.stringify({ owner, ...body({ target: 99999 }) }) });
    assert.equal(c.status, 201);
    const { alert } = await c.json();
    assert.equal(alert.owner, undefined);
    const list = await (await fetch(base + '/api/alerts?owner=' + owner)).json();
    assert.equal(list.alerts.length, 1);
    assert.equal(list.budget.used, 0);
    const chk = await (await fetch(base + '/api/alerts', { method: 'POST', body: JSON.stringify({ owner, action: 'check', id: alert.id }) })).json();
    assert.ok(chk.price > 0);
    assert.equal(chk.alert.status, 'triggered');
    assert.equal(chk.budget.used, 1);
    const run = await (await fetch(base + '/api/check-alerts')).json();
    assert.equal(run.checked, 1);
    assert.equal(run.budget.used, 2);
    const del = await fetch(base + '/api/alerts', { method: 'DELETE', body: JSON.stringify({ owner, id: alert.id }) });
    assert.equal(del.status, 200);
    assert.equal((await (await fetch(base + '/api/alerts?owner=' + owner)).json()).alerts.length, 0);
    assert.equal((await fetch(base + '/api/alerts?owner=bad')).status, 400);
  } finally {
    server.close();
  }
});
