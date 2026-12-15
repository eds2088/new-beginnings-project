// Pure helpers for "Resultados e informações" (no DOM): stable offer keys,
// snapshots for favorites / comparison, airline initials + colors (logo
// fallback), CSV export and the comparison table model. Unit-tested in
// test/results-info.test.js.
import { buildItinerary, fmtDuration } from './itinerary.js';

/**
 * Stable identity of an offer across searches (price NOT included, so a saved
 * flight is recognized when its price changes).
 */
export function offerKey(o) {
  if (!o || typeof o !== 'object') return '';
  if (o.kind === 'explore') return ['x', o.destination, o.date, o.back].join('|');
  if (o.kind === 'cache') return ['c', o.source, o.destination, o.date, o.back, o.airline].join('|');
  const segs = (o.segments || []).map(s => `${String(s.flight || '').replace(/\s+/g, '')}@${s.depart || ''}`);
  return ['f', o.returnLeg ? 'R' : 'O', ...segs].join('|');
}

/** Copy of an offer without volatile tokens (safe to keep in localStorage). */
export function snapshot(o) {
  const { departureToken, bookingToken, ...rest } = o || {};
  return JSON.parse(JSON.stringify(rest));
}

/** Two-letter initials for an airline name ("LATAM" -> "LA", "Copa Airlines" -> "CA", "GOL / American" -> "GA"). */
export function initials(name) {
  const parts = String(name || '').split(/\s*\/\s*/).filter(Boolean);
  if (parts.length > 1) return parts.slice(0, 2).map(p => firstLetter(p)).join('');
  const words = String(name || '').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/)
    .filter(w => w && !/^(airlines?|airways|linhas|a[eé]reas|de|del|da|do|the|s\.?a\.?)$/i.test(w));
  if (!words.length) return '✈';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (firstLetter(words[0]) + firstLetter(words[1])).toUpperCase();
}
const firstLetter = s => (String(s).match(/[\p{L}\p{N}]/u)?.[0] || '').toUpperCase();

/** Deterministic hue (0-359) for an airline name, so its fallback badge keeps its color. */
export function hue(name) {
  let h = 0;
  for (const c of String(name || '')) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return h % 360;
}

/** Only http(s) and inline images are accepted as logo URLs. */
export const safeLogo = u => (typeof u === 'string' && /^(https:\/\/|data:image\/(svg\+xml|png|jpeg|webp|gif)[;,])/i.test(u) ? u : null);

/* ------------------------------------------------------------------ */
/* CSV                                                                 */
/* ------------------------------------------------------------------ */

const csvCell = (v, sep) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /["\r\n]/.test(s) || s.includes(sep) || /^[=+\-@\t]/.test(s) ? '"' + (/^[=+\-@\t]/.test(s) ? "'" : '') + s.replace(/"/g, '""') + '"' : s;
};

/** Number with decimal comma for pt-BR spreadsheets (2 decimals when needed). */
const dec = n => (Number.isFinite(n) ? (Math.round(n * 100) / 100).toString().replace('.', ',') : '');

/** Column ids (stable, for translation keys exp.col.<id>) and their pt-BR headers. */
export const CSV_COLUMN_IDS = [
  'origin', 'destination', 'destName', 'depart', 'arrive', 'plusDays', 'duration', 'minutes', 'stops',
  'via', 'airlines', 'flights', 'price', 'currency', 'co2', 'source', 'exploreDates', 'link',
];
export const CSV_COLUMNS = [
  'Origem', 'Destino', 'Nome do destino', 'Saída', 'Chegada', 'Dias a mais na chegada', 'Duração', 'Duração (min)', 'Conexões',
  'Aeroportos de conexão', 'Companhias', 'Voos', 'Preço', 'Moeda', 'CO2 (kg)', 'Fonte', 'Datas (Explore)', 'Link',
];

/**
 * CSV text (with BOM, ";" separator and decimal comma — opens correctly in
 * Excel / Google Sheets in pt-BR). `columns`: translated headers (same order as
 * CSV_COLUMN_IDS); `linkFor(o)`: fallback URL when the offer has no link of its own
 * (the same provider link the card's "Conferir no provedor" uses).
 */
export function toCsv(offers, { sep = ';', bom = true, columns = CSV_COLUMNS, linkFor = null } = {}) {
  const rows = [columns.length === CSV_COLUMNS.length ? columns : CSV_COLUMNS];
  for (const o of offers || []) {
    const it = buildItinerary(o);
    const segs = o.segments || [];
    rows.push([
      it?.start.code || '',
      o.destination || it?.end.code || '',
      o.name || it?.end.name || '',
      it ? `${it.start.date} ${it.start.time}`.trim() : '',
      it ? `${it.end.date} ${it.end.time}`.trim() : '',
      it ? it.end.plusDays : '',
      fmtDuration(o.minutes),
      Number.isFinite(o.minutes) ? o.minutes : '',
      Number.isFinite(o.stops) ? o.stops : '',
      (o.layovers || []).map(l => l.id).filter(Boolean).join(' '),
      o.airline || '',
      segs.map(s => s.flight).filter(Boolean).join(' '),
      dec(o.price),
      o.currency || 'BRL',
      o.emissions?.grams != null ? Math.round(o.emissions.grams / 1000) : '',
      o.source || '',
      o.date ? `${o.date}${o.back ? ' → ' + o.back : ''}` : '',
      o.link || (linkFor ? linkFor(o) : '') || '',
    ]);
  }
  return (bom ? '﻿' : '') + rows.map(r => r.map(c => csvCell(c, sep)).join(sep)).join('\r\n') + '\r\n';
}

/** File name like "voa-GRU-MIA-2027-03-10.csv". */
export function csvName(q, now = new Date()) {
  const s = q?.slices?.[0];
  const part = x => String(x || '').split(',')[0].replace(/[^A-Z0-9]/gi, '');
  const bits = ['voa', part(s?.origin), part(s?.destination) || (q?.mode && q.mode !== 'single' ? q.mode : ''), s?.departure_date || now.toISOString().slice(0, 10)];
  return bits.filter(Boolean).join('-') + '.csv';
}

/* ------------------------------------------------------------------ */
/* Comparison table                                                    */
/* ------------------------------------------------------------------ */

const legroomCm = segs => {
  const v = (segs || []).map(s => {
    const m = String(s.legroom || '').match(/(\d+(?:[.,]\d+)?)\s*(cm|in)/i);
    if (!m) return null;
    const n = parseFloat(m[1].replace(',', '.'));
    return m[2].toLowerCase() === 'in' ? Math.round(n * 2.54) : Math.round(n);
  }).filter(n => n !== null);
  return v.length ? Math.min(...v) : null;
};

const hasFeature = (o, re) => {
  const segs = o.segments || [];
  if (!segs.length) return null;
  return segs.every(s => (s.features || []).some(f => re.test(f)));
};

const maxLayover = o => {
  const v = (o.layovers || []).map(l => l.duration).filter(Number.isFinite);
  return v.length ? Math.max(...v) : (o.stops === 0 ? 0 : null);
};

/**
 * Rows of the comparison table. Each row: {id, label, values[], best[] (indexes
 * of the best column(s) when the row is comparable), better: 'min'|'max'|null}.
 * Values are raw (numbers / strings / booleans / null); the UI formats them.
 */
export function compareRows(offers, tzOf = () => null) {
  const its = offers.map(o => buildItinerary(o, tzOf));
  const rows = [
    { id: 'price', label: 'Preço', better: 'min', values: offers.map(o => (Number.isFinite(o.price) ? o.price : null)) },
    { id: 'airline', label: 'Companhia', values: offers.map(o => o.airline || null) },
    { id: 'depart', label: 'Saída', values: its.map(it => (it ? { code: it.start.code, date: it.start.date, time: it.start.time } : null)) },
    { id: 'arrive', label: 'Chegada', values: its.map(it => (it ? { code: it.end.code, date: it.end.date, time: it.end.time, plusDays: it.end.plusDays } : null)) },
    { id: 'minutes', label: 'Duração total', better: 'min', values: offers.map(o => (Number.isFinite(o.minutes) ? o.minutes : null)) },
    { id: 'stops', label: 'Conexões', better: 'min', values: offers.map(o => (Number.isFinite(o.stops) ? o.stops : null)) },
    { id: 'via', label: 'Onde conecta', values: offers.map(o => (o.layovers || []).map(l => l.id).filter(Boolean).join(', ') || (o.stops === 0 ? '—' : null)) },
    { id: 'layover', label: 'Maior conexão', better: 'min', values: offers.map(maxLayover) },
    { id: 'co2', label: 'CO₂ (kg)', better: 'min', values: offers.map(o => (o.emissions?.grams != null ? Math.round(o.emissions.grams / 1000) : null)) },
    { id: 'legroom', label: 'Espaço p/ pernas', better: 'max', values: offers.map(o => legroomCm(o.segments)) },
    { id: 'wifi', label: 'Wi-Fi', values: offers.map(o => hasFeature(o, /wi-?fi/i)) },
    { id: 'power', label: 'Tomada / USB', values: offers.map(o => hasFeature(o, /tomada|usb|power|outlet|enchufe/i)) },
    { id: 'aircraft', label: 'Aeronaves', values: offers.map(o => [...new Set((o.segments || []).map(s => s.aircraft).filter(Boolean))].join(', ') || null) },
    { id: 'flights', label: 'Voos', values: offers.map(o => (o.segments || []).map(s => s.flight).filter(Boolean).join(', ') || null) },
    { id: 'source', label: 'Fonte', values: offers.map(o => o.source || null) },
  ];
  // prices in different currencies are not comparable
  const curs = new Set(offers.map(o => o.currency || 'BRL'));
  for (const r of rows) {
    r.best = [];
    if (!r.better || offers.length < 2 || (r.id === 'price' && curs.size > 1)) continue;
    const nums = r.values.map((v, i) => [v, i]).filter(([v]) => Number.isFinite(v));
    if (nums.length < 2) continue;
    const target = r.better === 'min' ? Math.min(...nums.map(x => x[0])) : Math.max(...nums.map(x => x[0]));
    if (nums.every(([v]) => v === target)) continue; // all equal: nothing to highlight
    r.best = nums.filter(([v]) => v === target).map(([, i]) => i);
  }
  return rows.filter(r => r.values.some(v => v !== null && v !== '' && v !== undefined));
}

export const COMPARE_MAX = 4;

/** Toggle a key in a list capped at `max`. Returns {list, added, full}. */
export function toggleCapped(list, item, keyOf, max = COMPARE_MAX) {
  const k = keyOf(item);
  const i = list.findIndex(x => keyOf(x) === k);
  if (i >= 0) return { list: list.filter((_, j) => j !== i), added: false, full: false };
  if (list.length >= max) return { list, added: false, full: true };
  return { list: [...list, item], added: true, full: false };
}
