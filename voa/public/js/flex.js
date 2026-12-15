// flex.js — opt-in tools that spend SEVERAL searches, always showing the cost
// ("+N consultas") and asking for a second confirmation click before running:
//  - Datas flexíveis ±1..3 dias (POST /api/flex): one-way row, round-trip
//    "mesma duração" (diagonal) or full ±1 matrix (9). Real Google Flights quotes.
//  - Fim de semana mais barato (POST /api/cheapest kind=weekend, 1 consulta,
//    Google Travel Explore with month + weekend) — labeled "estimativa";
//    fallback "amostra" of up to 4 Fri→Sun weekends with Google Flights.
//  - Mês mais barato (kind=months, 2–4 consultas, one Explore query per month) — "estimativa".
// The backend recomputes the same plan (lib/flex-plan.js), requires
// confirmCalls === N and caps it (VOA_FLEX_MAX_CALLS ≤ 9, VOA_CHEAPEST_MAX_CALLS ≤ 4).
// Clicking a result only fills the dates in the form (no extra search).
import { $, esc, money, today } from './util.js';
import { on, emit } from './state.js';
import { t, pl, getLocale } from './i18n.js';
import { api } from './api.js';
import { readQuery, typeChange } from './form.js';
import { setStatus } from './results.js';
import { flexPlan, cheapestPlan, selectableMonths, shapesFor } from './lib/flex-plan.js';
import { addDays } from './lib/calendar.js';

let root;
const busy = { flex: false, cheap: false };

const fmtDay = iso => new Intl.DateTimeFormat(getLocale(), { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(iso + 'T00:00:00Z'));
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
/** Whole-unit price for compact cells (R$ 2.757). */
const moneyShort = (n, cur) => { try { return Number(n).toLocaleString(getLocale(), { style: 'currency', currency: cur || 'BRL', maximumFractionDigits: 0 }); } catch { return money(n, cur); } };
const fmtMonth = ym => cap(new Intl.DateTimeFormat(getLocale(), { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(ym + '-01T00:00:00Z')));
const consultas = n => (n === 1 ? t('cost.one', '+1 consulta') : t('cost.many', '+{n} consultas', { n }));
const stopsTxt = s => (s == null ? '' : s === 0 ? t('flex.direct', 'direto') : pl(s, t('flex.stops.one', '{n} conexão', { n: s }), t('flex.stops', '{n} conexões', { n: s })));

function markup() {
  const months = selectableMonths(today, 11);
  return `<summary><span>${esc(t('flex.summary', 'Datas flexíveis e quando é mais barato'))}</span>
    <span class="badge">${esc(t('flex.badge', 'opcional · usa consultas extras'))}</span></summary>
  <div class="easy-grid">
    <section class="tool" aria-labelledby="flex-h">
      <h3 id="flex-h">${esc(t('flex.title', 'Datas flexíveis'))}</h3>
      <p class="muted">${esc(t('flex.help', 'Compare o menor preço em datas próximas às escolhidas. Cada data (ou par ida/volta) é uma consulta ao Google Flights.'))}</p>
      <div class="fields">
        <label>${esc(t('flex.days', 'Variação'))}<select id="flex-days">
          <option value="1">±1 ${esc(t('flex.day', 'dia'))}</option><option value="2">±2 ${esc(t('flex.daysW', 'dias'))}</option><option value="3">±3 ${esc(t('flex.daysW', 'dias'))}</option></select></label>
        <label id="flex-shape-box">${esc(t('flex.shape', 'Formato'))}<select id="flex-shape">
          <option value="diagonal">${esc(t('flex.diagonal', 'Mesma duração da viagem'))}</option>
          <option value="matrix">${esc(t('flex.matrix', 'Matriz ida × volta (±1 dia)'))}</option></select></label>
      </div>
      <div class="cost-row"><button type="button" id="flex-run" class="cost-btn" data-tool="flex">${esc(t('flex.run', 'Ver datas flexíveis'))} <span class="cost"></span></button></div>
      <p class="tool-msg" id="flex-msg" role="status" aria-live="polite"></p>
      <div id="flex-out" class="tool-out"></div>
    </section>
    <section class="tool" aria-labelledby="cheap-h">
      <h3 id="cheap-h">${esc(t('cheap.title', 'Quando é mais barato?'))}</h3>
      <p class="muted">${esc(t('cheap.help', 'Para o destino da busca (primeiro aeroporto). Estimativas do Google Travel Explore: confirme pesquisando as datas.'))}</p>
      <div class="fields">
        <label>${esc(t('cheap.month', 'Mês'))}<select id="cheap-month">${months.map(m => `<option value="${m}">${esc(fmtMonth(m))}</option>`).join('')}</select></label>
        <label>${esc(t('cheap.months', 'Meses a comparar'))}<select id="cheap-n"><option value="2">2</option><option value="3" selected>3</option><option value="4">4</option></select></label>
      </div>
      <div class="cost-row">
        <button type="button" id="cheap-weekend" class="cost-btn" data-tool="weekend">${esc(t('cheap.weekend', 'Fim de semana mais barato'))} <span class="cost"></span></button>
        <button type="button" id="cheap-months" class="cost-btn" data-tool="months">${esc(t('cheap.monthRun', 'Mês mais barato'))} <span class="cost"></span></button>
      </div>
      <p class="tool-msg" id="cheap-msg" role="status" aria-live="polite"></p>
      <div id="cheap-out" class="tool-out"></div>
    </section>
  </div>`;
}

/** Current plans (cost previews) from the form, without showing form errors. */
function plans() {
  const q = readQuery({ quiet: true });
  const days = +$('flex-days').value;
  const shape = q?.type === 'round' ? $('flex-shape').value : 'row';
  const month = $('cheap-month').value;
  return {
    q,
    flex: q ? flexPlan(q, { days, shape }, today) : { calls: 0, error: t('flex.fill', 'Preencha origem, destino e datas.') },
    flexOpts: { days, shape },
    weekend: q ? cheapestPlan(q, { kind: 'weekend', month }, today) : { calls: 0, error: t('flex.fillOD', 'Preencha origem e destino.') },
    months: q ? cheapestPlan(q, { kind: 'months', months: +$('cheap-n').value, month }, today) : { calls: 0, error: t('flex.fillOD', 'Preencha origem e destino.') },
    sample: q ? cheapestPlan(q, { kind: 'weekend-sample', month }, today) : { calls: 0, error: '' },
    month,
  };
}

function setCost(btn, plan, busyNow) {
  btn.querySelector('.cost').textContent = plan.error ? '' : consultas(plan.calls);
  btn.disabled = !!plan.error || busyNow;
  btn.title = plan.error || t('cost.title', 'Usa {n} da franquia gratuita de consultas.', { n: plan.calls });
  if (btn.dataset.confirm) resetConfirm(btn);
}

function refresh() {
  if (!root) return;
  const type = $('type').value;
  $('flex-shape-box').hidden = type !== 'round';
  const mtx = $('flex-shape').querySelector('option[value="matrix"]');
  mtx.disabled = $('flex-days').value !== '1';
  if (mtx.disabled && $('flex-shape').value === 'matrix') $('flex-shape').value = 'diagonal';
  // The ±1 matrix has a fixed range: lock "Variação" at ±1 while it is chosen.
  const isMatrix = type === 'round' && $('flex-shape').value === 'matrix';
  if (isMatrix) $('flex-days').value = '1';
  $('flex-days').disabled = isMatrix;
  $('flex-days').title = isMatrix ? t('flex.daysLocked', 'A matriz usa sempre ±1 dia (9 consultas).') : '';
  const p = plans();
  setCost($('flex-run'), p.flex, busy.flex);
  setCost($('cheap-weekend'), p.weekend, busy.cheap);
  setCost($('cheap-months'), p.months, busy.cheap);
  $('flex-msg').textContent = busy.flex ? $('flex-msg').textContent : (p.flex.error || '');
  if (!busy.cheap && !$('cheap-out').innerHTML) $('cheap-msg').textContent = p.weekend.error || '';
}

function resetConfirm(btn) {
  delete btn.dataset.confirm;
  btn.classList.remove('confirming');
  btn.parentElement.querySelector('.cost-cancel')?.remove();
}

/** First click arms the button ("Confirmar: usar N consultas"), the second runs. */
function armOrRun(btn, calls, run) {
  if (btn.dataset.confirm === String(calls)) { resetConfirm(btn); return run(); }
  document.querySelectorAll('.cost-btn.confirming').forEach(resetConfirm);
  btn.dataset.confirm = String(calls);
  btn.classList.add('confirming');
  btn.querySelector('.cost').textContent = t('cost.confirm', 'Confirmar: usar {n}', { n: consultas(calls).replace('+', '') });
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'secondary cost-cancel';
  cancel.textContent = t('cost.cancel', 'Cancelar');
  cancel.addEventListener('click', () => { resetConfirm(btn); refresh(); btn.focus(); });
  btn.after(cancel);
  btn.focus();
}

function applyDates(depart, back) {
  const leg = document.querySelector('#legs .leg .date');
  if (back && $('type').value !== 'round') {
    $('type').value = 'round';
    typeChange();
  }
  const set = (el, v) => { if (el && v) { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); } };
  set(leg, depart);
  if (back) set($('back'), back);
  emit('dates:picked', { start: depart, end: back || null });
  setStatus(t('flex.applied', 'Datas aplicadas: {d}. Clique em Buscar voos para ver os voos (1 consulta).', {
    d: fmtDay(depart) + (back ? ' → ' + fmtDay(back) : ''),
  }));
  $('search').focus();
}

// ---------- flexible dates ----------
function tier(price, min, max) {
  if (price == null) return 'na';
  if (max === min) return 'low';
  const r = (price - min) / (max - min);
  return r < 0.34 ? 'low' : r < 0.67 ? 'mid' : 'high';
}

function cellHtml(c, min, max, base, cur) {
  const isBase = c.depart === base.depart && (c.back || null) === (base.back || null);
  const best = c.price != null && c.price === min;
  const label = fmtDay(c.depart) + (c.back ? ' → ' + fmtDay(c.back) : '');
  const diff = c.price != null && base.price != null && !isBase ? c.price - base.price : null;
  return `<button type="button" class="flex-cell t-${tier(c.price, min, max)}${best ? ' best' : ''}${isBase ? ' base' : ''}"
      data-depart="${c.depart}" data-back="${c.back || ''}" ${c.price == null ? 'disabled' : ''}
      aria-label="${esc(label)}: ${c.price != null ? esc(money(c.price, cur)) : esc(c.error || t('flex.noPrice', 'sem preço'))}${best ? ' — ' + esc(t('flex.cheapest', 'mais barato')) : ''}">
      <span class="fc-date">${esc(label)}</span>
      <span class="fc-price">${c.price != null ? esc(moneyShort(c.price, cur)) : '—'}</span>
      <small>${best ? esc(t('flex.cheapest', 'mais barato')) : isBase ? esc(t('flex.yours', 'sua data')) : diff != null ? (diff > 0 ? '+' : '−') + esc(moneyShort(Math.abs(diff), cur)) : esc(c.error || t('flex.noPrice', 'sem preço'))}</small>
    </button>`;
}

function renderFlex(r) {
  const cur = r.currency;
  const prices = r.cells.map(c => c.price).filter(p => p != null);
  const min = Math.min(...prices), max = Math.max(...prices);
  const baseCell = r.cells.find(c => c.depart === r.base.depart && (c.back || null) === (r.base.back || null));
  const base = { ...r.base, price: baseCell?.price ?? null };
  let html;
  if (r.shape === 'matrix') {
    const departs = [...new Set(r.cells.map(c => c.depart))].sort();
    const backs = [...new Set(r.cells.map(c => c.back))].sort();
    const at = (d, b) => r.cells.find(c => c.depart === d && c.back === b);
    html = `<div class="flex-scroll"><table class="flex-matrix"><caption class="sr-only">${esc(t('flex.matrixCap', 'Menor preço por data de ida (linhas) e volta (colunas)'))}</caption>
      <thead><tr><th scope="col">${esc(t('flex.outBack', 'Ida \\ Volta'))}</th>${backs.map(b => `<th scope="col">${esc(fmtDay(b))}</th>`).join('')}</tr></thead>
      <tbody>${departs.map(d => `<tr><th scope="row">${esc(fmtDay(d))}</th>${backs.map(b => {
        const c = at(d, b);
        return `<td>${c ? cellHtml({ ...c, depart: d }, min, max, base, cur).replace(/<span class="fc-date">.*?<\/span>/, '') : '<span class="muted">—</span>'}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table></div>`;
  } else {
    html = `<div class="flex-strip">${r.cells.map(c => cellHtml(c, min, max, base, cur)).join('')}</div>`;
  }
  $('flex-out').innerHTML = html + `<p class="tool-foot"><small>${esc(t('flex.foot', 'Cotações do Google Flights para {n} combinações de datas ({calls} consultas). Menor preço por data; clique para usar a data na busca.', { n: r.cells.length, calls: r.calls }))}${r.mock ? ' ' + esc(t('flex.mock', '(dados de teste)')) : ''}</small></p>`;
}

async function runFlex() {
  const p = plans();
  if (p.flex.error || !p.q) return refresh();
  armOrRun($('flex-run'), p.flex.calls, async () => {
    busy.flex = true;
    refresh();
    $('flex-msg').textContent = t('flex.loading', 'Consultando {n} datas…', { n: p.flex.calls });
    $('flex-out').innerHTML = '<div class="tool-loading" aria-hidden="true"></div>';
    try {
      const r = await api('flex', { ...p.q, flex: p.flexOpts, confirmCalls: p.flex.calls });
      renderFlex(r);
      const failed = r.cells.filter(c => c.error).length;
      $('flex-msg').textContent = failed ? pl(failed, t('flex.partial.one', '{n} data sem resposta do provedor.', { n: failed }), t('flex.partial', '{n} datas sem resposta do provedor.', { n: failed })) : '';
      emit('flex:done', { result: r });
    } catch (e) {
      $('flex-out').innerHTML = '';
      $('flex-msg').textContent = e.message;
    } finally {
      busy.flex = false;
      refresh();
    }
  });
}

// ---------- cheapest weekend / month ----------
function rowHtml(r, cur, best, estimate) {
  return `<li class="cheap-row${best ? ' best' : ''}">
    <div class="cr-main"><b>${esc(fmtDay(r.depart))}${r.back ? ' → ' + esc(fmtDay(r.back)) : ''}</b>
      <small>${[r.airline, stopsTxt(r.stops)].filter(Boolean).map(esc).join(' · ')}</small></div>
    <div class="cr-price"><b>${esc(money(r.price, cur))}</b>${estimate ? `<span class="tag est">${esc(t('cheap.estimate', 'estimativa'))}</span>` : ''}</div>
    <div class="cr-act"><button type="button" class="secondary small" data-use="${r.depart}|${r.back || ''}">${esc(t('cheap.use', 'Usar estas datas'))}</button>
      ${r.link ? `<a class="small" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${esc(t('cheap.google', 'Ver no Google'))}</a>` : ''}</div>
  </li>`;
}

function renderCheap(r) {
  const cur = r.currency;
  const ok = r.results.filter(x => x.price != null);
  if (r.kind === 'months') {
    const max = Math.max(...ok.map(x => x.price)), min = Math.min(...ok.map(x => x.price));
    $('cheap-out').innerHTML = `<h4>${esc(t('cheap.monthsH', 'Menor preço indicado por mês'))} <span class="tag est">${esc(t('cheap.estimate', 'estimativa'))}</span></h4>
      <ul class="month-bars">${r.results.map(x => `<li class="${x.price === min ? 'best' : ''}">
        <span class="mb-name">${esc(fmtMonth(x.month))}</span>
        <span class="mb-bar"><span style="width:${x.price != null ? Math.max(8, Math.round(x.price / max * 100)) : 0}%"></span></span>
        <span class="mb-price">${x.price != null ? esc(money(x.price, cur)) : esc(x.error || t('cheap.noData', 'sem dados'))}</span>
        ${x.price != null ? `<button type="button" class="secondary small" data-use="${x.depart}|${x.back || ''}" aria-label="${esc(t('cheap.useMonth', 'Usar datas de {m}: {d}', { m: fmtMonth(x.month), d: fmtDay(x.depart) + (x.back ? ' → ' + fmtDay(x.back) : '') }))}">${esc(fmtDay(x.depart))}${x.back ? ' → ' + esc(fmtDay(x.back)) : ''}</button>` : ''}
      </li>`).join('')}</ul><p class="tool-foot"><small>${esc(r.note)}</small></p>`;
    return;
  }
  const sorted = [...ok].sort((a, b) => a.price - b.price);
  const head = r.kind === 'weekend-sample' ? t('cheap.sampleH', 'Amostra de fins de semana (cotações reais)') : t('cheap.weekendH', 'Fim de semana mais barato indicado');
  if (!sorted.length) {
    const p = plans();
    $('cheap-out').innerHTML = `<p>${esc(r.kind === 'weekend-sample' ? t('cheap.noneSample', 'Nenhum preço retornado para os fins de semana consultados.') : t('cheap.none', 'O Google Explore não indicou preço para este destino neste mês.'))}</p>
      ${r.kind === 'weekend' && !p.sample.error ? `<p class="muted">${esc(t('cheap.sampleHelp', 'Alternativa: consultar o Google Flights em alguns fins de semana do mês (sexta a domingo). Cotações reais, mas só uma amostra.'))}</p>
      <div class="cost-row"><button type="button" id="cheap-sample" class="cost-btn" data-tool="sample">${esc(t('cheap.sample', 'Amostrar fins de semana'))} <span class="cost">${esc(consultas(p.sample.calls))}</span></button></div>` : ''}`;
    return;
  }
  $('cheap-out').innerHTML = `<h4>${esc(head)}</h4><ul class="cheap-list">${sorted.map((x, i) => rowHtml(x, cur, i === 0, r.estimate)).join('')}</ul>
    <p class="tool-foot"><small>${esc(r.note)}${r.mock ? ' ' + esc(t('flex.mock', '(dados de teste)')) : ''}</small></p>`;
}

async function runCheap(kind, btn) {
  const p = plans();
  const plan = kind === 'weekend' ? p.weekend : kind === 'months' ? p.months : p.sample;
  if (plan.error || !p.q) { $('cheap-msg').textContent = plan.error; return; }
  armOrRun(btn, plan.calls, async () => {
    busy.cheap = true;
    refresh();
    $('cheap-msg').textContent = t('cheap.loading', 'Consultando ({n})…', { n: consultas(plan.calls) });
    $('cheap-out').innerHTML = '<div class="tool-loading" aria-hidden="true"></div>';
    try {
      const opts = kind === 'months' ? { kind, months: +$('cheap-n').value, month: p.month } : { kind, month: p.month };
      const r = await api('cheapest', { ...p.q, cheapest: opts, confirmCalls: plan.calls });
      renderCheap(r);
      $('cheap-msg').textContent = '';
      emit('cheapest:done', { result: r });
    } catch (e) {
      $('cheap-out').innerHTML = '';
      $('cheap-msg').textContent = e.message;
    } finally {
      busy.cheap = false;
      refresh();
    }
  });
}

export function init() {
  const actions = document.querySelector('#search-panel .form-actions');
  if (!actions) return;
  root = document.createElement('details');
  root.id = 'flex-tools';
  root.className = 'easy-tools';
  root.innerHTML = markup();
  actions.after(root);
  // Default month: the month of the chosen date (or next month).
  const syncMonth = () => {
    const d = document.querySelector('#legs .leg .date')?.value;
    const m = d ? d.slice(0, 7) : addDays(today, 30).slice(0, 7);
    if ([...$('cheap-month').options].some(o => o.value === m)) $('cheap-month').value = m;
  };
  syncMonth();
  root.addEventListener('toggle', () => { if (root.open) { syncMonth(); refresh(); } });
  root.addEventListener('change', e => { if (e.target.closest('select')) refresh(); });
  $('flex-run').addEventListener('click', runFlex);
  $('cheap-weekend').addEventListener('click', e => runCheap('weekend', e.currentTarget));
  $('cheap-months').addEventListener('click', e => runCheap('months', e.currentTarget));
  root.addEventListener('click', e => {
    const s = e.target.closest('#cheap-sample');
    if (s) return runCheap('weekend-sample', s);
    const cell = e.target.closest('.flex-cell');
    if (cell && !cell.disabled) {
      root.querySelectorAll('.flex-cell.picked').forEach(x => x.classList.remove('picked'));
      cell.classList.add('picked');
      return applyDates(cell.dataset.depart, cell.dataset.back || null);
    }
    const use = e.target.closest('[data-use]');
    if (use) {
      const [d, b] = use.dataset.use.split('|');
      applyDates(d, b || null);
    }
  });
  const panel = $('search-panel');
  const later = () => setTimeout(refresh, 0);
  ['input', 'change', 'ap:change'].forEach(ev => panel.addEventListener(ev, e => { if (!root.contains(e.target)) later(); }));
  ['form:change', 'form:applied', 'form:passengers', 'dates:picked'].forEach(ev => on(ev, later));
  refresh();
}
