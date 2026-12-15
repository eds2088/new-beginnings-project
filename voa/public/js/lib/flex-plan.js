// Plans for features that spend several SerpApi searches (pure, no DOM).
// Shared by the browser (to show "+N consultas" BEFORE spending) and the
// backend (api/lib/flex.js, api/lib/cheapest.js), which re-computes the plan
// and refuses to run when the confirmed cost differs or exceeds the cap.
import { addDays, addMonths, fridaysOf, isIso } from './calendar.js';

export const FLEX_HARD_MAX = 9;      // flexible dates: max searches per click
export const CHEAPEST_HARD_MAX = 4;  // weekend / month tools: max searches per click
export const MAX_AHEAD_DAYS = 330;   // Google Flights sells ~11 months ahead

const SHAPES = ['row', 'diagonal', 'matrix'];

/** Which shapes make sense for a trip type. */
export const shapesFor = type => (type === 'round' ? ['diagonal', 'matrix'] : ['row']);

function checkBase(q) {
  if (!q || !Array.isArray(q.slices) || !q.slices[0]) return 'Preencha a busca primeiro.';
  if (!['single', 'alternatives'].includes(q.mode)) return 'Disponível apenas para destino específico ou alternativos.';
  if (!['one', 'round'].includes(q.type)) return 'Disponível apenas para só ida ou ida e volta.';
  if (q.provider === 'cache') return 'Disponível apenas com a fonte Google Flights.';
  const s = q.slices[0];
  if (!s.origin || !s.destination) return 'Informe origem e destino.';
  return '';
}

/**
 * Flexible dates plan: ±days around the chosen dates.
 *   one-way   shape "row":      depart ±days                -> 2·days+1 searches
 *   round     shape "diagonal": depart & return shifted together (same length)
 *   round     shape "matrix":   every depart×return combo (only ±1: 9 searches)
 * Past dates and returns before departure are skipped (and not charged).
 * @returns {{pairs: {depart:string, back:string|null, offset:[number,number]}[], calls:number, error:string}}
 */
export function flexPlan(q, opts = {}, today = new Date().toISOString().slice(0, 10), max = FLEX_HARD_MAX) {
  const fail = error => ({ pairs: [], calls: 0, error });
  const base = checkBase(q);
  if (base) return fail(base);
  const days = Number(opts.days);
  if (!Number.isInteger(days) || days < 1 || days > 3) return fail('Escolha de ±1 a ±3 dias.');
  const shape = opts.shape || shapesFor(q.type)[0];
  if (!SHAPES.includes(shape) || !shapesFor(q.type).includes(shape)) return fail('Formato de datas flexíveis inválido.');
  const d0 = q.slices[0].departure_date, b0 = q.back;
  if (!isIso(d0) || (q.type === 'round' && !isIso(b0))) return fail('Escolha as datas primeiro.');
  const last = addDays(today, MAX_AHEAD_DAYS);
  const pairs = [];
  const add = (i, j) => {
    const depart = addDays(d0, i), back = q.type === 'round' ? addDays(b0, j) : null;
    if (depart < today || depart > last || (back && (back < depart || back > last))) return;
    pairs.push({ depart, back, offset: [i, j] });
  };
  if (shape === 'matrix') {
    if (days !== 1) return fail('A matriz completa só está disponível com ±1 dia (9 consultas).');
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) add(i, j);
  } else {
    for (let i = -days; i <= days; i++) add(i, shape === 'diagonal' ? i : 0);
  }
  if (!pairs.length) return fail('Nenhuma data válida no intervalo.');
  if (pairs.length > max) return fail(`Limite de ${max} consultas por clique.`);
  return { pairs, calls: pairs.length, error: '' };
}

/** Months (YYYY-MM) a user can choose for the weekend / month tools. */
export function selectableMonths(today = new Date().toISOString().slice(0, 10), count = 11) {
  return Array.from({ length: count }, (_, i) => addMonths(today, i).slice(0, 7));
}

/**
 * Plan for "Fim de semana mais barato" / "Mês mais barato".
 *   kind "weekend"        1 search  (Google Travel Explore, month + weekend duration) — estimate
 *   kind "months"         N searches (Explore, one per month, N = 2..4) — estimate
 *   kind "weekend-sample" up to 4 Google Flights searches (Fri→Sun of the month) — real quotes, sample only
 * @returns {{items: object[], calls:number, error:string}}
 */
export function cheapestPlan(q, opts = {}, today = new Date().toISOString().slice(0, 10), max = CHEAPEST_HARD_MAX) {
  const fail = error => ({ items: [], calls: 0, error });
  const base = checkBase({ ...q, type: 'round' });
  if (base) return fail(base);
  const months = selectableMonths(today, 12);
  const kind = opts.kind;
  if (kind === 'weekend' || kind === 'weekend-sample') {
    const month = opts.month;
    if (!months.includes(month)) return fail('Escolha um mês dentro dos próximos 11 meses.');
    if (kind === 'weekend') return { items: [{ month }], calls: 1, error: '' };
    const fridays = fridaysOf(month + '-01', addDays(today, 1)).slice(0, Math.min(4, max));
    if (!fridays.length) return fail('Não há mais fins de semana disponíveis neste mês.');
    return { items: fridays.map(f => ({ depart: f, back: addDays(f, 2) })), calls: fridays.length, error: '' };
  }
  if (kind === 'months') {
    const n = Number(opts.months);
    if (!Number.isInteger(n) || n < 2 || n > Math.min(4, max)) return fail('Escolha de 2 a 4 meses.');
    const start = months.includes(opts.month) ? opts.month : months[0];
    const from = months.indexOf(start);
    const list = months.slice(from, from + n);
    if (list.length < n) return fail('Período fora dos próximos 11 meses.');
    return { items: list.map(month => ({ month })), calls: n, error: '' };
  }
  return fail('Tipo de consulta inválido.');
}
