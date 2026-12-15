// Recent searches list logic (pure). Stored in localStorage by recent.js.
import { encodeQuery } from './query-url.js';

export const RECENT_MAX = 8;

/** Stable key of a search (same URL encoding => same search). */
export const queryKey = q => encodeQuery(q).toString();

/** Only the fields needed to repeat a search (no tokens, codes or extras). */
export function slimQuery(q) {
  return {
    mode: q.mode,
    type: q.type,
    slices: (q.slices || []).map(s => ({ origin: s.origin, destination: s.destination || '', departure_date: s.departure_date })),
    back: q.type === 'round' ? q.back : '',
    adults: q.adults,
    ages: [...(q.ages || [])],
    cabin: q.cabin,
    infantSeat: !!q.infantSeat,
    provider: q.provider,
  };
}

/** Add `q` at the top (deduplicated), keep at most `max`. Entries: {q, at}. */
export function pushRecent(list, q, now = Date.now(), max = RECENT_MAX) {
  const item = { q: slimQuery(q), at: now };
  const key = queryKey(item.q);
  return [item, ...(Array.isArray(list) ? list : []).filter(e => e?.q && queryKey(e.q) !== key)].slice(0, max);
}

/** True when every date of the search is today or later. */
export const datesValid = (q, today = new Date().toISOString().slice(0, 10)) =>
  (q.slices || []).every(s => s.departure_date && s.departure_date >= today) && (q.type !== 'round' || (q.back && q.back >= today));
