// Date math for the calendar popover (pure, UTC-based ISO dates "YYYY-MM-DD").
const DAY = 86400000;
const parse = iso => Date.parse(iso + 'T00:00:00Z');
export const toIso = ms => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso, n) => toIso(parse(iso) + n * DAY);
export const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / DAY);
export const isIso = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parse(s)) && toIso(parse(s)) === s;
/** 0 = Sunday ... 6 = Saturday. */
export const weekday = iso => new Date(parse(iso)).getUTCDay();
export const monthKey = iso => iso.slice(0, 7);

/** First day of the month `delta` months after the month of `iso`. */
export function addMonths(iso, delta) {
  const d = new Date(parse(iso.slice(0, 7) + '-01'));
  d.setUTCMonth(d.getUTCMonth() + delta);
  return toIso(d.getTime());
}

export function daysInMonth(iso) {
  const [y, m] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/**
 * Weeks of a month for a Sunday-first grid. Each cell is an ISO date or null
 * (padding). `iso` is any day of the month.
 */
export function monthGrid(iso) {
  const first = iso.slice(0, 7) + '-01';
  const pad = weekday(first);
  const n = daysInMonth(first);
  const cells = Array.from({ length: pad }, () => null)
    .concat(Array.from({ length: n }, (_, i) => addDays(first, i)));
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Clamp an ISO date into [min, max] (either bound optional). */
export function clamp(iso, min, max) {
  if (min && iso < min) return min;
  if (max && iso > max) return max;
  return iso;
}

/**
 * Range selection step. Given the current {start, end} and a clicked day,
 * returns the next {start, end, done}. First click sets start, second sets end
 * (a click before start restarts the range).
 */
export function rangeClick({ start, end }, day) {
  if (!start || end || day < start) return { start: day, end: '', done: false };
  return { start, end: day, done: true };
}

/** Fridays (ISO) of the month that are >= minDate: weekend starts. */
export function fridaysOf(monthIso, minDate = '') {
  const first = monthIso.slice(0, 7) + '-01';
  const out = [];
  for (let i = 0; i < daysInMonth(first); i++) {
    const d = addDays(first, i);
    if (weekday(d) === 5 && (!minDate || d >= minDate)) out.push(d);
  }
  return out;
}
