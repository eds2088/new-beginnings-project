// Small shared helpers. No DOM state lives here.

export const $ = id => document.getElementById(id);

/** Escape text for safe insertion in HTML strings. Always use it for provider data. */
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Format a price. Defaults to BRL / pt-BR (money.js may change the defaults). */
export const fmt = { locale: 'pt-BR', currency: 'BRL' };
export function money(n, currency = fmt.currency, locale = fmt.locale) {
  try {
    return Number(n).toLocaleString(locale, { style: 'currency', currency: currency || 'BRL' });
  } catch {
    return Number(n).toLocaleString(locale) + ' ' + currency;
  }
}

/** Today's date (UTC) as YYYY-MM-DD, computed at page load. */
export const today = new Date().toISOString().slice(0, 10);

/** Normalize a free-text list of IATA codes into "GRU,CGH" (unique, uppercase). */
export const codes = s => [...new Set(String(s || '').toUpperCase().trim().split(/[ ,;]+/).filter(Boolean))].join(',');

/** Extract HH:MM from a provider time string like "2027-03-10 23:55". */
export const time = s => String(s || '').match(/\d{2}:\d{2}/)?.[0] || '';

/** Case-insensitive substring test. */
export const contains = (a, b) => String(a || '').toLowerCase().includes(String(b).trim().toLowerCase());

/** Add days to a YYYY-MM-DD date. */
export const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

export function debounce(fn, ms = 200) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

/** Safe localStorage access (private mode / blocked storage never throws). */
export const store = {
  get(key, fallback = null) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  },
  remove(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } },
};
