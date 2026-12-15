// Real award (miles) availability — pluggable provider.
//
// There is no free API for award prices. When SEATS_AERO_KEY is configured
// (seats.aero Pro "Partner API"), /api/awards calls its Cached Search:
//   GET https://seats.aero/partnerapi/search?origin_airport=GRU&destination_airport=MIA
//       &start_date=YYYY-MM-DD&end_date=YYYY-MM-DD&cabin=economy&take=200
//   header Partner-Authorization: <key>
// and normalizes the availability objects. Without the key the endpoint answers
// 501 with an explanation and the UI falls back to manual entry.
// It never touches SerpApi quota. With VOA_MOCK=1 the response comes from
// test/fixtures/seats_aero_search.json (dates shifted, airports relabeled).
import { HttpError } from './errors.js';
import { validCode, validDate } from './validate.js';
import { mockEnabled, loadFixture, shiftDates } from './providers/mock.js';
import { SEATS_SOURCES, SEATS_CABINS } from '../../public/js/lib/miles-core.js';

export const SEATS_URL = 'https://seats.aero/partnerapi/search';
export const AWARDS_TTL = 30 * 60 * 1000;
export const MAX_FLEX_DAYS = 3;
export const MAX_CODES = 3;
const cache = new Map();
export const clearAwardsCache = () => cache.clear();

const DAY = 86400000;
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);

export const awardsEnabled = (env = process.env) => Boolean(String(env.SEATS_AERO_KEY || '').trim());

export const NOT_CONFIGURED = 'Preços reais em milhas não estão ativados: não existe API gratuita de disponibilidade de prêmios. ' +
  'Para ativar, o administrador configura SEATS_AERO_KEY (chave da Partner API do seats.aero, plano pago). ' +
  'Enquanto isso, consulte o programa pelo link e informe as milhas manualmente no cartão do voo.';

export function status(env = process.env) {
  return awardsEnabled(env)
    ? { enabled: true, provider: 'seats.aero', ...(mockEnabled(env) && { mock: true }) }
    : { enabled: false, provider: null, reason: NOT_CONFIGURED };
}

const codeList = s => [...new Set(String(s || '').toUpperCase().split(/[ ,;]+/).filter(Boolean))];

/** Validate the request body -> query object (throws HttpError 400). */
export function awardQuery(body) {
  const origins = codeList(body?.origin);
  const dests = codeList(body?.destination);
  if (!origins.length || !dests.length || !origins.every(validCode) || !dests.every(validCode)) throw new HttpError(400, 'Informe origem e destino com códigos IATA.');
  if (origins.length > MAX_CODES || dests.length > MAX_CODES) throw new HttpError(400, `Use no máximo ${MAX_CODES} aeroportos de origem e de destino.`);
  if (!validDate(body?.date)) throw new HttpError(400, 'Data inválida.');
  if (body.back != null && body.back !== '' && (!validDate(body.back) || body.back < body.date)) throw new HttpError(400, 'Data de volta inválida.');
  const cabin = SEATS_CABINS[body?.cabin] ? body.cabin : 'economy';
  const flex = Math.max(0, Math.min(MAX_FLEX_DAYS, Math.trunc(Number(body?.flexDays) || 0)));
  return { origins, dests, date: body.date, back: body.back || null, cabin, flex };
}

/** seats.aero URL for one direction. */
export function seatsUrl({ origins, dests, date, cabin, flex }) {
  const u = new URLSearchParams({
    origin_airport: origins.join(','), destination_airport: dests.join(','),
    start_date: date, end_date: addDays(date, flex), cabin, take: '200', order_by: 'lowest_mileage',
  });
  return SEATS_URL + '?' + u;
}

const intOr = v => {
  const n = typeof v === 'number' ? v : parseInt(String(v ?? '').replace(/[^\d]/g, ''), 10);
  return Number.isFinite(n) ? n : null;
};

/**
 * seats.aero availability objects -> award rows for one cabin.
 * Taxes: seats.aero reports <X>TotalTaxes in minor units (cents) with TaxesCurrency.
 */
export function normalizeAwards(json, cabin = 'economy') {
  const X = SEATS_CABINS[cabin] || 'Y';
  const rows = [];
  for (const a of Array.isArray(json?.data) ? json.data : []) {
    if (!a || !(a[X + 'Available'] === true || a[X + 'Available'] === 'true')) continue;
    const miles = intOr(a[X + 'MileageCost']);
    if (!(miles > 0)) continue;
    const src = String(a.Source || a.Route?.Source || '').toLowerCase();
    const info = SEATS_SOURCES[src] || { name: src || 'Programa' };
    const taxRaw = a[X + 'TotalTaxes'];
    const taxes = Number.isFinite(Number(taxRaw)) && taxRaw !== null && taxRaw !== '' ? Number(taxRaw) / 100 : null;
    rows.push({
      source: src,
      program: info.program || null,
      programName: info.name,
      date: String(a.Date || a.ParsedDate || '').slice(0, 10),
      origin: a.Route?.OriginAirport || a.OriginAirport || '',
      destination: a.Route?.DestinationAirport || a.DestinationAirport || '',
      miles,
      taxes,
      taxesCurrency: taxes != null ? String(a.TaxesCurrency || 'USD').toUpperCase() : null,
      direct: Boolean(a[X + 'Direct']),
      seats: intOr(a[X + 'RemainingSeats']) || null,
      airlines: String(a[X + 'Airlines'] || '').split(/[ ,]+/).filter(Boolean),
      updatedAt: a.UpdatedAt || null,
    });
  }
  return rows.sort((x, y) => x.miles - y.miles || x.date.localeCompare(y.date));
}

/** Cheapest row per program (for summaries / card verdicts). */
export function bestByProgram(rows) {
  const m = new Map();
  for (const r of rows) if (!m.has(r.source) || m.get(r.source).miles > r.miles) m.set(r.source, r);
  return [...m.values()].sort((a, b) => a.miles - b.miles);
}

async function mockFetch(q) {
  const j = await loadFixture('seats_aero_search.json');
  const anchor = j.data?.[0]?.Date?.slice(0, 10) || q.date;
  const days = Math.round((Date.parse(q.date) - Date.parse(anchor)) / DAY);
  const out = shiftDates(j, days);
  for (const a of out.data || []) {
    if (a.Route) { a.Route.OriginAirport = q.origins[0]; a.Route.DestinationAirport = q.dests[0]; }
  }
  if (q.dests.includes('ZZZ')) out.data = [];
  return out;
}

async function fetchDirection(q, { env, fetchImpl }) {
  const url = seatsUrl(q);
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < AWARDS_TTL) return hit.data;
  let j;
  if (mockEnabled(env)) {
    j = await mockFetch(q);
  } else {
    let r;
    try {
      r = await fetchImpl(url, { headers: { 'Partner-Authorization': String(env.SEATS_AERO_KEY).trim(), accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
    } catch {
      throw new HttpError(502, 'seats.aero não respondeu. Tente novamente em instantes.');
    }
    if (r.status === 401 || r.status === 403) throw new HttpError(502, 'seats.aero recusou a chave (SEATS_AERO_KEY inválida ou plano sem acesso à Partner API).');
    if (r.status === 429) throw new HttpError(429, 'Limite diário do seats.aero atingido. Tente amanhã.');
    if (!r.ok) throw new HttpError(502, `seats.aero respondeu com erro (HTTP ${r.status}).`);
    try { j = await r.json(); } catch { throw new HttpError(502, 'Resposta inválida do seats.aero.'); }
  }
  if (cache.size > 100) cache.delete(cache.keys().next().value);
  cache.set(url, { at: Date.now(), data: j });
  return j;
}

/**
 * Run an award search. One seats.aero call per direction (max 2).
 * @returns {{provider, cabin, outbound:{rows,best}, inbound:{rows,best}|null, calls, mock?}}
 */
export async function runAwards(body, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  if (!awardsEnabled(env)) throw new HttpError(501, NOT_CONFIGURED, { enabled: false });
  const q = awardQuery(body);
  const outJ = await fetchDirection(q, { env, fetchImpl });
  const outbound = normalizeAwards(outJ, q.cabin);
  let inbound = null;
  if (q.back) {
    const inJ = await fetchDirection({ ...q, origins: q.dests, dests: q.origins, date: q.back }, { env, fetchImpl });
    const rows = normalizeAwards(inJ, q.cabin);
    inbound = { rows, best: bestByProgram(rows) };
  }
  return {
    provider: 'seats.aero',
    cabin: q.cabin,
    query: { origin: q.origins.join(','), destination: q.dests.join(','), date: q.date, back: q.back, flexDays: q.flex },
    outbound: { rows: outbound, best: bestByProgram(outbound) },
    inbound,
    calls: q.back ? 2 : 1,
    note: 'Disponibilidade em cache do seats.aero (pode estar defasada em horas). Milhas por pessoa e por trecho; confirme no programa antes de emitir.',
    ...(mockEnabled(env) && { mock: true }),
  };
}
