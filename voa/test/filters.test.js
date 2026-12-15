// "Filtros" group: pure filter logic (public/js/lib/filter-core.js) + normalize passthrough.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allianceOf, flightCode, airlinesOf, airlineStats, layoverStats, isRedEye, hasRedEye, airportChanges,
  layoverMinutes, legroomCm, segmentComfort, comfort, co2Kg, belowTypical, bagStatus, computeBadges,
  passes, activeCount, DEFAULTS,
} from '../public/js/lib/filter-core.js';
import { normalize, insights } from '../api/search.js';
import searchFn from '../netlify/functions/search.mjs';

process.env.VOA_MOCK = '1';
delete process.env.SERPAPI_KEY;
delete process.env.VOA_ACCESS_CODE;

const seg = (from, to, depart, arrive, airline, flight, features = [], legroom = '79 cm') => ({ from, to, depart, arrive, airline, flight, features, legroom });
const F = (extra = {}) => ({ ...DEFAULTS, ...extra });

const direct = {
  kind: 'flight', price: 3000, minutes: 515, stops: 0, airline: 'LATAM', features: ['Bagagem de mão incluída'],
  segments: [seg('GRU', 'MIA', '2027-03-10 23:55', '2027-03-11 06:30', 'LATAM', 'LA 8064', ['Wi-Fi por uma taxa', 'Tomada no assento e porta USB', 'Streaming de mídia'])],
  layovers: [], emissions: { grams: 480000, typical: 512000, diffPercent: -6 },
};
const copa = {
  kind: 'flight', price: 2650, minutes: 771, stops: 1, airline: 'Copa Airlines', features: [],
  segments: [
    seg('GRU', 'PTY', '2027-03-10 09:40', '2027-03-10 13:50', 'Copa Airlines', 'CM 702', ['Wi-Fi por uma taxa', 'Tomada no assento e porta USB']),
    seg('PTY', 'MIA', '2027-03-10 16:12', '2027-03-10 19:31', 'Copa Airlines', 'CM 412', ['Tomada no assento e porta USB', 'Vídeo sob demanda']),
  ],
  layovers: [{ id: 'PTY', name: 'Tocumen', duration: 142 }], emissions: { grams: 430000, typical: 512000, diffPercent: -16 },
};
const change = {
  kind: 'flight', price: 3390, minutes: 710, stops: 1, airline: 'GOL / American', features: ['Bilhetes separados reservados juntos'],
  segments: [
    seg('GRU', 'SDU', '2027-03-10 07:00', '2027-03-10 08:05', 'GOL', 'G3 1001'),
    seg('GIG', 'MIA', '2027-03-10 10:30', '2027-03-10 17:50', 'American', 'AA 904', [], '31 in'),
  ],
  layovers: [{ id: 'SDU', name: 'Santos Dumont', duration: 145 }], emissions: { grams: 510000, typical: 512000, diffPercent: 0 },
};
const delta = {
  kind: 'flight', price: 4120, minutes: 480, stops: 1, airline: 'Delta', features: ['1 bagagem despachada incluída'],
  segments: [seg('GRU', 'ATL', '2027-03-10 12:10', '2027-03-10 20:55', 'Delta', 'DL 104'), seg('ATL', 'MIA', '2027-03-10 22:30', '2027-03-10 23:59', 'Delta', 'DL 99')],
  layovers: [{ id: 'ATL', name: 'Atlanta', duration: 95 }], emissions: null,
};
const all = [direct, copa, change, delta];

test('alliances by IATA code and by name', () => {
  assert.equal(flightCode('LA 8064'), 'LA');
  assert.equal(flightCode('CM412'), 'CM');
  assert.equal(allianceOf({ flight: 'CM 702' }), 'star');
  assert.equal(allianceOf({ flight: 'AA 904' }), 'oneworld');
  assert.equal(allianceOf({ airline: 'Delta' }), 'skyteam');
  assert.equal(allianceOf({ airline: 'Aeroméxico' }), 'skyteam');
  assert.equal(allianceOf({ airline: 'Aeromexico Connect' }), 'skyteam');
  assert.equal(allianceOf({ airline: 'Qatar Airways' }), 'oneworld');
  assert.equal(allianceOf({ airline: 'Turkish Airlines' }), 'star');
  assert.equal(allianceOf({ airline: 'LATAM', flight: 'LA 8064' }), null);
  assert.equal(allianceOf({ airline: 'GOL' }), null);
  assert.equal(allianceOf({ airline: 'Azul' }), null);
  // every segment must be in the selected alliance
  assert.ok(passes(copa, F({ alliances: ['star'] })));
  assert.ok(!passes(change, F({ alliances: ['oneworld'] })), 'GOL leg is not oneworld');
  assert.ok(passes(delta, F({ alliances: ['star', 'skyteam'] })));
  assert.ok(!passes(direct, F({ alliances: ['star', 'oneworld', 'skyteam'] })));
});

test('airline checklist stats and exclusion', () => {
  assert.deepEqual(airlinesOf(change), ['GOL', 'American']);
  assert.deepEqual(airlinesOf({ airline: 'Azul / GOL' }), ['Azul', 'GOL']);
  const st = airlineStats(all);
  assert.deepEqual(st[0], { name: 'Copa Airlines', count: 1, min: 2650 });
  assert.equal(st.find(r => r.name === 'American').min, 3390);
  assert.equal(st.length, 5);
  assert.ok(!passes(change, F({ airlinesOff: ['GOL'] })));
  assert.ok(passes(copa, F({ airlinesOff: ['GOL'] })));
});

test('connection airports: stats and exclusion', () => {
  const ls = layoverStats(all);
  assert.deepEqual(ls.map(r => r.id).sort(), ['ATL', 'PTY', 'SDU']);
  assert.equal(ls.find(r => r.id === 'PTY').name, 'Tocumen');
  assert.ok(!passes(copa, F({ layoversOff: ['PTY'] })));
  assert.ok(passes(direct, F({ layoversOff: ['PTY'] })));
});

test('layover min/max: direct passes, missing data excluded', () => {
  assert.deepEqual(layoverMinutes(direct), []);
  assert.deepEqual(layoverMinutes(copa), [142]);
  assert.equal(layoverMinutes({ ...copa, layovers: [] }), null);
  assert.ok(passes(direct, F({ layoverMin: 120 })));
  assert.ok(!passes(delta, F({ layoverMin: 120 })), '95 min < 2h');
  assert.ok(passes(copa, F({ layoverMin: 120, layoverMax: 150 })));
  assert.ok(!passes(change, F({ layoverMax: 140 })));
  assert.ok(!passes({ ...copa, layovers: [] }, F({ layoverMax: 600 })));
  assert.ok(!passes({ kind: 'explore', price: 1 }, F({ layoverMax: 600 })));
});

test('airport change and red-eye detection', () => {
  assert.deepEqual(airportChanges(change), [{ at: 0, arrive: 'SDU', depart: 'GIG' }]);
  assert.deepEqual(airportChanges(copa), []);
  assert.ok(!passes(change, F({ noAirportChange: true })));
  assert.ok(passes(copa, F({ noAirportChange: true })));
  assert.equal(isRedEye('2027-03-10 00:00'), true);
  assert.equal(isRedEye('2027-03-10 05:59'), true);
  assert.equal(isRedEye('2027-03-10 06:00'), false);
  assert.equal(isRedEye('2027-03-10 23:59'), false);
  assert.equal(isRedEye(''), null);
  assert.equal(hasRedEye(direct), false, 'departs 23:55, arrives 06:30');
});

test('red-eye: arrival before 06:00 counts, unknown times excluded', () => {
  const late = { ...copa, segments: [seg('GRU', 'MIA', '2027-03-10 22:00', '2027-03-11 05:10', 'X', 'XX 1')] };
  assert.equal(hasRedEye(late), true);
  assert.equal(hasRedEye(copa), false);
  assert.ok(passes(copa, F({ noRedEye: true })));
  assert.ok(!passes(late, F({ noRedEye: true })));
  const unknown = { ...copa, segments: [seg('GRU', 'MIA', '', '', 'X', 'XX 1')] };
  assert.equal(hasRedEye(unknown), null);
  assert.ok(!passes(unknown, F({ noRedEye: true })));
});

test('CO2: below typical and max kg', () => {
  assert.equal(co2Kg(copa), 430);
  assert.equal(co2Kg(delta), null);
  assert.equal(belowTypical(copa), true);
  assert.equal(belowTypical(change), false);
  assert.equal(belowTypical({ emissions: { grams: 1, typical: 2 } }), true);
  assert.ok(passes(copa, F({ co2Below: true, co2MaxKg: 450 })));
  assert.ok(!passes(direct, F({ co2MaxKg: 450 })));
  assert.ok(!passes(delta, F({ co2Below: true })), 'no emissions data -> excluded');
});

test('comfort: legroom (cm/in) and amenities in pt/en/es', () => {
  assert.equal(legroomCm('79 cm'), 79);
  assert.equal(legroomCm('31 in'), 79);
  assert.equal(legroomCm('Average legroom (31 in)'), 79);
  assert.equal(legroomCm(''), null);
  assert.deepEqual(segmentComfort({ legroom: '81 cm', features: ['In-seat power & USB outlets', 'Free Wi-Fi', 'On-demand video'] }), { legroom: 81, wifi: true, power: true, video: true });
  assert.deepEqual(segmentComfort({ legroom: '', features: ['Wi-Fi gratis', 'Enchufe en el asiento', 'Video a pedido'] }), { legroom: null, wifi: true, power: true, video: true });
  assert.equal(segmentComfort({ features: ['No Wi-Fi', 'Stream media to your device'] }).wifi, false);
  assert.equal(segmentComfort({ features: [] }).wifi, null);
  const c = comfort(copa);
  assert.deepEqual(c, { legroom: 79, wifi: false, power: true, video: false });
  assert.equal(comfort(change).legroom, 79);
  assert.ok(passes(copa, F({ power: true, legroomMin: 79 })));
  assert.ok(!passes(copa, F({ wifi: true })), 'second leg has no Wi-Fi');
  assert.ok(passes(direct, F({ wifi: true, power: true, video: true })));
  assert.ok(!passes(direct, F({ legroomMin: 81 })));
});

test('checked bag status: included / none / unknown and strict mode', () => {
  assert.equal(bagStatus(delta), 'included');
  assert.equal(bagStatus(direct), 'unknown', 'carry-on only says nothing about checked bags');
  assert.equal(bagStatus(direct, ['1 bagagem de mão grátis', '1ª bagagem despachada: R$ 290']), 'none');
  assert.equal(bagStatus({ features: ['1ª bagagem despachada: grátis'] }), 'included');
  assert.equal(bagStatus({ features: ['Checked baggage for a fee'] }), 'none');
  assert.equal(bagStatus({ features: ['1 checked bag included'] }), 'included');
  assert.equal(bagStatus({ features: ['Equipaje facturado incluido'] }), 'included');
  assert.equal(bagStatus({ features: ['Checked bags included'] }), 'included');
  assert.equal(bagStatus({ features: ['Sem bagagem despachada'] }), 'none');
  assert.equal(bagStatus({}), 'unknown');
  assert.ok(passes(delta, F({ bagIncluded: true })));
  assert.ok(passes(direct, F({ bagIncluded: true })), 'unknown kept when not strict');
  assert.ok(!passes(direct, F({ bagIncluded: true, bagStrict: true })));
  assert.ok(!passes(direct, F({ bagIncluded: true }), { bagExtra: () => ['1ª bagagem despachada: R$ 290'] }), 'booking data says paid');
});

test('price range', () => {
  assert.ok(passes(copa, F({ priceMin: 2600, priceMax: 3000 })));
  assert.ok(!passes(delta, F({ priceMax: 4000 })));
  assert.ok(!passes(copa, F({ priceMin: 2700 })));
});

test('badges: cheapest, fastest, best value', () => {
  const b = computeBadges(all);
  assert.deepEqual(b.get(copa), ['cheapest']);
  assert.ok(b.get(delta).includes('fastest'));
  const bestOf = [...b].filter(([, v]) => v.includes('best')).map(([o]) => o);
  assert.deepEqual(bestOf, [direct]);
  assert.equal(computeBadges([copa]).size, 0, 'a single result gets no badge');
  assert.equal(computeBadges([{ ...copa, kind: 'cache' }, { ...direct, kind: 'cache' }]).size, 0);
  // equal durations -> no "fastest"
  const same = computeBadges([{ ...copa, minutes: 100 }, { ...direct, minutes: 100 }]);
  assert.ok(![...same.values()].flat().includes('fastest'));
});

test('activeCount and defaults', () => {
  assert.equal(activeCount(DEFAULTS), 0);
  assert.ok(all.every(o => passes(o, DEFAULTS)));
  assert.equal(activeCount(F({ priceMin: 1, priceMax: 2, wifi: true, airlinesOff: ['X', 'Y'], co2MaxKg: 400 })), 4);
});

test('normalize passes through logos, emissions, durations, class, delays, tokens, layover names', () => {
  const j = {
    best_flights: [{
      price: 2000, total_duration: 300, airline_logo: 'https://www.gstatic.com/x.png', booking_token: 'tok',
      carbon_emissions: { this_flight: 300000, typical_for_this_route: 320000, difference_percent: -6 },
      flights: [
        { departure_airport: { id: 'GRU', name: 'Guarulhos', time: '2027-01-01 08:00' }, arrival_airport: { id: 'SDU', name: 'Santos Dumont', time: '2027-01-01 09:00' }, duration: 60, airline: 'GOL', airline_logo: 'https://www.gstatic.com/g.png', travel_class: 'Econômica', flight_number: 'G3 1', often_delayed_by_over_30_min: true, extensions: ['Wi-Fi'] },
        { departure_airport: { id: 'GIG', name: 'Galeão', time: '2027-01-01 11:00' }, arrival_airport: { id: 'MIA', name: 'Miami', time: '2027-01-01 19:00' }, duration: 480, airline: 'American', flight_number: 'AA 2' },
      ],
      layovers: [{ id: 'SDU', name: 'Santos Dumont', duration: 120, overnight: false, junk: 'x' }],
    }],
    price_insights: { lowest_price: 2000, price_level: 'low', typical_price_range: [2100, 2600], price_history: [[1, 2]] },
  };
  const [o] = normalize(j, { mode: 'single', type: 'one', slices: [{}] });
  assert.equal(o.logo, 'https://www.gstatic.com/x.png');
  assert.deepEqual(o.emissions, { grams: 300000, typical: 320000, diffPercent: -6 });
  assert.equal(o.bookingToken, 'tok');
  assert.equal(o.segments[0].minutes, 60);
  assert.equal(o.segments[0].travelClass, 'Econômica');
  assert.equal(o.segments[0].oftenDelayed, true);
  assert.equal(o.segments[0].logo, 'https://www.gstatic.com/g.png');
  assert.equal(o.segments[0].toName, 'Santos Dumont');
  assert.deepEqual(o.layovers, [{ id: 'SDU', name: 'Santos Dumont', duration: 120, overnight: false }]);
  assert.deepEqual(airportChanges(o), [{ at: 0, arrive: 'SDU', depart: 'GIG' }]);
  assert.equal(insights(j).level, 'low');
});

test('search response carries price_insights and the mock has an airport change + included bag', async () => {
  const D = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const body = { mode: 'single', type: 'one', slices: [{ origin: 'GRU', destination: 'MIA', departure_date: D }], adults: 1, ages: [], cabin: 'economy', provider: 'google' };
  const r = await searchFn(new Request('http://localhost/api/search', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.price_insights.price_level, 'typical');
  assert.ok(Array.isArray(j.price_insights.price_history));
  assert.ok(j.offers.some(o => airportChanges(o).length), 'fixture has an airport change');
  assert.ok(j.offers.some(o => bagStatus(o) === 'included'), 'fixture has a checked bag included');
  assert.ok(j.offers.some(o => hasRedEye(o)) && j.offers.some(o => hasRedEye(o) === false));
  assert.ok(j.offers.every(o => o.layovers.every(l => typeof l.name === 'string')));
});
