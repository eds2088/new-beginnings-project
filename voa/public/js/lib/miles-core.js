// Pure miles logic shared by the browser (miles.js), the backend (api/lib/awards.js)
// and the unit tests (test/miles.test.js). No DOM, no network.
//
// IMPORTANT: every number here is a rule of thumb (estimativa). Airlines change
// award prices (most Brazilian programs use dynamic pricing), accrual rules and
// partnerships often. The UI labels all of it "estimativa" and lets the user edit
// the value per thousand miles; real award prices only come from the user (manual
// entry) or from seats.aero when SEATS_AERO_KEY is configured.

/** Approximate FX used ONLY for rule-of-thumb accrual when no live rate is given. */
export const APPROX_FX_BRL = { BRL: 1, USD: 5.6, EUR: 6.1 };

const STAR = ['UA', 'LH', 'LX', 'OS', 'SN', 'LO', 'TK', 'ET', 'MS', 'SA', 'AC', 'CM', 'AV', 'NH', 'SQ', 'TG', 'OZ', 'NZ', 'A3', 'AI', 'BR', 'CA', 'ZH', 'OU', 'TP'];
const ONEWORLD = ['AA', 'BA', 'IB', 'I2', 'QR', 'JL', 'CX', 'QF', 'AY', 'AS', 'RJ', 'UL', 'AT', 'WY', 'FJ'];
const SKYTEAM = ['AF', 'KL', 'DL', 'AM', 'AR', 'KE', 'VN', 'SV', 'CI', 'MU', 'KQ', 'ME', 'RO', 'UX', 'VS', 'GA', 'SK'];

/**
 * Loyalty programs. `value` = suggested market value of 1,000 miles/points in BRL
 * (typical selling price on the secondary market / promotions, late 2026 — edit it).
 * `earn`: rule of thumb for flights of the program's own airlines:
 *   {mode:'revenue', per:'BRL'|'USD'|'EUR', rate} units per currency unit of base fare, or
 *   {mode:'distance', pct:{cabin: fraction of flown miles}}.
 * `partnerPct`: fraction of flown miles on partner airlines by cabin.
 */
export const PROGRAMS = [
  {
    id: 'latam', name: 'LATAM Pass', unit: 'milhas', value: 27,
    aliases: ['latam', 'latampass', 'latam pass', 'multiplus', 'tam'],
    own: ['LA', 'JJ', 'LP', 'XL', '4M', '4C', 'PZ'], partners: ['DL', 'QR'],
    earn: { mode: 'revenue', per: 'BRL', rate: 1 },
    home: 'https://www.latamairlines.com/br/pt/latam-pass',
  },
  {
    id: 'smiles', name: 'Smiles', unit: 'milhas', value: 18,
    aliases: ['smiles', 'gol', 'smiles gol'],
    own: ['G3'], partners: ['AF', 'KL', 'AA', 'AR', 'CM', 'AV', 'EK', 'ET', 'TK', 'AM', 'QR'],
    earn: { mode: 'revenue', per: 'BRL', rate: 1 },
    home: 'https://www.smiles.com.br/',
  },
  {
    id: 'azul', name: 'Azul Fidelidade', unit: 'pontos', value: 16,
    aliases: ['azul', 'azul fidelidade', 'tudoazul', 'tudo azul', 'tudo-azul'],
    legacy: 'TudoAzul',
    own: ['AD'], partners: ['UA', 'TP', 'CM', 'TK', 'ET', 'AA'],
    earn: { mode: 'revenue', per: 'BRL', rate: 1 },
    home: 'https://www.voeazul.com.br/br/pt/azul-fidelidade',
  },
  {
    id: 'tap', name: 'TAP Miles&Go', unit: 'milhas', value: 32,
    aliases: ['tap', 'miles&go', 'miles and go', 'milesandgo', 'tap miles&go', 'victoria'],
    own: ['TP'], partners: STAR.filter(c => c !== 'TP').concat('AD'),
    earn: { mode: 'distance', pct: { economy: 0.5, premium_economy: 1, business: 1.5, first: 2 } },
    home: 'https://www.flytap.com/pt-br/miles-and-go',
  },
  {
    id: 'aa', name: 'AAdvantage', unit: 'milhas', value: 75,
    aliases: ['aa', 'aadvantage', 'american', 'american airlines'],
    own: ['AA'], partners: ONEWORLD.filter(c => c !== 'AA').concat('G3'),
    earn: { mode: 'revenue', per: 'USD', rate: 5 },
    home: 'https://www.aa.com/aadvantage',
  },
  {
    id: 'iberia', name: 'Iberia Plus (Avios)', unit: 'Avios', value: 65,
    aliases: ['iberia', 'iberia plus', 'avios', 'iberia avios'],
    own: ['IB', 'I2', 'YW'], partners: ONEWORLD.filter(c => !['IB', 'I2'].includes(c)),
    earn: { mode: 'revenue', per: 'EUR', rate: 4 },
    home: 'https://www.iberia.com/br/iberiaplus/',
  },
  {
    id: 'flyingblue', name: 'Flying Blue', unit: 'milhas', value: 65,
    aliases: ['flyingblue', 'flying blue', 'air france', 'klm', 'af', 'kl'],
    own: ['AF', 'KL'], partners: SKYTEAM.filter(c => !['AF', 'KL'].includes(c)).concat('G3'),
    earn: { mode: 'revenue', per: 'EUR', rate: 4 },
    home: 'https://www.flyingblue.com/',
  },
];

export const PROGRAM_IDS = PROGRAMS.map(p => p.id);
const fold = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Find a program by id, name or alias (handles legacy names such as TudoAzul / Multiplus). */
export function resolveProgram(text) {
  const k = fold(text);
  if (!k) return null;
  return PROGRAMS.find(p => p.id === k || fold(p.name) === k || p.aliases.includes(k)) || null;
}
export const getProgram = id => PROGRAMS.find(p => p.id === id) || null;

/** Suggested values per 1,000 (BRL), merged with the user's overrides (invalid ones ignored). */
export function programValues(overrides = {}) {
  const out = {};
  for (const p of PROGRAMS) {
    const v = Number(overrides?.[p.id]);
    out[p.id] = Number.isFinite(v) && v > 0 && v < 1000 ? v : p.value;
  }
  return out;
}

// ---------- cash vs miles ----------
/** Cash-equivalent cost of paying with miles. */
export const milesCost = ({ miles, taxes = 0, valuePerThousand }) => (Number(miles) || 0) * (Number(valuePerThousand) || 0) / 1000 + (Number(taxes) || 0);

/**
 * Pay cash or use miles?
 * @returns {null | {choice:'miles'|'cash'|'tie', milesCost:number, savings:number, obtained:number|null}}
 *  savings = how much the chosen option saves vs the other one (>= 0);
 *  obtained = value obtained per 1,000 miles if redeemed: (cash - taxes) / miles * 1000.
 */
export function verdict({ cash, miles, taxes = 0, valuePerThousand }) {
  cash = Number(cash); miles = Number(miles); taxes = Number(taxes) || 0;
  if (!(cash > 0) || !(miles > 0) || !(valuePerThousand > 0) || taxes < 0) return null;
  const cost = milesCost({ miles, taxes, valuePerThousand });
  const diff = cash - cost;
  const tol = Math.max(1, cash * 0.01);
  return {
    choice: Math.abs(diff) < tol ? 'tie' : diff > 0 ? 'miles' : 'cash',
    milesCost: round2(cost),
    savings: round2(Math.abs(diff)),
    obtained: round2((cash - taxes) * 1000 / miles),
  };
}
const round2 = n => Math.round(n * 100) / 100;

// ---------- regions & award chart estimate ----------
const SA = ['AR', 'CL', 'UY', 'PY', 'PE', 'CO', 'EC', 'BO', 'VE', 'GY', 'SR', 'GF'];
const NA = ['US', 'CA', 'MX', 'PA', 'CR', 'SV', 'GT', 'HN', 'NI', 'BZ', 'CU', 'DO', 'PR', 'JM', 'BS', 'AW', 'CW', 'BQ', 'SX', 'TT', 'BB', 'GP', 'MQ', 'KY'];
const EU = ['PT', 'ES', 'FR', 'GB', 'IE', 'IT', 'DE', 'NL', 'BE', 'LU', 'CH', 'AT', 'CZ', 'HU', 'PL', 'DK', 'SE', 'NO', 'FI', 'IS', 'GR', 'TR', 'RO', 'BG', 'RS', 'HR', 'SI', 'MT', 'CY', 'AL', 'LV', 'EE', 'LT', 'UA', 'RU', 'SK', 'MC', 'BA', 'ME', 'MK'];

/** 'BR' | 'SA' (South America) | 'NA' (North/Central America, Caribbean) | 'EU' | 'OT' (rest of the world). */
export function region(cc) {
  cc = String(cc || '').toUpperCase();
  if (!cc) return null;
  return cc === 'BR' ? 'BR' : SA.includes(cc) ? 'SA' : NA.includes(cc) ? 'NA' : EU.includes(cc) ? 'EU' : 'OT';
}
export const REGION_NAMES = { BR: 'Brasil', SA: 'América do Sul', NA: 'América do Norte/Central e Caribe', EU: 'Europa', OT: 'Resto do mundo' };

const ORDER = ['BR', 'SA', 'NA', 'EU', 'OT'];
/** Zone key for a pair of country codes, order-independent: "BR-NA", "SA-SA"… */
export function zone(ccA, ccB) {
  const a = region(ccA), b = region(ccB);
  if (!a || !b) return null;
  return [a, b].sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y)).join('-');
}

/**
 * Typical one-way ECONOMY award price per person, in thousands of miles/points
 * (saver / frequent dynamic price). null = program rarely has awards on that zone.
 * Rough consensus of published charts and common dynamic prices — ESTIMATIVA.
 */
export const AWARD_TABLE = {
  'BR-BR': { latam: 12, smiles: 10, azul: 12, tap: 10, aa: null, iberia: null, flyingblue: 10 },
  'BR-SA': { latam: 22, smiles: 20, azul: 22, tap: 20, aa: 17.5, iberia: 17, flyingblue: 20 },
  'BR-NA': { latam: 45, smiles: 45, azul: 50, tap: 45, aa: 30, iberia: 34, flyingblue: 45 },
  'BR-EU': { latam: 60, smiles: 60, azul: 60, tap: 40, aa: 45, iberia: 34, flyingblue: 40 },
  'BR-OT': { latam: 85, smiles: 80, azul: 80, tap: 70, aa: 55, iberia: 50, flyingblue: 70 },
  'SA-SA': { latam: 15, smiles: 15, azul: 18, tap: 15, aa: 12.5, iberia: 13, flyingblue: 15 },
  'SA-NA': { latam: 40, smiles: 45, azul: 45, tap: 45, aa: 25, iberia: 30, flyingblue: 40 },
  'SA-EU': { latam: 55, smiles: 60, azul: 60, tap: 40, aa: 45, iberia: 34, flyingblue: 40 },
  'SA-OT': { latam: 85, smiles: 80, azul: 80, tap: 70, aa: 55, iberia: 50, flyingblue: 70 },
  'NA-NA': { latam: 15, smiles: 20, azul: 25, tap: 20, aa: 12.5, iberia: 12, flyingblue: 15 },
  'NA-EU': { latam: 45, smiles: 50, azul: 50, tap: 40, aa: 30, iberia: 25, flyingblue: 30 },
  'NA-OT': { latam: 70, smiles: 70, azul: 70, tap: 60, aa: 40, iberia: 45, flyingblue: 55 },
  'EU-EU': { latam: 15, smiles: 20, azul: 20, tap: 12, aa: 12.5, iberia: 9, flyingblue: 12 },
  'EU-OT': { latam: 55, smiles: 50, azul: 50, tap: 45, aa: 35, iberia: 30, flyingblue: 35 },
  'OT-OT': { latam: 40, smiles: 35, azul: 35, tap: 35, aa: 25, iberia: 20, flyingblue: 25 },
};
/** Multiplier over economy by cabin (typical ratios in award charts). */
export const CABIN_MULT = { economy: 1, premium_economy: 1.6, business: 2.6, first: 3.6 };

/** Per-person one-way estimate in miles (not thousands), or null. */
export function awardEstimate(programId, ccA, ccB, cabin = 'economy') {
  const z = zone(ccA, ccB);
  const k = z && AWARD_TABLE[z]?.[programId];
  if (k == null) return null;
  return Math.round(k * 1000 * (CABIN_MULT[cabin] || 1) / 500) * 500;
}

/**
 * Whole-trip estimate: sum of legs × seats.
 * @param legs [{from:cc, to:cc}]
 * @returns {null | number} miles
 */
export function tripAwardEstimate(programId, legs, { cabin = 'economy', seats = 1 } = {}) {
  if (!Array.isArray(legs) || !legs.length) return null;
  let sum = 0;
  for (const l of legs) {
    const v = awardEstimate(programId, l.from, l.to, cabin);
    if (v == null) return null;
    sum += v;
  }
  return sum * Math.max(1, seats);
}

/**
 * Programs whose wallet balance covers the trip estimate.
 * @param wallet {programId: balance}
 * @returns [{id, name, need, have}] sorted by need/have (most comfortable first)
 */
export function reachable(wallet, legs, opts = {}) {
  const out = [];
  for (const p of PROGRAMS) {
    const have = Number(wallet?.[p.id]) || 0;
    if (have <= 0) continue;
    const need = tripAwardEstimate(p.id, legs, opts);
    if (need != null && have >= need) out.push({ id: p.id, name: p.name, need, have });
  }
  return out.sort((a, b) => a.need / a.have - b.need / b.have);
}

/** Cheapest estimated redemption in cash-equivalent terms (miles × value), for "estimativa" lines. */
export function bestEstimate(legs, { cabin = 'economy', seats = 1, values = programValues() } = {}) {
  let best = null;
  for (const p of PROGRAMS) {
    const need = tripAwardEstimate(p.id, legs, { cabin, seats });
    if (need == null) continue;
    const brl = need * values[p.id] / 1000;
    if (!best || brl < best.brl) best = { id: p.id, name: p.name, unit: p.unit, need, brl: round2(brl) };
  }
  return best;
}

// ---------- accrual (miles earned by the paid ticket) ----------
const KM_TO_MI = 0.621371;
export const BASE_FARE_SHARE = { domestic: 0.85, international: 0.7 };
/** Fraction of the flown miles credited on partner airlines (mid-level fare; basic fares often earn less or nothing). */
export const PARTNER_PCT = { economy: 0.5, premium_economy: 1, business: 1.5, first: 2 };
/** Revenue-based multiplier by cabin (higher fares earn more per currency unit). */
export const REVENUE_CABIN = { economy: 1, premium_economy: 1.5, business: 2, first: 3 };

/** IATA airline code of a flight number like "LA 8064" / "G31004". */
export const airlineCode = flight => String(flight || '').toUpperCase().replace(/\s+/g, '').match(/^([A-Z0-9]{2})\d/)?.[1] || null;

/**
 * Estimate units earned by ONE passenger in each program.
 * @param segs [{code:'LA', km:number}]
 * @param o {pricePerPerson:number|null (currency `currency`), currency, cabin, domestic, fx?:{BRL,USD,EUR...: BRL per unit}}
 * @returns [{id, name, unit, units, credited, total, method}] for programs crediting >= 1 segment, best first by BRL value.
 */
export function accrual(segs, { pricePerPerson = null, currency = 'BRL', cabin = 'economy', domestic = false, fx = APPROX_FX_BRL, values = programValues() } = {}) {
  const segsOk = (segs || []).filter(s => s && s.code);
  if (!segsOk.length) return [];
  const totalKm = segsOk.reduce((a, s) => a + (Number(s.km) || 0), 0);
  const brlPerUnit = currency === 'BRL' ? 1 : fx?.[currency];
  const fareBRL = pricePerPerson > 0 && brlPerUnit > 0
    ? pricePerPerson * brlPerUnit * (domestic ? BASE_FARE_SHARE.domestic : BASE_FARE_SHARE.international) : null;
  const out = [];
  for (const p of PROGRAMS) {
    let units = 0, credited = 0;
    const methods = new Set();
    for (const s of segsOk) {
      const mi = (Number(s.km) || 0) * KM_TO_MI;
      if (p.own.includes(s.code)) {
        credited++;
        if (p.earn.mode === 'revenue' && fareBRL != null && totalKm > 0) {
          const share = fareBRL * (Number(s.km) || 0) / totalKm;
          const perBRL = p.earn.rate / (p.earn.per === 'BRL' ? 1 : (fx?.[p.earn.per] || APPROX_FX_BRL[p.earn.per]));
          units += share * perBRL * (REVENUE_CABIN[cabin] || 1);
          methods.add('revenue');
        } else {
          const pct = p.earn.mode === 'distance' ? p.earn.pct[cabin] ?? p.earn.pct.economy : 1;
          units += mi * pct;
          methods.add('distance');
        }
      } else if (p.partners.includes(s.code)) {
        credited++;
        units += mi * (PARTNER_PCT[cabin] ?? PARTNER_PCT.economy);
        methods.add('partner');
      }
    }
    if (credited) {
      const u = Math.round(units / 10) * 10;
      out.push({ id: p.id, name: p.name, unit: p.unit, units: u, credited, total: segsOk.length, method: [...methods].join('+'), brl: round2(u * values[p.id] / 1000) });
    }
  }
  return out.sort((a, b) => b.brl - a.brl);
}

// ---------- deep links ----------
const CAB = c => (c === 'business' || c === 'first' ? 'business' : c === 'premium_economy' ? 'premium' : 'economy');
const ms = d => Date.parse(d + 'T12:00:00Z');
const mdy = d => { const [y, m, dd] = d.split('-'); return `${m}/${dd}/${y}`; };

/**
 * Award search link for a program. When the URL format is known the search
 * is prefilled (route, dates, passengers); otherwise the program's home page.
 * @param q {origin, destination, date, back?, adults?, children?, infants?, cabin?}
 * @returns {{url:string, prefilled:boolean}}
 */
export function deepLink(programId, q = {}) {
  const p = getProgram(programId);
  if (!p) return null;
  const o = String(q.origin || '').toUpperCase().split(',')[0];
  const d = String(q.destination || '').toUpperCase().split(',')[0];
  const ok = /^[A-Z]{3}$/.test(o) && /^[A-Z]{3}$/.test(d) && /^\d{4}-\d{2}-\d{2}$/.test(q.date || '');
  const back = /^\d{4}-\d{2}-\d{2}$/.test(q.back || '') ? q.back : null;
  const adt = Math.max(1, Math.min(9, Number(q.adults) || 1));
  const chd = Math.max(0, Number(q.children) || 0);
  const inf = Math.max(0, Number(q.infants) || 0);
  if (!ok) return { url: p.home, prefilled: false };
  const cab = CAB(q.cabin);
  switch (programId) {
    case 'latam': {
      const u = new URLSearchParams({
        origin: o, outbound: `${q.date}T15:00:00.000Z`, destination: d, inbound: back ? `${back}T15:00:00.000Z` : 'null',
        adt, chd, inf, trip: back ? 'RT' : 'OW', cabin: cab === 'business' ? 'Business' : 'Economy', redemption: 'true', sort: 'RECOMMENDED',
      });
      return { url: 'https://www.latamairlines.com/br/pt/oferta-voos?' + u, prefilled: true };
    }
    case 'smiles': {
      const u = new URLSearchParams({
        adults: adt, cabin: cab === 'business' ? 'BUSINESS' : 'ALL', children: chd, departureDate: ms(q.date), infants: inf,
        isElegible: 'false', isFlexibleDateChecked: 'false', returnDate: back ? ms(back) : '', searchType: 'g3', segments: '1',
        tripType: back ? '1' : '2', originAirport: o, originCity: '', originCountry: '', originAirportIsAny: 'false',
        destinAirport: d, destinCity: '', destinCountry: '', destinAirportIsAny: 'false', 'novo-resultado-voos': 'true',
      });
      return { url: 'https://www.smiles.com.br/mfe/emissao-passagem/?' + u, prefilled: true };
    }
    case 'azul': {
      const parts = [`c[0].ds=${o}`, `c[0].std=${mdy(q.date)}`, `c[0].as=${d}`];
      if (back) parts.push(`c[1].ds=${d}`, `c[1].std=${mdy(back)}`, `c[1].as=${o}`);
      parts.push(`p[0].t=ADT`, `p[0].c=${adt}`, `p[0].cp=false`);
      if (chd) parts.push(`p[1].t=CHD`, `p[1].c=${chd}`, `p[1].cp=false`);
      if (inf) parts.push(`p[${chd ? 2 : 1}].t=INF`, `p[${chd ? 2 : 1}].c=${inf}`, `p[${chd ? 2 : 1}].cp=false`);
      parts.push('f.dl=3', 'f.dr=3', 'cc=PTS');
      return { url: 'https://www.voeazul.com.br/br/pt/home/selecao-voo?' + parts.join('&'), prefilled: true };
    }
    case 'aa': {
      const slices = [{ orig: o, origNearby: false, dest: d, destNearby: false, date: q.date }];
      if (back) slices.push({ orig: d, origNearby: false, dest: o, destNearby: false, date: back });
      const u = new URLSearchParams({
        locale: 'pt_BR', pax: adt + chd, adult: adt, child: chd, type: back ? 'RoundTrip' : 'OneWay', searchType: 'Award',
        cabin: '', carriers: 'ALL', slices: JSON.stringify(slices),
      });
      return { url: 'https://www.aa.com/booking/search?' + u, prefilled: true };
    }
    default:
      return { url: p.home, prefilled: false };
  }
}

// ---------- buying miles / transferring points ----------
/** Card points programs (transfer partners and ratios change: everything editable). */
export const POINT_PROGRAMS = [
  { id: 'livelo', name: 'Livelo', ratio: 1, partners: ['latam', 'smiles', 'azul', 'tap', 'iberia', 'flyingblue'] },
  { id: 'esfera', name: 'Esfera (Santander)', ratio: 1, partners: ['latam', 'smiles', 'azul', 'tap', 'iberia'] },
  { id: 'itau', name: 'Itaú Pontos (ex-iupp)', ratio: 1, partners: ['latam', 'smiles', 'azul', 'tap'] },
  { id: 'c6', name: 'C6 Átomos', ratio: 1, partners: ['latam', 'smiles', 'azul', 'tap'] },
  { id: 'inter', name: 'Inter Loop', ratio: 1, partners: ['latam', 'smiles', 'azul'] },
  { id: 'amex', name: 'Membership Rewards (Amex)', ratio: 1, partners: ['latam', 'smiles', 'azul', 'tap'] },
];

/** Buying miles directly: effective cost per 1,000 after discount and bonus. */
export function buyMiles({ pricePerThousand, bonusPct = 0, discountPct = 0, quantity = 0 } = {}) {
  const p = Number(pricePerThousand), b = Number(bonusPct) || 0, d = Number(discountPct) || 0;
  if (!(p > 0) || b < 0 || d < 0 || d >= 100) return null;
  const paid = p * (1 - d / 100);
  const effective = paid / (1 + b / 100);
  const q = Number(quantity) || 0;
  return { effective: round2(effective), paidPerThousand: round2(paid), received: q > 0 ? Math.round(q * (1 + b / 100)) : null, total: q > 0 ? round2(q * paid / 1000) : null };
}

/**
 * Transferring card points: cost per 1,000 miles received.
 * @param pointCost cost of 1,000 points (BRL; 0 for points earned "for free")
 * @param ratio miles received per point before bonus (1 = 1:1, 0.5 = 2:1)
 */
export function transferPoints({ pointCost, ratio = 1, bonusPct = 0, points = 0 } = {}) {
  const c = Number(pointCost), r = Number(ratio), b = Number(bonusPct) || 0;
  if (!(c >= 0) || !(r > 0) || b < 0) return null;
  const milesPerPoint = r * (1 + b / 100);
  const pts = Number(points) || 0;
  return { effective: round2(c / milesPerPoint), milesPerPoint: round2(milesPerPoint), received: pts > 0 ? Math.round(pts * milesPerPoint) : null };
}

/** Compare an acquisition cost with the value the user assigns to the program. */
export function worthIt(effective, valuePerThousand) {
  if (!(effective >= 0) || !(valuePerThousand > 0)) return null;
  const diff = valuePerThousand - effective;
  return { good: diff > 0, diffPct: Math.round(diff / valuePerThousand * 100) };
}

// ---------- seats.aero ----------
/** seats.aero "Source" -> display name (+ our program id when we have it). */
export const SEATS_SOURCES = {
  smiles: { name: 'Smiles', program: 'smiles' },
  azul: { name: 'Azul Fidelidade', program: 'azul' },
  american: { name: 'AAdvantage', program: 'aa' },
  flyingblue: { name: 'Flying Blue', program: 'flyingblue' },
  iberia: { name: 'Iberia Plus (Avios)', program: 'iberia' },
  tap: { name: 'TAP Miles&Go', program: 'tap' },
  latam: { name: 'LATAM Pass', program: 'latam' },
  aeroplan: { name: 'Aeroplan' },
  united: { name: 'United MileagePlus' },
  delta: { name: 'Delta SkyMiles' },
  alaska: { name: 'Alaska Mileage Plan' },
  lifemiles: { name: 'Avianca LifeMiles' },
  connectmiles: { name: 'Copa ConnectMiles' },
  aeromexico: { name: 'Aeromexico Rewards' },
  virginatlantic: { name: 'Virgin Atlantic Flying Club' },
  emirates: { name: 'Emirates Skywards' },
  etihad: { name: 'Etihad Guest' },
  qatar: { name: 'Qatar Privilege Club' },
  qantas: { name: 'Qantas Frequent Flyer' },
  singapore: { name: 'KrisFlyer' },
  turkish: { name: 'Turkish Miles&Smiles' },
  eurobonus: { name: 'SAS EuroBonus' },
  jetblue: { name: 'JetBlue TrueBlue' },
  velocity: { name: 'Velocity' },
  ethiopian: { name: 'Ethiopian ShebaMiles' },
  saudia: { name: 'Saudia Alfursan' },
  finnair: { name: 'Finnair Plus' },
  lufthansa: { name: 'Miles & More' },
};
export const SEATS_CABINS = { economy: 'Y', premium_economy: 'W', business: 'J', first: 'F' };
