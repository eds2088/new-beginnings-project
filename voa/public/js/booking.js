// booking.js — "Onde comprar": booking options (sellers) for ONE flight.
// Only flights with a booking_token (one-way, multi-city and the chosen return of a
// round trip). One click = 1 SerpApi search (button shows "+1 consulta"):
// POST /api/search {…lastQuery, bookingToken} -> {bookingOptions[], baggage[]}.
// Results are cached per token (no second call) and rendered in the card footer;
// each seller opens Google's booking redirect (POST form, new tab).
import { esc, money } from './util.js';
import { state, emit } from './state.js';
import { t, pl } from './i18n.js';
import { api } from './api.js';
import { registerCardSlot, registerCardAction } from './results.js';

const results = new Map(); // bookingToken -> {options, baggage, currency, error, open}
const loading = new Set();

/** Cached "Onde comprar" result for a booking token ({options, baggage, …}) or undefined. */
export const bookingResult = tok => results.get(tok);

const can = o => o.kind === 'flight' && typeof o.bookingToken === 'string' && o.bookingToken;

function formHtml(req, label, primary) {
  return `<form class="bk-form" method="post" action="${esc(req.url)}" target="_blank" rel="noopener">
    ${req.fields.map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('')}
    <button type="submit" class="small${primary ? '' : ' secondary'}">${esc(label)} <span aria-hidden="true">↗</span></button></form>`;
}

function listHtml(o, r) {
  if (r.error) return `<div class="bk-box"><p class="tool-msg">${esc(r.error)}</p></div>`;
  const cur = r.currency || o.currency || 'BRL';
  if (!r.options.length) {
    return `<div class="bk-box"><p>${esc(t('bk.none', 'O Google não retornou vendedores para este voo. Confira no provedor.'))}</p></div>`;
  }
  const min = Math.min(...r.options.filter(x => x.price != null).map(x => x.price));
  const airlines = String(o.airline || '').toLowerCase();
  // Prefer the provider's flag (SerpApi `airline`); match seller vs airline names only when no option carries it.
  const flagged = r.options.some(x => typeof x.airlineSeller === 'boolean');
  return `<div class="bk-box" ${r.open ? '' : 'hidden'}>
    <h4>${esc(t('bk.title', 'Onde comprar'))} <small class="muted">· ${esc(pl(r.options.length, t('bk.count.one', '{n} opção', { n: r.options.length }), t('bk.count', '{n} opções', { n: r.options.length })))}</small></h4>
    <ul class="bk-list">${r.options.map(x => {
      const direct = flagged ? x.airlineSeller === true : x.seller.toLowerCase().split(/\s*\+\s*/).every(s => airlines.includes(s.toLowerCase()));
      const diff = x.price != null && Number.isFinite(o.price) ? x.price - o.price : null;
      return `<li class="bk-row${x.price === min ? ' best' : ''}">
        <div class="bk-main"><span class="bk-seller"><b>${esc(x.seller)}</b>${direct ? ` <span class="tag">${esc(t('bk.airline', 'companhia'))}</span>` : ` <span class="tag bk-agency">${esc(t('bk.agency', 'agência'))}</span>`}${x.separate ? ` <span class="tag est">${esc(t('bk.separate', 'bilhetes separados'))}</span>` : ''}</span>
          ${x.title ? `<small>${esc(x.title)}</small>` : ''}
          ${x.features.length ? `<small class="muted">${esc(x.features.join(' · '))}</small>` : ''}</div>
        <div class="bk-price">${x.price != null ? `<b>${esc(money(x.price, cur))}</b>` : `<span class="muted">${esc(t('bk.noPrice', 'preço no site'))}</span>`}
          ${x.price === min ? `<small class="good">${esc(t('bk.cheapest', 'menor preço'))}</small>` : diff != null && Math.abs(diff) >= 1 ? `<small>${diff > 0 ? '+' : '−'}${esc(money(Math.abs(diff), cur))}</small>` : ''}</div>
        <div class="bk-act">${x.requests.map((rq, i) => formHtml(rq, x.requests.length > 1 ? rq.label : t('bk.go', 'Ir para {s}', { s: x.seller }), x.price === min && i === 0)).join('')}</div>
      </li>`;
    }).join('')}</ul>
    ${r.baggage?.length ? `<p class="tiny">${esc(t('bk.bags', 'Bagagem informada pelo Google: {b}', { b: r.baggage.join(' · ') }))}</p>` : ''}
    <p class="tiny muted">${esc(t('bk.note', 'Preços e condições informados pelo Google Flights; o valor final, taxas e regras são confirmados no site do vendedor.'))}${r.mock ? ' ' + esc(t('pt.mock', '(dados de teste)')) : ''}</p>
  </div>`;
}

function buttonLabel(o) {
  const r = results.get(o.bookingToken);
  if (loading.has(o.bookingToken)) return t('bk.loading', 'Consultando vendedores…');
  if (r && !r.error) return r.open ? t('bk.hide', 'Ocultar vendedores') : t('bk.show', 'Onde comprar ({n})', { n: r.options.length });
  return `${t('bk.btn', 'Onde comprar')} <span class="cost">${t('cost.one', '+1 consulta')}</span>`;
}

function refreshCard(o, btn) {
  const art = btn.closest('article');
  const slot = art?.querySelector('.bk-slot');
  if (slot) slot.innerHTML = footer(o);
  const b = art?.querySelector('[data-action="booking"]');
  if (b) {
    b.innerHTML = buttonLabel(o);
    b.disabled = loading.has(o.bookingToken);
    b.setAttribute('aria-expanded', String(!!results.get(o.bookingToken)?.open));
  }
}

function footer(o) {
  const r = can(o) && results.get(o.bookingToken);
  return r ? listHtml(o, r) : '';
}

async function load(o, btn) {
  const tok = o.bookingToken;
  const r = results.get(tok);
  if (r && !r.error) { r.open = !r.open; return refreshCard(o, btn); }
  if (loading.has(tok) || !state.lastQuery) return;
  loading.add(tok);
  refreshCard(o, btn);
  try {
    const j = await api('search', { ...state.lastQuery, bookingToken: tok });
    results.set(tok, { options: j.bookingOptions || [], baggage: j.baggage || [], currency: j.currency, mock: !!j.mock, open: true });
  } catch (e) {
    results.set(tok, { error: e.message, open: true });
  } finally {
    loading.delete(tok);
    refreshCard(o, btn);
    if (!results.get(tok)?.error) emit('booking:done', { offer: o, token: tok });
  }
}

export function init() {
  registerCardSlot('actions', o => (can(o)
    ? `<button type="button" class="secondary cost-btn bk-btn" data-action="booking" aria-expanded="${!!results.get(o.bookingToken)?.open}" ${loading.has(o.bookingToken) ? 'disabled' : ''} title="${esc(t('bk.title2', 'Compara agências e a companhia para este voo (usa 1 consulta da franquia).'))}">${buttonLabel(o)}</button>`
    : ''));
  registerCardSlot('footer', o => (can(o) ? `<div class="bk-slot">${footer(o)}</div>` : ''));
  registerCardAction('booking', (o, btn) => load(o, btn));
}
