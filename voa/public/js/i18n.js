// i18n.js — translations (feature 50). Default locale pt-BR.
//
// Dictionaries: public/js/locales/en.js and es.js (ES modules, `export default {key: text}`).
// pt-BR needs no dictionary: every t() call carries its pt-BR text as fallback, and the
// static markup is written in pt-BR. `node scripts/i18n-extract.mjs --missing` lists keys
// still missing in en/es (test/i18n.test.js fails when any is missing).
//
// API (stable):
//   t(key, ptBrFallback, vars) -> string. Vars replace {name}.
//   getLocale() / intlLocale()      'pt-BR' | 'en' | 'es' / Intl tag for dates & numbers
//   setLocale(locale, dict)         live switch of the dictionary + static markup (emits i18n:change)
//   applyStatic(root)               translates [data-i18n] (textContent), [data-i18n-placeholder],
//                                   [data-i18n-aria] (aria-label), [data-i18n-title] (title) and
//                                   [data-i18n-label] (the text node of a <label> that wraps a control)
//   switchLocale(code)              user choice: saved in localStorage voa:lang and the page reloads
//                                   (modules render their texts at start; the search form survives
//                                   through the share URL — no search is repeated).
// Locale choice: ?lang=en|es|pt in the URL, else voa:lang, else pt-BR.
// The language picker (#lang) lives in #header-tools.
import { emit } from './state.js';
import { fmt, store, esc } from './util.js';
import { LOCALES, DEFAULT_LOCALE, pickLocale, localeInfo, interpolate, pluralOne } from './lib/i18n-core.js';

const KEY = 'voa:lang';
let locale = DEFAULT_LOCALE;
let dict = {};

export function t(key, fallback = key, vars) {
  const s = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : fallback;
  return interpolate(s, vars);
}

/**
 * Plural pick: pl(n, singularText, pluralText), where both texts are plain t() calls
 * (keys "<key>.one" and "<key>") so the extractor and the dictionaries see them.
 */
export const pl = (n, one, other) => (pluralOne(intlLocale(), n) ? one : other);

export const getLocale = () => locale;
export const intlLocale = () => localeInfo(locale).intl;

export function setLocale(next, dictionary = {}) {
  locale = localeInfo(next).code;
  dict = dictionary || {};
  document.documentElement.lang = locale;
  fmt.locale = intlLocale();
  applyStatic();
  emit('i18n:change', { locale });
}

export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => {
    el.dataset.i18nPt ??= el.textContent;
    el.textContent = t(el.dataset.i18n, el.dataset.i18nPt);
  });
  const attr = (sel, name, data) => root.querySelectorAll(sel).forEach(el => {
    el.dataset[data + 'Pt'] ??= el.getAttribute(name) || '';
    el.setAttribute(name, t(el.dataset[data], el.dataset[data + 'Pt']));
  });
  // <label data-i18n-label="key">Text<input></label>: translate the label's own text node
  root.querySelectorAll('[data-i18n-label]').forEach(el => {
    const node = [...el.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
    if (!node) return;
    el.dataset.i18nLabelPt ??= node.textContent.trim();
    node.textContent = t(el.dataset.i18nLabel, el.dataset.i18nLabelPt);
  });
  attr('[data-i18n-placeholder]', 'placeholder', 'i18nPlaceholder');
  attr('[data-i18n-aria]', 'aria-label', 'i18nAria');
  attr('[data-i18n-title]', 'title', 'i18nTitle');
}

async function loadDict(code) {
  const file = localeInfo(code).file;
  if (!file) return {};
  try { return (await import(`./locales/${file}.js`)).default || {}; } catch (e) {
    console.warn('[voa] dictionary unavailable', code, e);
    return null;
  }
}

/** User picked a language: save it and reload (no search is repeated). */
export function switchLocale(code) {
  const info = localeInfo(code);
  store.set(KEY, info.code);
  const u = new URL(location.href);
  u.searchParams.delete('lang');
  location.replace(u.toString());
}

function picker() {
  const tools = document.getElementById('header-tools');
  if (!tools || document.getElementById('lang')) return;
  const wrap = document.createElement('label');
  wrap.className = 'hdr-select hdr-lang';
  wrap.title = t('i18n.pick', 'Idioma');
  wrap.innerHTML = `<span class="sr-only">${esc(t('i18n.pick', 'Idioma'))}</span>
    <svg class="ico" aria-hidden="true"><use href="#i-globe"/></svg>
    <select id="lang">${LOCALES.map(l => `<option value="${l.code}"${l.code === locale ? ' selected' : ''} lang="${l.code}">${esc(l.short)}</option>`).join('')}</select>`;
  wrap.querySelectorAll('option').forEach((o, i) => { o.title = LOCALES[i].label; o.setAttribute('aria-label', LOCALES[i].label); });
  tools.append(wrap);
  wrap.querySelector('select').addEventListener('change', e => switchLocale(e.target.value));
}

export async function init() {
  const code = pickLocale(location.search, store.get(KEY));
  const d = code === DEFAULT_LOCALE ? {} : await loadDict(code);
  setLocale(d ? code : DEFAULT_LOCALE, d || {});
  picker();
}
