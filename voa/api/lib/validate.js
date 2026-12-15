// Small validation / coercion helpers shared by the backend.

/** 1–10 IATA codes separated by commas, e.g. "GRU" or "GRU,CGH". */
export const validCode = s => typeof s === 'string' && /^[A-Z]{3}(,[A-Z]{3}){0,9}$/.test(s);

/** ISO date (YYYY-MM-DD), real calendar day, not in the past (UTC). */
export const validDate = s =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !isNaN(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s &&
  s >= new Date().toISOString().slice(0, 10);

/** ISO 4217 currency code (e.g. BRL, USD, EUR). */
export const validCurrency = s => typeof s === 'string' && /^[A-Z]{3}$/.test(s);

export const num = x => (typeof x === 'number' && Number.isFinite(x) ? x : null);
export const text = x => (typeof x === 'string' ? x : '');

/** Only allow links that point to Google Travel. */
export const safeGoogle = s =>
  typeof s === 'string' && s.startsWith('https://www.google.com/travel/') ? s : null;

export const EXPLORE_MODES = ['br', 'world', 'all'];
export const isExplore = mode => EXPLORE_MODES.includes(mode);
