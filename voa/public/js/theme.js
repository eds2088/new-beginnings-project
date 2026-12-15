// theme.js — light / dark mode (feature 48).
//
// Preference: 'auto' (follows prefers-color-scheme, default) | 'light' | 'dark',
// saved in localStorage voa:theme. An inline script in index.html applies it before
// the first paint; this module keeps it in sync and adds the toggle to #header-tools.
// The resolved theme lives in <html data-theme="light|dark"> (CSS tokens switch on it);
// the preference in <html data-theme-pref>. Emits theme:change {theme, pref}.
import { store, esc } from './util.js';
import { emit } from './state.js';
import { t } from './i18n.js';

const KEY = 'voa:theme';
const ORDER = ['auto', 'light', 'dark'];
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;

export const getPref = () => (ORDER.includes(store.get(KEY)) ? store.get(KEY) : 'auto');
export const resolve = pref => (pref === 'dark' || (pref === 'auto' && !!mq?.matches) ? 'dark' : 'light');

let btn = null;

const labels = () => ({
  auto: t('theme.auto', 'Tema automático (segue o sistema)'),
  light: t('theme.light', 'Tema claro'),
  dark: t('theme.dark', 'Tema escuro'),
});
const ICON = { auto: 'i-auto', light: 'i-sun', dark: 'i-moon' };

export function apply(pref = getPref()) {
  const theme = resolve(pref);
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.themePref = pref;
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = theme === 'dark' ? '#120d24' : '#6d28d9'; m.removeAttribute('media'); });
  if (btn) {
    const next = ORDER[(ORDER.indexOf(pref) + 1) % ORDER.length];
    btn.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#${ICON[pref]}"/></svg><span class="sr-only">${esc(labels()[pref])}</span>`;
    btn.title = `${labels()[pref]} — ${t('theme.next', 'toque para: {next}', { next: labels()[next].toLowerCase() })}`;
    btn.dataset.pref = pref;
  }
  emit('theme:change', { theme, pref });
}

export function setPref(pref) {
  if (!ORDER.includes(pref)) pref = 'auto';
  store.set(KEY, pref);
  apply(pref);
}

export function init() {
  const tools = document.getElementById('header-tools');
  if (tools && !document.getElementById('theme-toggle')) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'theme-toggle';
    btn.className = 'hdr-icon';
    tools.append(btn);
    btn.addEventListener('click', () => setPref(ORDER[(ORDER.indexOf(getPref()) + 1) % ORDER.length]));
  }
  mq?.addEventListener?.('change', () => { if (getPref() === 'auto') apply('auto'); });
  apply();
}
