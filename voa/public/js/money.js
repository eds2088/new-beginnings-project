// money.js — "Preços e moedas": currency, conversion, group/per-person, card and bags.
//
//  - Currency selector (#currency in #header-tools, saved in localStorage voa:currency):
//    sent to the backend as query.currency (SerpApi `currency`); results are
//    formatted in the currency of the response. Changing it never re-searches by
//    itself: a hint offers "Atualizar em XXX (+1 consulta)".
//  - Secondary currency (≈ US$ …) beside each price, from GET /api/rates?base=XXX
//    (open.er-api.com, cached 6 h server-side and in the browser). If rates are
//    unavailable the conversion is simply hidden and the panel says so.
//  - Group total and average per seat (Google prices are for all passengers;
//    Travelpayouts cache prices are per person -> group total is an estimate).
//  - Checked bags estimate (lib/baggage.js table, editable, labeled "estimativa")
//    added to each price + sorter "Menor preço com malas".
//  - Card simulator: IOF (default 3,5%, editable) and 1–12 installments with
//    optional monthly interest (Price table).
// Card integration: results.registerCardSlot('price' | 'actions'), action "card-sim".
import { $, esc, money, fmt, store, debounce } from './util.js';
import { state, on, emit } from './state.js';
import { t, pl } from './i18n.js';
import { api } from './api.js';
import { registerQueryExtender, readQuery } from './form.js';
import { registerCardSlot, registerCardAction, render } from './results.js';
import { registerSorter } from './filters.js';
import { findAirport } from './catalog.js';
import { CURRENCIES, isSupportedCurrency, defaultAltCurrency, payers, priceSplit, convert, cardSim, IOF_DEFAULT } from './lib/money-core.js';
import { BAG_FEES, GENERIC_FEE, withOverrides, bagEstimate, directions } from './lib/baggage.js';

const RATES_TTL = 6 * 60 * 60 * 1000;
const K = { cur: 'voa:currency', alt: 'voa:currency-alt', bags: 'voa:bags', fees: 'voa:bag-fees', card: 'voa:card' };

const prefs = {
  currency: isSupportedCurrency(store.get(K.cur)) ? store.get(K.cur) : 'BRL',
  alt: store.get(K.alt, 'auto'),
  bags: Math.min(3, Math.max(0, Number(store.get(K.bags, 0)) || 0)),
  fees: store.get(K.fees, {}) || {},
  card: { iof: IOF_DEFAULT, n: 1, interest: 0, ...(store.get(K.card, {}) || {}) },
};
const rates = new Map();          // base -> table
const ratesState = new Map();     // base -> 'loading' | 'error'
let table = withOverrides(BAG_FEES, prefs.fees);
let sim = { price: null, currency: 'BRL', label: '' };

/** Selected secondary currency for prices in `cur` (null = none). */
function altFor(cur) {
  if (prefs.alt === 'none') return null;
  const alt = prefs.alt === 'auto' ? defaultAltCurrency(cur) : prefs.alt;
  return alt === cur ? null : alt;
}

const curName = c => CURRENCIES.find(x => x.code === c)?.name || c;
const symbol = c => {
  try { return new Intl.NumberFormat(fmt.locale, { style: 'currency', currency: c }).formatToParts(0).find(p => p.type === 'currency')?.value || c; } catch { return c; }
};
const dateTime = ms => new Intl.DateTimeFormat(fmt.locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));

/** "US$ 1 = R$ 5,40" (shows the direction where the unit is worth more than 1). */
function rateText(cur, alt, tbl) {
  const v = convert(1, cur, alt, tbl);
  if (v == null) return '';
  return v >= 1 ? `${money(1, cur)} ≈ ${money(v, alt)}` : `${money(1, alt)} ≈ ${money(1 / v, cur)}`;
}

// ---------- rates ----------
async function loadRates(base) {
  if (!isSupportedCurrency(base) || rates.has(base) || ratesState.get(base) === 'loading') return;
  const saved = store.get('voa:rates:' + base);
  if (saved?.data?.rates && Date.now() - saved.at < RATES_TTL) {
    rates.set(base, saved.data);
    return afterRates();
  }
  ratesState.set(base, 'loading');
  try {
    const data = await api('rates', undefined, { query: { base }, timeout: 12000 });
    if (!data?.rates) throw Error('invalid');
    rates.set(base, data);
    ratesState.delete(base);
    store.set('voa:rates:' + base, { at: Date.now(), data });
  } catch {
    ratesState.set(base, 'error');
  }
  afterRates();
}

function afterRates() {
  updatePanel();
  if (state.offers.length) render();
}

// ---------- per-offer helpers ----------
function isDomestic(o) {
  const q = state.lastQuery;
  const codes = o.segments?.length
    ? o.segments.flatMap(s => [s.from, s.to])
    : [q?.slices?.[0]?.origin?.split(',')[0], o.destination];
  return codes.length > 0 && codes.every(c => c && findAirport(c)?.cc === 'BR');
}

function bagsFor(o) {
  if (!prefs.bags || o.kind === 'explore' && !o.airline) return null;
  const q = state.lastQuery;
  const est = bagEstimate(o, { bags: prefs.bags, seats: payers(q).seats, dirs: directions(q), domestic: isDomestic(o), table });
  if (!est) return null;
  const cur = o.currency || 'BRL';
  const inCur = est.currency === cur ? est.amount : convert(est.amount, est.currency, cur, rates.get(cur));
  return { ...est, inCur };
}

/** Price + bags (in the offer currency) for sorting; falls back to the price. */
const withBags = o => o.price + (bagsFor(o)?.inCur || 0);

function priceSlot(o) {
  const cur = o.currency || 'BRL';
  const parts = [];
  const alt = altFor(cur);
  const tbl = rates.get(cur);
  if (alt && tbl) {
    const v = convert(o.price, cur, alt, tbl);
    if (v != null) parts.push(`<span class="pm-alt" title="${esc(t('money.altTitle', 'Conversão de referência ({src}, {when}); o valor cobrado depende do vendedor e do cartão.', { src: tbl.source || 'open.er-api.com', when: tbl.updated ? dateTime(tbl.updated) : '' }))}">≈ ${esc(money(v, alt))}</span>`);
  }
  const sp = priceSplit(o, state.lastQuery);
  if (sp && sp.seats > 1) {
    parts.push(`<span class="pm-split"><span><b>${esc(money(sp.total, cur))}</b> ${esc(sp.estimate ? t('money.groupEst', 'grupo (estimativa)') : t('money.group', 'total p/ {n}', { n: sp.seats }))}</span><span><b>${esc(money(sp.perPerson, cur))}</b> ${esc(sp.estimate ? t('money.perPerson', '/pessoa') : t('money.perSeat', '/pessoa (média)'))}</span></span>`);
  }
  const b = bagsFor(o);
  if (b) {
    const label = prefs.bags === 1 ? t('money.bag1', '1 mala/pessoa') : t('money.bagN', '{n} malas/pessoa', { n: prefs.bags });
    if (!b.amount) {
      parts.push(`<span class="pm-bags">${esc(label)}: ${esc(t('money.bagIncluded', 'inclusa'))} <span class="tag est">${esc(t('money.estimate', 'estimativa'))}</span></span>`);
    } else {
      const total = (sp?.estimate ? sp.total : o.price) + (b.inCur ?? 0);
      parts.push(`<span class="pm-bags" title="${esc(pl(b.count, t('money.bagTitle.one', '{count} mala × {fee} ({airline}{generic}). Tabela aproximada e editável.', { count: b.count, fee: money(b.perBag, b.currency), airline: b.airline, generic: b.generic ? ', ' + t('money.generic', 'valor genérico') : '' }), t('money.bagTitle', '{count} malas × {fee} ({airline}{generic}). Tabela aproximada e editável.', { count: b.count, fee: money(b.perBag, b.currency), airline: b.airline, generic: b.generic ? ', ' + t('money.generic', 'valor genérico') : '' })))}">
        ${b.inCur != null
          ? `${esc(t('money.withBags', 'com {label}', { label }))}: <b>${esc(money(total, cur))}</b>`
          : `+ ${esc(money(b.amount, b.currency))} ${esc(t('money.inBags', 'em malas ({label})', { label }))}`}
        <span class="tag est">${esc(t('money.estimate', 'estimativa'))}</span></span>`);
    }
  }
  return parts.length ? `<div class="price-more">${parts.join('')}</div>` : '';
}

// ---------- panel ----------
function panelHtml() {
  const opts = CURRENCIES.map(c => `<option value="${c.code}">${c.code} — ${esc(c.name)}</option>`).join('');
  const nOpts = Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}">${i + 1}x</option>`).join('');
  return `<h2>${esc(t('money.title', 'Preço no bolso'))}</h2>
  <p id="money-hint" class="money-hint" hidden></p>
  <div class="mt-grid">
    <div class="mt-block">
      <h3>${esc(t('money.convert', 'Conversão'))}</h3>
      <label>${esc(t('money.alsoIn', 'Mostrar também em'))}
        <select id="currency-alt"><option value="auto">${esc(t('money.auto', 'Automático (US$ ou R$)'))}</option><option value="none">${esc(t('money.none', 'Não converter'))}</option>${opts}</select></label>
      <p id="rates-info" class="tiny muted"></p>
    </div>
    <div class="mt-block">
      <h3>${esc(t('money.groupTitle', 'Por pessoa e grupo'))}</h3>
      <p id="group-info" class="tiny"></p>
    </div>
    <div class="mt-block" id="mt-bags">
      <h3>${esc(t('money.bagsTitle', 'Malas despachadas'))} <span class="tag est">${esc(t('money.estimate', 'estimativa'))}</span></h3>
      <div class="seg" role="radiogroup" aria-label="${esc(t('money.bagsPer', 'Malas despachadas por pessoa'))}">
        ${[0, 1, 2, 3].map(n => `<button type="button" role="radio" class="seg-btn" data-bags="${n}" aria-checked="false">${n === 0 ? esc(t('money.noBags', 'Nenhuma')) : n}</button>`).join('')}
      </div>
      <p class="tiny muted">${esc(t('money.bagsHelp', 'Por pessoa e por trecho (23 kg). Valores típicos da 1ª mala na tarifa básica; variam por rota e tarifa.'))}</p>
      <details class="bag-table"><summary>${esc(t('money.bagTable', 'Tabela de taxas (editável)'))}</summary>
        <div class="bag-scroll"><table><thead><tr><th scope="col">${esc(t('money.airline', 'Companhia'))}</th><th scope="col">${esc(t('money.dom', 'Brasil'))}</th><th scope="col">${esc(t('money.intl', 'Internacional'))}</th></tr></thead><tbody id="bag-rows"></tbody></table></div>
        <button type="button" class="secondary small" id="bag-reset">${esc(t('money.reset', 'Restaurar valores padrão'))}</button>
      </details>
    </div>
    <div class="mt-block" id="card-sim">
      <h3>${esc(t('card.title', 'Simulador de cartão'))}</h3>
      <p id="cs-for" class="tiny muted">${esc(t('card.pick', 'Toque em "Simular no cartão" em um voo ou digite um valor.'))}</p>
      <div class="cs-fields">
        <label><span>${esc(t('card.value', 'Valor'))} <span id="cs-cur" class="muted"></span></span><input id="cs-price" type="number" min="0" step="0.01" inputmode="decimal"></label>
        <label>${esc(t('card.n', 'Parcelas'))}<select id="cs-n">${nOpts}</select></label>
        <label>${esc(t('card.interest', 'Juros ao mês (%)'))}<input id="cs-int" type="number" min="0" max="20" step="0.01" inputmode="decimal"></label>
      </div>
      <label class="check"><input type="checkbox" id="cs-intl"> ${esc(t('card.intl', 'Compra internacional (cobra IOF)'))}</label>
      <label class="iof-field">${esc(t('card.iof', 'IOF (%)'))}<input id="cs-iof" type="number" min="0" max="10" step="0.01" inputmode="decimal"></label>
      <p class="tiny muted">${esc(t('card.iofNote', 'IOF de 3,5% em compras internacionais no cartão (alíquota de 2025). O campo é editável: confira a alíquota vigente.'))}</p>
      <output id="cs-out" class="cs-out" for="cs-price cs-n cs-int cs-iof cs-intl" aria-live="polite"></output>
    </div>
  </div>`;
}

function bagRows() {
  const rows = [...table, withOverrides([GENERIC_FEE], prefs.fees)[0]];
  $('bag-rows').innerHTML = rows.map(r => {
    const cell = k => {
      const f = r[k];
      if (!f) return r.included && k === 'intl' ? `<td><span class="muted">${esc(t('money.included', 'inclusa'))}</span> <input aria-label="${esc(r.name)} ${k}" data-fee="${r.id}" data-k="${k}" type="number" min="0" placeholder="0" class="fee-in"></td>` : '<td class="muted">—</td>';
      return `<td><span class="fee-cur">${esc(symbol(f.currency))}</span> <input aria-label="${esc(r.name)} — ${k === 'dom' ? 'Brasil' : 'internacional'}" data-fee="${r.id}" data-k="${k}" type="number" min="0" step="1" value="${f.amount}" class="fee-in"></td>`;
    };
    return `<tr><th scope="row">${esc(r.name)}</th>${cell('dom')}${cell('intl')}</tr>`;
  }).join('');
}

function updateGroup() {
  const q = state.lastQuery || readQuery({ quiet: true });
  const p = payers(q);
  const cache = q?.provider === 'cache';
  const who = [
    pl(p.adults, t('money.adults.one', '{n} adulto tarifário', { n: p.adults }), t('money.adults', '{n} adultos tarifários', { n: p.adults })),
    p.children && pl(p.children, t('money.children.one', '{n} criança', { n: p.children }), t('money.children', '{n} crianças', { n: p.children })),
    p.seat && pl(p.seat, t('money.seatInf.one', '{n} bebê com assento', { n: p.seat }), t('money.seatInf', '{n} bebês com assento', { n: p.seat })),
    p.lap && pl(p.lap, t('money.lapInf.one', '{n} bebê no colo', { n: p.lap }), t('money.lapInf', '{n} bebês no colo', { n: p.lap })),
  ].filter(Boolean).join(', ');
  $('group-info').innerHTML = `${esc(who)}. <b>${esc(pl(p.seats, t('money.seats.one', '{n} assento pagante.', { n: p.seats }), t('money.seats', '{n} assentos pagantes.', { n: p.seats })))}</b> ` + esc(cache
    ? t('money.groupCache', 'Travelpayouts mostra o preço por pessoa; o total do grupo é uma estimativa (preço × assentos).')
    : t('money.groupGoogle', 'O preço do Google já é o total de todos os passageiros; a média por pessoa divide pelos assentos (bebê no colo paga taxa reduzida e não entra na divisão).'));
}

function updatePanel() {
  if (!$('money-tools')) return;
  const cur = state.lastResponse?.currency || prefs.currency;
  const alt = altFor(cur);
  const tbl = rates.get(cur);
  const st = ratesState.get(cur);
  $('rates-info').textContent = !alt ? t('money.noAlt', 'Sem conversão.')
    : st === 'loading' ? t('money.loadingRates', 'Carregando cotações…')
      : st === 'error' ? t('money.ratesDown', 'Conversão indisponível no momento; os preços continuam na moeda da busca.')
        : tbl ? t('money.rate', '{pair} · referência {src}{when}{stale}. Estimativa.', {
          pair: rateText(cur, alt, tbl), src: tbl.source || 'open.er-api.com',
          when: tbl.updated ? ', ' + dateTime(tbl.updated) : '', stale: tbl.stale ? ' (desatualizada)' : '',
        }) : t('money.afterSearch', 'A conversão aparece depois da pesquisa.');
  document.querySelectorAll('#mt-bags .seg-btn').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.bags === prefs.bags)));
  updateGroup();
  updateSim();
}

function updateSim() {
  const price = Number($('cs-price').value);
  $('cs-cur').textContent = sim.currency ? `(${sim.currency})` : '';
  $('cs-iof').disabled = !$('cs-intl').checked;
  if (!(price > 0)) { $('cs-out').innerHTML = ''; return; }
  const intl = $('cs-intl').checked;
  const r = cardSim({ price, international: intl, iofPct: Number($('cs-iof').value), installments: +$('cs-n').value, interestPct: Number($('cs-int').value) });
  const c = sim.currency || 'BRL';
  const rows = [
    [t('card.price', 'Preço'), money(r.price, c)],
    intl && [t('card.iofV', 'IOF ({p}%)', { p: String(Number($('cs-iof').value) || 0).replace('.', ',') }), money(r.iof, c)],
    r.interest > 0.004 && [t('card.interestV', 'Juros'), money(r.interest, c)],
  ].filter(Boolean);
  const bill = c !== 'BRL' ? convert(r.totalPaid, c, 'BRL', rates.get(c)) : null;
  $('cs-out').innerHTML = `<div class="cs-big"><span>${esc(r.installments)}x ${esc(t('card.of', 'de'))}</span> <b>${esc(money(r.installment, c))}</b></div>
    <dl>${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}
    <div class="cs-total"><dt>${esc(t('card.total', 'Total no cartão'))}</dt><dd>${esc(money(r.totalPaid, c))}</dd></div></dl>
    ${r.extraPct > 0.004 ? `<p class="tiny">${esc(t('card.extra', '{p}% a mais que o preço do voo.', { p: r.extraPct.toFixed(1).replace('.', ',') }))}</p>` : ''}
    ${bill != null ? `<p class="tiny">${esc(t('card.bill', 'Na fatura ≈ {v} (estimativa: o banco usa a própria cotação, com spread).', { v: money(bill, 'BRL') }))}</p>` : ''}`;
}

function simOffer(o) {
  sim = { price: o.price, currency: o.currency || 'BRL', label: [o.airline, o.destination].filter(Boolean).join(' · ') };
  $('cs-price').value = String(o.price);
  $('cs-intl').checked = sim.currency !== 'BRL';
  $('cs-for').textContent = t('card.for', 'Voo: {l} — {p}', { l: sim.label, p: money(o.price, sim.currency) });
  if (sim.currency !== 'BRL') loadRates(sim.currency);
  updateSim();
}

function showHint() {
  const hint = $('money-hint');
  const shown = state.lastResponse?.currency;
  if (!shown || shown === prefs.currency || !state.offers.length || state.lastQuery?.provider === 'cache') { hint.hidden = true; return; }
  hint.hidden = false;
  hint.innerHTML = `${esc(t('money.hint', 'Os preços na tela estão em {old}. A nova moeda ({cur}) vale para a próxima pesquisa.', { old: shown, cur: prefs.currency }))}
    <button type="button" class="small" id="money-refresh">${esc(t('money.refresh', 'Atualizar em {cur}', { cur: prefs.currency }))} <span class="cost">${esc(t('cost.one', '+1 consulta'))}</span></button>`;
  $('money-refresh').addEventListener('click', () => {
    const q = readQuery();
    if (q) emit('search:request', { query: q });
  });
}

function maxLabel(cur) {
  const lbl = $('max')?.closest('label');
  const node = lbl && [...lbl.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
  if (node) node.textContent = t('money.maxPrice', 'Preço máximo ({s})', { s: symbol(cur) });
}

function headerSelect() {
  const tools = $('header-tools');
  if (!tools) return;
  const lbl = document.createElement('label');
  lbl.className = 'hdr-currency';
  lbl.innerHTML = `<span>${esc(t('money.currency', 'Moeda'))}</span><select id="currency" aria-label="${esc(t('money.currencyAria', 'Moeda dos preços'))}">${CURRENCIES.map(c => `<option value="${c.code}" title="${esc(c.name)}">${esc(symbol(c.code) === c.code ? c.code : c.code + ' ' + symbol(c.code))}</option>`).join('')}</select>`;
  tools.prepend(lbl);
  const sel = $('currency');
  sel.value = prefs.currency;
  sel.addEventListener('change', () => {
    prefs.currency = sel.value;
    store.set(K.cur, prefs.currency);
    sel.title = curName(prefs.currency);
    showHint();
    updatePanel();
  });
}

export function init() {
  headerSelect();
  registerQueryExtender(q => ({ ...q, currency: prefs.currency }));
  registerCardSlot('price', priceSlot);
  registerCardSlot('actions', o => (Number.isFinite(o.price) ? `<button type="button" class="secondary" data-action="card-sim">${esc(t('card.btn', 'Simular no cartão'))}</button>` : ''));
  registerSorter('bags', t('money.sortBags', 'Menor preço com malas (estimativa)'), (a, b) => withBags(a) - withBags(b));

  const box = $('money-tools');
  if (!box) return;
  box.innerHTML = panelHtml();
  box.hidden = false;
  $('currency-alt').value = prefs.alt === 'auto' || prefs.alt === 'none' || isSupportedCurrency(prefs.alt) ? prefs.alt : 'auto';
  $('cs-iof').value = String(prefs.card.iof);
  $('cs-n').value = String(prefs.card.n);
  $('cs-int').value = String(prefs.card.interest);
  bagRows();

  registerCardAction('card-sim', o => {
    simOffer(o);
    $('card-sim').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    $('cs-price').focus({ preventScroll: true });
  });

  $('currency-alt').addEventListener('change', e => {
    prefs.alt = e.target.value;
    store.set(K.alt, prefs.alt);
    updatePanel();
    if (state.offers.length) render();
  });
  $('mt-bags').addEventListener('click', e => {
    const b = e.target.closest('[data-bags]');
    if (b) {
      prefs.bags = +b.dataset.bags;
      store.set(K.bags, prefs.bags);
      updatePanel();
      if (state.offers.length) render();
    }
    if (e.target.id === 'bag-reset') {
      prefs.fees = {};
      store.remove(K.fees);
      table = withOverrides(BAG_FEES, prefs.fees);
      bagRows();
      if (state.offers.length) render();
    }
  });
  const feeChanged = debounce(() => { if (state.offers.length) render(); }, 250);
  $('bag-rows').addEventListener('input', e => {
    const inp = e.target.closest('.fee-in');
    if (!inp) return;
    const v = inp.value === '' ? undefined : Math.max(0, Number(inp.value));
    prefs.fees[inp.dataset.fee] = { ...(prefs.fees[inp.dataset.fee] || {}), [inp.dataset.k]: v };
    store.set(K.fees, prefs.fees);
    table = withOverrides(BAG_FEES, prefs.fees);
    feeChanged();
  });
  $('card-sim').addEventListener('input', e => {
    if (e.target.id === 'cs-price' && sim.price !== Number(e.target.value)) $('cs-for').textContent = t('card.manual', 'Valor digitado.');
    prefs.card = { iof: Number($('cs-iof').value) || 0, n: +$('cs-n').value, interest: Number($('cs-int').value) || 0 };
    store.set(K.card, prefs.card);
    updateSim();
  });
  $('card-sim').addEventListener('change', updateSim);

  on('search:done', ({ response, offers }) => {
    const cur = response.currency || offers[0]?.currency || 'BRL';
    fmt.currency = cur;
    maxLabel(cur);
    loadRates(cur);
    if (!$('cs-price').value || sim.price != null) {
      const cheapest = offers.filter(o => Number.isFinite(o.price)).sort((a, b) => a.price - b.price)[0];
      if (cheapest && !state.selectedOutbound) simOffer(cheapest);
    }
    showHint();
    updatePanel();
  });
  ['form:passengers', 'form:applied', 'form:change'].forEach(ev => on(ev, () => updateGroup()));
  updatePanel();
}
