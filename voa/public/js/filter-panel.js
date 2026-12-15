// filter-panel.js — grupo "Filtros" (itens 29–38). 100% client-side: nenhum filtro gasta consulta.
//
//  29 faixa de preço (slider duplo, min/max dos resultados)
//  30 alianças (Star Alliance / oneworld / SkyTeam — mapa embutido por IATA e nome)
//  31 lista de companhias dos resultados (contagem + menor preço, botão "só")
//  32 aeroportos de conexão (desmarque para evitar)
//  33 conexão mínima e máxima (slider duplo)
//  34 "sem troca de aeroporto" e "sem madrugada" (00:00–05:59)
//  35 CO₂: só abaixo do típico / máximo em kg
//  36 conforto: espaço para as pernas (cm), Wi-Fi, tomada/USB, vídeo (texto das extensões pt/en/es)
//  37 só com mala despachada incluída (texto do provedor ou "Onde comprar"; modo estrito exclui "não informado")
//  38 selos automáticos: Mais barato / Mais rápido / Melhor custo-benefício
// Também: contador de filtros ativos, "Limpar filtros", barra de ordenação acima dos resultados e,
// no celular, o painel vira bottom sheet (botão flutuante "Filtros", arrastar para fechar).
//
// Pure logic: js/lib/filter-core.js (unit-tested).
import { $, esc, money } from './util.js';
import { state, on, emit } from './state.js';
import { t } from './i18n.js';
import { registerFilter } from './filters.js';
import { registerCardSlot, registerRenderHook } from './results.js';
import { bookingResult } from './booking.js';
import {
  ALLIANCE_LABELS, allianceOf, airlinesOf, airlineStats, layoverStats, layoverMinutes, airportChanges,
  hasRedEye, comfort, co2Kg, belowTypical, bagStatus, computeBadges, passes, activeCount, DEFAULTS,
} from './lib/filter-core.js';

const T = (k, fb, v) => t('flt.' + k, fb, v);
const MOBILE = '(max-width: 700px)';
const LEGROOM = [72, 74, 76, 79, 81, 86];

let builtFor = null;        // offers array the dynamic controls were built for
let settings = { ...DEFAULTS };
let hasFlights = false;
let bounds = null;          // {price:[a,b,step], lay:[a,b], co2:[a,b]}
let badgeCache = { list: null, map: new Map() };
let lastFocus = null;

const bagExtra = o => bookingResult(o?.bookingToken)?.baggage || [];
const curOf = () => state.offers.find(o => o.currency)?.currency || state.lastResponse?.currency || 'BRL';
const fmtMoney = v => money(v, curOf());
export function fmtDur(m) {
  if (!Number.isFinite(m)) return '';
  const h = Math.floor(m / 60), r = Math.round(m % 60);
  return h ? `${h}h${r ? String(r).padStart(2, '0') : ''}` : `${r} min`;
}
const niceStep = span => {
  const raw = Math.max(1, span / 60);
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map(x => x * p).find(x => x >= raw) || p * 10;
};

/* ------------------------------------------------------------------ */
/* markup                                                              */
/* ------------------------------------------------------------------ */

function chip(id, label, icon = '', extra = '') {
  return `<label class="fp-chip" ${extra}><input type="checkbox" id="${id}"><span>${icon ? `<span aria-hidden="true">${icon}</span> ` : ''}${esc(label)} <small class="fp-n" data-n="${id}"></small></span></label>`;
}

function group(key, title, body, open = false) {
  return `<details class="fp-group" data-g="${key}" ${open ? 'open' : ''}>
    <summary><span>${esc(title)}</span><span class="fp-dot" aria-hidden="true"></span></summary>
    <div class="fp-body">${body}</div></details>`;
}

function dualRange(id, label) {
  return `<div class="dr" id="${id}" data-fgroup="${id}" role="group" aria-label="${esc(label)}">
    <div class="dr-vals"><output class="dr-lo-out"></output><output class="dr-hi-out"></output></div>
    <div class="dr-track"><div class="dr-fill"></div>
      <input type="range" class="dr-lo" aria-label="${esc(label)}: ${esc(T('min', 'mínimo'))}" data-fgroup="${id}">
      <input type="range" class="dr-hi" aria-label="${esc(label)}: ${esc(T('max', 'máximo'))}" data-fgroup="${id}">
    </div></div>`;
}

function panelHtml() {
  return `<div class="fp" id="fp">
    <div class="fp-quick" role="group" aria-label="${esc(T('quick', 'Filtros rápidos'))}">
      ${chip('fp-noredeye', T('noRedEye', 'Sem madrugada'), '🌙', `title="${esc(T('noRedEyeT', 'Esconde voos que saem ou chegam entre 00:00 e 05:59'))}"`)}
      ${chip('fp-noswitch', T('noSwitch', 'Sem troca de aeroporto'), '🔁', `title="${esc(T('noSwitchT', 'Esconde conexões em que o próximo voo sai de outro aeroporto'))}"`)}
      ${chip('fp-bag', T('bag', 'Mala despachada incluída'), '🧳')}
      ${chip('fp-co2below', T('co2Below', 'CO₂ abaixo do típico'), '🌱')}
    </div>
    ${group('price', T('price', 'Preço'), `${dualRange('fp-price', T('price', 'Preço'))}<p class="fp-empty" data-empty="price" hidden>${esc(T('priceOne', 'Todos os resultados têm o mesmo preço.'))}</p>`, true)}
    ${group('stops', T('stopsG', 'Paradas e conexões'), `
      <div data-slot="stops"></div>
      <div class="fp-sub" data-flight-only>
        <h4>${esc(T('layTime', 'Tempo de conexão'))}</h4>
        ${dualRange('fp-lay', T('layTime', 'Tempo de conexão'))}
        <p class="fp-empty" data-empty="lay" hidden>${esc(T('layNone', 'Sem conexões nesta busca.'))}</p>
      </div>
      <div class="fp-sub" data-flight-only>
        <h4>${esc(T('layAirports', 'Aeroportos de conexão'))} <small class="muted">${esc(T('uncheckToAvoid', 'desmarque para evitar'))}</small></h4>
        <div class="fp-list" id="fp-layovers" data-fgroup="fp-layovers"></div>
      </div>
      <div data-slot="via"></div>`, true)}
    ${group('airlines', T('airlinesG', 'Companhias'), `
      <div class="fp-chips" role="group" aria-label="${esc(T('alliances', 'Alianças'))}">
        ${Object.entries(ALLIANCE_LABELS).map(([k, v]) => `<label class="fp-chip"><input type="checkbox" name="fp-alliance" value="${k}" data-fgroup="fp-alliance"><span>${esc(v)} <small class="fp-n" data-n="al-${k}"></small></span></label>`).join('')}
      </div>
      <p class="tiny muted">${esc(T('allianceHint', 'Aliança: todos os trechos precisam ser de companhias da aliança escolhida.'))}</p>
      <div class="fp-list-head"><span>${esc(T('airlinesList', 'Companhias nos resultados'))}</span><button type="button" class="fp-link" id="fp-airlines-all">${esc(T('all', 'Todas'))}</button></div>
      <div class="fp-list" id="fp-airlines" data-fgroup="fp-airlines"></div>
      <div data-slot="airline"></div>`, true)}
    ${group('times', T('timesG', 'Horários'), `<div class="fp-grid" data-slot="times"></div>`)}
    ${group('comfort', T('comfortG', 'Conforto a bordo'), `
      <label class="fp-field">${esc(T('legroom', 'Espaço mínimo para as pernas'))}
        <select id="fp-legroom"><option value="" selected>${esc(T('any', 'Qualquer'))}</option>${LEGROOM.map(v => `<option value="${v}">${v} cm ${esc(T('orMore', 'ou mais'))} (${(v / 2.54).toFixed(0)}")</option>`).join('')}</select></label>
      <div class="fp-chips">
        ${chip('fp-wifi', 'Wi-Fi', '📶')}
        ${chip('fp-power', T('power', 'Tomada/USB'), '🔌')}
        ${chip('fp-video', T('video', 'Vídeo/streaming'), '🎬')}
      </div>
      <p class="tiny muted">${esc(T('comfortHint', 'Vale para todos os trechos. Segundo as informações do Google Flights; pode mudar com a aeronave.'))}</p>
      <div data-slot="aircraft"></div>`)}
    ${group('bags', T('bagsG', 'Bagagem'), `
      <label class="fp-check"><input type="checkbox" id="fp-bagstrict"> <span>${esc(T('bagStrict', 'Modo estrito: esconder quando a bagagem não for informada'))}</span></label>
      <p class="tiny muted" id="fp-bag-info"></p>`)}
    ${group('co2', T('co2G', 'Emissões de CO₂'), `
      <label class="fp-field">${esc(T('co2Max', 'Máximo por passageiro'))} <output id="fp-co2max-out"></output>
        <input type="range" id="fp-co2max" data-fgroup="fp-co2max"></label>
      <p class="fp-empty" data-empty="co2" hidden>${esc(T('co2None', 'O provedor não informou emissões nesta busca.'))}</p>
      <p class="tiny muted">${esc(T('co2Hint', 'Emissões estimadas pelo Google Flights para este voo; "típico" é a média da rota.'))}</p>`)}
  </div>`;
}

/* ------------------------------------------------------------------ */
/* dual range                                                          */
/* ------------------------------------------------------------------ */

function setupRange(id, min, max, step, format) {
  const box = $(id);
  if (!box) return;
  const lo = box.querySelector('.dr-lo'), hi = box.querySelector('.dr-hi');
  for (const el of [lo, hi]) {
    el.min = String(min); el.max = String(max); el.step = String(step);
  }
  lo.setAttribute('value', String(min)); lo.value = String(min);
  hi.setAttribute('value', String(max)); hi.value = String(max);
  box._format = format;
  paintRange(box);
}

function paintRange(box) {
  const lo = box.querySelector('.dr-lo'), hi = box.querySelector('.dr-hi');
  const min = +lo.min, max = +lo.max, span = Math.max(1, max - min);
  const a = ((+lo.value - min) / span) * 100, b = ((+hi.value - min) / span) * 100;
  box.querySelector('.dr-fill').style.cssText = `left:${a}%;right:${100 - b}%`;
  const f = box._format || String;
  box.querySelector('.dr-lo-out').textContent = f(+lo.value);
  box.querySelector('.dr-hi-out').textContent = f(+hi.value);
  lo.setAttribute('aria-valuetext', f(+lo.value));
  hi.setAttribute('aria-valuetext', f(+hi.value));
  box.classList.toggle('active', +lo.value > min || +hi.value < max);
  // keep the thumb that was moved last on top when they meet
  lo.style.zIndex = +lo.value >= max - (+lo.step || 1) ? '3' : '';
}

function rangeValue(id) {
  const box = $(id);
  if (!box || box.closest('[hidden]')) return [null, null];
  const lo = box.querySelector('.dr-lo'), hi = box.querySelector('.dr-hi');
  if (lo.disabled) return [null, null];
  return [+lo.value > +lo.min ? +lo.value : null, +hi.value < +hi.max ? +hi.value : null];
}

/* ------------------------------------------------------------------ */
/* dynamic controls (rebuilt for each new result list)                 */
/* ------------------------------------------------------------------ */

function rebuild(offers) {
  builtFor = offers;
  badgeCache = { list: null, map: new Map() };
  const flights = offers.filter(o => o.kind === 'flight');
  hasFlights = flights.length > 0;
  document.querySelectorAll('#fp [data-flight-only], #fp .fp-group[data-g="comfort"], #fp .fp-group[data-g="bags"], #fp .fp-group[data-g="co2"]')
    .forEach(el => { el.hidden = !hasFlights; });
  for (const id of ['fp-noredeye', 'fp-noswitch', 'fp-bag', 'fp-co2below']) $(id).closest('.fp-chip').hidden = !hasFlights;

  // 29 price
  const prices = offers.map(o => o.price).filter(Number.isFinite);
  const pMin = prices.length ? Math.min(...prices) : 0, pMax = prices.length ? Math.max(...prices) : 0;
  const step = niceStep(pMax - pMin);
  const a = Math.floor(pMin / step) * step, b = Math.ceil(pMax / step) * step;
  setupRange('fp-price', a, Math.max(b, a + step), step, fmtMoney);
  const flat = prices.length < 2 || pMin === pMax;
  $('fp-price').querySelectorAll('input').forEach(i => { i.disabled = flat; });
  $('fp-price').hidden = flat;
  document.querySelector('[data-empty="price"]').hidden = !flat || !prices.length;

  // 33 layover range (15-min steps)
  const lays = flights.flatMap(o => (o.layovers || []).map(l => l.duration)).filter(Number.isFinite);
  const lMax = lays.length ? Math.ceil(Math.max(...lays) / 15) * 15 : 0;
  const lMin = lays.length ? Math.floor(Math.min(...lays) / 15) * 15 : 0;
  setupRange('fp-lay', lMin, Math.max(lMax, lMin + 15), 15, fmtDur);
  $('fp-lay').hidden = !lays.length;
  document.querySelector('[data-empty="lay"]').hidden = !!lays.length;

  // 31 airlines
  const logos = new Map();
  for (const o of offers) for (const s of o.segments || []) if (s.airline && s.logo && !logos.has(s.airline)) logos.set(s.airline, s.logo);
  const stats = airlineStats(offers);
  $('fp-airlines').innerHTML = stats.length ? stats.map(r => {
    const al = allianceOf({ airline: r.name, flight: offers.flatMap(o => o.segments || []).find(s => s.airline === r.name)?.flight });
    const logo = logos.get(r.name);
    return `<div class="fp-row"><label><input type="checkbox" checked value="${esc(r.name)}" data-fgroup="fp-airlines">
      ${logo && /^(data:image\/|https:\/\/)/.test(logo) ? `<img src="${esc(logo)}" alt="" width="20" height="20" loading="lazy">` : '<span class="fp-logo-ph" aria-hidden="true">✈</span>'}
      <span class="fp-txt"><span class="fp-name">${esc(r.name)}</span>
      <small class="fp-meta">${esc(r.count === 1 ? T('oneFlight', '1 voo') : T('nFlights', '{n} voos', { n: r.count }))} · ${esc(T('from', 'a partir de'))} ${Number.isFinite(r.min) ? esc(fmtMoney(r.min)) : '—'}${al ? ` · ${esc(ALLIANCE_LABELS[al])}` : ''}</small></span></label>
      <button type="button" class="fp-only" data-only="${esc(r.name)}" aria-label="${esc(T('onlyA', 'Só {a}', { a: r.name }))}">${esc(T('only', 'só'))}</button></div>`;
  }).join('') : `<p class="fp-empty">${esc(T('noAirlines', 'Companhias não informadas.'))}</p>`;

  // 32 connection airports
  const ls = layoverStats(flights);
  $('fp-layovers').innerHTML = ls.length ? ls.map(r => `<div class="fp-row"><label><input type="checkbox" checked value="${esc(r.id)}" data-fgroup="fp-layovers">
    <span class="fp-txt"><span class="fp-name"><b class="fp-code">${esc(r.id)}</b> <small class="fp-meta">· ${esc(r.count === 1 ? T('oneFlight', '1 voo') : T('nFlights', '{n} voos', { n: r.count }))}</small></span>
    <small class="fp-meta fp-ell" title="${esc(r.name || '')}">${esc(r.name || '')}</small></span></label></div>`).join('')
    : `<p class="fp-empty">${esc(T('directOnly', 'Só voos diretos nesta busca.'))}</p>`;

  // 35 CO2 max
  const kgs = flights.map(co2Kg).filter(Number.isFinite);
  const co2 = $('fp-co2max');
  const kMin = kgs.length ? Math.floor(Math.min(...kgs) / 10) * 10 : 0, kMax = kgs.length ? Math.ceil(Math.max(...kgs) / 10) * 10 : 0;
  co2.min = String(kMin); co2.max = String(Math.max(kMax, kMin + 10)); co2.step = '10';
  co2.setAttribute('value', co2.max); co2.value = co2.max;
  co2.disabled = !kgs.length;
  co2.closest('label').hidden = !kgs.length;
  document.querySelector('[data-empty="co2"]').hidden = !!kgs.length;
  paintCo2();

  // counts on chips (each criterion alone over the current list)
  const count = pred => offers.filter(pred).length;
  const setN = (id, n) => { const el = document.querySelector(`#fp [data-n="${id}"]`); if (el) el.textContent = `(${n})`; };
  setN('fp-noredeye', count(o => o.kind === 'flight' && hasRedEye(o) === false));
  setN('fp-noswitch', count(o => o.kind === 'flight' && !airportChanges(o).length));
  setN('fp-bag', count(o => o.kind === 'flight' && bagStatus(o, bagExtra(o)) === 'included'));
  setN('fp-co2below', count(o => belowTypical(o) === true));
  setN('fp-wifi', count(o => o.kind === 'flight' && comfort(o).wifi === true));
  setN('fp-power', count(o => o.kind === 'flight' && comfort(o).power === true));
  setN('fp-video', count(o => o.kind === 'flight' && comfort(o).video === true));
  for (const k of Object.keys(ALLIANCE_LABELS)) setN('al-' + k, count(o => o.segments?.length && o.segments.every(s => allianceOf(s) === k)));
  bagInfo();
}

function bagInfo() {
  const flights = (builtFor || []).filter(o => o.kind === 'flight');
  const st = flights.map(o => bagStatus(o, bagExtra(o)));
  const n = k => st.filter(x => x === k).length;
  const el = $('fp-bag-info');
  if (el) el.textContent = T('bagInfo', 'Nesta busca: {inc} com mala incluída, {none} sem, {unk} não informado. Fora do modo estrito, "não informado" continua na lista com o aviso "bagagem a confirmar".', { inc: n('included'), none: n('none'), unk: n('unknown') });
  $('fp-bagstrict').disabled = !$('fp-bag').checked;
}

function paintCo2() {
  const co2 = $('fp-co2max');
  const v = +co2.value, max = +co2.max;
  $('fp-co2max-out').textContent = co2.disabled ? '' : v >= max ? T('noLimit', 'sem limite') : T('upToKg', 'até {n} kg', { n: v });
  co2.setAttribute('aria-valuetext', $('fp-co2max-out').textContent);
}

/* ------------------------------------------------------------------ */
/* settings, counter, clear                                            */
/* ------------------------------------------------------------------ */

function readSettings() {
  const on_ = id => !!$(id)?.checked;
  const [priceMin, priceMax] = rangeValue('fp-price');
  const [layoverMin, layoverMax] = hasFlights ? rangeValue('fp-lay') : [null, null];
  const co2 = $('fp-co2max');
  const s = {
    ...DEFAULTS,
    priceMin, priceMax,
    alliances: [...document.querySelectorAll('#fp input[name="fp-alliance"]:checked')].map(i => i.value),
    airlinesOff: [...document.querySelectorAll('#fp-airlines input:not(:checked)')].map(i => i.value),
  };
  if (hasFlights) {
    Object.assign(s, {
      layoversOff: [...document.querySelectorAll('#fp-layovers input:not(:checked)')].map(i => i.value),
      layoverMin, layoverMax,
      noAirportChange: on_('fp-noswitch'), noRedEye: on_('fp-noredeye'),
      co2Below: on_('fp-co2below'),
      co2MaxKg: !co2.disabled && +co2.value < +co2.max ? +co2.value : null,
      legroomMin: $('fp-legroom').value ? +$('fp-legroom').value : null,
      wifi: on_('fp-wifi'), power: on_('fp-power'), video: on_('fp-video'),
      bagIncluded: on_('fp-bag'), bagStrict: on_('fp-bag') && on_('fp-bagstrict'),
    });
  }
  return s;
}

const isDefault = el => {
  if (el.type === 'checkbox' || el.type === 'radio') return el.checked === el.defaultChecked;
  if (el.tagName === 'SELECT') {
    const def = [...el.options].findIndex(o => o.defaultSelected);
    return el.selectedIndex === (def < 0 ? 0 : def);
  }
  return el.value === el.defaultValue;
};

/** Controls created by this module (counted through activeCount(settings)). */
const own = el => el.id.startsWith('fp-') || 'fgroup' in el.dataset || el.name === 'fp-alliance';

/** Core controls + #filters-extra (others' filters) that are not at their default. */
function otherActive() {
  const els = [...document.querySelectorAll('#filters input, #filters select')]
    .filter(el => !own(el) && el.id !== 'sort' && !el.closest('[hidden]') && !el.dataset.fignore);
  return els.filter(el => !el.disabled && !isDefault(el)).length;
}

export function activeFilters() { return activeCount(settings) + otherActive(); }

function updateCounter() {
  const n = activeFilters();
  for (const el of document.querySelectorAll('.flt-count')) { el.textContent = String(n); el.hidden = !n; }
  $('filters-clear').disabled = !n;
  const vis = state.visible?.length ?? 0;
  $('filters-apply').textContent = vis === 1 ? T('seeOne', 'Ver 1 voo') : T('seeN', 'Ver {n} voos', { n: vis });
  // active dot per group
  document.querySelectorAll('#filters .fp-group').forEach(g => {
    const act = [...g.querySelectorAll('input, select')].some(el => !el.disabled && !el.dataset.fignore && !el.closest('[hidden]') && !isDefault(el));
    g.classList.toggle('active', act);
  });
}

export function clearFilters() {
  for (const el of document.querySelectorAll('#filters input, #filters select')) {
    if (el.id === 'sort' || el.dataset.fignore) continue;
    if (el.type === 'checkbox' || el.type === 'radio') el.checked = el.defaultChecked;
    else if (el.tagName === 'SELECT') {
      const def = [...el.options].findIndex(o => o.defaultSelected);
      el.selectedIndex = def < 0 ? 0 : def;
    } else el.value = el.defaultValue;
  }
  document.querySelectorAll('#fp .dr').forEach(paintRange);
  paintCo2();
  bagInfo();
  emit('filters:change', {});
}

/* ------------------------------------------------------------------ */
/* card slots: badges (38) + info chips                                */
/* ------------------------------------------------------------------ */

const BADGES = {
  cheapest: ['fx-cheapest', '💸', () => T('bCheapest', 'Mais barato')],
  fastest: ['fx-fastest', '⚡', () => T('bFastest', 'Mais rápido')],
  best: ['fx-best', '⭐', () => T('bBest', 'Melhor custo-benefício')],
};

function badgesFor(o) {
  const list = state.visible || [];
  if (badgeCache.list !== list) badgeCache = { list, map: computeBadges(list) };
  return badgeCache.map.get(o) || [];
}

function badgeSlot(o) {
  return badgesFor(o).map(b => {
    const [cls, icon, label] = BADGES[b];
    return `<span class="fx-badge ${cls}" data-badge="${b}"><span aria-hidden="true">${icon}</span> ${esc(label())}</span>`;
  }).join('');
}

function infoSlot(o) {
  if (o.kind !== 'flight') return '';
  const out = [];
  for (const c of airportChanges(o)) {
    out.push(`<span class="fx-chip fx-warn" data-fx="switch" title="${esc(T('switchT', 'Você precisa ir de {a} para {b} por conta própria; reserve tempo e confira o transporte.', { a: c.arrive, b: c.depart }))}">🔁 ${esc(T('switch', 'Troca de aeroporto: {a} → {b}', { a: c.arrive, b: c.depart }))}</span>`);
  }
  if (hasRedEye(o)) out.push(`<span class="fx-chip" data-fx="redeye">🌙 ${esc(T('redEye', 'Madrugada'))}</span>`);
  const lm = layoverMinutes(o);
  if (lm?.some(m => m < 60)) out.push(`<span class="fx-chip fx-warn" data-fx="short">⏱ ${esc(T('shortLay', 'Conexão curta ({d})', { d: fmtDur(Math.min(...lm)) }))}</span>`);
  if (lm?.some(m => m >= 360)) out.push(`<span class="fx-chip" data-fx="long">🛋 ${esc(T('longLay', 'Conexão longa ({d})', { d: fmtDur(Math.max(...lm)) }))}</span>`);
  const bag = bagStatus(o, bagExtra(o));
  out.push(bag === 'included' ? `<span class="fx-chip fx-good" data-fx="bag">🧳 ${esc(T('bagIn', 'Mala despachada incluída'))}</span>`
    : bag === 'none' ? `<span class="fx-chip" data-fx="bag">🧳 ${esc(T('bagNo', 'Mala despachada não incluída'))}</span>`
      : `<span class="fx-chip fx-muted" data-fx="bag">🧳 ${esc(T('bagUnk', 'Bagagem a confirmar'))}</span>`);
  const kg = co2Kg(o);
  if (kg !== null) {
    const d = o.emissions?.diffPercent;
    const rel = Number.isFinite(d) && d !== 0 ? (d < 0 ? T('co2Less', '{p}% abaixo do típico', { p: -d }) : T('co2More', '{p}% acima do típico', { p: d })) : T('co2Typ', 'típico da rota');
    out.push(`<span class="fx-chip ${belowTypical(o) ? 'fx-good' : ''}" data-fx="co2">🌱 ${kg} kg CO₂ · ${esc(rel)}</span>`);
  }
  const c = comfort(o);
  const amen = [c.legroom ? `${c.legroom} cm` : '', c.wifi ? 'Wi-Fi' : '', c.power ? T('powerS', 'tomada') : '', c.video ? T('videoS', 'vídeo') : ''].filter(Boolean);
  if (amen.length) out.push(`<span class="fx-chip fx-muted" data-fx="comfort" title="${esc(T('comfortT', 'Disponível em todos os trechos (informação do Google Flights)'))}">💺 ${esc(amen.join(' · '))}</span>`);
  return `<div class="fx-chips">${out.join('')}</div>`;
}

/* ------------------------------------------------------------------ */
/* layout: header, toolbar, mobile bottom sheet                        */
/* ------------------------------------------------------------------ */

function moveCore() {
  const box = $('filters');
  const lbl = id => $(id)?.closest('label');
  const slot = name => box.querySelector(`[data-slot="${name}"]`);
  // sort -> toolbar above results
  const sortLbl = lbl('sort');
  const bar = document.createElement('div');
  bar.id = 'results-toolbar';
  bar.className = 'results-toolbar';
  $('results-panel').insertBefore(bar, $('results'));
  sortLbl.classList.add('rt-sort');
  bar.append(sortLbl);
  bar.insertAdjacentHTML('beforeend', `<button type="button" class="secondary rt-filters" id="rt-filters" aria-controls="filters">⚙︎ ${esc(T('title', 'Filtros'))} <span class="flt-count" hidden></span></button>`);
  $('sort').addEventListener('input', () => emit('filters:change', {}));
  // core controls into their groups
  slot('stops').append(lbl('stops'));
  slot('via').append(lbl('via'));
  slot('airline').append(lbl('airline'));
  lbl('airline').firstChild.textContent = T('airlineSearch', 'Buscar companhia (texto)');
  for (const id of ['early', 'late', 'arrEarly', 'arrLate', 'hours', 'night']) slot('times').append(lbl(id));
  slot('aircraft').append(lbl('aircraft'));
  // replaced by the price slider and the layover range
  for (const id of ['max', 'layover']) { const l = lbl(id); if (l) { l.hidden = true; l.classList.add('fp-legacy'); } }
  // others' filters (#filters-extra) go in an "Outros" group
  const fx = $('filters-extra');
  const other = document.createElement('details');
  other.className = 'fp-group';
  other.dataset.g = 'other';
  other.open = true;
  other.innerHTML = `<summary><span>${esc(T('other', 'Outros'))}</span><span class="fp-dot" aria-hidden="true"></span></summary><div class="fp-body"></div>`;
  other.querySelector('.fp-body').append(fx);
  $('fp').append(other);
  const syncOther = () => { other.hidden = !fx.children.length; };
  syncOther();
  new MutationObserver(syncOther).observe(fx, { childList: true });
}

function sheetSetup() {
  const box = $('filters');
  const mq = window.matchMedia(MOBILE);
  const backdrop = document.createElement('div');
  backdrop.className = 'fp-backdrop';
  backdrop.hidden = true;
  document.body.append(backdrop);
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.id = 'filters-fab';
  fab.className = 'flt-fab';
  fab.setAttribute('aria-controls', 'filters');
  fab.innerHTML = `<span aria-hidden="true">⚙︎</span> ${esc(T('title', 'Filtros'))} <span class="flt-count" hidden></span>`;
  document.body.append(fab);

  const isOpen = () => box.classList.contains('open');
  const apply = () => {
    const mobile = mq.matches;
    box.classList.toggle('sheet', mobile);
    if (mobile) {
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', String(isOpen()));
      box.setAttribute('aria-label', T('title', 'Filtros'));
      box.inert = !isOpen();
    } else {
      box.removeAttribute('role'); box.removeAttribute('aria-modal'); box.removeAttribute('aria-label');
      box.inert = false;
      box.classList.remove('open');
      document.body.classList.remove('fp-open');
      backdrop.hidden = true;
    }
    for (const b of [fab, $('rt-filters')]) b.setAttribute('aria-expanded', String(mobile && isOpen()));
  };
  const open = () => {
    if (!mq.matches) { box.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    lastFocus = document.activeElement;
    box.style.transform = '';
    box.classList.add('open');
    document.body.classList.add('fp-open');
    backdrop.hidden = false;
    apply();
    setTimeout(() => $('filters-close').focus({ preventScroll: true }), 30);
  };
  const close = () => {
    if (!isOpen()) return;
    box.style.transform = '';
    box.classList.remove('open');
    document.body.classList.remove('fp-open');
    backdrop.hidden = true;
    apply();
    (lastFocus && document.contains(lastFocus) ? lastFocus : fab).focus?.({ preventScroll: true });
  };
  fab.addEventListener('click', open);
  $('rt-filters').addEventListener('click', open);
  $('filters-close').addEventListener('click', close);
  $('filters-apply').addEventListener('click', close);
  backdrop.addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) close(); });
  mq.addEventListener?.('change', apply);
  apply();
  // enable the slide animation only after the first paint (no flash on load)
  requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('sheet-ready')));

  // drag the handle (or the header) down to close
  const handle = box.querySelector('.flt-head');
  let y0 = null, dy = 0;
  handle.addEventListener('pointerdown', e => {
    if (!isOpen() || e.target.closest('button')) return;
    y0 = e.clientY; dy = 0;
    box.classList.add('dragging');
    handle.setPointerCapture?.(e.pointerId);
  });
  handle.addEventListener('pointermove', e => {
    if (y0 === null) return;
    dy = Math.max(0, e.clientY - y0);
    box.style.transform = `translateY(${dy}px)`;
  });
  const end = () => {
    if (y0 === null) return;
    y0 = null;
    box.classList.remove('dragging');
    if (dy > 90) close(); else box.style.transform = '';
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

/* ------------------------------------------------------------------ */

export function init() {
  const box = $('filters');
  if (!box) return;
  const h2 = box.querySelector('h2');
  const head = document.createElement('div');
  head.className = 'flt-head';
  head.innerHTML = `<span class="flt-handle" aria-hidden="true"></span>
    <h2>${esc(T('title', 'Filtros'))} <span class="flt-count" hidden></span></h2>
    <button type="button" class="fp-link" id="filters-clear" disabled>${esc(T('clear', 'Limpar filtros'))}</button>
    <button type="button" class="flt-close" id="filters-close" aria-label="${esc(T('close', 'Fechar filtros'))}">✕</button>`;
  h2.replaceWith(head);
  head.insertAdjacentHTML('afterend', panelHtml());
  const note = box.querySelector(':scope > small');
  if (note) $('fp').after(note);
  box.insertAdjacentHTML('beforeend', `<div class="flt-foot"><button type="button" class="secondary" id="filters-clear2">${esc(T('clearShort', 'Limpar'))}</button><button type="button" id="filters-apply">${esc(T('seeN', 'Ver {n} voos', { n: 0 }))}</button></div>`);
  moveCore();
  sheetSetup();
  document.body.classList.add('has-filter-panel');

  // interactions
  box.addEventListener('input', e => {
    const dr = e.target.closest('.dr');
    if (dr) {
      const lo = dr.querySelector('.dr-lo'), hi = dr.querySelector('.dr-hi');
      if (+lo.value > +hi.value) { if (e.target === lo) lo.value = hi.value; else hi.value = lo.value; }
      paintRange(dr);
    }
    if (e.target.id === 'fp-co2max') paintCo2();
    if (e.target.id === 'fp-bag') bagInfo();
  });
  box.addEventListener('click', e => {
    const only = e.target.closest('[data-only]');
    if (only) {
      document.querySelectorAll('#fp-airlines input').forEach(i => { i.checked = i.value === only.dataset.only; });
      emit('filters:change', {});
    }
    if (e.target.closest('#fp-airlines-all')) {
      document.querySelectorAll('#fp-airlines input').forEach(i => { i.checked = true; });
      emit('filters:change', {});
    }
  });
  $('filters-clear').addEventListener('click', clearFilters);
  $('filters-clear2').addEventListener('click', clearFilters);

  registerRenderHook(offers => {
    if (offers !== builtFor) rebuild(offers);
    settings = readSettings();
  });
  registerFilter('filter-panel', o => passes(o, settings, { bagExtra }));
  registerCardSlot('badges', badgeSlot);
  registerCardSlot('body', infoSlot);

  on('results:rendered', ({ total }) => {
    document.body.classList.toggle('has-results', total > 0);
    updateCounter();
  });
  on('booking:done', ({ offer }) => {
    bagInfo();
    // the sellers' baggage info may change the list (filter on) or just this card's chip
    if (settings.bagIncluded) { emit('filters:change', {}); return; }
    const art = document.querySelector(`#results article[data-index="${state.offers.indexOf(offer)}"]`);
    const chipEl = art?.querySelector('.fx-chips [data-fx="bag"]');
    const fresh = art && document.createRange().createContextualFragment(infoSlot(offer)).querySelector('[data-fx="bag"]');
    if (chipEl && fresh) chipEl.replaceWith(fresh);
  });
  updateCounter();
}
