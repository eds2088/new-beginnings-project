// Pure money helpers shared by the browser (money.js, price-tools.js) and tests.
// No DOM. Everything here is deterministic and unit-tested (test/money.test.js).

/** Currencies offered in the selector (SerpApi `currency` accepts any ISO 4217 code). */
export const CURRENCIES = [
  { code: 'BRL', name: 'Real brasileiro' },
  { code: 'USD', name: 'Dólar americano' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'Libra esterlina' },
  { code: 'ARS', name: 'Peso argentino' },
  { code: 'CLP', name: 'Peso chileno' },
  { code: 'UYU', name: 'Peso uruguaio' },
  { code: 'PYG', name: 'Guarani paraguaio' },
  { code: 'COP', name: 'Peso colombiano' },
  { code: 'PEN', name: 'Sol peruano' },
  { code: 'MXN', name: 'Peso mexicano' },
  { code: 'CAD', name: 'Dólar canadense' },
  { code: 'JPY', name: 'Iene japonês' },
  { code: 'CHF', name: 'Franco suíço' },
  { code: 'AUD', name: 'Dólar australiano' },
];
export const CURRENCY_CODES = CURRENCIES.map(c => c.code);
export const isSupportedCurrency = c => CURRENCY_CODES.includes(c);

/** Default secondary currency for a main currency: BRL users see USD, everyone else sees BRL. */
export const defaultAltCurrency = main => (main === 'BRL' ? 'USD' : 'BRL');

/** Brazilian IOF on international card purchases (3,5% desde 2025; confira a alíquota vigente). Editable in the UI. */
export const IOF_DEFAULT = 3.5;

/**
 * Who pays a seat, following Google's categories (same rules as api/lib/params.js paxParams):
 * ages >= 12 pay as adults, 2–11 as children, < 2 are infants (on lap or with seat).
 */
export function payers(q) {
  const ages = Array.isArray(q?.ages) ? q.ages.filter(a => Number.isInteger(a)) : [];
  const adults = Math.max(1, Number(q?.adults) || 1) + ages.filter(a => a >= 12).length;
  const children = ages.filter(a => a >= 2 && a < 12).length;
  const infants = ages.filter(a => a < 2).length;
  const lap = q?.infantSeat ? 0 : infants;
  const seat = q?.infantSeat ? infants : 0;
  return { adults, children, lap, seat, seats: adults + children + seat, people: adults + children + infants };
}

/**
 * Total for the group and average per seat.
 * Google Flights / Explore prices are already the total for all passengers;
 * Travelpayouts cache prices are per person (the group total is then an estimate).
 */
export function priceSplit(offer, q) {
  const p = payers(q);
  const price = offer?.price;
  if (typeof price !== 'number' || !Number.isFinite(price)) return null;
  if (offer.kind === 'cache') {
    return { total: price * p.seats, perPerson: price, seats: p.seats, lap: p.lap, estimate: true };
  }
  return { total: price, perPerson: price / p.seats, seats: p.seats, lap: p.lap, estimate: false };
}

/**
 * Convert with a rates table {base, rates: {CODE: units per 1 base}}.
 * Works for any pair present in the table (cross rate). Returns null when unknown.
 */
export function convert(amount, from, to, table) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return null;
  if (from === to) return n;
  const r = table?.rates;
  if (!r) return null;
  const rf = from === table.base ? 1 : r[from];
  const rt = to === table.base ? 1 : r[to];
  if (!(rf > 0) || !(rt > 0)) return null;
  return n / rf * rt;
}

/**
 * Credit card simulator.
 *   price          purchase amount (already in the card's currency, e.g. BRL)
 *   international  true when charged by a foreign merchant / in foreign currency (IOF applies)
 *   iofPct         IOF % (default 3.5)
 *   installments   1..12
 *   interestPct    monthly interest % (0 = "sem juros"); Price table (PMT) when > 0
 */
export function cardSim({ price, international = false, iofPct = IOF_DEFAULT, installments = 1, interestPct = 0 } = {}) {
  const p = Math.max(0, Number(price) || 0);
  const n = Math.min(12, Math.max(1, Math.floor(Number(installments) || 1)));
  const iofRate = international ? Math.max(0, Number(iofPct) || 0) / 100 : 0;
  const iof = p * iofRate;
  const base = p + iof;
  const i = Math.max(0, Number(interestPct) || 0) / 100;
  const installment = n === 1 || i === 0 ? base / n : base * i / (1 - (1 + i) ** -n);
  const totalPaid = installment * n;
  return {
    price: p, iof, base, installments: n, installment, totalPaid,
    interest: totalPaid - base,
    extraPct: p ? (totalPaid / p - 1) * 100 : 0,
  };
}

/** Round trip vs two one-way tickets. Returns which is cheaper and by how much. */
export function tripVerdict(roundPrice, outPrice, inPrice) {
  const sum = Number.isFinite(outPrice) && Number.isFinite(inPrice) ? outPrice + inPrice : null;
  if (!Number.isFinite(roundPrice) || sum === null) return { sum, diff: null, pct: null, cheaper: 'unknown' };
  const diff = sum - roundPrice; // > 0: round trip is cheaper
  const pct = roundPrice ? Math.abs(diff) / Math.max(roundPrice, sum) * 100 : 0;
  const cheaper = Math.abs(diff) < 0.005 * roundPrice ? 'tie' : diff > 0 ? 'round' : 'oneways';
  return { sum, diff, pct, cheaper };
}
