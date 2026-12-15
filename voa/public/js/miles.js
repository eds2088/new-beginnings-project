// miles.js — "Milhas": everything about paying with miles/points.
//
//  #miles-panel (right column):
//   - Calculadora: 7 programs (LATAM Pass, Smiles, Azul Fidelidade (ex-TudoAzul),
//     TAP Miles&Go, AAdvantage, Iberia Plus/Avios, Flying Blue), cash vs miles verdict.
//     Keeps the original ids #miles #tax #rate #cash #mileResult and offer:compare prefill.
//   - Carteira: balances per program (localStorage voa:miles-wallet) -> "ao alcance"
//     pills on cards + filter in #filters-extra (award chart ESTIMATE by region/cabin).
//   - Preços reais em milhas: /api/awards (seats.aero when SEATS_AERO_KEY is set; else
//     501 + explanation). Never spends SerpApi quota.
//   - Buscar no programa: deep links to each program's award search (prefilled when the
//     URL format is known: LATAM, Smiles, Azul, AAdvantage; otherwise the program home).
//   - Valor do milheiro: editable value per 1,000 per program (voa:miles-values).
//   - Simulador: buying miles with bonus, transferring card points with bonus.
//  Cards (results.js slots): "Tenho o preço em milhas" -> inline form -> verdict
//  "Use milhas" / "Pague em dinheiro" + savings (voa:miles-quotes), estimated accrual
//  for the paid ticket, award estimate, program links. Every estimate says "estimativa".
// Pure logic: public/js/lib/miles-core.js (unit-tested in test/miles.test.js).
import { $, esc, money, store, debounce } from './util.js';
import { state, on } from './state.js';
import { t, pl, intlLocale } from './i18n.js';
import { api, serverText } from './api.js';
import { readQuery } from './form.js';
import { registerCardSlot, registerCardAction, render } from './results.js';
import { registerFilter } from './filters.js';
import { findAirport } from './catalog.js';
import { haversineKm } from './lib/airports.js';
import { payers, convert } from './lib/money-core.js';
import {
  PROGRAMS, getProgram, programValues, verdict, milesCost, reachable, tripAwardEstimate, bestEstimate,
  accrual, airlineCode, deepLink, buyMiles, transferPoints, worthIt, POINT_PROGRAMS, APPROX_FX_BRL, zone, REGION_NAMES,
} from './lib/miles-core.js';

const T = (k, f, v) => t('mi.' + k, f, v);
/** Singular/plural pick for T() strings (see pl() in i18n.js). */
const TP = (n, one, other) => pl(n, one, other);
const K = { values: 'voa:miles-values', wallet: 'voa:miles-wallet', quotes: 'voa:miles-quotes', sim: 'voa:miles-sim', calc: 'voa:miles-calc' };
const MAX_QUOTES = 60;

let values = programValues(store.get(K.values, {}) || {});
let wallet = sanitizeWallet(store.get(K.wallet, {}));
let quotes = store.get(K.quotes, {}) || {};
const openQuote = new Set();   // sigs with the inline form open
const openMore = new Set();    // sigs with "Milhas" details open
const awards = { status: null, loading: false, result: null, error: '', key: '' };

function sanitizeWallet(w) {
  const out = {};
  for (const p of PROGRAMS) { const n = Math.floor(Number(w?.[p.id])); if (n > 0) out[p.id] = n; }
  return out;
}

// ---------- formatting ----------
const int = n => Math.round(Number(n) || 0).toLocaleString(intlLocale());
const kMiles = n => (n >= 1000 ? T('thousand', '{n} mil', { n: (n / 1000).toLocaleString(intlLocale(), { maximumFractionDigits: 1 }) }) : int(n));
const dec = n => Number(n).toLocaleString(intlLocale(), { maximumFractionDigits: 2 });
/** Program unit ('milhas' | 'pontos' in miles-core data) in the UI language. */
const unitName = u => (u === 'pontos' ? T('unitPoints', 'pontos') : T('unitMiles', 'milhas'));
const brl = n => money(n, 'BRL');
const EST = () => `<span class="tag est">${esc(T('estimate', 'estimativa'))}</span>`;
const programOptions = sel => PROGRAMS.map(p => `<option value="${p.id}"${p.id === sel ? ' selected' : ''}>${esc(p.name)}${p.legacy ? ' (ex-' + esc(p.legacy) + ')' : ''}</option>`).join('');

// ---------- per-offer helpers ----------
const sig = o => (o.segments?.length ? o.segments.map(s => `${s.flight}@${s.depart}`).join('|') : `${o.kind}:${o.destination}:${o.date || ''}:${o.back || ''}`);

function airport(code) {
  let a = findAirport(code);
  if (a?.metro) a = findAirport(a.airports?.[0]);
  return a;
}
const ccOf = code => findAirport(code)?.cc || null;
const first = s => String(s || '').split(',')[0];

/** Endpoints and legs of the trip priced by this offer (round trips: there and back). */
function tripOf(o, q = state.lastQuery) {
  if (!q) return null;
  let legs;
  if (q.type === 'multi' && q.slices?.length > 1) {
    legs = q.slices.map(s => ({ a: first(s.origin), b: first(s.destination) }));
  } else {
    const a = o.segments?.[0]?.from || first(q.slices?.[0]?.origin);
    const b = o.segments?.length ? o.segments.at(-1).to : o.destination || first(q.slices?.[0]?.destination);
    if (state.selectedOutbound) legs = [{ a: b, b: a }, { a, b }]; // return options: segments go back
    else legs = q.type === 'round' ? [{ a, b }, { a: b, b: a }] : [{ a, b }];
  }
  const cc = legs.map(l => ({ from: ccOf(l.a), to: ccOf(l.b) }));
  if (cc.some(l => !l.from || !l.to)) return null;
  return { legs, cc, seats: payers(q).seats, cabin: q.cabin || 'economy', domestic: cc.every(l => l.from === 'BR' && l.to === 'BR') };
}

/** Value per 1,000 of a program expressed in `cur` (null when no exchange rate is known). */
function valueIn(id, cur) {
  const v = values[id];
  if (!cur || cur === 'BRL') return v;
  for (const base of [cur, 'BRL']) {
    const tbl = store.get('voa:rates:' + base)?.data;
    const r = convert(v, 'BRL', cur, tbl);
    if (r != null) return r;
  }
  return null;
}
function fxTable(cur) {
  // BRL per unit of USD/EUR/cur, from cached /api/rates tables when available.
  const fx = { ...APPROX_FX_BRL };
  for (const base of [cur, 'BRL']) {
    const tbl = store.get('voa:rates:' + base)?.data;
    for (const c of new Set([cur, 'USD', 'EUR'])) {
      const r = convert(1, c, 'BRL', tbl);
      if (r != null) fx[c] = r;
    }
  }
  return fx;
}

function reachFor(o) {
  if (o.kind === 'cache' || !Object.keys(wallet).length) return [];
  const tr = tripOf(o);
  return tr ? reachable(wallet, tr.cc, { cabin: tr.cabin, seats: tr.seats }) : [];
}

function accrualFor(o) {
  if (o.kind !== 'flight' || !o.segments?.length) return [];
  const tr = tripOf(o);
  const segs = o.segments.map(s => {
    const A = airport(s.from), B = airport(s.to);
    return { code: airlineCode(s.flight), km: A && B ? haversineKm(A.lat, A.lon, B.lat, B.lon) : 0 };
  });
  const seats = tr?.seats || 1;
  const cur = o.currency || 'BRL';
  // A round-trip price covers both directions but only one direction's segments are
  // listed: estimate this direction with half the fare, then assume a similar other way.
  const dirs = state.lastQuery?.type === 'round' ? 2 : 1;
  return accrual(segs, {
    pricePerPerson: o.price / seats / dirs, currency: cur, cabin: tr?.cabin || 'economy',
    domestic: tr?.domestic ?? false, fx: fxTable(cur), values,
  }).map(a => ({ ...a, units: a.units * dirs, brl: a.brl * dirs, dirs }));
}

function quoteVerdict(o) {
  const q = quotes[sig(o)];
  if (!q || !(q.miles > 0)) return null;
  const cur = o.currency || 'BRL';
  const v = valueIn(q.program, cur);
  if (v == null) return { error: T('noRate', 'Sem cotação para converter o valor do milheiro para {c}. Pesquise em reais ou aguarde a conversão.', { c: cur }) };
  const r = verdict({ cash: o.price, miles: q.miles, taxes: q.taxes || 0, valuePerThousand: v });
  return r && { ...r, cur, program: q.program };
}

// ---------- card slots ----------
function badge(o) {
  if (o.kind === 'cache') return '';
  return `<span class="mi-badge">${badgeInner(o)}</span>`;
}
function badgeInner(o) {
  const out = [];
  const v = quoteVerdict(o);
  if (v && !v.error) {
    out.push(v.choice === 'miles' ? `<span class="mi-pill mi-use">${esc(T('useMiles', 'Use milhas'))}</span>`
      : v.choice === 'cash' ? `<span class="mi-pill mi-cash">${esc(T('payCash', 'Pague em dinheiro'))}</span>`
        : `<span class="mi-pill">${esc(T('tie', 'Empate milhas × dinheiro'))}</span>`);
  }
  const r = reachFor(o);
  if (r.length) out.push(`<span class="mi-pill mi-reach" title="${esc(T('reachTitle', 'Suas milhas cobrem a estimativa de tabela em: {p}', { p: r.map(x => x.name).join(', ') }))}">✓ ${esc(T('reach', 'Dá com suas milhas'))}</span>`);
  return out.join('');
}

function verdictHtml(o) {
  const v = quoteVerdict(o);
  if (!v) return '';
  if (v.error) return `<p class="tiny muted">${esc(v.error)}</p>`;
  const p = getProgram(v.program);
  const q = quotes[sig(o)];
  const head = v.choice === 'miles'
    ? `<b class="mi-v-title">${esc(T('useMiles', 'Use milhas'))}</b> · ${esc(T('save', 'economia de {v}', { v: money(v.savings, v.cur) }))}`
    : v.choice === 'cash'
      ? `<b class="mi-v-title">${esc(T('payCash', 'Pague em dinheiro'))}</b> · ${esc(T('saveCash', 'as milhas valem {v} a mais', { v: money(v.savings, v.cur) }))}`
      : `<b class="mi-v-title">${esc(T('tie', 'Empate milhas × dinheiro'))}</b>`;
  return `<div class="mi-verdict mi-${v.choice}" role="status">
    <p>${head}</p>
    <p class="tiny">${esc(T('verdictLine', '{m} {u} {p} + {tx} de taxas ≈ {c} (milheiro a {r}) × {cash} em dinheiro. Você obteria {o} por milheiro.', {
      m: int(q.miles), u: unitName(p?.unit), p: p?.name || '', tx: money(q.taxes || 0, v.cur), c: money(v.milesCost, v.cur),
      r: money(valueIn(v.program, v.cur), v.cur), cash: money(o.price, v.cur), o: money(v.obtained, v.cur),
    }))}</p></div>`;
}

function quoteForm(o) {
  const q = quotes[sig(o)] || {};
  const tr = tripOf(o);
  const prog = q.program || 'latam';
  const id = 'mq' + Math.abs(hash(sig(o)));
  return `<div class="mi-quote" data-sig="${esc(sig(o))}">
    <p class="tiny muted">${esc(TP(tr?.seats || 1, T('quoteHelp.one', 'Cotou este voo no programa? Informe o total em milhas para {n} pessoa{rt} e as taxas.', { n: tr?.seats || 1, rt: state.lastQuery?.type === 'round' && !state.selectedOutbound ? T('rt', ', ida e volta') : '' }), T('quoteHelp', 'Cotou este voo no programa? Informe o total em milhas para {n} pessoas{rt} e as taxas.', { n: tr?.seats || 1, rt: state.lastQuery?.type === 'round' && !state.selectedOutbound ? T('rt', ', ida e volta') : '' })))}</p>
    <div class="mi-qfields">
      <label for="${id}-p">${esc(T('program', 'Programa'))}<select id="${id}-p" data-mq="program">${programOptions(prog)}</select></label>
      <label for="${id}-m">${esc(T('milesTotal', 'Milhas (total)'))}<input id="${id}-m" data-mq="miles" type="number" min="0" step="500" inputmode="numeric" value="${q.miles || ''}" placeholder="ex.: 90000"></label>
      <label for="${id}-t">${esc(T('taxes', 'Taxas ({c})', { c: o.currency || 'BRL' }))}<input id="${id}-t" data-mq="taxes" type="number" min="0" step="0.01" inputmode="decimal" value="${q.taxes ?? ''}" placeholder="0"></label>
    </div>
    <div class="mi-v-slot">${verdictHtml(o)}</div>
    ${q.miles ? `<button type="button" class="secondary small" data-action="miles-clear">${esc(T('clear', 'Apagar cotação'))}</button>` : ''}
  </div>`;
}

function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

function moreHtml(o) {
  const tr = tripOf(o);
  const acc = accrualFor(o);
  const est = tr && bestEstimate(tr.cc, { cabin: tr.cabin, seats: tr.seats, values });
  const reach = reachFor(o);
  const z = tr && zone(tr.cc[0].from, tr.cc[0].to);
  const realBest = awardBestFor(o);
  const summary = [
    acc[0] && T('sumAcc', 'acumula ~{n} {u}', { n: kMiles(acc[0].units * (tr?.seats || 1)), u: acc[0].name }),
    est && T('sumEst', 'resgate ~{n} {u}', { n: kMiles(est.need), u: est.name }),
  ].filter(Boolean).join(' · ') || T('sumNone', 'ver opções');
  const s = sig(o);
  const links = linksHtml(o, tr);
  return `<details class="mi-more" data-sig="${esc(s)}"${openMore.has(s) ? ' open' : ''}>
    <summary><span aria-hidden="true">◈</span> ${esc(T('milesWord', 'Milhas'))}: ${esc(summary)} ${EST()}</summary>
    <div class="mi-more-body">
      ${realBest ? realBestHtml(o, realBest, tr) : ''}
      ${acc.length ? `<div><h4>${esc(T('accTitle', 'Acúmulo estimado com a compra em dinheiro'))}</h4>
        <ul class="mi-list">${acc.slice(0, 4).map(a => `<li><span>${esc(a.name)}</span><b>~${esc(int(a.units * (tr?.seats || 1)))} ${esc(unitName(a.unit))}</b><small class="muted">≈ ${esc(brl(a.brl * (tr?.seats || 1)))}${a.credited < a.total ? ' · ' + esc(T('partial', '{c} de {t} trechos', { c: a.credited, t: a.total })) : ''}</small></li>`).join('')}</ul>
        <p class="tiny muted">${esc(TP(tr?.seats || 1, T('accNote.one', 'Regra prática para {n} pessoa{rt}, categoria básica e tarifa intermediária. Tarifas promocionais podem acumular menos (ou nada); confira a regra da tarifa.', { n: tr?.seats || 1, rt: acc[0].dirs > 1 ? T('rtAssumed', ', ida e volta (volta presumida parecida)') : '' }), T('accNote', 'Regra prática para {n} pessoas{rt}, categoria básica e tarifa intermediária. Tarifas promocionais podem acumular menos (ou nada); confira a regra da tarifa.', { n: tr?.seats || 1, rt: acc[0].dirs > 1 ? T('rtAssumed', ', ida e volta (volta presumida parecida)') : '' })))}</p></div>`
        : o.kind === 'flight' ? `<p class="tiny muted">${esc(T('accNone', 'Nenhum dos 7 programas acumula com estas companhias (pela nossa tabela).'))}</p>` : ''}
      ${tr ? `<div><h4>${esc(T('estTitle', 'Quanto custaria em milhas'))} ${EST()}</h4>
        ${estListHtml(tr, o)}
        <p class="tiny muted">${esc(((v) => TP(tr.seats, T('estNote.one', 'Tabela típica {z} ({cab}), {n} pessoa{rt}. Programas com preço dinâmico podem cobrar bem mais ou menos.', v), T('estNote', 'Tabela típica {z} ({cab}), {n} pessoas{rt}. Programas com preço dinâmico podem cobrar bem mais ou menos.', v)))({
          z: z ? z.split('-').map(r => REGION_NAMES[r]).join(' ↔ ') : '', cab: cabinName(tr.cabin), n: tr.seats, rt: tr.legs.length > 1 ? T('legsN', ', {n} trechos', { n: tr.legs.length }) : '',
        }))}</p></div>` : ''}
      ${reach.length ? `<p class="mi-reach-line">✓ ${esc(T('reachLine', 'Ao alcance da sua carteira: {p}', { p: reach.map(r => `${r.name} (${kMiles(r.need)} de ${kMiles(r.have)})`).join(', ') }))}</p>` : ''}
      ${links}
    </div>
  </details>`;
}

const cabinName = c => ({ economy: T('cabEco', 'econômica'), premium_economy: T('cabPrem', 'premium'), business: T('cabBiz', 'executiva'), first: T('cabFirst', 'primeira') }[c] || c);

function estListHtml(tr, o) {
  const cur = o.currency || 'BRL';
  const rows = PROGRAMS.map(p => {
    const need = tripAwardEstimate(p.id, tr.cc, { cabin: tr.cabin, seats: tr.seats });
    if (need == null) return null;
    const v = valueIn(p.id, cur);
    return { p, need, cost: v != null ? need * v / 1000 : null };
  }).filter(Boolean).sort((a, b) => (a.cost ?? Infinity) - (b.cost ?? Infinity));
  if (!rows.length) return `<p class="tiny muted">${esc(T('estNone', 'Sem estimativa para esta rota.'))}</p>`;
  return `<ul class="mi-list">${rows.map(r => {
    const cheaper = r.cost != null && r.cost < o.price;
    return `<li><span>${esc(r.p.name)}</span><b>~${esc(kMiles(r.need))}</b><small class="${cheaper ? 'good' : 'muted'}">${r.cost != null ? '≈ ' + esc(money(r.cost, cur)) + ' + ' + esc(T('taxesWord', 'taxas')) : ''}</small></li>`;
  }).join('')}</ul>`;
}

function linksHtml(o, tr) {
  const lq = linkQuery(o);
  if (!lq) return '';
  return `<div class="mi-links"><span class="tiny muted">${esc(T('searchIn', 'Buscar em milhas no programa:'))}</span>
    ${PROGRAMS.map(p => { const l = deepLink(p.id, lq); return `<a class="mi-chip" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" title="${esc(l.prefilled ? T('prefilled', 'Abre a busca de prêmios já preenchida') : T('home', 'Abre o site do programa (formato de link não público)'))}">${esc(p.name)}${l.prefilled ? '' : ' ⌂'} <span aria-hidden="true">↗</span></a>`; }).join('')}</div>`;
}

function linkQuery(o) {
  const q = state.lastQuery || readQuery({ quiet: true });
  if (!q) return null;
  const s = q.slices?.[0] || {};
  const p = payers(q);
  const isRound = q.type === 'round';
  const origin = first(s.origin);
  const dest = o?.kind === 'explore' ? o.destination : first(s.destination);
  const date = o?.kind === 'explore' && o.date ? o.date : s.departure_date;
  const back = o?.kind === 'explore' ? (o.back || null) : isRound ? q.back : null;
  return { origin, destination: dest, date, back, adults: p.adults, children: p.children, infants: p.lap + p.seat, cabin: q.cabin };
}

export function footer(o) {
  if (o.kind === 'cache' || !Number.isFinite(o.price)) return '';
  const s = sig(o);
  return `<div class="mi-slot" data-sig="${esc(s)}">
    ${openQuote.has(s) ? quoteForm(o) : quotes[s]?.miles ? `<div class="mi-v-slot">${verdictHtml(o)}</div>` : ''}
    ${moreHtml(o)}
  </div>`;
}

function actionBtn(o) {
  if (o.kind === 'cache' || !Number.isFinite(o.price)) return '';
  const s = sig(o);
  const has = quotes[s]?.miles > 0;
  return `<button type="button" class="secondary mi-btn" data-action="miles-quote" aria-expanded="${openQuote.has(s)}">${esc(has ? T('editQuote', 'Editar milhas') : T('haveQuote', 'Tenho o preço em milhas'))}</button>`;
}

function refreshCard(art) {
  const o = state.offers[+art.dataset.index];
  if (!o) return;
  const b = art.querySelector('.mi-badge');
  if (b) b.innerHTML = badgeInner(o);
  const v = art.querySelector('.mi-quote .mi-v-slot');
  if (v) v.innerHTML = verdictHtml(o);
}

function saveQuotes() {
  const keys = Object.keys(quotes);
  if (keys.length > MAX_QUOTES) keys.sort((a, b) => (quotes[a].at || 0) - (quotes[b].at || 0)).slice(0, keys.length - MAX_QUOTES).forEach(k => delete quotes[k]);
  store.set(K.quotes, quotes);
}

// ---------- real award prices (seats.aero) ----------
function awardKey(q) {
  const s = q?.slices?.[0];
  return s ? [s.origin, s.destination, s.departure_date, q.type === 'round' ? q.back : '', q.cabin].join('|') : '';
}
function awardBestFor(o) {
  const r = awards.result;
  if (!r || awards.key !== awardKey(state.lastQuery) || o.kind !== 'flight') return null;
  const out = r.outbound?.best || [];
  if (!out.length) return null;
  return { out, inb: r.inbound?.best || null };
}
function realBestHtml(o, best, tr) {
  const seats = tr?.seats || 1;
  const rows = best.out.slice(0, 3).map(a => {
    const back = best.inb?.find(b => b.source === a.source);
    const needBack = state.lastQuery?.type === 'round' && !state.selectedOutbound;
    if (needBack && !back) return null;
    const miles = (a.miles + (needBack ? back.miles : 0)) * seats;
    return { a, miles, taxes: a.taxes != null ? (a.taxes + (needBack ? back.taxes || 0 : 0)) * seats : null, cur: a.taxesCurrency };
  }).filter(Boolean);
  if (!rows.length) return '';
  return `<div><h4>${esc(T('realTitle', 'Preço real encontrado (seats.aero)'))}</h4><p class="tiny muted">${esc(TP(seats, T('realTotal.one', 'Total para {n} pessoa{rt}, com a menor tarifa de cada programa.', { n: seats, rt: state.lastQuery?.type === 'round' && !state.selectedOutbound ? T('rt', ', ida e volta') : '' }), T('realTotal', 'Total para {n} pessoas{rt}, com a menor tarifa de cada programa.', { n: seats, rt: state.lastQuery?.type === 'round' && !state.selectedOutbound ? T('rt', ', ida e volta') : '' })))}</p><ul class="mi-list">${rows.map(r => `<li><span>${esc(r.a.programName)}</span><b>${esc(int(r.miles))}</b><small>${r.taxes != null ? '+ ' + esc(money(r.taxes, r.cur)) : ''} ${r.a.program ? `<button type="button" class="link-btn" data-action="miles-use-award" data-src="${esc(r.a.source)}">${esc(T('useAward', 'usar no veredito'))}</button>` : ''}</small></li>`).join('')}</ul></div>`;
}

function useAward(o, btn) {
  const best = awardBestFor(o);
  const a = best?.out.find(x => x.source === btn.dataset.src);
  if (!a) return;
  const tr = tripOf(o);
  const seats = tr?.seats || 1;
  const needBack = state.lastQuery?.type === 'round' && !state.selectedOutbound;
  const back = needBack ? best.inb?.find(b => b.source === a.source) : null;
  const miles = (a.miles + (back?.miles || 0)) * seats;
  const taxesSrc = a.taxes != null ? (a.taxes + (back?.taxes || 0)) * seats : 0;
  const cur = o.currency || 'BRL';
  let taxes = taxesSrc;
  if (a.taxesCurrency && a.taxesCurrency !== cur) {
    let c = null;
    for (const base of [cur, a.taxesCurrency, 'BRL']) { c = convert(taxesSrc, a.taxesCurrency, cur, store.get('voa:rates:' + base)?.data); if (c != null) break; }
    taxes = c != null ? Math.round(c * 100) / 100 : 0;
  }
  if (!a.program) return;
  quotes[sig(o)] = { program: a.program, miles, taxes, at: Date.now(), from: 'seats.aero' };
  saveQuotes();
  openQuote.add(sig(o));
  render();
}

async function loadAwardStatus() {
  try {
    awards.status = await api('awards', undefined, { timeout: 8000 });
  } catch {
    awards.status = { enabled: false, reason: T('awardsDown', 'Consulta de preços reais em milhas indisponível neste servidor.') };
  }
  renderAwards();
}

function awardsSearchable() {
  const q = state.lastQuery;
  return q && q.mode !== 'br' && q.mode !== 'world' && q.mode !== 'all' && q.type !== 'multi' && q.provider !== 'cache' && q.slices?.[0]?.destination;
}

async function runAwards() {
  const q = state.lastQuery;
  if (!awardsSearchable() || awards.loading) return;
  const s = q.slices[0];
  awards.loading = true; awards.error = '';
  renderAwards();
  try {
    awards.result = await api('awards', {
      origin: s.origin.split(',').slice(0, 3).join(','), destination: s.destination.split(',').slice(0, 3).join(','),
      date: s.departure_date, back: q.type === 'round' ? q.back : null, cabin: q.cabin, flexDays: +($('aw-flex')?.value || 0),
    }, { timeout: 30000 });
    awards.key = awardKey(q);
  } catch (e) {
    awards.error = e.message;
    if (e.status === 501) awards.status = { enabled: false, reason: e.message, reasonCode: e.body?.code };
  } finally {
    awards.loading = false;
    renderAwards();
    if (state.offers.length) render();
  }
}

function awardRows(rows, lq) {
  if (!rows.length) return `<p class="tiny muted">${esc(T('awNone', 'Nenhuma disponibilidade em cache para estas datas.'))}</p>`;
  return `<ul class="aw-list">${rows.slice(0, 12).map(r => {
    const link = r.program ? deepLink(r.program, { ...lq, date: r.date, back: null }) : null;
    return `<li class="aw-row"><div><b>${esc(r.programName)}</b> <small class="muted">${esc(r.date.split('-').reverse().join('/'))} · ${esc(r.origin)}→${esc(r.destination)}${r.direct ? ' · ' + esc(T('direct', 'direto')) : ''}${r.seats ? ' · ' + esc(TP(r.seats, T('seatsLeft.one', '{n} assento', { n: r.seats }), T('seatsLeft', '{n} assentos', { n: r.seats }))) : ''}${r.airlines.length ? ' · ' + esc(r.airlines.join(', ')) : ''}</small></div>
      <div class="aw-price"><b>${esc(int(r.miles))}</b> <small>${esc(T('perPax', '/pessoa'))}</small>${r.taxes != null ? `<small>+ ${esc(money(r.taxes, r.taxesCurrency))}</small>` : ''}</div>
      ${link ? `<a class="mi-chip" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(T('issue', 'Emitir'))} ↗</a>` : ''}</li>`;
  }).join('')}</ul>`;
}

function renderAwards() {
  const box = $('mi-awards-body');
  if (!box) return;
  const st = awards.status;
  if (!st) { box.innerHTML = `<p class="tiny muted">${esc(T('awChecking', 'Verificando…'))}</p>`; return; }
  if (!st.enabled) {
    const reason = st.reasonCode ? serverText(st.reasonCode, st.reason) : st.reason;
    box.innerHTML = `<p class="mi-off">${esc(reason || T('awOff', 'Preços reais em milhas não estão ativados.'))}</p>
      <p class="tiny">${esc(T('awManual', 'Entrada manual: abra o programa pelos links, veja o preço e toque em "Tenho o preço em milhas" no voo para o veredito.'))}</p>`;
    return;
  }
  const q = state.lastQuery;
  if (!awardsSearchable()) {
    box.innerHTML = `<p class="tiny muted">${esc(T('awNeedSearch', 'Pesquise um destino específico (só ida ou ida e volta) para consultar a disponibilidade em milhas.'))}</p>`;
    return;
  }
  const fresh = awards.result && awards.key === awardKey(q);
  const calls = q.type === 'round' ? 2 : 1;
  const lq = linkQuery(null) || {};
  box.innerHTML = `<div class="aw-head">
      <label class="aw-flex">${esc(T('awFlex', 'Datas'))}<select id="aw-flex">${[0, 1, 2, 3].map(n => `<option value="${n}">${n ? TP(n, T('awFlexN.one', 'até +{n} dia', { n }), T('awFlexN', 'até +{n} dias', { n })) : T('awExact', 'data exata')}</option>`).join('')}</select></label>
      <button type="button" id="aw-run" ${awards.loading ? 'disabled' : ''}>${esc(awards.loading ? T('awLoading', 'Consultando…') : fresh ? T('awAgain', 'Atualizar') : T('awRun', 'Buscar preços reais em milhas'))}</button>
    </div>
    <p class="tiny muted">${esc(TP(calls, T('awCost.one', 'seats.aero: {n} consulta da cota diária do seats.aero; não usa a franquia SerpApi.', { n: calls }), T('awCost', 'seats.aero: {n} consultas da cota diária do seats.aero; não usa a franquia SerpApi.', { n: calls })))}</p>
    ${awards.error ? `<p class="tool-msg">${esc(awards.error)}</p>` : ''}
    ${fresh ? `<h4>${esc(T('awOut', 'Ida'))}</h4>${awardRows(awards.result.outbound.rows, lq)}
      ${awards.result.inbound ? `<h4>${esc(T('awIn', 'Volta'))}</h4>${awardRows(awards.result.inbound.rows, { ...lq, origin: lq.destination, destination: lq.origin })}` : ''}
      <p class="tiny muted">${esc(awards.result.note || '')}${awards.result.mock ? ' ' + esc(T('mock', '(dados de teste)')) : ''}</p>` : ''}`;
  $('aw-run')?.addEventListener('click', runAwards);
}

// ---------- panel ----------
function panelHtml() {
  const calc = store.get(K.calc, {}) || {};
  const sim = store.get(K.sim, {}) || {};
  return `<div class="mi-head"><h2>${esc(T('title', 'Milhas e pontos'))}</h2>
    <p class="tiny muted">${esc(T('lead', 'Dinheiro ou milhas? Tudo é calculado no seu aparelho. Valores de tabela são estimativas; o preço real é o que o programa mostrar.'))}</p></div>
  <div class="mi-grid">
    <div class="mt-block" id="mi-calc">
      <h3>${esc(T('calcTitle', 'Calculadora'))}</h3>
      <div class="cs-fields">
        <label>${esc(T('program', 'Programa'))}<select id="mile-program">${programOptions(calc.program || 'latam')}</select></label>
        <label>${esc(T('milesTotalCalc', 'Milhas totais'))}<input id="miles" type="number" min="0" step="500" inputmode="numeric"></label>
        <label>${esc(T('taxesBRL', 'Taxas (R$)'))}<input id="tax" type="number" min="0" value="0" inputmode="decimal"></label>
        <label>${esc(T('rate', 'Valor do milheiro (R$)'))}<input id="rate" type="number" min="0" step="0.5" inputmode="decimal"></label>
        <label>${esc(T('cash', 'Tarifa em dinheiro (R$)'))}<input id="cash" type="number" min="0" inputmode="decimal"></label>
      </div>
      <div id="mileResult" class="mi-calc-out muted" aria-live="polite">${esc(T('calcHint', 'Informe as milhas e a tarifa em dinheiro (ou toque em "Comparar com milhas" num voo).'))}</div>
      <small>${esc(T('calcNote', 'Valores digitados por você; o Voa não consulta preços em milhas sem o seats.aero.'))}</small>
    </div>
    <div class="mt-block" id="mi-wallet">
      <h3>${esc(T('walletTitle', 'Minha carteira'))}</h3>
      <div class="mw-list">${PROGRAMS.map(p => `<label class="mw-row"><span>${esc(p.name)}</span><input data-wallet="${p.id}" type="number" min="0" step="1000" inputmode="numeric" placeholder="0" value="${wallet[p.id] || ''}" aria-label="${esc(T('balanceOf', 'Saldo {p}', { p: p.name }))}"></label>`).join('')}</div>
      <p id="mw-reach" class="tiny" aria-live="polite"></p>
      <p class="tiny muted">${esc(T('walletNote', 'Saldos ficam só neste navegador. "Ao alcance" compara com a tabela típica de resgate ({e}).', { e: T('estimate', 'estimativa') }))}</p>
    </div>
    <div class="mt-block" id="mi-awards">
      <h3>${esc(T('awTitle', 'Preços reais em milhas'))}</h3>
      <div id="mi-awards-body"></div>
    </div>
    <div class="mt-block" id="mi-links-box">
      <h3>${esc(T('linksTitle', 'Buscar no programa'))}</h3>
      <div id="miles-links"></div>
    </div>
  </div>
  <details class="mi-fold" id="mi-values">
    <summary>${esc(T('valuesTitle', 'Valor do milheiro por programa'))}</summary>
    <p class="tiny muted">${esc(T('valuesNote', 'Quanto vale para você 1.000 milhas/pontos (R$). Sugestões de mercado aproximadas; edite à vontade.'))}</p>
    <div class="mv-list">${PROGRAMS.map(p => `<label class="mw-row"><span>${esc(p.name)}<small class="muted"> · ${esc(T('suggested', 'sugestão {v}', { v: brl(p.value) }))}</small></span><input data-value="${p.id}" type="number" min="1" max="999" step="0.5" inputmode="decimal" value="${values[p.id]}"></label>`).join('')}</div>
    <button type="button" class="secondary small" id="mv-reset">${esc(T('reset', 'Restaurar sugestões'))}</button>
  </details>
  <details class="mi-fold" id="mi-sim">
    <summary>${esc(T('simTitle', 'Simulador: comprar milhas e transferir pontos'))}</summary>
    <div class="mi-grid">
      <div class="mt-block" id="sim-buy">
        <h3>${esc(T('buyTitle', 'Comprar milhas com bônus'))}</h3>
        <div class="cs-fields">
          <label>${esc(T('program', 'Programa'))}<select id="sb-program">${programOptions(sim.sbProgram || 'smiles')}</select></label>
          <label>${esc(T('pricePerK', 'Preço por mil (R$)'))}<input id="sb-price" type="number" min="0" step="0.5" inputmode="decimal" value="${sim.sbPrice ?? 70}"></label>
          <label>${esc(T('discount', 'Desconto (%)'))}<input id="sb-disc" type="number" min="0" max="99" inputmode="decimal" value="${sim.sbDisc ?? 0}"></label>
          <label>${esc(T('bonus', 'Bônus (%)'))}<input id="sb-bonus" type="number" min="0" max="500" inputmode="decimal" value="${sim.sbBonus ?? 100}"></label>
          <label>${esc(T('qty', 'Comprar (milhas)'))}<input id="sb-qty" type="number" min="0" step="1000" inputmode="numeric" value="${sim.sbQty ?? 10000}"></label>
        </div>
        <output id="sb-out" class="mi-sim-out" aria-live="polite"></output>
      </div>
      <div class="mt-block" id="sim-transfer">
        <h3>${esc(T('trTitle', 'Transferir pontos do cartão'))}</h3>
        <div class="cs-fields">
          <label>${esc(T('from', 'De'))}<select id="st-from">${POINT_PROGRAMS.map(p => `<option value="${p.id}"${p.id === (sim.stFrom || 'livelo') ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
          <label>${esc(T('to', 'Para'))}<select id="st-to">${programOptions(sim.stTo || 'smiles')}</select></label>
          <label>${esc(T('pointCost', 'Custo de mil pontos (R$)'))}<input id="st-cost" type="number" min="0" step="0.5" inputmode="decimal" value="${sim.stCost ?? 35}"></label>
          <label>${esc(T('ratio', 'Milhas por ponto'))}<input id="st-ratio" type="number" min="0.01" step="0.01" inputmode="decimal" value="${sim.stRatio ?? 1}"></label>
          <label>${esc(T('bonus', 'Bônus (%)'))}<input id="st-bonus" type="number" min="0" max="500" inputmode="decimal" value="${sim.stBonus ?? 80}"></label>
          <label>${esc(T('points', 'Pontos a transferir'))}<input id="st-pts" type="number" min="0" step="1000" inputmode="numeric" value="${sim.stPts ?? 20000}"></label>
        </div>
        <output id="st-out" class="mi-sim-out" aria-live="polite"></output>
        <p class="tiny muted">${esc(T('trNote', 'Custo 0 se os pontos vieram do cartão sem custo extra. Parcerias, proporções e bônus mudam: confira na campanha.'))}</p>
      </div>
    </div>
  </details>`;
}

function updateCalc() {
  const el = $('mileResult');
  const m = +$('miles').value, tx = +$('tax').value, r = +$('rate').value, c = +$('cash').value;
  const p = getProgram($('mile-program').value);
  store.set(K.calc, { program: p.id });
  if (!$('miles').value || m < 0 || tx < 0 || r < 0 || c < 0) {
    el.className = 'mi-calc-out muted';
    el.textContent = T('calcHint', 'Informe as milhas e a tarifa em dinheiro (ou toque em "Comparar com milhas" num voo).');
    return;
  }
  const { cost, saving, perThousand } = calculate({ miles: m, tax: tx, rate: r, cash: c });
  const v = verdict({ cash: c, miles: m, taxes: tx, valuePerThousand: r });
  el.className = 'mi-calc-out' + (v ? ' mi-verdict mi-' + v.choice : '');
  el.innerHTML = `${v ? `<p><b class="mi-v-title">${esc(v.choice === 'miles' ? T('useMiles', 'Use milhas') : v.choice === 'cash' ? T('payCash', 'Pague em dinheiro') : T('tie', 'Empate milhas × dinheiro'))}</b>${v.choice !== 'tie' ? ' · ' + esc(T('diff', 'diferença de {v}', { v: brl(v.savings) })) : ''}</p>` : ''}
    <dl class="mi-dl"><div><dt>${esc(T('equiv', 'Custo equivalente'))}</dt><dd>${esc(brl(cost))}</dd></div>
    ${saving !== null ? `<div><dt>${esc(T('vsCash', 'Economia frente ao dinheiro'))}</dt><dd>${esc(brl(saving))}</dd></div>` : ''}
    ${perThousand !== null ? `<div><dt>${esc(T('obtained', 'Valor obtido por milheiro'))}</dt><dd>${esc(brl(perThousand))}</dd></div>` : ''}</dl>
    <p class="tiny muted">${esc(T('calcFoot', 'Milheiro {p}: {v}.', { p: p.name, v: brl(r) }))}</p>`;
}

/** Kept for compatibility (original LATAM calculator). */
export function calculate({ miles, tax, rate, cash }) {
  const cost = milesCost({ miles, taxes: tax, valuePerThousand: rate });
  return { cost, saving: cash ? cash - cost : null, perThousand: miles && cash ? (cash - tax) * 1000 / miles : null };
}

function updateSim() {
  const sim = {
    sbProgram: $('sb-program').value, sbPrice: $('sb-price').value, sbDisc: $('sb-disc').value, sbBonus: $('sb-bonus').value, sbQty: $('sb-qty').value,
    stFrom: $('st-from').value, stTo: $('st-to').value, stCost: $('st-cost').value, stRatio: $('st-ratio').value, stBonus: $('st-bonus').value, stPts: $('st-pts').value,
  };
  store.set(K.sim, sim);
  const worth = (eff, id) => {
    const w = worthIt(eff, values[id]);
    const p = getProgram(id);
    if (!w) return '';
    return `<p class="tiny ${w.good ? 'good' : 'bad'}">${esc(w.good
      ? T('worthYes', 'Compensa: {d}% abaixo do seu milheiro de referência {p} ({v}).', { d: w.diffPct, p: p.name, v: brl(values[id]) })
      : T('worthNo', 'Não compensa: {d}% acima do seu milheiro de referência {p} ({v}).', { d: -w.diffPct, p: p.name, v: brl(values[id]) }))}</p>`;
  };
  const b = buyMiles({ pricePerThousand: sim.sbPrice, bonusPct: sim.sbBonus, discountPct: sim.sbDisc, quantity: sim.sbQty });
  $('sb-out').innerHTML = b ? `<div class="cs-big"><span>${esc(T('effective', 'Custo efetivo'))}</span> <b>${esc(brl(b.effective))}</b> <span>${esc(T('perK', '/ mil'))}</span></div>
    ${b.total != null ? `<p class="tiny">${esc(T('buyTotal', 'Paga {t} e recebe {r} milhas.', { t: brl(b.total), r: int(b.received) }))}</p>` : ''}${worth(b.effective, sim.sbProgram)}` : `<p class="tiny muted">${esc(T('fill', 'Preencha os valores.'))}</p>`;
  const src = POINT_PROGRAMS.find(p => p.id === sim.stFrom);
  const tr = transferPoints({ pointCost: sim.stCost, ratio: sim.stRatio, bonusPct: sim.stBonus, points: sim.stPts });
  const partner = src?.partners.includes(sim.stTo);
  $('st-out').innerHTML = tr ? `<div class="cs-big"><span>${esc(T('effective', 'Custo efetivo'))}</span> <b>${esc(brl(tr.effective))}</b> <span>${esc(T('perK', '/ mil'))}</span></div>
    ${tr.received != null ? `<p class="tiny">${esc(T('trTotal', '{p} pontos viram {r} {u} ({m} por ponto).', { p: int(sim.stPts), r: int(tr.received), u: unitName(getProgram(sim.stTo).unit), m: dec(tr.milesPerPoint) }))}</p>` : ''}
    ${worth(tr.effective, sim.stTo)}
    ${partner ? '' : `<p class="tiny muted">${esc(T('notPartner', 'Parceria {a} → {b} não consta na nossa lista; confira se existe.', { a: src?.name, b: getProgram(sim.stTo).name }))}</p>`}` : `<p class="tiny muted">${esc(T('fill', 'Preencha os valores.'))}</p>`;
}

function updateLinks() {
  const box = $('miles-links');
  if (!box) return;
  const lq = linkQuery(null);
  const ok = lq && /^[A-Z]{3}$/.test(lq.destination || '') && lq.date;
  box.innerHTML = `${ok ? `<p class="tiny">${esc(T('linksFor', '{o} → {d}, {date}{back}', { o: lq.origin, d: lq.destination, date: lq.date.split('-').reverse().join('/'), back: lq.back ? ' — ' + lq.back.split('-').reverse().join('/') : '' }))}</p>` : `<p class="tiny muted">${esc(T('linksNeed', 'Escolha origem, destino e data para abrir a busca já preenchida.'))}</p>`}
    <div class="mi-links">${PROGRAMS.map(p => { const l = deepLink(p.id, ok ? lq : {}); return `<a class="mi-chip" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(p.name)} <span aria-hidden="true">↗</span>${l.prefilled ? `<small>${esc(T('ready', 'preenchida'))}</small>` : ''}</a>`; }).join('')}</div>
    <p class="tiny muted">${esc(T('linksNote', 'LATAM Pass, Smiles, Azul e AAdvantage abrem a busca de prêmios preenchida; TAP, Iberia e Flying Blue abrem o site do programa.'))}</p>`;
}

function updateReach(visible) {
  const el = $('mw-reach');
  if (!el) return;
  const has = Object.keys(wallet).length > 0;
  const f = $('f-miles-reach');
  if (f) { f.disabled = !has; if (!has) f.checked = false; }
  if (!has) { el.textContent = T('walletEmpty', 'Informe seus saldos para ver o que dá para emitir.'); return; }
  const total = Object.entries(wallet).map(([id, n]) => `${getProgram(id)?.name}: ${kMiles(n)}`).join(' · ');
  const list = visible || [];
  if (!state.offers.length) { el.textContent = total; return; }
  const n = state.offers.filter(o => reachFor(o).length).length;
  const shown = list.filter(o => reachFor(o).length).length;
  el.innerHTML = `${esc(total)}<br><b>${esc(n ? TP(n, T('reachN.one', '{n} resultado ao alcance das suas milhas', { n }), T('reachN', '{n} resultados ao alcance das suas milhas', { n })) : T('reach0', 'Nenhum resultado ao alcance pela tabela típica'))}</b> ${EST()}${n && shown !== n ? ` <small class="muted">${esc(T('reachShown', '({s} na lista filtrada)', { s: shown }))}</small>` : ''}`;
}

function onWalletInput(e) {
  const inp = e.target.closest('[data-wallet]');
  if (!inp) return;
  const n = Math.floor(Number(inp.value));
  if (n > 0) wallet[inp.dataset.wallet] = n; else delete wallet[inp.dataset.wallet];
  store.set(K.wallet, wallet);
  rerender();
}

const rerender = debounce(() => { if (state.offers.length) render(); else updateReach(); }, 250);

function onValueInput(e) {
  const inp = e.target.closest('[data-value]');
  if (!inp) return;
  const over = store.get(K.values, {}) || {};
  const v = Number(inp.value);
  if (v > 0 && v < 1000) over[inp.dataset.value] = v; else delete over[inp.dataset.value];
  store.set(K.values, over);
  values = programValues(over);
  if ($('mile-program').value === inp.dataset.value) { $('rate').value = values[inp.dataset.value]; updateCalc(); }
  updateSim();
  rerender();
}

function setCalcProgram(id) {
  $('mile-program').value = id;
  $('rate').value = values[id];
  updateCalc();
}

function openLatam() {
  const l = deepLink('latam', linkQuery(null) || {});
  window.open(l.url, '_blank', 'noopener');
}

export function init() {
  const panel = $('miles-panel');
  panel.innerHTML = panelHtml();
  $('rate').value = values[$('mile-program').value];

  ['miles', 'tax', 'rate', 'cash'].forEach(id => $(id).addEventListener('input', updateCalc));
  $('mile-program').addEventListener('change', e => setCalcProgram(e.target.value));
  $('latam')?.addEventListener('click', openLatam);
  $('mi-wallet').addEventListener('input', onWalletInput);
  $('mi-values').addEventListener('input', onValueInput);
  $('mv-reset').addEventListener('click', () => {
    store.remove(K.values);
    values = programValues({});
    panel.querySelectorAll('[data-value]').forEach(i => { i.value = values[i.dataset.value]; });
    setCalcProgram($('mile-program').value);
    updateSim();
    rerender();
  });
  $('mi-sim').addEventListener('input', updateSim);
  $('st-from').addEventListener('change', () => { $('st-ratio').value = POINT_PROGRAMS.find(p => p.id === $('st-from').value)?.ratio ?? 1; updateSim(); });

  // filter: only offers within reach of the wallet
  const fx = $('filters-extra');
  if (fx) {
    const lbl = document.createElement('label');
    lbl.className = 'check mi-filter';
    lbl.innerHTML = `<input type="checkbox" id="f-miles-reach"> ${esc(T('filterReach', 'Só ao alcance das minhas milhas'))} ${EST()}`;
    fx.append(lbl);
  }
  registerFilter('miles-reach', o => !$('f-miles-reach')?.checked || reachFor(o).length > 0);

  // cards
  registerCardSlot('badges', badge);
  registerCardSlot('actions', actionBtn);
  registerCardSlot('footer', footer);
  registerCardAction('miles-quote', (o, btn) => {
    const s = sig(o);
    if (openQuote.has(s)) openQuote.delete(s); else openQuote.add(s);
    const art = btn.closest('article');
    const slot = art.querySelector('.mi-slot');
    if (slot) slot.outerHTML = footer(o);
    btn.setAttribute('aria-expanded', String(openQuote.has(s)));
    if (openQuote.has(s)) art.querySelector('.mi-quote [data-mq="miles"]')?.focus();
  });
  registerCardAction('miles-clear', (o, btn) => {
    delete quotes[sig(o)];
    saveQuotes();
    const art = btn.closest('article');
    const slot = art.querySelector('.mi-slot');
    if (slot) slot.outerHTML = footer(o);
    refreshCard(art);
    const ab = art.querySelector('[data-action="miles-quote"]');
    if (ab) ab.textContent = T('haveQuote', 'Tenho o preço em milhas');
  });
  registerCardAction('miles-use-award', useAward);

  const results = $('results');
  results.addEventListener('input', e => {
    const f = e.target.closest('[data-mq]');
    const box = f?.closest('.mi-quote');
    const art = f?.closest('article[data-index]');
    if (!box || !art) return;
    const o = state.offers[+art.dataset.index];
    if (!o) return;
    const get = k => box.querySelector(`[data-mq="${k}"]`).value;
    const miles = Math.floor(Number(get('miles')));
    const taxes = Math.max(0, Number(get('taxes')) || 0);
    if (miles > 0) quotes[sig(o)] = { program: get('program'), miles, taxes, at: Date.now() };
    else delete quotes[sig(o)];
    saveQuotes();
    refreshCard(art);
    const ab = art.querySelector('[data-action="miles-quote"]');
    if (ab) ab.textContent = miles > 0 ? T('editQuote', 'Editar milhas') : T('haveQuote', 'Tenho o preço em milhas');
  });
  results.addEventListener('change', e => { if (e.target.matches('[data-mq="program"]')) e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  results.addEventListener('toggle', e => {
    const d = e.target;
    if (!d.matches?.('details.mi-more')) return;
    if (d.open) openMore.add(d.dataset.sig); else openMore.delete(d.dataset.sig);
  }, true);

  on('offer:compare', ({ offer }) => {
    $('cash').value = offer.price;
    $('cash').dispatchEvent(new Event('input'));
    const q = quotes[sig(offer)];
    if (q) { setCalcProgram(q.program); $('miles').value = q.miles; $('tax').value = q.taxes || 0; updateCalc(); }
    $('cash').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  });
  on('search:done', () => { updateLinks(); renderAwards(); });
  on('results:rendered', ({ visible }) => updateReach(visible));
  ['form:applied', 'form:change', 'dates:picked', 'form:swap'].forEach(ev => on(ev, () => { if (!state.lastQuery) updateLinks(); }));
  $('search-panel')?.addEventListener('change', debounce(() => { if (!state.lastQuery) updateLinks(); }, 300));

  updateCalc();
  updateSim();
  updateLinks();
  updateReach();
  loadAwardStatus();
}
