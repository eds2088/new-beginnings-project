// i18n.js — translations. Default locale pt-BR; everything works without dictionaries.
//
// STATUS: minimal working API created by the foundation refactor. The i18n
// agent adds dictionaries (e.g. public/data/i18n/en.json), a language picker in
// #header-tools and translation of static markup via [data-i18n] attributes.
//
// API (stable — other modules may use it now):
//   t(key, fallback, vars)  -> string; fallback is the pt-BR text. Vars replace {name}.
//   getLocale() / setLocale(locale, dict)  setLocale emits 'i18n:change' {locale}.
//   applyStatic(root)       translates elements with data-i18n="key" (textContent)
//                           and data-i18n-placeholder="key".
import { emit } from './state.js';

let locale = 'pt-BR';
let dict = {};

export function t(key, fallback = key, vars) {
  let s = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : fallback;
  if (vars) s = String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}

export const getLocale = () => locale;

export function setLocale(next, dictionary = {}) {
  locale = next;
  dict = dictionary;
  document.documentElement.lang = next;
  applyStatic();
  emit('i18n:change', { locale });
}

export function applyStatic(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n, el.textContent); });
  root.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder, el.placeholder); });
}

export function init() {
  // no-op: pt-BR markup is the default.
}
