// price-tools.js — opt-in price comparisons that SPEND searches (always "+N consultas"
// and a second "Confirmar" click; the backend re-checks confirmCalls and caps):
//  - Calendário de preços do mês (POST /api/price-calendar): a sample of 4/6/8
//    departure dates spread over a month (round trips keep the trip length);
//    heat-colored month grid, cheapest day highlighted, click a day to use it.
//  - Ida e volta × duas só ida (POST /api/oneways, 2 consultas): cheapest one-way
//    out + cheapest one-way back vs the cheapest round trip already on screen.
// Uses the LAST searched query (state.lastQuery) so the results match the list.
// Renders into #price-tools (created by timeline.js inside #timeline).
import { $, esc, money, fmt, today } from './util.js';
import { state, on, emit } from './state.js';
import { t, pl } from './i18n.js';
import { api } from './api.js';
import { setStatus } from './results.js';
import { typeChange } from './form.js';
import { calendarPlan, onewaysPlan, heatTier, CALENDAR_SAMPLES } from './lib/price-plan.js';
import { selectableMonths } from './lib/flex-plan.js';
import { monthGrid, addDays } from './lib/calendar.js';
import { tripVerdict } from './lib/money-core.js';

let root = null;
let baseQuery = null; // last outbound query
const busy = { cal: false, ow: false };

const consultas = n => (n === 1 ? t('cost.one', '+1 consulta') : t('cost.many', '+{n} consultas', { n }));
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const fmtMonth = ym => cap(new Intl.DateTimeFormat(fmt.locale, { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(ym + '-01T00:00:00Z')));
const fmtDay = iso => new Intl.DateTimeFormat(fmt.locale, { timeZone: 'UTC', weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(iso + 'T00:00:00Z'));
/** Compact number for small calendar cells ("2,3 mil"); the currency is in the heading. */
/** Short price for the narrow calendar cells: 2300 -> "2,3k", 12400 -> "12k", 870 -> "870" (fits a 360px phone). */
const compact = n => {
  const v = Number(n);
  if (!(Math.abs(v) >= 1000)) return Math.round(v).toLocaleString(fmt.locale);
  const k = v / 1000;
  return t('cal.k', '{n}k', { n: k.toLocaleString(fmt.locale, { maximumFractionDigits: Math.abs(k) >= 10 ? 0 : 1 }) });
};
const stopsTxt = s => (s == null ? '' : s === 0 ? t('pt.direct', 'direto') : pl(s, t('pt.stops.one', '{n} conexão', { n: s }), t('pt.stops', '{n} conexões', { n: s })));
const query = () => (baseQuery ? { ...baseQuery, departureToken: undefined, bookingToken: undefined } : null);

function markup() {
  const months = selectableMonths(today, 11);
  return `<details class="easy-tools ptools" id="ptools">
  <summary><span>${esc(t('pt.summary', 'Mais comparações de preço'))}</span><span class="badge">${esc(t('pt.badge', 'opcional · usa consultas extras'))}</span></summary>
  <div class="easy-grid">
    <section class="tool" aria-labelledby="cal-h">
      <h3 id="cal-h">${esc(t('cal.title', 'Calendário de preços do mês'))}</h3>
      <p class="muted">${esc(t('cal.help', 'Consulta uma amostra de datas espalhadas pelo mês (cada data = 1 consulta ao Google Flights) e pinta o calendário do mais barato ao mais caro.'))}</p>
      <div class="fields">
        <label>${esc(t('cal.month', 'Mês'))}<select id="cal-month">${months.map(m => `<option value="${m}">${esc(fmtMonth(m))}</option>`).join('')}</select></label>
        <label>${esc(t('cal.samples', 'Datas na amostra'))}<select id="cal-n">${CALENDAR_SAMPLES.map(n => `<option value="${n}"${n === 4 ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      <div class="cost-row"><button type="button" id="cal-run" class="cost-btn">${esc(t('cal.run', 'Montar calendário'))} <span class="cost"></span></button></div>
      <p class="tool-msg" id="cal-msg" role="status" aria-live="polite"></p>
      <div id="cal-out" class="tool-out"></div>
    </section>
    <section class="tool" aria-labelledby="ow-h" id="ow-tool">
      <h3 id="ow-h">${esc(t('ow.title', 'Ida e volta × duas só ida'))}</h3>
      <p class="muted">${esc(t('ow.help', 'Às vezes dois bilhetes só ida (até de companhias diferentes) saem mais baratos que a ida e volta. Consulta o trecho de ida e o de volta separados.'))}</p>
      <div class="cost-row"><button type="button" id="ow-run" class="cost-btn">${esc(t('ow.run', 'Comparar'))} <span class="cost"></span></button></div>
      <p class="tool-msg" id="ow-msg" role="status" aria-live="polite"></p>
      <div id="ow-out" class="tool-out"></div>
    </section>
  </div>
</details>`;
}

function plans() {
  const q = query();
  return {
    q,
    cal: q ? calendarPlan(q, { month: $('cal-month').value, samples: +$('cal-n').value }, today) : { calls: 0, error: t('pt.search', 'Faça uma pesquisa primeiro.') },
    ow: q ? onewaysPlan(q) : { calls: 0, error: t('pt.search', 'Faça uma pesquisa primeiro.') },
  };
}

function resetConfirm(btn) {
  delete btn.dataset.confirm;
  btn.classList.remove('confirming');
  btn.parentElement.querySelector('.cost-cancel')?.remove();
}

function setCost(btn, plan, isBusy) {
  if (btn.dataset.confirm) resetConfirm(btn);
  btn.querySelector('.cost').textContent = plan.error ? '' : consultas(plan.calls);
  btn.disabled = !!plan.error || isBusy;
  btn.title = plan.error || t('cost.title', 'Usa {n} da franquia gratuita de consultas.', { n: plan.calls });
}

function refresh() {
  if (!root) return;
  const p = plans();
  setCost($('cal-run'), p.cal, busy.cal);
  setCost($('ow-run'), p.ow, busy.ow);
  $('ow-tool').hidden = baseQuery?.type !== 'round';
  if (!busy.cal && !$('cal-out').innerHTML) $('cal-msg').textContent = p.cal.error || '';
}

/** First click arms ("Confirmar: usar N consultas"), the second click runs. */
function armOrRun(btn, calls, run) {
  if (btn.dataset.confirm === String(calls)) { resetConfirm(btn); return run(); }
  root.querySelectorAll('.cost-btn.confirming').forEach(resetConfirm);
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
  if (back && $('type').value !== 'round') { $('type').value = 'round'; typeChange(); }
  const set = (el, v) => { if (el && v) { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); } };
  set(leg, depart);
  if (back) set($('back'), back);
  emit('dates:picked', { start: depart, end: back || null });
  setStatus(t('pt.applied', 'Datas aplicadas: {d}. Clique em Buscar voos para ver os voos (1 consulta).', { d: fmtDay(depart) + (back ? ' → ' + fmtDay(back) : '') }));
  $('search').focus();
}

// ---------- month calendar ----------
function renderCalendar(r) {
  const cur = r.currency;
  const ok = r.days.filter(d => d.price != null);
  const min = Math.min(...ok.map(d => d.price)), max = Math.max(...ok.map(d => d.price));
  const by = new Map(r.days.map(d => [d.depart, d]));
  const wd = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(fmt.locale, { timeZone: 'UTC', weekday: 'narrow' }).format(new Date(Date.UTC(2023, 0, 1 + i))));
  const weeks = monthGrid(r.month + '-01');
  const cell = iso => {
    if (!iso) return '<td></td>';
    const d = by.get(iso), n = +iso.slice(8);
    if (!d) return `<td><span class="hc-day hc-none" title="${esc(t('cal.notSampled', 'não consultado'))}">${n}</span></td>`;
    if (d.price == null) return `<td><span class="hc-day hc-err" title="${esc(d.error || t('cal.noPrice', 'sem preço'))}">${n}<small>—</small></span></td>`;
    const tier = heatTier(d.price, min, max), best = d.price === min;
    const label = `${fmtDay(iso)}${d.back ? ' → ' + fmtDay(d.back) : ''}: ${money(d.price, cur)}${d.airline ? ', ' + d.airline : ''}${best ? ' — ' + t('cal.cheapest', 'mais barato') : ''}`;
    return `<td><button type="button" class="hc-day hc-${tier}${best ? ' best' : ''}" data-depart="${iso}" data-back="${d.back || ''}" aria-label="${esc(label)}" title="${esc(label)}">${n}<small>${esc(compact(d.price))}</small></button></td>`;
  };
  const sorted = [...ok].sort((a, b) => a.price - b.price);
  const best = sorted[0];
  $('cal-out').innerHTML = `<h4>${esc(fmtMonth(r.month))} <span class="muted">· ${esc(r.currency)}</span>${r.tripDays != null ? ` <span class="muted">· ${esc(t('cal.trip', 'viagens de {n} dias', { n: r.tripDays }))}</span>` : ''}</h4>
    ${best ? `<p class="cal-best">${esc(t('cal.bestIs', 'Mais barato da amostra: {d} — {p}', { d: fmtDay(best.depart) + (best.back ? ' → ' + fmtDay(best.back) : ''), p: money(best.price, cur) }))}${best.airline ? ' · ' + esc(best.airline) : ''}${best.stops != null ? ' · ' + esc(stopsTxt(best.stops)) : ''}</p>` : ''}
    <table class="heat-cal"><caption class="sr-only">${esc(t('cal.caption', 'Menor preço por data de ida consultada'))}</caption>
      <thead><tr>${wd.map(w => `<th scope="col">${esc(w)}</th>`).join('')}</tr></thead>
      <tbody>${weeks.map(w => `<tr>${w.map(cell).join('')}</tr>`).join('')}</tbody></table>
    <div class="heat-legend" aria-hidden="true"><span>${esc(t('cal.cheap', 'mais barato'))}</span>${[0, 1, 2, 3, 4].map(i => `<i class="hc-${i}"></i>`).join('')}<span>${esc(t('cal.exp', 'mais caro'))}</span><i class="hc-none"></i><span>${esc(t('cal.notSampled', 'não consultado'))}</span></div>
    <p class="tool-foot"><small>${esc(r.note)}${r.mock ? ' ' + esc(t('pt.mock', '(dados de teste)')) : ''} ${esc(t('cal.click', 'Toque em um dia para usar a data na busca.'))}</small></p>`;
}

async function runCalendar() {
  const p = plans();
  if (p.cal.error) return refresh();
  const btn = $('cal-run');
  armOrRun(btn, p.cal.calls, async () => {
    busy.cal = true;
    refresh();
    $('cal-msg').textContent = t('cal.loading', 'Consultando {n} datas…', { n: p.cal.calls });
    $('cal-out').innerHTML = '<div class="tool-loading" aria-hidden="true"></div>';
    try {
      const r = await api('price-calendar', { ...p.q, calendar: { month: $('cal-month').value, samples: +$('cal-n').value }, confirmCalls: p.cal.calls });
      renderCalendar(r);
      const failed = r.days.filter(d => d.error).length;
      $('cal-msg').textContent = failed ? pl(failed, t('cal.partial.one', '{n} data sem resposta do provedor.', { n: failed }), t('cal.partial', '{n} datas sem resposta do provedor.', { n: failed })) : '';
    } catch (e) {
      $('cal-out').innerHTML = '';
      $('cal-msg').textContent = e.message;
    } finally {
      busy.cal = false;
      refresh();
    }
  });
}

// ---------- round trip vs two one-ways ----------
function cheapestRound() {
  const list = state.selectedOutbound ? state.initialOffers : state.offers;
  return list.filter(o => o.kind === 'flight' && !o.returnLeg && Number.isFinite(o.price)).sort((a, b) => a.price - b.price)[0] || null;
}

function renderOneWays(r) {
  const cur = r.currency;
  const round = cheapestRound();
  const v = tripVerdict(round?.price, r.outbound.price, r.inbound.price);
  const leg = (name, x) => `<li><span class="ow-name">${esc(name)} <small class="muted">${esc(fmtDay(x.date))}</small></span>
    <span class="ow-detail">${x.price != null ? `<b>${esc(money(x.price, cur))}</b> <small>${esc([x.airline, stopsTxt(x.stops)].filter(Boolean).join(' · '))}</small>` : `<span class="muted">${esc(x.error || t('ow.none', 'sem resultados'))}</span>`}</span></li>`;
  const verdict = v.cheaper === 'oneways'
    ? `<p class="ow-verdict good">${esc(t('ow.onewaysWin', 'Duas só ida saem {d} mais baratas ({p}%).', { d: money(-v.diff, cur), p: v.pct.toFixed(0) }))}</p>`
    : v.cheaper === 'round' ? `<p class="ow-verdict">${esc(t('ow.roundWins', 'A ida e volta sai {d} mais barata ({p}%).', { d: money(v.diff, cur), p: v.pct.toFixed(0) }))}</p>`
      : v.cheaper === 'tie' ? `<p class="ow-verdict">${esc(t('ow.tie', 'Praticamente o mesmo preço.'))}</p>`
        : `<p class="ow-verdict">${esc(t('ow.unknown', 'Não foi possível comparar: faltou preço em um dos trechos.'))}</p>`;
  $('ow-out').innerHTML = `<ul class="ow-list">
      <li class="ow-round"><span class="ow-name">${esc(t('ow.round', 'Ida e volta (menor da lista)'))}</span><span class="ow-detail">${round ? `<b>${esc(money(round.price, round.currency || cur))}</b> <small>${esc(round.airline || '')}</small>` : '—'}</span></li>
      ${leg(t('ow.out', 'Só ida'), r.outbound)}
      ${leg(t('ow.back', 'Só volta'), r.inbound)}
      <li class="ow-sum"><span class="ow-name">${esc(t('ow.sum', 'Soma das duas só ida'))}</span><span class="ow-detail"><b>${r.total != null ? esc(money(r.total, cur)) : '—'}</b></span></li>
    </ul>${verdict}<p class="tool-foot"><small>${esc(r.note)}${r.mock ? ' ' + esc(t('pt.mock', '(dados de teste)')) : ''}</small></p>`;
}

async function runOneWays() {
  const p = plans();
  if (p.ow.error) return refresh();
  armOrRun($('ow-run'), p.ow.calls, async () => {
    busy.ow = true;
    refresh();
    $('ow-msg').textContent = t('ow.loading', 'Consultando os dois trechos…');
    $('ow-out').innerHTML = '<div class="tool-loading" aria-hidden="true"></div>';
    try {
      const r = await api('oneways', { ...p.q, confirmCalls: p.ow.calls });
      renderOneWays(r);
      $('ow-msg').textContent = '';
    } catch (e) {
      $('ow-out').innerHTML = '';
      $('ow-msg').textContent = e.message;
    } finally {
      busy.ow = false;
      refresh();
    }
  });
}

export function init() {
  const box = $('price-tools');
  if (!box) return;
  box.innerHTML = markup();
  root = box;
  $('cal-run').addEventListener('click', runCalendar);
  $('ow-run').addEventListener('click', runOneWays);
  root.addEventListener('change', e => { if (e.target.closest('select')) refresh(); });
  root.addEventListener('click', e => {
    const d = e.target.closest('.hc-day[data-depart]');
    if (d) {
      root.querySelectorAll('.hc-day.picked').forEach(x => x.classList.remove('picked'));
      d.classList.add('picked');
      applyDates(d.dataset.depart, d.dataset.back || null);
    }
  });
  on('search:done', ({ query: q, isReturn }) => {
    if (isReturn) return;
    const fits = ['single', 'alternatives'].includes(q.mode) && ['one', 'round'].includes(q.type) && q.provider !== 'cache';
    const changed = JSON.stringify(baseQuery) !== JSON.stringify(q);
    baseQuery = fits ? q : null;
    box.hidden = !fits;
    if (changed) {
      $('cal-out').innerHTML = ''; $('ow-out').innerHTML = ''; $('ow-msg').textContent = '';
      const d = q.slices?.[0]?.departure_date;
      const m = d ? d.slice(0, 7) : addDays(today, 30).slice(0, 7);
      if ([...$('cal-month').options].some(o => o.value === m)) $('cal-month').value = m;
    }
    refresh();
    emit('price-tools:change', {});
  });
  refresh();
}
