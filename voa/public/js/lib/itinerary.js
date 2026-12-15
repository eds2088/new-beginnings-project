// Itinerary model for the visual flight timeline (pure, no DOM; used by
// public/js/flight-timeline.js, compare.js, export and unit tests).
//
// Provider times are LOCAL times at each airport ("2027-03-10 23:55").
// - Day markers (+1 / +2) compare the local calendar date of each arrival with
//   the local date of the first departure (what the traveller sees on the ticket).
// - Bar widths are proportional to the flight and layover minutes.
// - Time-zone notes use IANA zones from the airport catalog (Intl, DST-aware).

/** "2027-03-10 23:55" -> {date:'2027-03-10', time:'23:55', ms} (ms = wall clock as if UTC) | null */
export function parseLocal(s) {
  const m = String(s || '').match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return null;
  const ms = Date.parse(`${m[1]}T${m[2]}:${m[3]}:00Z`);
  return Number.isNaN(ms) ? null : { date: m[1], time: `${m[2]}:${m[3]}`, ms };
}

/** Whole days from date a to date b (YYYY-MM-DD). */
export const dayDiff = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

/** UTC offset (minutes, e.g. -180 for São Paulo) of an IANA zone at a UTC instant. null if unknown. */
export function tzOffset(tz, utcMs = Date.now()) {
  if (!tz) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    }).formatToParts(new Date(utcMs));
    const g = k => Number(parts.find(p => p.type === k)?.value);
    const asUtc = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour') % 24, g('minute'));
    return Math.round((asUtc - Math.floor(utcMs / 60000) * 60000) / 60000);
  } catch {
    return null;
  }
}

/** Offset of `tz` at a LOCAL wall-clock time (ms as returned by parseLocal). */
export function tzOffsetAtLocal(tz, wallMs) {
  const guess = tzOffset(tz, wallMs);
  if (guess === null) return null;
  return tzOffset(tz, wallMs - guess * 60000);
}

/** Hours that zone b is ahead (+) or behind (-) zone a at the given instant. null if unknown. */
export function tzDiffHours(tzA, tzB, utcMs = Date.now()) {
  const a = tzOffset(tzA, utcMs), b = tzOffset(tzB, utcMs);
  return a === null || b === null ? null : (b - a) / 60;
}

/** "UTC−3", "UTC+5:30" */
export function utcLabel(offsetMin) {
  if (offsetMin === null || offsetMin === undefined) return '';
  const sign = offsetMin < 0 ? '−' : '+';
  const a = Math.abs(offsetMin), h = Math.floor(a / 60), m = a % 60;
  return `UTC${sign}${h}${m ? ':' + String(m).padStart(2, '0') : ''}`;
}

/** 545 -> "9h05", 50 -> "50min" */
export function fmtDuration(min) {
  if (!Number.isFinite(min) || min < 0) return '';
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}min`;
}

/**
 * Minutes of a flight segment: provider duration, otherwise computed from the
 * local times and both airport zones (tzOf(code) -> IANA zone | null).
 */
export function segmentMinutes(seg, tzOf = () => null) {
  if (Number.isFinite(seg?.minutes) && seg.minutes > 0) return seg.minutes;
  const d = parseLocal(seg?.depart), a = parseLocal(seg?.arrive);
  if (!d || !a) return null;
  const od = tzOffsetAtLocal(tzOf(seg.from), d.ms), oa = tzOffsetAtLocal(tzOf(seg.to), a.ms);
  const diff = (a.ms - (oa ?? 0) * 60000 - (d.ms - (od ?? 0) * 60000)) / 60000;
  return diff > 0 && diff < 4000 && od !== null && oa !== null ? Math.round(diff) : null;
}

/**
 * Build the timeline model of an offer.
 * @returns {null | {
 *   start:{code,name,date,time}, end:{code,name,date,time,plusDays},
 *   total:number, parts:Array<
 *     {type:'flight', from, to, fromName, toName, dep:{date,time}, arr:{date,time,plusDays}, minutes, pct, airline, flight, aircraft, logo, overnight, oftenDelayed} |
 *     {type:'layover', code, name, minutes, pct, overnight, changeOfAirport, from, to}>,
 *   tz: null | {from, to, fromTz, toTz, diffHours, fromOffset, toOffset}
 * }}
 */
export function buildItinerary(offer, tzOf = () => null) {
  const segs = Array.isArray(offer?.segments) ? offer.segments.filter(s => s && typeof s === 'object') : [];
  if (!segs.length) return null;
  const first = parseLocal(segs[0].depart);
  const base = first?.date || null;
  const lays = Array.isArray(offer.layovers) ? offer.layovers : [];
  const parts = [];
  segs.forEach((s, i) => {
    const dep = parseLocal(s.depart), arr = parseLocal(s.arrive);
    parts.push({
      type: 'flight',
      from: s.from || '', to: s.to || '', fromName: s.fromName || '', toName: s.toName || '',
      dep: { date: dep?.date || '', time: dep?.time || '', plusDays: dep && base ? dayDiff(base, dep.date) : 0 },
      arr: { date: arr?.date || '', time: arr?.time || '', plusDays: arr && base ? dayDiff(base, arr.date) : 0 },
      minutes: segmentMinutes(s, tzOf),
      airline: s.airline || '', flight: s.flight || '', aircraft: s.aircraft || '', logo: s.logo || null,
      overnight: !!s.overnight, oftenDelayed: !!s.oftenDelayed,
    });
    if (i < segs.length - 1) {
      const next = segs[i + 1];
      const l = lays[i] || {};
      let minutes = Number.isFinite(l.duration) ? l.duration : null;
      if (minutes === null) {
        const a = parseLocal(s.arrive), d = parseLocal(next.depart);
        // same airport (or same zone): wall-clock difference is the real gap
        if (a && d) {
          let oa = tzOffsetAtLocal(tzOf(s.to), a.ms), od = tzOffsetAtLocal(tzOf(next.from), d.ms);
          // airport change inside the same city: an unknown zone is the other one
          oa ??= od; od ??= oa;
          const diff = (d.ms - (od ?? 0) * 60000 - (a.ms - (oa ?? 0) * 60000)) / 60000;
          if (diff >= 0) minutes = Math.round(diff);
        }
      }
      parts.push({
        type: 'layover',
        code: l.id || s.to || '', name: l.name || s.toName || '',
        minutes, overnight: !!l.overnight,
        changeOfAirport: !!l.changeOfAirport || (!!s.to && !!next.from && s.to !== next.from),
        from: s.to || '', to: next.from || '',
      });
    }
  });
  // proportional widths (unknown durations get an average share)
  const known = parts.filter(p => Number.isFinite(p.minutes) && p.minutes > 0);
  const avg = known.length ? known.reduce((a, p) => a + p.minutes, 0) / known.length : 60;
  const weight = p => (Number.isFinite(p.minutes) && p.minutes > 0 ? p.minutes : avg);
  const sum = parts.reduce((a, p) => a + weight(p), 0);
  for (const p of parts) p.pct = Math.round(weight(p) / sum * 1000) / 10;
  const total = Number.isFinite(offer.minutes) && offer.minutes > 0
    ? offer.minutes
    : (known.length === parts.length ? parts.reduce((a, p) => a + p.minutes, 0) : null);

  const lastF = parts.filter(p => p.type === 'flight').at(-1);
  const firstF = parts[0];
  let tz = null;
  const fromTz = tzOf(firstF.from), toTz = tzOf(lastF.to);
  if (fromTz && toTz && first) {
    const fromOffset = tzOffsetAtLocal(fromTz, first.ms);
    const at = first.ms - (fromOffset ?? 0) * 60000;
    const toOffset = tzOffset(toTz, at);
    if (fromOffset !== null && toOffset !== null) {
      tz = { from: firstF.from, to: lastF.to, fromTz, toTz, fromOffset, toOffset, diffHours: (toOffset - fromOffset) / 60 };
    }
  }
  return {
    start: { code: firstF.from, name: firstF.fromName, date: firstF.dep.date, time: firstF.dep.time },
    end: { code: lastF.to, name: lastF.toName, date: lastF.arr.date, time: lastF.arr.time, plusDays: lastF.arr.plusDays },
    total,
    parts,
    tz,
  };
}

/** "+1" style marker text for a day offset (0 -> ''). */
export const dayMark = n => (n > 0 ? `+${n}` : n < 0 ? `${n}` : '');

/** Hours difference as short text: 2 -> "2 h", 5.5 -> "5 h 30". */
export function hoursText(h) {
  const a = Math.abs(h), whole = Math.floor(a), m = Math.round((a - whole) * 60);
  return m ? `${whole} h ${String(m).padStart(2, '0')}` : `${whole} h`;
}
