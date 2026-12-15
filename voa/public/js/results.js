// Results list: status line, note, cheapest-per-destination summary and offer cards.
//
// Extension points:
//   registerCardSlot(slot, fn)    fn(offer, index) => HTML string ('' to skip).
//                                 Slots: 'badges' (next to the source tag),
//                                 'price' (under the price: conversions, per person, bags),
//                                 'itinerary' (visual timeline, above the segment details),
//                                 'body' (after segments/layovers),
//                                 'actions' (inside .actions), 'footer' (end of card).
//                                 Escape provider data with esc().
//   registerCardAction(name, fn)  handles clicks on [data-action="name"] inside a card:
//                                 fn(offer, buttonEl, index). Also emits offer:action.
//   registerRenderHook(fn)        fn(state.offers) runs at the start of every render()
//                                 (before filtering) — e.g. rebuild filter controls for new results.
//   render()                      re-render from state.offers; sets state.visible (filtered + sorted list).
//   setStatus(text) / setNote(text) / getNote()
// Each card is <article class="offer" data-index="i"> where i indexes state.offers.
import { $, esc, money } from './util.js';
import { state, on, emit } from './state.js';
import { applyFilters, sortOffers } from './filters.js';
import { logoHtml } from './airline-logo.js';

const slots = { badges: [], price: [], itinerary: [], body: [], actions: [], footer: [] };
const actions = new Map();
const renderHooks = [];

export const registerRenderHook = fn => { renderHooks.push(fn); };

export function registerCardSlot(slot, fn) {
  if (!slots[slot]) throw Error('Unknown card slot: ' + slot);
  slots[slot].push(fn);
}

export const registerCardAction = (name, fn) => { actions.set(name, fn); };

export const setStatus = t => { $('status').textContent = t; };
export const setNote = t => { $('note').textContent = t; };
export const getNote = () => $('note').textContent;

const slot = (name, o, i) => slots[name].map(fn => {
  try { return fn(o, i) || ''; } catch (e) { console.error('[voa] card slot failed', name, e); return ''; }
}).join('');

const priceOf = o => money(o.price, o.currency || 'BRL');

function card(o) {
  const i = state.offers.indexOf(o);
  const q = state.lastQuery;
  return `<article class="offer" data-index="${i}">
  <div class="row">
    <div><span class="tag">${esc(o.source)}</span> <span class="offer-badges">${slot('badges', o, i)}</span><h3 class="offer-title">${logoHtml(o)}<span>${esc(o.name || o.destination)} · ${esc(o.airline || 'Companhia não informada')}</span></h3></div>
    <div class="price-col"><span class="price">${priceOf(o)}</span><br><small>${o.kind === 'cache' ? 'Referência individual' : o.partial ? 'Preço indicado para o roteiro' : 'Preço informado pelo provedor'}</small>${slot('price', o, i)}</div>
  </div>
  <p>${o.minutes != null ? o.minutes + ' min · ' : ''}${o.stops != null ? o.stops + ' conexão(ões)' : ''}</p>
  ${o.date ? `<p>${esc(o.date)} ${o.back ? ' → ' + esc(o.back) : ''}</p>` : ''}
  ${slot('itinerary', o, i)}
  ${o.segments?.length ? `<details class="seg-details"><summary>Detalhes dos trechos</summary>
  ${o.segments.map(t => `<div class="line"><b>${esc(t.from)} → ${esc(t.to)}</b> · ${esc(t.depart)} — ${esc(t.arrive)}<br><small>${esc(t.airline)} ${esc(t.flight)} · ${esc(t.aircraft || 'Aeronave não informada')} · ${esc(t.legroom || '')}<br>${esc((t.features || []).join(' · '))}</small></div>`).join('')}
  ${(o.layovers || []).map(t => `<small>Conexão ${esc(t.id)}: ${esc(t.duration)} min${t.overnight ? ' (noturna)' : ''} </small>`).join('')}
  </details>` : ''}
  <p><small>${esc((o.features || []).join(' · '))}</small></p>
  ${slot('body', o, i)}
  <div class="actions">
    ${o.departureToken && q?.type === 'round' && !state.selectedOutbound ? `<button class="return" data-action="return">Consultar volta (+1 consulta)</button>` : ''}
    ${o.kind === 'explore' && o.destination ? `<button class="detail secondary" data-action="detail">Pesquisar este destino (+1 consulta)</button>` : ''}
    <a class="action" href="${esc(o.link || 'https://www.google.com/travel/flights?hl=pt-BR&curr=BRL')}" target="_blank" rel="noopener noreferrer">Conferir no provedor</a>
    ${o.kind !== 'cache' ? `<button class="compare secondary" data-action="compare">Comparar com milhas</button>` : ''}
    ${slot('actions', o, i)}
  </div>
  ${slot('footer', o, i)}
</article>`;
}

export function render() {
  const all = state.offers;
  for (const h of renderHooks) { try { h(all); } catch (e) { console.error('[voa] render hook failed', e); } }
  const a = sortOffers(applyFilters(all));
  state.visible = a;
  setStatus(`${a.length} de ${all.length} resultados encontrados${state.selectedOutbound ? ' · opções de volta' : ''}.`);
  const cheap = new Map();
  a.forEach(o => { if (!cheap.has(o.destination) || cheap.get(o.destination).price > o.price) cheap.set(o.destination, o); });
  $('destinations').innerHTML = a.length
    ? '<h3>Menores preços por destino encontrado</h3>' + [...cheap.values()].sort((x, y) => x.price - y.price)
      .map(o => `<div class="line row"><b>${esc(o.name || o.destination)} ${esc(o.country || '')}</b><span>${priceOf(o)}${o.kind === 'cache' ? ' / pessoa' : ''}</span></div>`).join('')
    : '';
  $('results').innerHTML = a.map(card).join('');
  emit('results:rendered', { visible: a, total: all.length });
}

/** Show/hide the "Voltar à lista de idas" button. */
export function setReturnActions(show) {
  $('returnActions').innerHTML = show ? '<button id="restore" class="secondary">Voltar à lista de idas</button>' : '';
  if (show) $('restore').addEventListener('click', () => emit('return:restore', {}));
}

export function init() {
  registerCardAction('return', o => emit('offer:return', { offer: o }));
  registerCardAction('detail', o => emit('offer:detail', { offer: o }));
  registerCardAction('compare', o => emit('offer:compare', { offer: o }));
  $('results').addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    const art = btn?.closest('article[data-index]');
    if (!btn || !art) return;
    const i = +art.dataset.index, offer = state.offers[i], action = btn.dataset.action;
    if (!offer) return;
    actions.get(action)?.(offer, btn, i);
    emit('offer:action', { action, offer, el: btn });
  });
  on('filters:change', () => render());
}
