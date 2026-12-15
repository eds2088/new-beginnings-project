// Cost plans for the "Preços e moedas" tools that spend SerpApi searches (pure, no DOM).
// Shared by the browser (shows "+N consultas" BEFORE spending) and the backend
// (api/lib/price-calendar.js, api/lib/oneways.js), which recompute the plan,
// require confirmCalls === N and cap N.
import { addDays, diffDays, daysInMonth, isIso } from './calendar.js';
import { selectableMonths, MAX_AHEAD_DAYS } from './flex-plan.js';

export const CALENDAR_HARD_MAX = 8;          // month calendar: max searches per click
export const CALENDAR_SAMPLES = [4, 6, 8];   // choices offered in the UI
export const ONEWAYS_CALLS = 2;              // round trip vs two one-ways: outbound + inbound

function checkBase(q) {
  if (!q || !Array.isArray(q.slices) || !q.slices[0]) return 'Faça uma pesquisa primeiro.';
  if (!['single', 'alternatives'].includes(q.mode)) return 'Disponível apenas para destino específico ou alternativos.';
  if (!['one', 'round'].includes(q.type)) return 'Disponível apenas para só ida ou ida e volta.';
  if (q.provider === 'cache') return 'Disponível apenas com a fonte Google Flights.';
  const s = q.slices[0];
  if (!s.origin || !s.destination) return 'Informe origem e destino.';
  return '';
}

/** `n` dates spread evenly over `days` (keeps first and last). */
export function spread(days, n) {
  if (days.length <= n) return days.slice();
  if (n === 1) return [days[0]];
  const out = [];
  for (let i = 0; i < n; i++) out.push(days[Math.round(i * (days.length - 1) / (n - 1))]);
  return [...new Set(out)];
}

/**
 * Month price calendar: `samples` departure dates spread over `month` (YYYY-MM).
 * Round trips keep the searched trip length (return = departure + same number of days).
 * Past dates / beyond the ~11 month horizon are skipped and not charged.
 * @returns {{items:{depart:string, back:string|null}[], calls:number, tripDays:number|null, error:string}}
 */
export function calendarPlan(q, opts = {}, today = new Date().toISOString().slice(0, 10), max = CALENDAR_HARD_MAX) {
  const fail = error => ({ items: [], calls: 0, tripDays: null, error });
  const base = checkBase(q);
  if (base) return fail(base);
  const month = opts.month;
  if (!selectableMonths(today, 12).includes(month)) return fail('Escolha um mês dentro dos próximos 11 meses.');
  const n = Number(opts.samples);
  if (!Number.isInteger(n) || n < 2 || n > Math.min(CALENDAR_HARD_MAX, max)) return fail(`Escolha de 2 a ${Math.min(CALENDAR_HARD_MAX, max)} datas.`);
  let tripDays = null;
  if (q.type === 'round') {
    const d0 = q.slices[0].departure_date;
    if (!isIso(d0) || !isIso(q.back) || q.back < d0) return fail('Escolha as datas de ida e volta primeiro.');
    tripDays = diffDays(q.back, d0);
  }
  const last = addDays(today, MAX_AHEAD_DAYS);
  const first = month + '-01';
  const days = [];
  for (let i = 0; i < daysInMonth(first); i++) {
    const d = addDays(first, i);
    if (d <= today || d > last) continue;
    if (tripDays !== null && addDays(d, tripDays) > last) continue;
    days.push(d);
  }
  if (!days.length) return fail('Não há datas disponíveis neste mês.');
  const items = spread(days, n).map(depart => ({ depart, back: tripDays === null ? null : addDays(depart, tripDays) }));
  return { items, calls: items.length, tripDays, error: '' };
}

/** Round trip vs two one-ways: always 2 searches (outbound one-way + inbound one-way). */
export function onewaysPlan(q) {
  const base = checkBase(q);
  if (base) return { calls: 0, error: base };
  if (q.type !== 'round') return { calls: 0, error: 'Disponível apenas para ida e volta.' };
  if (!isIso(q.slices[0].departure_date) || !isIso(q.back)) return { calls: 0, error: 'Escolha as datas de ida e volta primeiro.' };
  return { calls: ONEWAYS_CALLS, error: '' };
}

/** Heat tier 0..4 (0 = cheapest) for a price within [min, max]. */
export function heatTier(price, min, max) {
  if (!Number.isFinite(price)) return null;
  if (!(max > min)) return 0;
  return Math.min(4, Math.floor((price - min) / (max - min) * 5));
}
