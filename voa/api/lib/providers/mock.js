// MOCK provider (env VOA_MOCK=1): answers SerpApi / Travelpayouts requests
// from JSON fixtures in test/fixtures/ so the app can be developed and tested
// without spending the free SerpApi quota (250 searches/month).
//
// Fixtures are anchored on fixed dates and on GRU -> MIA. The mock:
//  - shifts every YYYY-MM-DD in the fixture to the requested dates;
//  - relabels the first origin / last destination airport to the requested codes;
//  - labels the response with the requested currency (search_parameters.currency);
//  - for round trips, adds departure_token to outbound options (like SerpApi);
//  - replaces external logo / image URLs with inline SVG data URIs (offline-safe);
//  - shifts price_history timestamps so the last point is "now";
//  - varies flight prices deterministically by date (factor 0.82–1.22) so
//    flexible-date matrices look realistic;
//  - Explore without outbound_date uses month / travel_duration to pick dates,
//    and arrival_id narrows (or synthesizes) the destination.
// Special codes for tests: destination ZZZ -> no results; ERR -> provider error.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ProviderError } from '../fetch.js';

// Resolved lazily so production bundles never evaluate it unless VOA_MOCK is on.
const fixturesDir = () => process.env.VOA_FIXTURES_DIR ||
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../test/fixtures');
const DAY = 86400000;

export const ANCHOR_OUT = '2027-03-10';
export const ANCHOR_BACK = '2027-03-17';

export const mockEnabled = (env = process.env) => env.VOA_MOCK === '1' || env.VOA_MOCK === 'true';

export async function loadFixture(name) {
  return JSON.parse(await fs.readFile(path.join(fixturesDir(), name), 'utf8'));
}

const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / DAY);

/** Shift every ISO date inside the object by `days`. */
export function shiftDates(obj, days) {
  if (!days) return obj;
  return JSON.parse(JSON.stringify(obj).replace(/\b(\d{4}-\d{2}-\d{2})\b/g, d => addDays(d, days)));
}

function svgData(label, bg = '#0b6e72') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="70" height="70" viewBox="0 0 70 70"><rect width="70" height="70" rx="14" fill="${bg}"/><text x="35" y="44" font-family="sans-serif" font-size="24" font-weight="700" fill="#fff" text-anchor="middle">${label}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

/** Replace gstatic logos / images by inline SVG (no external requests offline). */
function offlineAssets(obj) {
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if ((k === 'airline_logo' || k === 'logo') && typeof v === 'string' && v.startsWith('http')) {
        const code = v.match(/\/([A-Z0-9]{2})\.png/)?.[1] || '✈';
        o[k] = svgData(code);
      } else if (k === 'airline_logos' && Array.isArray(v)) {
        o[k] = v.map(u => (typeof u === 'string' && u.startsWith('http') ? svgData(u.match(/\/([A-Z0-9]{2})\.png/)?.[1] || '✈') : u));
      } else if (k === 'image' && typeof v === 'string' && v.startsWith('http')) {
        o[k] = svgData((o.destination_airport?.code || '').slice(0, 3), '#1d4d6b');
      } else walk(v);
    }
  };
  walk(obj);
  return obj;
}

function relabel(items, from, to, origin, destination) {
  for (const f of items || []) {
    const first = f.flights?.[0], last = f.flights?.at(-1);
    if (origin && first?.departure_airport?.id === from && origin !== from) {
      first.departure_airport.id = origin;
      first.departure_airport.name = origin;
    }
    if (destination && last?.arrival_airport?.id === to && destination !== to) {
      last.arrival_airport.id = destination;
      last.arrival_airport.name = destination;
    }
  }
}

function shiftHistory(j) {
  const h = j.price_insights?.price_history;
  if (!Array.isArray(h) || !h.length) return;
  const delta = Math.floor(Date.now() / 1000) - h.at(-1)[0];
  j.price_insights.price_history = h.map(([t, v]) => [t + delta, v]);
}

const first = s => String(s || '').split(',')[0] || null;

/** Small deterministic hash -> [0, 1). Makes mock prices vary by date/route. */
export function mockHash(str) {
  let h = 2166136261;
  for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

/** Price factor in [0.82, 1.22] for a date (+ optional return date / route). */
export const priceFactor = key => 0.82 + Math.round(mockHash(key) * 40) / 100;

function scalePrices(j, f) {
  if (f === 1) return;
  for (const o of [...(j.best_flights || []), ...(j.other_flights || [])]) if (typeof o.price === 'number') o.price = Math.round(o.price * f);
  const pi = j.price_insights;
  if (pi) {
    if (typeof pi.lowest_price === 'number') pi.lowest_price = Math.round(pi.lowest_price * f);
    if (Array.isArray(pi.typical_price_range)) pi.typical_price_range = pi.typical_price_range.map(v => Math.round(v * f));
  }
}

/**
 * Explore without outbound_date: month (1-12, next occurrence; 0 = any) and
 * travel_duration (1 weekend Fri->Sun, 2 one week, 3 two weeks) choose the dates,
 * deterministically per destination.
 */
function exploreDates(p, code) {
  const today = new Date().toISOString().slice(0, 10);
  const minDay = addDays(today, 2);
  let year = Number(today.slice(0, 4));
  let month = Number(p.month) || 0;
  if (!month) month = Number(addDays(today, 30).slice(5, 7));
  if (month < Number(today.slice(5, 7))) year++;
  const first = `${year}-${String(month).padStart(2, '0')}-01`;
  const days = [];
  for (let d = first; d.slice(0, 7) === first.slice(0, 7); d = addDays(d, 1)) if (d >= minDay) days.push(d);
  if (!days.length) return null;
  const dur = Number(p.travel_duration) || 2;
  const fridays = days.filter(d => new Date(d + 'T00:00:00Z').getUTCDay() === 5);
  const pool = dur === 1 && fridays.length ? fridays : days;
  const start = pool[Math.floor(mockHash(code + first + dur) * pool.length)];
  return { start, end: addDays(start, dur === 1 ? 2 : dur === 3 ? 14 : 7) };
}

function check(arrival) {
  if (String(arrival || '').includes('ERR')) throw new ProviderError('Provedor recusou a consulta ou a franquia foi atingida. Verifique a conta e a chave.', 'Mock: erro simulado.');
  return String(arrival || '').includes('ZZZ');
}

async function delay(env) {
  const ms = Number(env.VOA_MOCK_DELAY) || 0;
  if (ms > 0) await new Promise(r => setTimeout(r, Math.min(ms, 10000)));
}

/** Mock of https://serpapi.com/search.json for the given SerpApi params. */
export async function mockSerp(p, env = process.env) {
  await delay(env);
  const { api_key, ...shown } = p;
  let j;
  if (p.engine === 'google_travel_explore') {
    j = await loadFixture('google_travel_explore.json');
    if (p.arrival_id) {
      const want = String(p.arrival_id).split(',');
      if (want.some(c => c.includes('ZZZ'))) j.destinations = [];
      else {
        const found = (j.destinations || []).filter(d => want.includes(d.destination_airport?.code));
        j.destinations = found.length ? found : (j.destinations || []).slice(0, 1).map(d => ({
          ...d, name: want[0], country: '—', destination_airport: { code: want[0] }, link: d.link?.replace(/GIG/g, want[0]),
        }));
      }
    }
    if (p.outbound_date) {
      const out = p.outbound_date;
      const back = p.return_date || addDays(out, diffDays(ANCHOR_BACK, ANCHOR_OUT));
      for (const d of j.destinations || []) {
        d.start_date = out;
        d.end_date = back;
      }
    } else {
      for (const d of j.destinations || []) {
        const dates = exploreDates(p, d.destination_airport?.code || '');
        if (!dates) continue;
        d.start_date = dates.start;
        d.end_date = dates.end;
        d.flight_price = Math.round(d.flight_price * priceFactor(d.destination_airport?.code + dates.start));
      }
    }
  } else if (p.booking_token) {
    j = await loadFixture('google_flights_booking_options.json');
    j = shiftDates(j, diffDays(p.outbound_date || ANCHOR_OUT, ANCHOR_OUT));
  } else {
    let leg = { origin: p.departure_id, destination: p.arrival_id, date: p.outbound_date };
    if (p.multi_city_json) {
      try {
        const m = JSON.parse(p.multi_city_json)[0];
        leg = { origin: m.departure_id, destination: m.arrival_id, date: m.date };
      } catch { /* keep defaults */ }
    }
    if (check(leg.destination)) return { search_parameters: { ...shown }, error: "Google Flights hasn't returned any results for this query." };
    if (p.departure_token) {
      j = await loadFixture('google_flights_return.json');
      j = shiftDates(j, diffDays(p.return_date || ANCHOR_BACK, ANCHOR_BACK));
      scalePrices(j, priceFactor((p.outbound_date || '') + (p.return_date || '')));
      relabel([...(j.best_flights || []), ...(j.other_flights || [])], 'MIA', 'GRU', first(leg.destination), first(leg.origin));
    } else {
      j = await loadFixture('google_flights_one_way.json');
      j = shiftDates(j, diffDays(leg.date || ANCHOR_OUT, ANCHOR_OUT));
      scalePrices(j, priceFactor((leg.date || '') + (p.return_date || '')));
      relabel([...(j.best_flights || []), ...(j.other_flights || [])], 'GRU', 'MIA', first(leg.origin), first(leg.destination));
      if (p.type === 1) {
        [...(j.best_flights || []), ...(j.other_flights || [])].forEach((f, i) => {
          delete f.booking_token;
          f.type = 'Round trip';
          f.departure_token = 'mock-departure-' + (i + 1);
        });
      }
    }
    shiftHistory(j);
  }
  j.search_parameters = { ...(j.search_parameters || {}), ...shown, currency: p.currency || 'BRL' };
  j.search_metadata = { ...(j.search_metadata || {}), status: 'Success', mock: true };
  return offlineAssets(j);
}

/** Mock of the Travelpayouts prices_for_dates endpoint. */
export async function mockTravelpayouts(q, env = process.env) {
  await delay(env);
  const j = await loadFixture('travelpayouts_prices.json');
  const days = diffDays(q.departure_at || ANCHOR_OUT, ANCHOR_OUT);
  const backDays = q.return_at ? diffDays(q.return_at, ANCHOR_BACK) : 0;
  j.data = (j.data || []).map(d => ({
    ...d,
    origin: q.origin || d.origin,
    departure_at: d.departure_at && addDays(d.departure_at.slice(0, 10), days) + d.departure_at.slice(10),
    return_at: q.one_way === 'true' ? undefined : d.return_at && addDays(d.return_at.slice(0, 10), backDays) + d.return_at.slice(10),
  })).filter(d => !q.destination || d.destination === q.destination);
  return j;
}
