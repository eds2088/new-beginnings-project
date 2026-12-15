// ui.js — "Aparência e uso" interactions (feature 48).
//
//  - Search progress: animated progress bar (in the results panel + thin bar at the top of
//    the page) with rotating stage messages, and skeleton cards while /api/search runs.
//    Starts on search:start, finishes on search:done / search:error.
//  - Summary tabs "Melhores / Mais baratos / Mais rápidos" above the cards (like Skyscanner):
//    each tab shows the top price + duration of that ordering; a click sets #sort
//    (best / price / duration). Hidden when fewer than 2 results. Pure logic: lib/summary.js.
//  - Results headline "Achamos N voos" with an animated count.
//  - Phone bottom navigation (#bottom-nav): Buscar · Filtros (the filters sheet button from
//    filter-panel.js is moved here) · Favoritos · Milhas.
//  - Access code: when a code is saved, the field collapses into a "Senha salva · trocar" chip
//    (re-opens on 401 / auth:required).
//  - Share button on every flight card (Web Share API; fallback WhatsApp + copy link).
//  - Phones: scrolls to the results when a search starts.
// Respects prefers-reduced-motion. No provider calls.
import { $, esc, money, fmt } from './util.js';
import { state, on } from './state.js';
import { t, pl } from './i18n.js';
import { getAccessCode } from './api.js';
import { registerCardSlot, registerCardAction } from './results.js';
import { summarize, TAB_SORT, sortToTab, shortDuration } from './lib/summary.js';
import { offerShareText, whatsappUrl } from './lib/offer-share.js';
import { toast } from './toast.js';

const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const phone = () => !!window.matchMedia?.('(max-width: 700px)').matches;

/* ---------------- progress + skeletons ---------------- */

let timer = null, started = 0, msgTimer = null;

const stages = () => [
  t('ui.stage1', 'Consultando o Google Flights…'),
  t('ui.stage2', 'Comparando companhias e conexões…'),
  t('ui.stage3', 'Organizando os melhores preços…'),
  t('ui.stage4', 'Quase lá…'),
];

function skeletonCard() {
  return `<div class="skel-card" aria-hidden="true">
    <div class="sk-row"><span class="sk sk-logo"></span><span class="sk sk-line w60"></span><span class="sk sk-price"></span></div>
    <span class="sk sk-line w90"></span><span class="sk sk-line w40"></span>
    <div class="sk-row"><span class="sk sk-pill"></span><span class="sk sk-pill"></span><span class="sk sk-pill"></span></div>
  </div>`;
}

function setProgress(p) {
  const v = Math.round(p);
  const box = $('search-progress');
  if (box) {
    box.setAttribute('aria-valuenow', String(v));
    box.querySelector('.sp-bar span').style.width = v + '%';
  }
  const top = $('top-progress');
  if (top) top.style.transform = `scaleX(${p / 100})`;
}

function startLoading({ isReturn } = {}) {
  stopLoading(false, true);
  const panel = $('results-panel');
  if (!panel) return;
  panel.classList.add('loading');
  panel.setAttribute('aria-busy', 'true');
  const box = document.createElement('div');
  box.id = 'search-progress';
  box.className = 'search-progress';
  box.setAttribute('role', 'progressbar');
  box.setAttribute('aria-valuemin', '0');
  box.setAttribute('aria-valuemax', '100');
  box.setAttribute('aria-label', t('ui.progress', 'Buscando voos'));
  box.innerHTML = `<div class="sp-top"><svg class="ico sp-plane" aria-hidden="true"><use href="#i-plane"/></svg><p class="sp-msg">${esc(isReturn ? t('ui.stageReturn', 'Buscando as opções de volta…') : stages()[0])}</p></div><div class="sp-bar"><span></span></div>`;
  panel.insertBefore(box, $('status'));
  const sk = document.createElement('div');
  sk.id = 'skeletons';
  sk.className = 'skeletons';
  sk.innerHTML = Array.from({ length: phone() ? 3 : 4 }, skeletonCard).join('');
  panel.insertBefore(sk, $('results'));
  let top = $('top-progress');
  if (!top) { top = document.createElement('div'); top.id = 'top-progress'; top.className = 'top-progress'; top.setAttribute('aria-hidden', 'true'); document.body.append(top); }
  top.classList.remove('done');
  started = performance.now();
  setProgress(3);
  // asymptotic: ~60 % at 3 s, ~90 % at 8 s, never 100 % before the answer
  timer = setInterval(() => setProgress(3 + 89 * (1 - Math.exp(-(performance.now() - started) / 3600))), 120);
  let k = 0;
  if (!isReturn) msgTimer = setInterval(() => {
    k = Math.min(k + 1, stages().length - 1);
    const m = box.querySelector('.sp-msg');
    if (m) m.textContent = stages()[k];
  }, 1900);
  if (phone()) {
    const r = panel.getBoundingClientRect();
    if (r.top > innerHeight * 0.6 || r.top < 0) panel.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  }
}

function stopLoading(ok = true, immediate = false) {
  clearInterval(timer); clearInterval(msgTimer); timer = msgTimer = null;
  const panel = $('results-panel');
  panel?.classList.remove('loading');
  panel?.removeAttribute('aria-busy');
  $('skeletons')?.remove();
  const box = $('search-progress'), top = $('top-progress');
  if (immediate) { box?.remove(); top?.classList.add('done'); return; }
  setProgress(100);
  box?.classList.add(ok ? 'ok' : 'fail');
  top?.classList.add('done');
  setTimeout(() => { if (!timer) $('search-progress')?.remove(); }, 450);
}

/* ---------------- summary tabs + headline ---------------- */

/** Price without cents for the compact tabs (falls back to money()). */
const shortMoney = (n, cur = 'BRL') => {
  try { return Number(n).toLocaleString(fmt.locale, { style: 'currency', currency: cur, maximumFractionDigits: 0 }); } catch { return money(n, cur); }
};

function countUp(el, n) {
  if (reduced() || n < 2) { el.textContent = n; return; }
  const t0 = performance.now(), dur = 550;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur);
    el.textContent = Math.round(n * (1 - (1 - k) ** 3));
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderSummary({ visible = [], total = 0 } = {}) {
  const panel = $('results-panel');
  if (!panel) return;
  let box = $('summary-bar');
  if (!box) {
    box = document.createElement('div');
    box.id = 'summary-bar';
    box.className = 'summary-bar';
    panel.insertBefore(box, $('results'));
  } else if (box.nextElementSibling !== $('results')) panel.insertBefore(box, $('results'));
  if (!total) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;
  const flights = visible.filter(o => o.kind !== 'cache');
  const top = summarize(flights);
  const sort = $('sort')?.value;
  const active = sortToTab(sort);
  const noun = state.offers.some(o => o.kind === 'explore') ? t('ui.destinations', 'destinos') : visible.length === 1 ? t('ui.flight', 'voo') : t('ui.flights', 'voos');
  const tabs = [
    ['best', 'i-sparkle', t('ui.tabBest', 'Melhores')],
    ['cheapest', 'i-tag', t('ui.tabCheap', 'Mais baratos')],
    ['fastest', 'i-bolt', t('ui.tabFast', 'Mais rápidos')],
  ];
  const showTabs = flights.length >= 2 && top.cheapest;
  box.innerHTML = `<p class="sum-head">${esc(t('ui.found', 'Achamos'))} <b class="sum-count">${visible.length}</b> ${esc(noun)}${visible.length !== total ? ` <small>${esc(t('ui.ofTotal', 'de {n}', { n: total }))}</small>` : ''}</p>
  ${showTabs ? `<div class="sum-tabs" role="group" aria-label="${esc(t('ui.tabsLabel', 'Ordenar resultados'))}">${tabs.map(([k, icon, label]) => {
    const o = top[k];
    return `<button type="button" class="sum-tab" data-tab="${k}" aria-pressed="${active === k}"${o ? '' : ' disabled'}>
      <span class="st-label"><svg class="ico" aria-hidden="true"><use href="#${icon}"/></svg>${esc(label)}</span>
      <span class="st-price">${o ? esc(shortMoney(o.price, o.currency || 'BRL')) : '—'}</span>
      <span class="st-dur">${o && Number.isFinite(o.minutes) ? esc(shortDuration(o.minutes)) + (Number.isFinite(o.stops) ? '<span class="st-stops"> · ' + esc(o.stops === 0 ? t('res.direct', 'Direto') : pl(o.stops, t('ui.stopsShort.one', '{n} conexão', { n: o.stops }), t('ui.stopsShort', '{n} conexões', { n: o.stops }))) + '</span>' : '') : '&nbsp;'}</span>
    </button>`;
  }).join('')}</div>` : ''}`;
  countUp(box.querySelector('.sum-count'), visible.length);
}

function tabClick(e) {
  const b = e.target.closest('.sum-tab');
  if (!b || b.disabled) return;
  const sel = $('sort');
  if (!sel) return;
  sel.value = TAB_SORT[b.dataset.tab];
  sel.dispatchEvent(new Event('input', { bubbles: true }));
  sel.dispatchEvent(new Event('change', { bubbles: true }));
}

/* ---------------- bottom navigation (phones) ---------------- */

function bottomNav() {
  const nav = $('bottom-nav');
  if (!nav) return;
  const item = (id, icon, label, target) => `<button type="button" class="bn-item" id="${id}" data-target="${target}"><svg class="ico" aria-hidden="true"><use href="#${icon}"/></svg><span>${esc(label)}</span></button>`;
  nav.innerHTML = item('bn-search', 'i-search', t('nav.search', 'Buscar'), 'search-panel') +
    '<span class="bn-slot" id="bn-filters"></span>' +
    item('bn-favs', 'i-star', t('nav.favs', 'Favoritos'), 'favorites') +
    item('bn-miles', 'i-coin', t('nav.miles', 'Milhas'), 'miles-panel');
  const fab = $('filters-fab');
  if (fab) {
    $('bn-filters').replaceWith(fab);
    fab.classList.add('bn-item');
    fab.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#i-filter"/></svg><span>${esc(t('flt.title', 'Filtros'))}</span> ${fab.querySelector('.flt-count')?.outerHTML || '<span class="flt-count" hidden></span>'}`;
  } else $('bn-filters').remove();
  nav.addEventListener('click', e => {
    const b = e.target.closest('[data-target]');
    if (!b) return;
    const el = $(b.dataset.target);
    if (b.dataset.target === 'favorites' && (!el || el.hidden)) {
      toast(t('nav.noFavs', 'Nenhum favorito ainda: toque em ☆ Salvar num voo.'), 'info');
      return;
    }
    el?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
    if (b.dataset.target === 'search-panel') setTimeout(() => el?.querySelector('.leg input, input')?.focus({ preventScroll: true }), reduced() ? 0 : 400);
  });
  // highlight the section in view
  if ('IntersectionObserver' in window) {
    const map = new Map([['search-panel', 'bn-search'], ['favorites', 'bn-favs'], ['miles-panel', 'bn-miles'], ['results-panel', 'filters-fab']]);
    const io = new IntersectionObserver(entries => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        nav.querySelectorAll('.bn-item').forEach(b => b.removeAttribute('aria-current'));
        $(map.get(en.target.id))?.setAttribute('aria-current', 'true');
      }
    }, { rootMargin: '-45% 0px -50% 0px' });
    for (const id of map.keys()) if ($(id)) io.observe($(id));
  }
  document.body.classList.add('has-bottom-nav');
}

/* ---------------- access code chip ---------------- */

function accessChip() {
  const row = document.querySelector('.access-row');
  const input = $('access');
  if (!row || !input) return;
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'access-chip';
  chip.id = 'access-chip';
  chip.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#i-check"/></svg> ${esc(t('ui.accessSaved', 'Senha salva neste aparelho'))} · <u>${esc(t('ui.accessChange', 'trocar'))}</u>`;
  row.append(chip);
  const open = () => { row.classList.remove('saved'); input.focus(); };
  chip.addEventListener('click', open);
  if (getAccessCode()) row.classList.add('saved');
  on('auth:required', () => { row.classList.remove('saved'); requestAnimationFrame(() => input.focus()); });
}

/* ---------------- share a flight ---------------- */

async function shareOffer(o, btn) {
  const url = location.href;
  const text = offerShareText(o, { url, price: money(o.price, o.currency || 'BRL'), t });
  if (navigator.share) {
    try { await navigator.share({ title: 'Voa', text }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  const art = btn.closest('article');
  let pop = art.querySelector('.share-pop');
  if (pop) { pop.remove(); return; }
  pop = document.createElement('div');
  pop.className = 'share-pop';
  pop.innerHTML = `<a class="btn-link wa small" href="${esc(whatsappUrl(text))}" target="_blank" rel="noopener noreferrer"><svg class="ico" aria-hidden="true"><use href="#i-whatsapp"/></svg> WhatsApp</a>
    <button type="button" class="secondary small" data-copy>${esc(t('ui.copy', 'Copiar texto'))}</button>`;
  btn.closest('.actions').after(pop);
  pop.querySelector('[data-copy]').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text); toast(t('ui.copied', 'Copiado! É só colar na conversa.'), 'ok'); } catch { toast(t('ui.copyFail', 'Não deu para copiar automaticamente.'), 'warn'); }
  });
}

export function init() {
  on('search:start', startLoading);
  on('search:done', () => stopLoading(true));
  on('search:error', () => stopLoading(false));
  on('results:rendered', renderSummary);
  $('results-panel')?.addEventListener('click', tabClick);
  registerCardSlot('actions', o => (o.kind === 'flight' || o.kind === 'explore'
    ? `<button type="button" class="secondary icon-btn" data-action="share" title="${esc(t('ui.shareFlight', 'Compartilhar este voo'))}"><svg class="ico" aria-hidden="true"><use href="#i-share"/></svg><span>${esc(t('ui.share', 'Compartilhar'))}</span></button>` : ''));
  registerCardAction('share', (o, btn) => shareOffer(o, btn));
  bottomNav();
  accessChip();
}
