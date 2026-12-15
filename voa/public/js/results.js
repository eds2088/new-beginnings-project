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
import { t, getLocale } from './i18n.js';
import { shortDuration } from './lib/summary.js';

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

const stopsLabel = n => (n === 0 ? t('res.direct', 'Direto') : n === 1 ? t('res.oneStop', '1 conexão') : t('res.nStops', '{n} conexões', { n }));
const fmtDay = iso => {
  try { return new Date(iso + 'T12:00:00Z').toLocaleDateString(getLocale() === 'pt-BR' ? 'pt-BR' : getLocale(), { day: '2-digit', month: 'short', timeZone: 'UTC' }).replace('.', ''); } catch { return iso; }
};
/** Provider search page used when an offer has no deep link (cards and the CSV export). */
export const providerUrl = () => `https://www.google.com/travel/flights?hl=${getLocale() === 'pt-BR' ? 'pt-BR' : getLocale()}&curr=${encodeURIComponent(state.lastResponse?.currency || 'BRL')}`;

function card(o) {
  const i = state.offers.indexOf(o);
  const q = state.lastQuery;
  const meta = [
    o.minutes != null ? `<span class="meta-chip"><svg class="ico" aria-hidden="true"><use href="#i-clock"/></svg>${esc(shortDuration(o.minutes))}</span>` : '',
    o.stops != null ? `<span class="meta-chip${o.stops === 0 ? ' good' : ''}">${esc(stopsLabel(o.stops))}</span>` : '',
    o.date ? `<span class="meta-chip">${esc(fmtDay(o.date))}${o.back ? ' → ' + esc(fmtDay(o.back)) : ''}</span>` : '',
  ].join('');
  const img = o.kind === 'explore' && /^(https:|data:image\/)/.test(o.image || '') ? `<div class="offer-img"><img src="${esc(o.image)}" alt="" loading="lazy" decoding="async"></div>` : '';
  return `<article class="offer offer-${esc(o.kind || 'flight')}" data-index="${i}" id="offer-${i}" style="--i:${Math.min(i, 12)}">
  ${img}
  <div class="row offer-head">
    <div class="offer-main"><span class="tag">${esc(o.source)}</span> <span class="offer-badges">${slot('badges', o, i)}</span><h3 class="offer-title">${logoHtml(o)}<span>${esc(o.name || o.destination)} · ${esc(o.airline || t('res.noAirline', 'Companhia não informada'))}</span></h3></div>
    <div class="price-col"><span class="price">${priceOf(o)}</span><br><small>${o.kind === 'cache' ? t('res.refIndividual', 'Referência individual') : o.partial ? t('res.partial', 'Preço indicado para o roteiro') : t('res.providerPrice', 'Preço informado pelo provedor')}</small>${slot('price', o, i)}</div>
  </div>
  ${meta ? `<p class="offer-meta">${meta}</p>` : ''}
  ${slot('itinerary', o, i)}
  ${o.segments?.length ? `<details class="seg-details"><summary>${t('res.segDetails', 'Detalhes dos trechos')}</summary>
  ${o.segments.map(s => `<div class="line"><b>${esc(s.from)} → ${esc(s.to)}</b> · ${esc(s.depart)} — ${esc(s.arrive)}<br><small>${esc(s.airline)} ${esc(s.flight)} · ${esc(s.aircraft || t('res.noAircraft', 'Aeronave não informada'))} · ${esc(s.legroom || '')}<br>${esc((s.features || []).join(' · '))}</small></div>`).join('')}
  ${(o.layovers || []).map(l => `<small>${t('res.layover', 'Conexão')} ${esc(l.id)}: ${esc(l.duration)} min${l.overnight ? ' ' + t('res.overnight', '(noturna)') : ''} </small>`).join('')}
  </details>` : ''}
  ${o.features?.length ? `<p class="offer-features"><small>${esc(o.features.join(' · '))}</small></p>` : ''}
  ${slot('body', o, i)}
  <div class="actions">
    ${o.departureToken && q?.type === 'round' && !state.selectedOutbound ? `<button class="return" data-action="return">${t('res.return', 'Consultar volta (+1 consulta)')}</button>` : ''}
    ${o.kind === 'explore' && o.destination ? `<button class="detail secondary" data-action="detail">${t('res.detail', 'Pesquisar este destino (+1 consulta)')}</button>` : ''}
    <a class="action" href="${esc(o.link || providerUrl())}" target="_blank" rel="noopener noreferrer">${t('res.provider', 'Conferir no provedor')}</a>
    ${o.kind !== 'cache' ? `<button class="compare secondary" data-action="compare">${t('res.compareMiles', 'Comparar com milhas')}</button>` : ''}
    ${slot('actions', o, i)}
    <button type="button" class="secondary act-more" data-act-more aria-expanded="false" title="${esc(t('res.moreActions', 'Mais ações'))}" aria-label="${esc(t('res.moreActions', 'Mais ações'))}">⋯</button>
  </div>
  ${slot('footer', o, i)}
</article>`;
}

export function render() {
  const all = state.offers;
  for (const h of renderHooks) { try { h(all); } catch (e) { console.error('[voa] render hook failed', e); } }
  const a = sortOffers(applyFilters(all));
  state.visible = a;
  setStatus(t('res.count', '{n} de {total} resultados encontrados{ret}.', { n: a.length, total: all.length, ret: state.selectedOutbound ? t('res.retSuffix', ' · opções de volta') : '' }));
  const cheap = new Map();
  a.forEach(o => { if (!cheap.has(o.destination) || cheap.get(o.destination).price > o.price) cheap.set(o.destination, o); });
  const dests = [...cheap.values()].sort((x, y) => x.price - y.price);
  $('destinations').innerHTML = dests.length > 1
    ? `<h3>${t('res.cheapestByDest', 'Menores preços por destino encontrado')}</h3><div class="dest-carousel" role="list">` + dests
      .map(o => {
        const img = /^(https:|data:image\/)/.test(o.image || '') ? `<img src="${esc(o.image)}" alt="" loading="lazy" decoding="async">` : '';
        return `<a class="dest-card${img ? ' has-img' : ''}" role="listitem" href="#offer-${state.offers.indexOf(o)}">${img}<span class="dc-txt"><b>${esc(o.name || o.destination)}</b>${o.country ? `<small>${esc(o.country)}</small>` : ''}<span class="dc-price">${priceOf(o)}${o.kind === 'cache' ? ' ' + t('res.perPerson', '/ pessoa') : ''}</span></span></a>`;
      }).join('') + '</div>'
    : '';
  $('results').innerHTML = a.map(card).join('');
  emit('results:rendered', { visible: a, total: all.length });
}

/** Show/hide the "Voltar à lista de idas" button. */
export function setReturnActions(show) {
  $('returnActions').innerHTML = show ? `<button id="restore" class="secondary">${t('res.restore', 'Voltar à lista de idas')}</button>` : '';
  if (show) $('restore').addEventListener('click', () => emit('return:restore', {}));
}

export function init() {
  registerCardAction('return', o => emit('offer:return', { offer: o }));
  registerCardAction('detail', o => emit('offer:detail', { offer: o }));
  registerCardAction('compare', o => emit('offer:compare', { offer: o }));
  $('results').addEventListener('click', e => {
    const more = e.target.closest('[data-act-more]');
    if (more) {
      const open = more.parentElement.classList.toggle('open');
      more.setAttribute('aria-expanded', String(open));
      more.textContent = open ? '✕' : '⋯';
      return;
    }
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
