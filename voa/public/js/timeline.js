// timeline.js — price insights for the current search (no extra provider calls):
//  - price level badge (baixo / típico / alto) with the typical range and a range bar
//    showing where the lowest price of this search sits;
//  - price history chart (inline SVG, lib/price-chart.js) from
//    response.insights.history = [[unixSeconds, price], ...], with hover/touch crosshair,
//    keyboard access and a data table alternative;
//  - per-card badge "abaixo/acima do típico" (results.registerCardSlot('badges')).
// Container: <div id="timeline"> inside #results-panel. The opt-in tools that spend
// searches (month calendar, round trip × two one-ways) live in price-tools.js and
// render into #price-tools (created here, inside #timeline).
import { $, esc, money, fmt } from './util.js';
import { state, on } from './state.js';
import { t } from './i18n.js';
import { registerCardSlot } from './results.js';
import { priceChart, historyStats, nearestPoint } from './lib/price-chart.js';

let insights = null, currency = 'BRL', chart = null;
let outbound = null; // insights of the last outbound search (kept while browsing return options)

/** Insights matching the offers on screen (render() runs before search:done). */
function current() {
  const r = state.lastResponse;
  if (r && r.offers === state.offers) return { ins: r.insights || null, cur: r.currency || 'BRL' };
  return outbound && state.offers === state.initialOffers ? outbound : { ins: null, cur: 'BRL' };
}

const LEVEL = {
  low: () => ({ cls: 'lvl-low', icon: '↓', label: t('ins.low', 'Preço baixo'), text: t('ins.lowTxt', 'Abaixo do normal para esta rota e datas.') }),
  typical: () => ({ cls: 'lvl-typical', icon: '≈', label: t('ins.typical', 'Preço típico'), text: t('ins.typicalTxt', 'Dentro do normal para esta rota e datas.') }),
  high: () => ({ cls: 'lvl-high', icon: '↑', label: t('ins.high', 'Preço alto'), text: t('ins.highTxt', 'Acima do normal para esta rota e datas.') }),
};

const short = (n, c = currency) => { try { return Number(n).toLocaleString(fmt.locale, { style: 'currency', currency: c, maximumFractionDigits: 0 }); } catch { return money(n, c); } };
const day = s => new Intl.DateTimeFormat(fmt.locale, { day: '2-digit', month: 'short' }).format(new Date(s * 1000)).replace('.', '');

function levelHtml(ins) {
  if (!ins.level && !ins.range) return '';
  const L = ins.level ? LEVEL[ins.level]() : null;
  let bar = '';
  if (ins.range && Number.isFinite(ins.lowest)) {
    const [a, b] = ins.range;
    const lo = Math.min(a, ins.lowest) * 0.9, hi = Math.max(b, ins.lowest) * 1.1;
    const pct = v => ((v - lo) / (hi - lo) * 100).toFixed(1);
    bar = `<div class="range-bar" aria-hidden="true">
      <span class="rb-band" style="left:${pct(a)}%;width:${(pct(b) - pct(a)).toFixed(1)}%"></span>
      <span class="rb-mark ${L?.cls || ''}" style="left:${pct(ins.lowest)}%"></span>
    </div>
    <div class="rb-labels"><span style="left:${pct(a)}%">${esc(short(a))}</span><span style="right:${(100 - pct(b)).toFixed(1)}%">${esc(short(b))}</span></div>`;
  }
  return `<div class="ins-level">
    ${L ? `<span class="lvl-badge ${L.cls}"><span aria-hidden="true">${L.icon}</span> ${esc(L.label)}</span>` : ''}
    <div class="ins-text">
      ${L ? `<p>${esc(L.text)}</p>` : ''}
      ${ins.range ? `<p class="muted">${esc(t('ins.range', 'Faixa típica: {a} a {b}', { a: short(ins.range[0]), b: short(ins.range[1]) }))}${Number.isFinite(ins.lowest) ? ' · ' + esc(t('ins.lowest', 'menor agora: {v}', { v: short(ins.lowest) })) : ''}</p>` : ''}
    </div>
  </div>${bar}`;
}

function chartHtml(ins, width) {
  const st = historyStats(ins.history);
  if (!st || st.count < 2) return '';
  const trend = Math.abs(st.changePct) < 1 ? t('ins.flat', 'estável') : st.changePct < 0
    ? t('ins.down', 'caiu {p}%', { p: Math.abs(st.changePct).toFixed(0) }) : t('ins.up', 'subiu {p}%', { p: st.changePct.toFixed(0) });
  const title = t('ins.chartAria', 'Histórico de preço nos últimos {d} dias: {trend}; mínimo {min}, máximo {max}, agora {now}.', {
    d: st.days, trend, min: short(st.min), max: short(st.max), now: short(st.last),
  });
  const w = Math.max(280, Math.min(900, Math.round(width)));
  chart = priceChart(ins.history, { range: ins.range, width: w, height: w < 480 ? 180 : 220, fmtPrice: v => short(v), fmtDate: day, title });
  if (!chart) return '';
  const rows = [...ins.history].sort((a, b) => b[0] - a[0]).map(([s, v]) => `<tr><td>${esc(day(s))}</td><td>${esc(money(v, currency))}</td></tr>`).join('');
  return `<figure class="ins-chart">
    <figcaption><b>${esc(t('ins.history', 'Histórico de preço'))}</b> <span class="muted">· ${esc(t('ins.days', '{d} dias', { d: st.days }))} · ${esc(trend)}</span></figcaption>
    <div class="pc-wrap" tabindex="0" aria-describedby="pc-tip">${chart.svg}<div class="pc-tip" id="pc-tip" role="status" aria-live="polite" hidden></div></div>
    <div class="pc-legend"><span><i class="lg-line"></i>${esc(t('ins.lgPrice', 'menor preço do dia'))}</span>${ins.range ? `<span><i class="lg-band"></i>${esc(t('ins.lgBand', 'faixa típica'))}</span>` : ''}<span><i class="lg-min"></i>${esc(t('ins.lgMin', 'mínimo'))}</span></div>
    <details class="pc-table"><summary>${esc(t('ins.table', 'Ver dados em tabela'))}</summary>
      <div class="pc-table-scroll"><table><thead><tr><th scope="col">${esc(t('ins.date', 'Data'))}</th><th scope="col">${esc(t('ins.price', 'Preço'))}</th></tr></thead><tbody>${rows}</tbody></table></div></details>
  </figure>`;
}

function bindChart() {
  const wrap = document.querySelector('#timeline .pc-wrap');
  if (!wrap || !chart) return;
  const svg = wrap.querySelector('svg'), tip = wrap.querySelector('.pc-tip');
  const g = svg.querySelector('.pc-hover'), cross = g.querySelector('.pc-cross'), dot = g.querySelector('.pc-dot');
  let idx = chart.points.length - 1;
  const show = p => {
    idx = chart.points.indexOf(p);
    g.setAttribute('visibility', 'visible');
    cross.setAttribute('x1', p.x); cross.setAttribute('x2', p.x);
    dot.setAttribute('cx', p.x); dot.setAttribute('cy', p.y);
    tip.hidden = false;
    tip.innerHTML = `<b>${esc(money(p.v, currency))}</b><span>${esc(day(p.t))}</span>`;
    const scale = svg.getBoundingClientRect().width / chart.box.width;
    const left = Math.min(Math.max(p.x * scale, 50), svg.getBoundingClientRect().width - 50);
    tip.style.left = left + 'px';
  };
  const hide = () => { g.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  svg.addEventListener('pointermove', e => {
    const r = svg.getBoundingClientRect();
    show(nearestPoint(chart.points, (e.clientX - r.left) / r.width * chart.box.width));
  });
  svg.addEventListener('pointerleave', hide);
  wrap.addEventListener('blur', hide);
  wrap.addEventListener('focus', () => show(chart.points[idx]));
  wrap.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    idx = e.key === 'Home' ? 0 : e.key === 'End' ? chart.points.length - 1 : Math.min(chart.points.length - 1, Math.max(0, idx + (e.key === 'ArrowLeft' ? -1 : 1)));
    show(chart.points[idx]);
  });
}

function renderInsights() {
  const box = $('ins-box');
  if (!box) return;
  const ins = insights;
  if (!ins || (!ins.level && !ins.range && !(ins.history?.length > 1))) { box.innerHTML = ''; box.hidden = true; return; }
  box.hidden = false;
  $('timeline').hidden = false; // measure the real width before drawing
  box.innerHTML = `<h3 class="ins-title">${esc(t('ins.title', 'Este preço está bom?'))}</h3>${levelHtml(ins)}<div class="ins-chart-slot"></div>
    <p class="tiny muted">${esc(t('ins.source', 'Dados de tendência do Google Flights para esta busca (sem consulta extra).'))}</p>`;
  const slot = box.querySelector('.ins-chart-slot');
  slot.innerHTML = chartHtml(ins, slot.clientWidth || box.clientWidth || 600);
  bindChart();
}

function updateVisibility() {
  const tl = $('timeline');
  tl.hidden = !tl.querySelector('#ins-box:not([hidden]), #price-tools:not([hidden])');
}

export function init() {
  const tl = $('timeline');
  if (!tl) return;
  tl.innerHTML = '<section id="ins-box" class="insights" hidden aria-label="Histórico e nível de preço"></section><div id="price-tools" hidden></div>';
  registerCardSlot('badges', o => {
    const { ins, cur } = current();
    const r = ins?.range;
    if (!r || o.kind !== 'flight' || (o.currency || 'BRL') !== cur || !Number.isFinite(o.price)) return '';
    if (o.price < r[0]) return `<span class="tag lvl-low">${esc(t('ins.below', 'abaixo do típico'))}</span>`;
    if (o.price > r[1]) return `<span class="tag lvl-high">${esc(t('ins.above', 'acima do típico'))}</span>`;
    return '';
  });
  on('search:done', ({ response, isReturn }) => {
    insights = response.insights || null;
    currency = response.currency || 'BRL';
    if (!isReturn) outbound = { ins: insights, cur: currency };
    renderInsights();
    updateVisibility();
  });
  on('return:restore', () => {
    if (!outbound) return;
    insights = outbound.ins;
    currency = outbound.cur;
    renderInsights();
    updateVisibility();
  });
  on('price-tools:change', updateVisibility);
  let w = window.innerWidth;
  window.addEventListener('resize', () => {
    if (Math.abs(window.innerWidth - w) < 40 || !insights) return;
    w = window.innerWidth;
    renderInsights();
  });
}
