// Pure filter logic for the "Filtros" group (no DOM; shared by the browser and
// unit tests in test/filters.test.js). Every predicate is strict: when the
// provider did not send the data a filter needs, the offer is EXCLUDED while
// that filter is active (we never presume), except where noted (bags, non-strict).
import { INCLUDED_RE, NONE_RE } from './baggage.js';

/* ------------------------------------------------------------------ */
/* Airlines and alliances                                              */
/* ------------------------------------------------------------------ */

export const ALLIANCE_LABELS = { star: 'Star Alliance', oneworld: 'oneworld', skyteam: 'SkyTeam' };

// Members as of late 2026 (IATA code + names as Google Flights shows them, pt/en).
// LATAM, GOL, Azul, JetSMART etc. are not in any alliance.
const MEMBERS = {
  star: [
    ['A3', 'Aegean'], ['AC', 'Air Canada'], ['CA', 'Air China'], ['AI', 'Air India'], ['NZ', 'Air New Zealand'],
    ['NH', 'ANA', 'All Nippon'], ['OZ', 'Asiana'], ['OS', 'Austrian'], ['AV', 'Avianca'], ['SN', 'Brussels Airlines'],
    ['CM', 'Copa'], ['OU', 'Croatia Airlines'], ['MS', 'EgyptAir', 'Egyptair'], ['ET', 'Ethiopian'], ['BR', 'EVA Air'],
    ['LO', 'LOT'], ['LH', 'Lufthansa'], ['ZH', 'Shenzhen Airlines'], ['SQ', 'Singapore Airlines'],
    ['SA', 'South African Airways'], ['LX', 'SWISS', 'Swiss'], ['TP', 'TAP'], ['TG', 'Thai Airways', 'Thai'],
    ['TK', 'Turkish Airlines', 'Turkish'], ['UA', 'United'],
  ],
  oneworld: [
    ['AS', 'Alaska Airlines', 'Alaska'], ['AA', 'American'], ['BA', 'British Airways'], ['CX', 'Cathay Pacific', 'Cathay'],
    ['FJ', 'Fiji Airways'], ['AY', 'Finnair'], ['IB', 'Iberia'], ['JL', 'Japan Airlines', 'JAL'], ['MH', 'Malaysia Airlines'],
    ['WY', 'Oman Air'], ['QF', 'Qantas'], ['QR', 'Qatar Airways', 'Qatar'], ['AT', 'Royal Air Maroc'],
    ['RJ', 'Royal Jordanian'], ['UL', 'SriLankan'],
  ],
  skyteam: [
    ['AR', 'Aerolíneas Argentinas', 'Aerolineas Argentinas'], ['AM', 'Aeroméxico', 'Aeromexico'], ['UX', 'Air Europa'],
    ['AF', 'Air France'], ['CI', 'China Airlines'], ['MU', 'China Eastern'], ['DL', 'Delta'], ['GA', 'Garuda'],
    ['KQ', 'Kenya Airways'], ['KL', 'KLM'], ['KE', 'Korean Air'], ['ME', 'Middle East Airlines', 'MEA'],
    ['SV', 'Saudia'], ['SK', 'SAS', 'Scandinavian'], ['RO', 'TAROM'], ['VN', 'Vietnam Airlines'],
    ['VS', 'Virgin Atlantic'], ['MF', 'XiamenAir', 'Xiamen'],
  ],
};

const BY_CODE = new Map();
const BY_NAME = [];
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
for (const [alliance, rows] of Object.entries(MEMBERS)) {
  for (const [code, ...names] of rows) {
    BY_CODE.set(code, alliance);
    for (const n of names) BY_NAME.push([fold(n), alliance]);
  }
}
// Longer names first so "Air China" wins over a shorter accidental prefix.
BY_NAME.sort((a, b) => b[0].length - a[0].length);

/** IATA code from a flight number like "LA 8064" / "LA8064". */
export const flightCode = f => (String(f || '').trim().match(/^([A-Z0-9]{2})\s?\d/i)?.[1] || '').toUpperCase();

/** Alliance of one segment ('star' | 'oneworld' | 'skyteam' | null). IATA code first, then name. */
export function allianceOf(seg) {
  const code = flightCode(seg?.flight);
  if (code && BY_CODE.has(code)) return BY_CODE.get(code);
  const name = fold(seg?.airline);
  if (!name) return null;
  for (const [n, a] of BY_NAME) {
    if (name === n || new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(name)) return a;
  }
  return null;
}

/** Airline names of an offer (segments first, then the offer label split on " / "). */
export function airlinesOf(o) {
  const seg = (o?.segments || []).map(s => s.airline).filter(Boolean);
  const list = seg.length ? seg : String(o?.airline || '').split(' / ').map(s => s.trim()).filter(Boolean);
  return [...new Set(list)];
}

/** Checklist rows from results: [{name, count, min}] sorted by min price. */
export function airlineStats(offers) {
  const m = new Map();
  for (const o of offers || []) {
    for (const name of airlinesOf(o)) {
      const r = m.get(name) || { name, count: 0, min: Infinity };
      r.count++;
      if (Number.isFinite(o.price) && o.price < r.min) r.min = o.price;
      m.set(name, r);
    }
  }
  return [...m.values()].sort((a, b) => a.min - b.min || b.count - a.count || a.name.localeCompare(b.name));
}

/** Connection airports from results: [{id, name, count}] sorted by count. */
export function layoverStats(offers) {
  const m = new Map();
  for (const o of offers || []) {
    const seen = new Set();
    for (const l of o.layovers || []) {
      if (!l?.id || seen.has(l.id)) continue;
      seen.add(l.id);
      const r = m.get(l.id) || { id: l.id, name: l.name || '', count: 0 };
      r.count++;
      if (!r.name && l.name) r.name = l.name;
      m.set(l.id, r);
    }
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

/* ------------------------------------------------------------------ */
/* Times, layovers, airport change                                     */
/* ------------------------------------------------------------------ */

const hhmm = s => {
  const m = String(s || '').match(/(\d{1,2}):(\d{2})/);
  return m ? +m[1] * 60 + +m[2] : null;
};

/** True when a time string falls between 00:00 and 05:59. null when unknown. */
export const isRedEye = s => { const m = hhmm(s); return m === null ? null : m < 360; };

/** Any segment departing or arriving 00:00–05:59. null if times are missing. */
export function hasRedEye(o) {
  const seg = o?.segments || [];
  if (!seg.length) return null;
  let unknown = false;
  for (const s of seg) {
    for (const t of [s.depart, s.arrive]) {
      const r = isRedEye(t);
      if (r) return true;
      if (r === null) unknown = true;
    }
  }
  return unknown ? null : false;
}

/** Connections where the next flight leaves from a different airport: [{at, from, to}]. */
export function airportChanges(o) {
  const seg = o?.segments || [];
  const out = [];
  for (let i = 0; i < seg.length - 1; i++) {
    const a = seg[i].to, b = seg[i + 1].from;
    if (a && b && a !== b) out.push({ at: i, arrive: a, depart: b });
  }
  return out;
}

/** Layover durations (minutes) when complete, [] for direct flights, null when unknown. */
export function layoverMinutes(o) {
  if (o?.kind !== 'flight') return null;
  const stops = o.stops ?? Math.max(0, (o.segments?.length || 1) - 1);
  if (stops === 0) return [];
  const l = o.layovers || [];
  if (l.length !== stops || l.some(x => !Number.isFinite(x?.duration))) return null;
  return l.map(x => x.duration);
}

/* ------------------------------------------------------------------ */
/* Comfort and emissions                                               */
/* ------------------------------------------------------------------ */

/** Legroom in cm from "79 cm" / "31 in" / "Average legroom (31 in)". null when unknown. */
export function legroomCm(s) {
  const t = String(s || '');
  let m = t.match(/(\d+(?:[.,]\d+)?)\s*cm/i);
  if (m) return Math.round(parseFloat(m[1].replace(',', '.')));
  m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:in\b|pol|"|inches|polegadas|pulgadas)/i);
  if (m) return Math.round(parseFloat(m[1].replace(',', '.')) * 2.54);
  return null;
}

const COMFORT = {
  wifi: { yes: /wi-?fi|wlan|internet a bordo|in-flight internet/i, no: /(sem|no|sin)\s+wi-?fi|wi-?fi\s+(indispon|not available|no disponible)/i },
  power: { yes: /tomada|usb|power( outlet)?|outlet|enchufe|toma de corriente|carregador/i, no: /(sem|no|sin)\s+(tomada|usb|power|outlet|enchufe)/i },
  video: { yes: /v[ií]deo|streaming|stream media|on-demand|sob demanda|a pedido|tv ao vivo|live tv|tv en vivo|entretenimento|entertainment|entretenimiento/i, no: /(sem|no|sin)\s+(v[ií]deo|entretenimento|entertainment|entretenimiento)/i },
};

/** Comfort info of one segment: {legroom, wifi, power, video} (true/false/null). */
export function segmentComfort(s) {
  const txt = [s?.legroom, ...(s?.features || [])].filter(Boolean);
  const has = k => {
    if (txt.some(x => COMFORT[k].no.test(x))) return false;
    if (txt.some(x => COMFORT[k].yes.test(x))) return true;
    return txt.length ? false : null; // provider listed amenities without this one -> not available
  };
  let legroom = legroomCm(s?.legroom);
  if (legroom === null) for (const x of s?.features || []) { if (/legroom|pernas|piernas/i.test(x) && (legroom = legroomCm(x)) !== null) break; }
  return { legroom, wifi: has('wifi'), power: has('power'), video: has('video') };
}

/** Offer-level comfort: minimum legroom over all segments; amenities present on EVERY segment. */
export function comfort(o) {
  const seg = o?.segments || [];
  if (!seg.length) return { legroom: null, wifi: null, power: null, video: null };
  const c = seg.map(segmentComfort);
  const all = k => (c.some(x => x[k] === false) ? false : c.some(x => x[k] === null) ? null : true);
  const lr = c.map(x => x.legroom);
  return { legroom: lr.some(x => x === null) ? null : Math.min(...lr), wifi: all('wifi'), power: all('power'), video: all('video') };
}

/** Emissions in kg (or null). */
export const co2Kg = o => (Number.isFinite(o?.emissions?.grams) ? Math.round(o.emissions.grams / 1000) : null);

/** true below typical, false at/above typical, null unknown. */
export function belowTypical(o) {
  const e = o?.emissions;
  if (!e) return null;
  if (Number.isFinite(e.diffPercent)) return e.diffPercent < 0;
  if (Number.isFinite(e.grams) && Number.isFinite(e.typical)) return e.grams < e.typical;
  return null;
}

/* ------------------------------------------------------------------ */
/* Checked bag                                                         */
/* ------------------------------------------------------------------ */

const PAID_RE = /bagagem despachada[^·]*?(:\s*)?(R\$|US\$|\$|€|£|\d)|checked bag[^·]*?(\$|€|£|\d+\s*(usd|brl|eur))|checked bag(gage|s)? (for a fee|fee)|mala despachada (paga|por uma taxa)|equipaje facturado[^·]*?(\$|€|por una tarifa)/i;
const INCLUDED_ES_RE = /equipaje facturado incluido|maleta facturada incluida|1 maleta documentada/i;
const FREE_FIRST_RE = /1[ªa°º]?\s*(bagagem|mala) despachada:?\s*(gr[aá]tis|inclu)/i;

/**
 * Checked-bag status from provider texts: 'included' | 'none' | 'unknown'.
 * @param {object} o offer
 * @param {string[]} [extra] booking-options baggage strings (from "Onde comprar")
 */
export function bagStatus(o, extra = []) {
  const texts = [...(o?.features || []), ...(o?.segments || []).flatMap(s => s.features || []), ...(extra || [])].filter(x => typeof x === 'string');
  if (!texts.length) return 'unknown';
  if (texts.some(x => NONE_RE.test(x))) return 'none';
  if (texts.some(x => INCLUDED_RE.test(x) || INCLUDED_ES_RE.test(x) || FREE_FIRST_RE.test(x))) return 'included';
  if (texts.some(x => PAID_RE.test(x))) return 'none';
  return 'unknown';
}

/* ------------------------------------------------------------------ */
/* Badges                                                              */
/* ------------------------------------------------------------------ */

/** Value-for-money score (lower is better) — same formula as the "Custo-benefício" sort. */
export function valueScore(o, minPrice) {
  const p = Math.max(1, minPrice);
  return o.price / p + (o.minutes ?? 10000) / 600 + (o.stops ?? 5) * 0.4;
}

/**
 * Badges among the visible offers. Returns Map(offer -> ['cheapest'|'fastest'|'best']).
 * Needs at least 2 priced offers; ties all get the badge (rare).
 */
export function computeBadges(list) {
  const out = new Map();
  const priced = (list || []).filter(o => Number.isFinite(o.price) && o.kind !== 'cache');
  if (priced.length < 2) return out;
  const add = (o, b) => { if (!out.has(o)) out.set(o, []); out.get(o).push(b); };
  const minPrice = Math.min(...priced.map(o => o.price));
  priced.filter(o => o.price === minPrice).forEach(o => add(o, 'cheapest'));
  const timed = priced.filter(o => Number.isFinite(o.minutes));
  if (timed.length >= 2) {
    const minT = Math.min(...timed.map(o => o.minutes));
    if (timed.some(o => o.minutes !== minT)) timed.filter(o => o.minutes === minT).forEach(o => add(o, 'fastest'));
    const scores = timed.map(o => valueScore(o, minPrice));
    const best = Math.min(...scores);
    timed.forEach((o, i) => { if (Math.abs(scores[i] - best) < 1e-9) add(o, 'best'); });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* The combined predicate                                              */
/* ------------------------------------------------------------------ */

/** Default (inactive) filter settings. */
export const DEFAULTS = Object.freeze({
  priceMin: null, priceMax: null,
  alliances: [],            // any of 'star' | 'oneworld' | 'skyteam'; every segment must belong to one of them
  airlinesOff: [],          // unchecked airline names
  layoversOff: [],          // unchecked connection airport codes
  layoverMin: null, layoverMax: null, // minutes
  noAirportChange: false,
  noRedEye: false,
  co2Below: false, co2MaxKg: null,
  legroomMin: null, wifi: false, power: false, video: false,
  bagIncluded: false, bagStrict: false,
});

/**
 * Does the offer pass the "Filtros" group settings?
 * @param {object} o offer
 * @param {object} f settings (see DEFAULTS)
 * @param {{bagExtra?: (o) => string[]}} [ctx]
 */
export function passes(o, f, ctx = {}) {
  if (f.priceMin != null && !(o.price >= f.priceMin)) return false;
  if (f.priceMax != null && !(o.price <= f.priceMax)) return false;

  const flight = o.kind === 'flight';
  if (f.alliances?.length) {
    const seg = o.segments || [];
    if (!seg.length || !seg.every(s => f.alliances.includes(allianceOf(s)))) return false;
  }
  if (f.airlinesOff?.length && airlinesOf(o).some(a => f.airlinesOff.includes(a))) return false;
  if (f.layoversOff?.length && (o.layovers || []).some(l => f.layoversOff.includes(l.id))) return false;

  if (f.layoverMin != null || f.layoverMax != null) {
    const mins = layoverMinutes(o);
    if (mins === null) return false;
    if (f.layoverMin != null && mins.some(m => m < f.layoverMin)) return false;
    if (f.layoverMax != null && mins.some(m => m > f.layoverMax)) return false;
  }
  if (f.noAirportChange && (!flight || airportChanges(o).length)) return false;
  if (f.noRedEye && (!flight || hasRedEye(o) !== false)) return false;

  if (f.co2Below && belowTypical(o) !== true) return false;
  if (f.co2MaxKg != null) { const kg = co2Kg(o); if (kg === null || kg > f.co2MaxKg) return false; }

  if (f.legroomMin != null || f.wifi || f.power || f.video) {
    if (!flight) return false;
    const c = comfort(o);
    if (f.legroomMin != null && !(c.legroom >= f.legroomMin)) return false;
    if (f.wifi && c.wifi !== true) return false;
    if (f.power && c.power !== true) return false;
    if (f.video && c.video !== true) return false;
  }
  if (f.bagIncluded) {
    if (!flight) return false;
    const s = bagStatus(o, ctx.bagExtra?.(o) || []);
    if (s === 'none' || (s === 'unknown' && f.bagStrict)) return false;
  }
  return true;
}

/** Number of active settings (for the badge). */
export function activeCount(f) {
  let n = 0;
  if (f.priceMin != null || f.priceMax != null) n++;
  if (f.alliances?.length) n++;
  if (f.airlinesOff?.length) n++;
  if (f.layoversOff?.length) n++;
  if (f.layoverMin != null || f.layoverMax != null) n++;
  for (const k of ['noAirportChange', 'noRedEye', 'co2Below', 'wifi', 'power', 'video', 'bagIncluded']) if (f[k]) n++;
  if (f.co2MaxKg != null) n++;
  if (f.legroomMin != null) n++;
  return n;
}
