// Client-side filters and sorting of the offers already returned
// (no provider calls). Any input/change inside #filters re-renders results.
//
// Extension points:
//   registerFilter(id, predicate)        predicate(offer) => boolean (keep?)
//   registerSorter(value, label, cmp)    adds an <option> to #sort;
//                                        cmp(a, b, visibleList) => number
//   applyFilters(offers) / sortOffers(list)
// Put extra controls inside #filters-extra so they trigger re-render automatically.
import { $, time, contains } from './util.js';
import { emit } from './state.js';

const extraFilters = new Map();
const sorters = new Map();

export const registerFilter = (id, predicate) => { extraFilters.set(id, predicate); };

export function registerSorter(value, label, cmp) {
  sorters.set(value, cmp);
  const sel = $('sort');
  if (sel && !sel.querySelector(`option[value="${CSS.escape(value)}"]`)) sel.add(new Option(label, value));
}

/** Core filter rules (unchanged from v3). Missing data excludes the offer. */
export function filter(o) {
  const v = id => $(id).value;
  const seg = o.segments || [], first = seg[0], last = seg.at(-1);
  const a = time(first?.depart), z = time(last?.arrive);
  return (!v('max') || o.price <= +v('max')) &&
    (v('stops') === '99' || (o.stops != null && o.stops <= +v('stops'))) &&
    (!v('airline') || contains(o.airline, v('airline'))) &&
    (!v('hours') || (o.minutes != null && o.minutes <= +v('hours') * 60)) &&
    (!v('early') || (a && a >= v('early'))) &&
    (!v('late') || (a && a <= v('late'))) &&
    (!v('arrEarly') || (z && z >= v('arrEarly'))) &&
    (!v('arrLate') || (z && z <= v('arrLate'))) &&
    (!v('via') || o.layovers?.some(l => l.id === v('via').toUpperCase())) &&
    (!v('aircraft') || seg.some(t => contains(t.aircraft, v('aircraft')))) &&
    (!v('layover') || (o.kind === 'flight' && Array.isArray(o.layovers) && o.layovers.length === o.stops && o.layovers.every(l => l.duration <= +v('layover') * 60))) &&
    (!v('night') || (o.kind === 'flight' && seg.every(t => !t.overnight) && !o.layovers?.some(l => l.overnight)));
}

export function applyFilters(offers) {
  return offers.filter(o => {
    if (!filter(o)) return false;
    for (const p of extraFilters.values()) if (!p(o)) return false;
    return true;
  });
}

export function sortOffers(a) {
  const mode = $('sort').value;
  const minPrice = Math.max(1, Math.min(...a.map(x => x.price)));
  const score = o => o.price / minPrice + (o.minutes ?? 10000) / 600 + (o.stops ?? 5) * 0.4;
  const custom = sorters.get(mode);
  return a.sort((x, y) =>
    custom ? custom(x, y, a)
      : mode === 'duration' ? (x.minutes ?? Infinity) - (y.minutes ?? Infinity)
        : mode === 'best' ? score(x) - score(y)
          : x.price - y.price);
}

export function init() {
  const box = $('filters');
  box.addEventListener('input', () => emit('filters:change', {}));
}
