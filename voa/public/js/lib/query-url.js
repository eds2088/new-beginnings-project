// Search <-> URL query string (shareable links). Pure module, no DOM.
//
// Format (v=1), short pt-BR keys, metro groups collapsed (GRU,CGH,VCP -> SAO):
//   tipo=round|one|multi  modo=single|alternatives|br|world|all (default single)
//   o, d, ida, volta      first leg / return date (one-way and round trip)
//   o1,d1,ida1,o2,...     legs of a multi-city search
//   ad=2  idades=5,0  bebe=assento  cabine=business  fonte=cache
// Example: ?v=1&tipo=round&o=SAO&d=MIA&ida=2027-03-10&volta=2027-03-17&ad=2
import { collapseMetros, expandMetros } from './metros.js';

const TYPES = ['round', 'one', 'multi'];
const MODES = ['single', 'alternatives', 'br', 'world', 'all'];
const CABINS = ['economy', 'premium_economy', 'business', 'first'];
const EXPLORE = ['br', 'world', 'all'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const short = s => collapseMetros(s).join(',');
const cleanCodes = s => expandMetros(String(s || '').toUpperCase()).filter(c => /^[A-Z]{3}$/.test(c)).slice(0, 10).join(',');
const cleanDate = s => (DATE.test(String(s || '')) && !isNaN(Date.parse(s)) ? s : '');

/** Search body (as built by form.readQuery) -> URLSearchParams. */
export function encodeQuery(q) {
  const p = new URLSearchParams();
  if (!q || !Array.isArray(q.slices) || !q.slices.length) return p;
  p.set('v', '1');
  p.set('tipo', q.type);
  if (q.mode && q.mode !== 'single') p.set('modo', q.mode);
  const explore = EXPLORE.includes(q.mode);
  if (q.type === 'multi') {
    q.slices.forEach((s, i) => {
      p.set('o' + (i + 1), short(s.origin));
      p.set('d' + (i + 1), short(s.destination));
      p.set('ida' + (i + 1), s.departure_date || '');
    });
  } else {
    const s = q.slices[0];
    p.set('o', short(s.origin));
    if (!explore && s.destination) p.set('d', short(s.destination));
    if (s.departure_date) p.set('ida', s.departure_date);
    if (q.type === 'round' && q.back) p.set('volta', q.back);
  }
  p.set('ad', String(q.adults || 1));
  if (q.ages?.length) p.set('idades', q.ages.join(','));
  if (q.infantSeat) p.set('bebe', 'assento');
  if (q.cabin && q.cabin !== 'economy') p.set('cabine', q.cabin);
  if (q.provider && q.provider !== 'google') p.set('fonte', q.provider);
  return p;
}

/**
 * URL query string (or URLSearchParams) -> partial search body, or null when
 * the URL holds no search. Invalid values are dropped, never trusted.
 * Codes come back expanded (SAO -> GRU,CGH,VCP) plus `display` codes per leg.
 */
export function decodeQuery(input) {
  const p = input instanceof URLSearchParams ? input : new URLSearchParams(String(input || '').replace(/^\?/, ''));
  const type = p.get('tipo');
  if (!TYPES.includes(type)) return null;
  const mode = MODES.includes(p.get('modo')) ? p.get('modo') : 'single';
  const slices = [];
  const leg = (o, d, date) => ({
    origin: cleanCodes(o),
    destination: cleanCodes(d),
    departure_date: cleanDate(date),
    display: { origin: collapseMetros(cleanCodes(o)), destination: collapseMetros(cleanCodes(d)) },
  });
  if (type === 'multi') {
    for (let i = 1; i <= 6 && p.has('o' + i); i++) slices.push(leg(p.get('o' + i), p.get('d' + i), p.get('ida' + i)));
  } else if (p.has('o')) slices.push(leg(p.get('o'), p.get('d'), p.get('ida')));
  if (!slices.length || !slices[0].origin) return null;
  let adults = parseInt(p.get('ad'), 10);
  if (!(adults >= 1 && adults <= 9)) adults = 1;
  let ages = String(p.get('idades') || '').split(',').filter(x => x !== '').map(Number)
    .filter(a => Number.isInteger(a) && a >= 0 && a <= 17);
  ages = ages.slice(0, Math.max(0, 9 - adults));
  while (ages.filter(a => a < 2).length > adults) ages.splice(ages.findIndex(a => a < 2), 1);
  return {
    mode: type === 'multi' ? 'single' : mode,
    type,
    slices,
    back: type === 'round' ? cleanDate(p.get('volta')) : '',
    adults,
    ages,
    cabin: CABINS.includes(p.get('cabine')) ? p.get('cabine') : 'economy',
    infantSeat: p.get('bebe') === 'assento',
    provider: p.get('fonte') === 'cache' ? 'cache' : 'google',
  };
}

/** Full shareable URL for a search, based on the page URL (hash and old params dropped). */
export function shareUrl(q, base) {
  const u = new URL(base);
  u.search = encodeQuery(q).toString();
  u.hash = '';
  return u.toString();
}

/** Human summary used by recent searches and share texts (pt-BR). */
export function describeQuery(q, label = c => c) {
  if (!q?.slices?.length) return '';
  const codes = s => collapseMetros(s).map(label).join('/');
  const fmtDate = d => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) : '?');
  const s = q.slices[0];
  const pax = (q.adults || 1) + (q.ages?.length || 0);
  const people = pax + (pax === 1 ? ' pessoa' : ' pessoas');
  if (q.type === 'multi') {
    return q.slices.map(x => `${codes(x.origin)} → ${codes(x.destination)}`).join(', ') + ` · ${fmtDate(s.departure_date)} · ${people}`;
  }
  const dest = EXPLORE.includes(q.mode) ? ({ br: 'Brasil', world: 'exterior', all: 'qualquer lugar' })[q.mode] : codes(s.destination);
  const dates = fmtDate(s.departure_date) + (q.type === 'round' ? '–' + fmtDate(q.back) : '');
  return `${codes(s.origin)} → ${dest} · ${dates} · ${people}`;
}
