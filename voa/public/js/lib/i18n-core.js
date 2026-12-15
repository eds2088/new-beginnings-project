// i18n-core.js — pure helpers of i18n.js (shared with node tests).

export const DEFAULT_LOCALE = 'pt-BR';
export const LOCALES = [
  { code: 'pt-BR', short: 'PT', label: 'Português (Brasil)', intl: 'pt-BR', file: null },
  { code: 'en', short: 'EN', label: 'English', intl: 'en-US', file: 'en' },
  { code: 'es', short: 'ES', label: 'Español', intl: 'es-ES', file: 'es' },
];

/** Normalize "pt", "pt-br", "EN-us", "es_AR" -> a supported code, or null. */
export function normalizeLocale(v) {
  const s = String(v || '').trim().toLowerCase().replace('_', '-');
  if (!s) return null;
  if (s === 'pt' || s.startsWith('pt-')) return 'pt-BR';
  if (s === 'en' || s.startsWith('en-')) return 'en';
  if (s === 'es' || s.startsWith('es-')) return 'es';
  return null;
}

/** ?lang= in the URL wins, then the saved choice, then pt-BR (never the browser language: pt-BR is the default). */
export function pickLocale(search = '', stored = null) {
  let fromUrl = null;
  try { fromUrl = new URLSearchParams(search).get('lang'); } catch { /* ignore */ }
  return normalizeLocale(fromUrl) || normalizeLocale(stored) || DEFAULT_LOCALE;
}

export const localeInfo = code => LOCALES.find(l => l.code === code) || LOCALES[0];

/** Replace {name} placeholders. */
export function interpolate(s, vars) {
  if (!vars) return String(s);
  return String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

/** Placeholder names used in a string (sorted, unique). */
export const placeholders = s => [...new Set(String(s ?? '').match(/\{(\w+)\}/g) || [])].sort();

/**
 * True when `n` takes the singular form in `locale` (Intl.PluralRules "one").
 * Zero always takes the plural ("0 conexões"), as written in pt-BR, en and es.
 */
export function pluralOne(locale, n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v === 0) return false;
  try { return new Intl.PluralRules(locale).select(v) === 'one'; } catch { return Math.abs(v) === 1; }
}
