// compare.js — feature 42: side-by-side comparison of up to 4 flights.
//  - "⇄ Comparar" toggle on every flight / Explore card (card slot 'actions',
//    action 'cmp-toggle'); selection survives new searches (snapshots kept in
//    sessionStorage-like memory + localStorage 'voa:compare').
//  - Sticky tray (#compare-tray) with the chosen flights, "Limpar" and "Comparar".
//  - Modal <dialog> with a table: price, airline, departure / arrival (+1),
//    duration, stops, connections, longest layover, CO₂, legroom, Wi-Fi, power,
//    aircraft, flight numbers. Best value per comparable row is highlighted.
// No provider calls. Pure logic: lib/offers-core.js (compareRows, toggleCapped).
import { $, esc, money, store } from './util.js';
import { state, on, emit } from './state.js';
import { t, intlLocale } from './i18n.js';
import { registerCardSlot, registerCardAction } from './results.js';
import { findAirport } from './catalog.js';
import { offerKey, snapshot, compareRows, toggleCapped, COMPARE_MAX } from './lib/offers-core.js';
import { fmtDuration, dayMark } from './lib/itinerary.js';
import { logoHtml } from './airline-logo.js';
import { toast } from './toast.js';

const KEY = 'voa:compare';
let list = (store.get(KEY, []) || []).filter(x => x && x.key && x.offer).slice(0, COMPARE_MAX);
const keyOf = x => x.key;
const has = o => list.some(x => x.key === offerKey(o));
const tzOf = code => findAirport(code)?.tz || null;
/** "2027-01-14" -> "qui., 14/01" (UI locale); anything else passes through. */
const fmtDate = iso => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return String(iso || '');
  try { return new Intl.DateTimeFormat(intlLocale(), { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(iso + 'T00:00:00Z')); } catch { return iso; }
};

function save() { store.set(KEY, list); }

/** Departure time (HH:MM) of the first leg; shown next to the logo on phones. */
const depTime = o => (o.kind === 'explore' ? '' : String(o.segments?.[0]?.depart || '').match(/\d{2}:\d{2}/)?.[0] || '');

const short = o => {
  const s = o.segments || [];
  const from = s[0]?.from || '', to = s.at(-1)?.to || o.destination || '';
  if (o.kind === 'explore') return o.name || o.destination;
  const time = String(s[0]?.depart || '').match(/\d{2}:\d{2}/)?.[0] || '';
  return `${String(o.airline || '').split(' / ')[0]} ${time}`.trim() || `${from}→${to}`;
};

const route = o => {
  const s = o.segments || [];
  return o.kind === 'explore' ? (o.country || '') : `${s[0]?.from || ''} → ${s.at(-1)?.to || o.destination || ''}`;
};

function trayHtml() {
  const n = list.length;
  return `<div class="cmp-inner">
    <div class="cmp-info"><b>${esc(t('cmp.count', '{n} de {max} para comparar', { n, max: COMPARE_MAX }))}</b>
      <ul class="cmp-chips">${list.map(x => `<li class="cmp-chip">${logoHtml(x.offer)}<span class="cmp-label">${esc(short(x.offer))} · ${esc(money(x.offer.price, x.offer.currency || 'BRL'))}</span>${depTime(x.offer) ? `<span class="cmp-time" aria-hidden="true">${esc(depTime(x.offer))}</span>` : ''}<button type="button" class="cmp-x" data-cmp-remove="${esc(x.key)}" aria-label="${esc(t('cmp.remove', 'Remover {f} da comparação', { f: short(x.offer) }))}">✕</button></li>`).join('')}</ul>
    </div>
    <div class="cmp-btns">
      <button type="button" class="secondary" id="cmp-clear">${esc(t('cmp.clear', 'Limpar'))}</button>
      <button type="button" id="cmp-open" ${n < 2 ? 'disabled' : ''}>${esc(n < 2 ? t('cmp.pickMore', 'Escolha mais 1') : t('cmp.open', 'Comparar {n}', { n }))}</button>
    </div>
  </div>`;
}

function renderTray() {
  const tray = $('compare-tray');
  if (!tray) return;
  tray.hidden = list.length === 0;
  document.body.classList.toggle('cmp-on', list.length > 0);
  tray.innerHTML = list.length ? trayHtml() : '';
}

function syncButtons() {
  document.querySelectorAll('#results article[data-index]').forEach(art => {
    const o = state.offers[+art.dataset.index];
    const b = art.querySelector('[data-action="cmp-toggle"]');
    if (!o || !b) return;
    const on_ = has(o);
    b.setAttribute('aria-pressed', String(on_));
    b.textContent = on_ ? t('cmp.added', '✓ Comparando') : t('cmp.add', '⇄ Comparar');
  });
}

function toggle(o) {
  const r = toggleCapped(list, { key: offerKey(o), offer: snapshot(o), at: Date.now() }, keyOf);
  if (r.full) { toast(t('cmp.full', 'Dá para comparar até {max} voos. Remova um para incluir outro.', { max: COMPARE_MAX }), 'warn'); return; }
  list = r.list;
  save();
  renderTray();
  syncButtons();
  if (r.added && list.length === 2) toast(t('cmp.ready', 'Pronto! Toque em "Comparar" na barra de baixo.'));
}

/* ---------------- modal table ---------------- */

const fmtVal = (row, v, o) => {
  if (v === null || v === undefined || v === '') return `<span class="muted">—</span>`;
  switch (row.id) {
    case 'price': return `<b class="cmp-price">${esc(money(v, o.currency || 'BRL'))}</b>`;
    case 'minutes': case 'layover': return esc(v === 0 ? t('cmp.none', 'sem conexão') : fmtDuration(v));
    case 'stops': return esc(v === 0 ? t('cmp.direct', 'Direto') : String(v));
    case 'co2': return esc(v + ' kg');
    case 'legroom': return esc(v + ' cm');
    case 'wifi': case 'power': return v ? `<span class="cmp-yes">${esc(t('cmp.yes', 'Sim'))}</span>` : `<span class="muted">${esc(t('cmp.no', 'Não'))}</span>`;
    case 'depart': return `<b>${esc(v.time)}</b> ${esc(v.code)}<br><small>${esc(fmtDate(v.date))}</small>`;
    case 'arrive': return `<b>${esc(v.time)}</b>${v.plusDays ? `<sup class="itin-plus">${esc(dayMark(v.plusDays))}</sup>` : ''} ${esc(v.code)}<br><small>${esc(fmtDate(v.date))}</small>`;
    default: return esc(v);
  }
};

const ROW_LABEL = {
  price: () => t('cmp.r.price', 'Preço'), airline: () => t('cmp.r.airline', 'Companhia'), depart: () => t('cmp.r.depart', 'Saída'),
  arrive: () => t('cmp.r.arrive', 'Chegada'), minutes: () => t('cmp.r.minutes', 'Duração total'), stops: () => t('cmp.r.stops', 'Conexões'),
  via: () => t('cmp.r.via', 'Onde conecta'), layover: () => t('cmp.r.layover', 'Maior conexão'), co2: () => t('cmp.r.co2', 'CO₂ estimado'),
  legroom: () => t('cmp.r.legroom', 'Espaço p/ pernas'), wifi: () => t('cmp.r.wifi', 'Wi-Fi em todos os trechos'), power: () => t('cmp.r.power', 'Tomada / USB'),
  aircraft: () => t('cmp.r.aircraft', 'Aeronaves'), flights: () => t('cmp.r.flights', 'Voos'), source: () => t('cmp.r.source', 'Fonte'),
};

function tableHtml() {
  const offers = list.map(x => x.offer);
  const rows = compareRows(offers, tzOf);
  return `<div class="cmp-scroll" tabindex="0" role="region" aria-label="${esc(t('cmp.tableAria', 'Tabela de comparação (role para os lados)'))}">
    <table class="cmp-table">
      <thead><tr><th scope="col" class="cmp-corner"><span class="sr-only">${esc(t('cmp.item', 'Item'))}</span></th>${list.map(x => `<th scope="col">${logoHtml(x.offer)}<span class="cmp-h">${esc(short(x.offer))}</span><small class="muted">${esc(route(x.offer))}</small><button type="button" class="link-btn cmp-x2" data-cmp-remove="${esc(x.key)}">${esc(t('cmp.removeShort', 'remover'))}</button></th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr><th scope="row">${esc((ROW_LABEL[r.id] || (() => r.label))())}</th>${r.values.map((v, i) => `<td class="${r.best.includes(i) ? 'cmp-best' : ''}">${fmtVal(r, v, offers[i])}${r.best.includes(i) ? `<span class="sr-only"> (${esc(t('cmp.bestSr', 'melhor'))})</span>` : ''}</td>`).join('')}</tr>`).join('')}
        <tr><th scope="row">${esc(t('cmp.r.link', 'Conferir'))}</th>${offers.map(o => `<td><a href="${esc(o.link || 'https://www.google.com/travel/flights?hl=pt-BR')}" target="_blank" rel="noopener noreferrer">${esc(t('cmp.see', 'Ver no provedor'))}</a></td>`).join('')}</tr>
      </tbody>
    </table></div>
    <p class="tiny muted">${esc(t('cmp.note', 'Destaque verde = melhor valor da linha. Preços como informados pelo provedor no momento da busca; confirme na compra.'))}</p>`;
}

function dialog() {
  let d = $('cmp-dialog');
  if (d) return d;
  d = document.createElement('dialog');
  d.id = 'cmp-dialog';
  d.className = 'cmp-dialog';
  d.setAttribute('aria-labelledby', 'cmp-title');
  document.body.append(d);
  d.addEventListener('click', e => {
    if (e.target === d) d.close(); // backdrop
    const rm = e.target.closest('[data-cmp-remove]');
    if (rm) {
      list = list.filter(x => x.key !== rm.dataset.cmpRemove);
      save(); renderTray(); syncButtons();
      if (list.length < 2) d.close(); else fill(d);
    }
    if (e.target.closest('.cmp-close')) d.close();
  });
  d.addEventListener('close', () => document.body.classList.remove('cmp-modal'));
  return d;
}

function fill(d) {
  d.innerHTML = `<div class="cmp-head"><span class="sheet-handle" aria-hidden="true"></span><h2 id="cmp-title">${esc(t('cmp.title', 'Comparar voos'))}</h2><button type="button" class="cmp-close" aria-label="${esc(t('cmp.close', 'Fechar'))}">✕</button></div>${tableHtml()}`;
}

export function openCompare() {
  if (list.length < 2) return;
  const d = dialog();
  fill(d);
  document.body.classList.add('cmp-modal');
  if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  d.querySelector('.cmp-close')?.focus();
}

export const compareList = () => list.map(x => x.offer);

export function init() {
  const tray = $('compare-tray');
  if (!tray) return;
  registerCardSlot('actions', o => (o.kind === 'flight' || o.kind === 'explore')
    ? `<button type="button" class="secondary ri-mini cmp-btn" data-action="cmp-toggle" aria-pressed="${has(o)}">${esc(has(o) ? t('cmp.added', '✓ Comparando') : t('cmp.add', '⇄ Comparar'))}</button>`
    : '');
  registerCardAction('cmp-toggle', o => toggle(o));
  tray.addEventListener('click', e => {
    const rm = e.target.closest('[data-cmp-remove]');
    if (rm) { list = list.filter(x => x.key !== rm.dataset.cmpRemove); save(); renderTray(); syncButtons(); }
    if (e.target.closest('#cmp-clear')) { list = []; save(); renderTray(); syncButtons(); }
    if (e.target.closest('#cmp-open')) openCompare();
  });
  on('compare:add', ({ offer }) => { if (!has(offer)) toggle(offer); });
  on('results:rendered', syncButtons);
  renderTray();
  emit('compare:ready', { count: list.length });
}
