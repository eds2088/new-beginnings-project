// recent.js — "Buscas recentes": the last searches saved in localStorage
// (key voa:recent, max 8, no access code or tokens). One click refills the
// form and repeats the search (1 consulta, same as the search button); searches
// whose dates already passed only refill the form so new dates can be chosen.
import { $, esc, store, today } from './util.js';
import { on, emit } from './state.js';
import { t } from './i18n.js';
import { applyQuery, readQuery } from './form.js';
import { setStatus } from './results.js';
import { describeQuery } from './lib/query-url.js';
import { pushRecent, datesValid } from './lib/recent-core.js';

const KEY = 'voa:recent';
let box;

const load = () => { const l = store.get(KEY, []); return Array.isArray(l) ? l.filter(e => e?.q?.slices?.length) : []; };

function render() {
  const list = load();
  box.hidden = !list.length;
  if (!list.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="recent-head"><h3 id="recent-title">${esc(t('recent.title', 'Buscas recentes'))}</h3>
    <button type="button" class="link-btn" id="recent-clear">${esc(t('recent.clear', 'Limpar'))}</button></div>
    <ul class="recent-list" aria-labelledby="recent-title">${list.map((e, i) => {
    const ok = datesValid(e.q, today);
    return `<li><button type="button" class="recent-chip${ok ? '' : ' old'}" data-i="${i}"
      title="${esc(ok ? t('recent.repeatT', 'Repetir esta busca (usa 1 consulta)') : t('recent.oldT', 'As datas já passaram: preenche o formulário para escolher novas datas'))}">
      <span>${esc(describeQuery(e.q))}</span><small>${esc(ok ? t('recent.repeat', 'repetir · +1 consulta') : t('recent.old', 'datas passadas · editar'))}</small></button></li>`;
  }).join('')}</ul>`;
}

function use(i) {
  const e = load()[i];
  if (!e) return;
  applyQuery(e.q);
  if (!datesValid(e.q, today)) {
    setStatus(t('recent.pickDates', 'Busca recente carregada. As datas já passaram: escolha novas datas e clique em Pesquisar preços.'));
    document.querySelector('#legs .date')?.focus();
    return;
  }
  const query = readQuery();
  if (query) emit('search:request', { query });
}

export function init() {
  const panel = $('search-panel');
  if (!panel) return;
  box = document.createElement('div');
  box.id = 'recent-searches';
  box.className = 'recent';
  panel.querySelector('h2').after(box);
  box.addEventListener('click', e => {
    if (e.target.closest('#recent-clear')) { store.remove(KEY); render(); setStatus(t('recent.cleared', 'Buscas recentes apagadas deste navegador.')); return; }
    const b = e.target.closest('.recent-chip');
    if (b) use(+b.dataset.i);
  });
  on('search:done', ({ query, isReturn }) => {
    if (isReturn || !query) return;
    store.set(KEY, pushRecent(load(), query));
    render();
  });
  render();
}
