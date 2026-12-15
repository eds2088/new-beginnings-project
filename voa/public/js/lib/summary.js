// summary.js — pure logic of the results summary bar ("Melhores / Mais baratos / Mais rápidos")
// and the "best" score used by filters.js. Shared by the browser and node tests.

/** Lower is better: price relative to the cheapest + hours/10 + 0.4 per stop (unchanged from v3). */
export function scorer(list) {
  const prices = list.map(x => x.price).filter(Number.isFinite);
  const minPrice = Math.max(1, prices.length ? Math.min(...prices) : 1);
  return o => o.price / minPrice + (o.minutes ?? 10000) / 600 + (o.stops ?? 5) * 0.4;
}

const minBy = (list, f) => {
  let best = null, bv = Infinity;
  for (const o of list) { const v = f(o); if (Number.isFinite(v) && v < bv) { bv = v; best = o; } }
  return best;
};

/**
 * {best, cheapest, fastest}: the top offer of each tab (null when no offer qualifies).
 * Only offers with a finite price count; "fastest" needs a duration.
 */
export function summarize(offers) {
  const list = (offers || []).filter(o => Number.isFinite(o?.price));
  const score = scorer(list);
  return {
    best: minBy(list, score),
    cheapest: minBy(list, o => o.price),
    fastest: minBy(list, o => (Number.isFinite(o.minutes) ? o.minutes : NaN)),
  };
}

/** Tab <-> #sort value. */
export const TAB_SORT = { best: 'best', cheapest: 'price', fastest: 'duration' };
export const sortToTab = v => Object.keys(TAB_SORT).find(k => TAB_SORT[k] === v) || null;

/** "12h 05" style duration (minutes -> text). */
export function shortDuration(min) {
  if (!Number.isFinite(min) || min < 0) return '';
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? `${h}h${m ? ' ' + String(m).padStart(2, '0') : ''}` : `${m} min`;
}
