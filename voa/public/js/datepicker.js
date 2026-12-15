// datepicker.js — accessible calendar popover for the date fields.
//
// Each date input (.leg .date and #back) stays a native <input type="date">
// (fallback: typing / native mobile picker keep working) and gets a calendar
// button. The popover (role=dialog with role=grid months) supports:
//  - range selection for round trips (ida → volta in one go, with hover preview);
//  - single date for one-way / multi-city legs (min = previous leg's date);
//  - keyboard: arrows (day/week), PageUp/PageDown (month), Home/End (week),
//    Enter/Space select, Esc closes and returns focus to the trigger.
// 2 months side by side on wide screens, 1 month as a bottom sheet on phones.
// Emits dates:picked {start, end} after a selection.
import { $, today } from './util.js';
import { emit, on } from './state.js';
import { t, getLocale } from './i18n.js';
import { registerLegEnhancer } from './form.js';
import { addDays, addMonths, monthGrid, diffDays, isIso, clamp, rangeClick } from './lib/calendar.js';
import { MAX_AHEAD_DAYS } from './lib/flex-plan.js';

const MAX = addDays(today, MAX_AHEAD_DAYS);
const ICON = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M7 2h2v2h6V2h2v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3V2Zm12 8H5v9h14v-9ZM5 8h14V6H5v2Zm2 4h3v3H7v-3Z"/></svg>';

let pop, st = null;

const fmt = (iso, opts) => new Intl.DateTimeFormat(getLocale(), { timeZone: 'UTC', ...opts }).format(new Date(iso + 'T00:00:00Z'));
const short = iso => (iso ? fmt(iso, { weekday: 'short', day: 'numeric', month: 'short' }) : '—');
const wide = () => window.innerWidth >= 700;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

function firstLeg() { return document.querySelector('#legs .leg .date'); }
function isRoundAnchor(input) {
  return $('type')?.value === 'round' && (input === $('back') || input === firstLeg());
}

function minFor(input) {
  if (input === $('back')) return firstLeg()?.value && isIso(firstLeg().value) ? firstLeg().value : today;
  const legs = [...document.querySelectorAll('#legs .leg .date')];
  const i = legs.indexOf(input);
  const prev = i > 0 ? legs[i - 1].value : '';
  return isIso(prev) && prev > today ? prev : today;
}

function setValue(input, v) {
  if (!input || input.value === v) return;
  input.value = v;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

function build() {
  pop = document.createElement('div');
  pop.id = 'datepicker';
  pop.className = 'dp';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-modal', 'false');
  pop.hidden = true;
  pop.innerHTML = `
    <div class="dp-head"><b class="dp-title" id="dp-title"></b><button type="button" class="dp-icon dp-close" aria-label="${t('dp.close', 'Fechar calendário')}">×</button></div>
    <div class="dp-nav"><button type="button" class="dp-icon dp-prev" aria-label="${t('dp.prev', 'Mês anterior')}">‹</button><button type="button" class="dp-icon dp-next" aria-label="${t('dp.next', 'Próximo mês')}">›</button></div>
    <div class="dp-months"></div>
    <div class="dp-foot"><span class="dp-sel" aria-live="polite"></span><span class="dp-btns"><button type="button" class="secondary dp-clear">${t('dp.clear', 'Limpar')}</button><button type="button" class="dp-done">${t('dp.done', 'Concluir')}</button></span></div>`;
  pop.setAttribute('aria-labelledby', 'dp-title');
  const backdrop = document.createElement('div');
  backdrop.className = 'dp-backdrop';
  backdrop.hidden = true;
  document.body.append(backdrop, pop);
  backdrop.addEventListener('click', () => close(false));
  pop.querySelector('.dp-close').addEventListener('click', () => close(true));
  pop.querySelector('.dp-done').addEventListener('click', () => close(true));
  pop.querySelector('.dp-prev').addEventListener('click', () => { st.view = addMonths(st.view, -1); clampView(); render(); });
  pop.querySelector('.dp-next').addEventListener('click', () => { st.view = addMonths(st.view, 1); clampView(); render(); });
  pop.querySelector('.dp-clear').addEventListener('click', () => {
    st.start = ''; st.end = ''; st.phase = 'start';
    if (st.range) { setValue(firstLeg(), ''); setValue($('back'), ''); } else setValue(st.input, '');
    render(true);
  });
  pop.querySelector('.dp-months').addEventListener('click', e => {
    const b = e.target.closest('.dp-day');
    if (b && !b.disabled) select(b.dataset.date);
  });
  pop.querySelector('.dp-months').addEventListener('mouseover', e => {
    const b = e.target.closest('.dp-day');
    if (!st?.range || st.phase !== 'end' || !b) return;
    st.hover = b.dataset.date;
    paintRange();
  });
  pop.addEventListener('keydown', onKey);
  document.addEventListener('mousedown', e => {
    if (st && !pop.contains(e.target) && !e.target.closest('.dp-btn') && !e.target.closest('.dp-backdrop')) close(false);
  });
  window.addEventListener('resize', () => { if (st) { render(); place(); } });
}

function clampView() {
  const minView = st.min.slice(0, 7) + '-01', maxView = MAX.slice(0, 7) + '-01';
  const span = wide() ? 1 : 0;
  if (st.view < minView) st.view = minView;
  if (addMonths(st.view, span) > maxView) st.view = addMonths(maxView, -span);
}

function monthHtml(first) {
  // 2023-01-01 is a Sunday: weekday names in the current locale, Sunday first.
  const days = Array.from({ length: 7 }, (_, i) => [fmt(addDays('2023-01-01', i), { weekday: 'long' }), fmt(addDays('2023-01-01', i), { weekday: 'narrow' })]);
  const weeks = monthGrid(first);
  const name = cap(fmt(first, { month: 'long', year: 'numeric' }));
  return `<table class="dp-month" role="grid" aria-label="${name}">
    <caption>${name}</caption>
    <thead><tr>${days.map(([l, n]) => `<th scope="col" abbr="${l}"><span aria-hidden="true">${n}</span></th>`).join('')}</tr></thead>
    <tbody>${weeks.map(w => `<tr>${w.map(d => d
      ? `<td role="gridcell"><button type="button" class="dp-day${d === today ? ' today' : ''}" data-date="${d}" tabindex="-1"${d < st.min || d > MAX ? ' disabled' : ''} aria-label="${fmt(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}">${Number(d.slice(8))}</button></td>`
      : '<td role="gridcell"></td>').join('')}</tr>`).join('')}</tbody></table>`;
}

function paintRange() {
  const s = st.start, e = st.end || (st.range && st.phase === 'end' ? st.hover : '');
  pop.querySelectorAll('.dp-day').forEach(b => {
    const d = b.dataset.date;
    const sel = d === st.start || d === st.end || (!st.range && d === st.start);
    b.classList.toggle('sel', sel);
    b.classList.toggle('start', st.range && d === s);
    b.classList.toggle('end', st.range && !!e && d === e && e >= s);
    b.classList.toggle('in-range', st.range && !!s && !!e && d > s && d < e);
    b.setAttribute('aria-pressed', String(sel));
    b.tabIndex = d === st.focus ? 0 : -1;
  });
}

function summary() {
  if (!st.range) return st.start ? short(st.start) : t('dp.pick', 'Escolha uma data');
  const nights = st.start && st.end ? diffDays(st.end, st.start) : null;
  return `${t('dp.out', 'Ida')}: ${short(st.start)} · ${t('dp.back', 'Volta')}: ${short(st.end)}` +
    (nights != null ? ` (${nights} ${nights === 1 ? t('dp.night', 'noite') : t('dp.nights', 'noites')})` : '');
}

function render(keepFocus = false) {
  const n = wide() ? 2 : 1;
  pop.querySelector('.dp-months').innerHTML = Array.from({ length: n }, (_, i) => monthHtml(addMonths(st.view, i))).join('');
  pop.querySelector('.dp-title').textContent = st.range
    ? (st.phase === 'start' ? t('dp.titleOut', 'Escolha a data de ida') : t('dp.titleBack', 'Agora escolha a volta'))
    : t('dp.title', 'Escolha a data');
  pop.querySelector('.dp-sel').textContent = summary();
  const minView = st.min.slice(0, 7) + '-01';
  pop.querySelector('.dp-prev').disabled = st.view <= minView;
  pop.querySelector('.dp-next').disabled = addMonths(st.view, n - 1) >= MAX.slice(0, 7) + '-01';
  paintRange();
  if (!keepFocus) return;
  pop.querySelector(`.dp-day[data-date="${st.focus}"]`)?.focus();
}

function place() {
  const r = st.trigger.getBoundingClientRect();
  if (!wide()) {
    pop.classList.add('sheet');
    pop.style.left = pop.style.top = '';
    pop.previousElementSibling.hidden = false;
    return;
  }
  pop.classList.remove('sheet');
  pop.previousElementSibling.hidden = true;
  const w = pop.offsetWidth;
  const left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8, r.left));
  pop.style.left = left + window.scrollX + 'px';
  pop.style.top = r.bottom + window.scrollY + 6 + 'px';
}

function open(input, trigger) {
  if (!pop) build();
  const range = isRoundAnchor(input);
  const start = range ? firstLeg().value : input.value;
  const end = range ? $('back').value : '';
  const min = range ? minFor(firstLeg()) : minFor(input);
  st = {
    input, trigger, range,
    start: isIso(start) ? start : '',
    end: isIso(end) && (!start || end >= start) ? end : '',
    phase: range && input === $('back') && isIso(start) ? 'end' : 'start',
    min, hover: '',
  };
  const focus = clamp((st.phase === 'end' ? st.end || st.start : st.start) || min, min, MAX);
  st.focus = focus;
  st.view = focus.slice(0, 7) + '-01';
  clampView();
  pop.hidden = false;
  trigger.setAttribute('aria-expanded', 'true');
  render();
  place();
  pop.querySelector(`.dp-day[data-date="${st.focus}"]`)?.focus();
}

function close(returnFocus) {
  if (!st) return;
  pop.hidden = true;
  pop.previousElementSibling.hidden = true;
  st.trigger.setAttribute('aria-expanded', 'false');
  const trig = st.trigger;
  st = null;
  if (returnFocus) trig.focus();
}

function select(day) {
  st.focus = day;
  if (!st.range) {
    st.start = day;
    setValue(st.input, day);
    emit('dates:picked', { start: day, end: null });
    render(true);
    return close(true);
  }
  if (st.phase === 'start') {
    st.start = day;
    if (st.end && st.end < day) st.end = '';
    st.phase = 'end';
    setValue(firstLeg(), day);
    if (!st.end) setValue($('back'), '');
    render(true);
    return;
  }
  const next = rangeClick({ start: st.start, end: '' }, day);
  st.start = next.start;
  st.end = next.end;
  if (!next.done) {
    setValue(firstLeg(), day);
    render(true);
    return;
  }
  setValue(firstLeg(), st.start);
  setValue($('back'), st.end);
  emit('dates:picked', { start: st.start, end: st.end });
  render(true);
  close(true);
}

function move(n, unit = 'day') {
  let d = unit === 'month' ? addMonths(st.focus, n).slice(0, 8) + st.focus.slice(8) : addDays(st.focus, n);
  if (!isIso(d)) d = addDays(addMonths(st.focus, n + 1), -1);
  d = clamp(d, st.min, MAX);
  st.focus = d;
  const n2 = wide() ? 2 : 1;
  const first = st.view, last = addMonths(st.view, n2 - 1);
  if (d.slice(0, 7) < first.slice(0, 7)) st.view = d.slice(0, 7) + '-01';
  else if (d.slice(0, 7) > last.slice(0, 7)) st.view = addMonths(d.slice(0, 7) + '-01', -(n2 - 1));
  if (st.range && st.phase === 'end') st.hover = d;
  render(true);
}

function onKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); return close(true); }
  if (!e.target.classList.contains('dp-day')) return;
  const dow = new Date(st.focus + 'T00:00:00Z').getUTCDay();
  const map = {
    ArrowLeft: () => move(-1), ArrowRight: () => move(1), ArrowUp: () => move(-7), ArrowDown: () => move(7),
    PageUp: () => move(-1, 'month'), PageDown: () => move(1, 'month'), Home: () => move(-dow), End: () => move(6 - dow),
  };
  if (map[e.key]) { e.preventDefault(); map[e.key](); }
}

/** Add the calendar button to a native date input. */
export function enhanceDate(input) {
  if (!input || input.dataset.dp) return;
  input.dataset.dp = '1';
  input.max = MAX;
  const wrap = document.createElement('span');
  wrap.className = 'dp-wrap';
  input.replaceWith(wrap);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'dp-btn';
  b.setAttribute('aria-haspopup', 'dialog');
  b.setAttribute('aria-expanded', 'false');
  b.setAttribute('aria-label', t('dp.open', 'Abrir calendário'));
  b.title = t('dp.open', 'Abrir calendário');
  b.innerHTML = ICON;
  wrap.append(input, b);
  b.addEventListener('click', () => (st?.input === input ? close(true) : open(input, b)));
}

export function init() {
  registerLegEnhancer(leg => enhanceDate(leg.querySelector('.date')));
  enhanceDate($('back'));
  // Keep the return date coherent when the departure moves past it.
  document.getElementById('legs')?.addEventListener('change', e => {
    if (e.target === firstLeg() && $('back').value && $('back').value < e.target.value) $('back').value = '';
    if (e.target === firstLeg()) $('back').min = e.target.value || today;
  });
  on('form:change', () => { if (st) close(false); });
}
