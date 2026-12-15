// Checked-bag fee ESTIMATES by airline (pure, no DOM; unit-tested in test/money.test.js).
//
// Values are APPROXIMATE typical prices of the FIRST checked bag (23 kg), per
// passenger and per direction, for the basic/light fare bought online in advance.
// They change often and vary by route and fare; the UI always labels the result
// "estimativa" and lets the user edit every value (saved in the browser).
// `dom` = flights inside Brazil, `intl` = international. included: true means the
// carrier usually includes one bag in economy (estimate 0).
export const BAG_TABLE_VERSION = '2026-12';

export const BAG_FEES = [
  { id: 'LA', name: 'LATAM', codes: ['LA', 'JJ', 'LP', 'XL', '4M'], match: ['latam'], dom: { amount: 160, currency: 'BRL' }, intl: { amount: 60, currency: 'USD' } },
  { id: 'G3', name: 'GOL', codes: ['G3'], match: ['gol'], dom: { amount: 150, currency: 'BRL' }, intl: { amount: 60, currency: 'USD' } },
  { id: 'AD', name: 'Azul', codes: ['AD'], match: ['azul'], dom: { amount: 150, currency: 'BRL' }, intl: { amount: 60, currency: 'USD' } },
  { id: 'CM', name: 'Copa Airlines', codes: ['CM'], match: ['copa'], intl: { amount: 50, currency: 'USD' } },
  { id: 'AV', name: 'Avianca', codes: ['AV', 'TA', 'LR'], match: ['avianca'], intl: { amount: 55, currency: 'USD' } },
  { id: 'AR', name: 'Aerolíneas Argentinas', codes: ['AR'], match: ['aerolineas', 'aerolíneas'], intl: { amount: 50, currency: 'USD' } },
  { id: 'JA', name: 'JetSMART', codes: ['JA', 'WJ'], match: ['jetsmart'], intl: { amount: 40, currency: 'USD' } },
  { id: 'H2', name: 'Sky Airline', codes: ['H2'], match: ['sky airline'], intl: { amount: 40, currency: 'USD' } },
  { id: 'FO', name: 'Flybondi', codes: ['FO'], match: ['flybondi'], intl: { amount: 35, currency: 'USD' } },
  { id: 'AA', name: 'American', codes: ['AA'], match: ['american'], intl: { amount: 35, currency: 'USD' } },
  { id: 'UA', name: 'United', codes: ['UA'], match: ['united'], intl: { amount: 35, currency: 'USD' } },
  { id: 'DL', name: 'Delta', codes: ['DL'], match: ['delta'], intl: { amount: 35, currency: 'USD' } },
  { id: 'B6', name: 'JetBlue', codes: ['B6'], match: ['jetblue'], intl: { amount: 40, currency: 'USD' } },
  { id: 'NK', name: 'Spirit', codes: ['NK'], match: ['spirit'], intl: { amount: 50, currency: 'USD' } },
  { id: 'AM', name: 'Aeroméxico', codes: ['AM'], match: ['aeromexico', 'aeroméxico'], intl: { amount: 40, currency: 'USD' } },
  { id: 'AC', name: 'Air Canada', codes: ['AC'], match: ['air canada'], intl: { amount: 40, currency: 'CAD' } },
  { id: 'TP', name: 'TAP', codes: ['TP'], match: ['tap'], intl: { amount: 60, currency: 'EUR' } },
  { id: 'IB', name: 'Iberia', codes: ['IB'], match: ['iberia'], intl: { amount: 65, currency: 'EUR' } },
  { id: 'AF', name: 'Air France', codes: ['AF'], match: ['air france'], intl: { amount: 70, currency: 'EUR' } },
  { id: 'KL', name: 'KLM', codes: ['KL'], match: ['klm'], intl: { amount: 70, currency: 'EUR' } },
  { id: 'LH', name: 'Lufthansa', codes: ['LH'], match: ['lufthansa'], intl: { amount: 70, currency: 'EUR' } },
  { id: 'AZ', name: 'ITA Airways', codes: ['AZ'], match: ['ita airways'], intl: { amount: 60, currency: 'EUR' } },
  { id: 'BA', name: 'British Airways', codes: ['BA'], match: ['british'], intl: { amount: 65, currency: 'GBP' } },
  { id: 'EK', name: 'Emirates', codes: ['EK'], match: ['emirates'], included: true },
  { id: 'QR', name: 'Qatar Airways', codes: ['QR'], match: ['qatar'], included: true },
  { id: 'TK', name: 'Turkish Airlines', codes: ['TK'], match: ['turkish'], included: true },
  { id: 'ET', name: 'Ethiopian', codes: ['ET'], match: ['ethiopian'], included: true },
];

/** Used when the airline is not in the table (clearly flagged as generic). */
export const GENERIC_FEE = { id: '*', name: 'Outras companhias', codes: [], match: [], dom: { amount: 150, currency: 'BRL' }, intl: { amount: 60, currency: 'USD' } };

/** Provider text saying a checked bag is part of the fare. */
export const INCLUDED_RE = /(\d+|uma|one)\s+(bagagem|mala)s?\s+despachada|bagagem despachada (inclu|gr[aá]tis)|checked bag(s)? included|free checked bag|1st checked bag free/i;
/** Provider text saying the fare has NO checked bag (overrides "included" airlines). */
export const NONE_RE = /sem bagagem despachada|no checked bag|bagagem despachada (paga|por uma taxa)/i;

/** Apply user overrides {id: {dom?: number, intl?: number}} to the table. */
export function withOverrides(table = BAG_FEES, overrides = {}) {
  return table.map(r => {
    const o = overrides?.[r.id];
    if (!o) return r;
    const out = { ...r };
    for (const k of ['dom', 'intl']) {
      if (Number.isFinite(o[k]) && o[k] >= 0) out[k] = { amount: o[k], currency: (r[k] || r.intl || GENERIC_FEE[k]).currency };
    }
    if (out.included && (Number.isFinite(o.intl) || Number.isFinite(o.dom))) out.included = false;
    return out;
  });
}

/** Find the table row for an offer: flight number prefix first ("LA 8064"), then airline name. */
export function feeRow(offer, table = BAG_FEES) {
  const seg = offer?.segments?.[0];
  const code = String(seg?.flight || '').trim().slice(0, 2).toUpperCase();
  if (code) {
    const byCode = table.find(r => r.codes.includes(code));
    if (byCode) return byCode;
  }
  const name = String(seg?.airline || offer?.airline || '').toLowerCase();
  if (name) {
    const byName = table.find(r => r.match.some(m => new RegExp(`(^|[^a-zà-ú])${m}([^a-zà-ú]|$)`, 'i').test(name)));
    if (byName) return byName;
  }
  return null;
}

/** Number of directions the price covers: one-way 1, round trip 2, multi-city = legs. */
export function directions(q) {
  if (q?.type === 'round') return 2;
  if (q?.type === 'multi') return Math.max(2, q.slices?.length || 2);
  return 1;
}

/**
 * Estimate the bag fees for an offer.
 * @param {object} o offer
 * @param {{bags:number, seats:number, dirs:number, domestic:boolean, table?:object[]}} opts
 * @returns {{amount:number, currency:string, perBag:number, count:number, included:boolean, generic:boolean, airline:string}|null}
 */
export function bagEstimate(o, { bags = 0, seats = 1, dirs = 1, domestic = false, table = BAG_FEES } = {}) {
  if (!o || !(bags > 0)) return null;
  const features = [...(o.features || []), ...(o.segments || []).flatMap(s => s.features || [])].join(' · ');
  const row = feeRow(o, table);
  const generic = !row;
  const r = row || GENERIC_FEE;
  const fee = (domestic ? r.dom : null) || r.intl || r.dom || GENERIC_FEE.intl;
  const firstIncluded = !NONE_RE.test(features) && (INCLUDED_RE.test(features) || !!r.included);
  // When the first bag is included, only the extra bags are charged.
  const paidBags = Math.max(0, bags - (firstIncluded ? 1 : 0));
  const count = paidBags * seats * dirs;
  const perBag = fee.amount;
  return {
    amount: count * perBag,
    currency: fee.currency,
    perBag,
    count,
    included: firstIncluded,
    generic,
    airline: r.name,
  };
}
