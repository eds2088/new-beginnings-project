// favorites.js — feature 43: favorite flights (this browser only, localStorage 'voa:favs').
//  - "☆ Salvar" star toggle on every flight / Explore card (card slot 'actions').
//  - Panel #favorites: saved flights with timeline summary, saved price and the
//    latest price seen in later searches (↓/↑), "Refazer busca (+1 consulta)",
//    "⇄ Comparar" (emits compare:add), provider link and remove.
//  - Header shortcut "★ n" in #header-tools.
// Never calls the provider by itself: "Refazer busca" is an explicit click
// that shows the cost. Emits favorites:change {count}.
import { $, esc, money, store } from './util.js';
import { state, on, emit } from './state.js';
import { t, pl, intlLocale } from './i18n.js';
import { registerCardSlot, registerCardAction } from './results.js';
import { applyQuery } from './form.js';
import { offerKey, snapshot } from './lib/offers-core.js';
import { buildItinerary, fmtDuration, dayMark } from './lib/itinerary.js';
import { logoHtml } from './airline-logo.js';
import { toast } from './toast.js';

const KEY = 'voa:favs';
const MAX = 50;
let favs = (store.get(KEY, []) || []).filter(f => f && f.key && f.offer);

const isFav = o => favs.some(f => f.key === offerKey(o));
const save = () => { store.set(KEY, favs); emit('favorites:change', { count: favs.length }); };

const cleanQuery = q => {
  if (!q) return null;
  const { departureToken, bookingToken, ...rest } = q;
  return JSON.parse(JSON.stringify(rest));
};

function dateLabel(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(intlLocale(), { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z')).replace(/\./g, '');
  } catch { return iso; }
}

function toggle(o) {
  const k = offerKey(o);
  if (isFav(o)) {
    favs = favs.filter(f => f.key !== k);
    toast(t('fav.removed', 'Removido dos favoritos.'));
  } else {
    if (favs.length >= MAX) { toast(t('fav.full', 'Limite de {n} favoritos. Remova algum para salvar outro.', { n: MAX }), 'warn'); return; }
    favs.unshift({ key: k, offer: snapshot(o), query: cleanQuery(state.lastQuery), savedAt: new Date().toISOString(), savedPrice: o.price, lastPrice: o.price, lastSeenAt: new Date().toISOString() });
    toast(t('fav.added', '★ Salvo nos favoritos (só neste navegador).'), 'ok');
  }
  save();
  renderPanel();
  syncButtons();
}

function starBtn(o) {
  const on_ = isFav(o);
  return `<button type="button" class="secondary ri-mini fav-btn${on_ ? ' on' : ''}" data-action="fav" aria-pressed="${on_}" aria-label="${esc(on_ ? t('fav.unsaveAria', 'Remover dos favoritos') : t('fav.saveAria', 'Salvar nos favoritos'))}"><span aria-hidden="true">${on_ ? '★' : '☆'}</span> ${esc(on_ ? t('fav.saved', 'Salvo') : t('fav.save', 'Salvar'))}</button>`;
}

function syncButtons() {
  document.querySelectorAll('#results article[data-index]').forEach(art => {
    const o = state.offers[+art.dataset.index];
    const b = art.querySelector('[data-action="fav"]');
    if (o && b) b.outerHTML = starBtn(o);
  });
}

function itemHtml(f) {
  const o = f.offer;
  const it = o.kind === 'flight' ? buildItinerary(o) : null;
  const title = it ? `${it.start.code} → ${it.end.code}` : (o.name || o.destination);
  const sub = it
    ? `${dateLabel(it.start.date)} · ${it.start.time} → ${it.end.time}${it.end.plusDays ? ' (' + dayMark(it.end.plusDays) + ')' : ''} · ${fmtDuration(o.minutes)} · ${o.stops ? pl(o.stops, t('fav.stops.one', '{n} conexão', { n: o.stops }), t('fav.stops', '{n} conexões', { n: o.stops })) : t('fav.direct', 'direto')}`
    : [o.country, o.date && `${dateLabel(o.date)}${o.back ? ' → ' + dateLabel(o.back) : ''}`].filter(Boolean).join(' · ');
  const cur = o.currency || 'BRL';
  const diff = Number.isFinite(f.lastPrice) && f.lastPrice !== f.savedPrice ? f.lastPrice - f.savedPrice : 0;
  const change = diff
    ? `<span class="fav-change ${diff < 0 ? 'down' : 'up'}">${esc((diff < 0 ? t('fav.down', 'caiu {v}', { v: money(Math.abs(diff), cur) }) : t('fav.up', 'subiu {v}', { v: money(Math.abs(diff), cur) })))}</span>`
    : '';
  const q = f.query;
  return `<li class="fav-item" data-fav="${esc(f.key)}">
    <div class="fav-main">${logoHtml(o)}
      <div class="fav-txt"><b>${esc(title)}</b> <span class="muted">· ${esc(o.airline || '')}</span><br><small>${esc(sub)}</small></div>
      <div class="fav-price"><b>${esc(money(Number.isFinite(f.lastPrice) ? f.lastPrice : f.savedPrice, cur))}</b>${change}<small>${esc(t('fav.savedOn', 'salvo em {d}', { d: new Date(f.savedAt).toLocaleDateString(intlLocale()) }))}</small></div>
    </div>
    <div class="fav-actions">
      ${q ? `<button type="button" class="secondary ri-mini" data-fav-act="rerun">${esc(t('fav.rerun', 'Refazer busca'))} <span class="cost">${esc(t('fav.cost', '+1 consulta'))}</span></button>` : ''}
      <button type="button" class="secondary ri-mini" data-fav-act="compare">${esc(t('fav.compare', '⇄ Comparar'))}</button>
      <a class="ri-mini ri-link" href="${esc(o.link || 'https://www.google.com/travel/flights?hl=pt-BR')}" target="_blank" rel="noopener noreferrer">${esc(t('fav.open', 'Ver no provedor'))}</a>
      <button type="button" class="link-btn fav-rm" data-fav-act="remove">${esc(t('fav.remove', 'Remover'))}</button>
    </div>
  </li>`;
}

function renderPanel() {
  const box = $('favorites');
  if (!box) return;
  box.hidden = favs.length === 0;
  box.innerHTML = favs.length ? `<div class="ri-head"><h2><span aria-hidden="true">★</span> ${esc(t('fav.title', 'Favoritos'))} <span class="ri-count">${favs.length}</span></h2>
    <button type="button" class="link-btn" id="fav-clear">${esc(t('fav.clearAll', 'Apagar todos'))}</button></div>
    <p class="tiny muted">${esc(t('fav.hint', 'Ficam só neste navegador. O preço é atualizado quando o mesmo voo aparece numa nova busca.'))}</p>
    <ul class="fav-list">${favs.map(itemHtml).join('')}</ul>` : '';
  const hb = $('fav-shortcut');
  if (hb) {
    hb.hidden = favs.length === 0;
    hb.querySelector('.ri-count').textContent = String(favs.length);
  }
}

function onPanelClick(e) {
  if (e.target.closest('#fav-clear')) {
    if (!e.target.closest('#fav-clear').dataset.armed) {
      const b = e.target.closest('#fav-clear');
      b.dataset.armed = '1';
      b.textContent = t('fav.clearConfirm', 'Toque de novo para apagar todos');
      setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = t('fav.clearAll', 'Apagar todos'); } }, 4000);
      return;
    }
    favs = []; save(); renderPanel(); syncButtons();
    return;
  }
  const btn = e.target.closest('[data-fav-act]');
  const li = btn?.closest('[data-fav]');
  const f = li && favs.find(x => x.key === li.dataset.fav);
  if (!f) return;
  const act = btn.dataset.favAct;
  if (act === 'remove') { favs = favs.filter(x => x !== f); save(); renderPanel(); syncButtons(); }
  if (act === 'compare') emit('compare:add', { offer: f.offer });
  if (act === 'rerun' && f.query) {
    applyQuery(f.query);
    emit('search:request', { query: f.query });
    $('results-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export const favoritesList = () => favs.map(f => f.offer);

export function init() {
  const box = $('favorites');
  if (!box) return;
  registerCardSlot('actions', o => (o.kind === 'flight' || o.kind === 'explore' ? starBtn(o) : ''));
  registerCardAction('fav', o => toggle(o));
  box.addEventListener('click', onPanelClick);
  const tools = $('header-tools');
  if (tools && !$('fav-shortcut')) {
    tools.insertAdjacentHTML('beforeend', `<a href="#favorites" id="fav-shortcut" class="hdr-pill" hidden aria-label="${esc(t('fav.shortcut', 'Ver favoritos'))}"><span aria-hidden="true">★</span> <span class="ri-count">0</span></a>`);
    $('fav-shortcut').addEventListener('click', e => { e.preventDefault(); box.scrollIntoView({ behavior: 'smooth', block: 'start' }); box.querySelector('button, a')?.focus({ preventScroll: true }); });
  }
  // keep the latest price of saved flights seen again in a new search
  on('search:done', ({ offers }) => {
    let changed = false;
    const byKey = new Map((offers || []).map(o => [offerKey(o), o]));
    for (const f of favs) {
      const o = byKey.get(f.key);
      if (o && Number.isFinite(o.price) && (o.currency || 'BRL') === (f.offer.currency || 'BRL')) {
        f.lastPrice = o.price; f.lastSeenAt = new Date().toISOString(); changed = true;
      }
    }
    if (changed) { store.set(KEY, favs); renderPanel(); }
  });
  renderPanel();
}
