// passengers.js — passenger selector popover with +/- steppers.
//
// Replaces the visible #adults / #children / ages / #infantSeat fields (kept in
// the DOM, hidden, as the source of truth read by form.readQuery) with one
// "Passageiros" button. The popover has:
//   Adultos (1–9) · Crianças e adolescentes (2–17, age per child) ·
//   Bebês (< 2 anos, age per baby, no colo / com assento).
// Rules enforced live: total ≤ 9, at least 1 adult, babies ≤ adults.
// Syncs both ways with form.js via setPassengers()/getPassengers() and the
// form:passengers / form:applied events.
import { $, esc } from './util.js';
import { on } from './state.js';
import { t } from './i18n.js';
import { getPassengers, setPassengers } from './form.js';

const MAX = 9;
let st = { adults: 1, kids: [], babies: [], seat: false };
let btn, pop, backdrop, syncing = false;
// Validation state: a missing child age is flagged only after that select lost focus
// (touched) or after "Concluir" / Buscar (showAll) — not as soon as the child is added.
let touched = new Set(), showAll = false;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function summarize({ adults, kids, babies }) {
  const parts = [plural(adults, t('pax.adult', 'adulto'), t('pax.adults', 'adultos'))];
  if (kids.length) parts.push(plural(kids.length, t('pax.child', 'criança'), t('pax.children', 'crianças')));
  if (babies.length) parts.push(plural(babies.length, t('pax.baby', 'bebê'), t('pax.babies', 'bebês')));
  return parts.join(', ');
}

function fromForm() {
  const p = getPassengers();
  st = {
    adults: p.adults,
    kids: p.ages.filter(a => a === '' || a >= 2),
    babies: p.ages.filter(a => a !== '' && a < 2),
    seat: p.infantSeat,
  };
}

function toForm() {
  syncing = true;
  try { setPassengers({ adults: st.adults, ages: [...st.kids, ...st.babies], infantSeat: st.seat }); } finally { syncing = false; }
}

const total = () => st.adults + st.kids.length + st.babies.length;

function stepper(key, label, hint, value, canDec, canInc) {
  return `<div class="pax-row" data-key="${key}">
    <div class="pax-label"><b id="pax-${key}-l">${esc(label)}</b><small>${esc(hint)}</small></div>
    <div class="stepper" role="group" aria-labelledby="pax-${key}-l">
      <button type="button" class="step" data-step="-1" aria-label="${esc(t('pax.less', 'Remover: {what}', { what: label }))}" ${canDec ? '' : 'disabled'}>−</button>
      <output aria-live="polite" aria-label="${esc(label)}">${value}</output>
      <button type="button" class="step" data-step="1" aria-label="${esc(t('pax.more', 'Adicionar: {what}', { what: label }))}" ${canInc ? '' : 'disabled'}>+</button>
    </div></div>`;
}

const flagged = (kind, i, value) => value === '' && kind === 'kids' && (showAll || touched.has(i));

function ageSelect(kind, i, value) {
  const opts = kind === 'kids'
    ? Array.from({ length: 16 }, (_, j) => j + 2).map(a => [a, t('pax.years', '{n} anos', { n: a })])
    : [[0, t('pax.under1', 'Menos de 1 ano')], [1, t('pax.one', '1 ano')]];
  const n = i + 1;
  const label = kind === 'kids' ? t('pax.childAge', 'Idade da criança {n}', { n }) : t('pax.babyAge', 'Idade do bebê {n}', { n });
  return `<label class="pax-age">${esc(label)}<select data-kind="${kind}" data-i="${i}" ${flagged(kind, i, value) ? 'class="missing" aria-invalid="true"' : ''}>
    ${kind === 'kids' ? `<option value="" ${value === '' ? 'selected' : ''}>${esc(t('pax.choose', 'Selecione'))}</option>` : ''}
    ${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`).join('')}
  </select></label>`;
}

function render() {
  const full = total() >= MAX;
  const missing = st.kids.some((a, i) => flagged('kids', i, a));
  pop.querySelector('.pax-body').innerHTML =
    stepper('adults', t('pax.adultsL', 'Adultos'), t('pax.adultsH', '18 anos ou mais'), st.adults, st.adults > Math.max(1, st.babies.length), !full) +
    stepper('kids', t('pax.kidsL', 'Crianças e adolescentes'), t('pax.kidsH', '2 a 17 anos'), st.kids.length, st.kids.length > 0, !full) +
    (st.kids.length ? `<div class="pax-ages">${st.kids.map((a, i) => ageSelect('kids', i, a)).join('')}</div>` : '') +
    stepper('babies', t('pax.babiesL', 'Bebês'), t('pax.babiesH', 'menores de 2 anos'), st.babies.length, st.babies.length > 0, !full && st.babies.length < st.adults) +
    (st.babies.length ? `<div class="pax-ages">${st.babies.map((a, i) => ageSelect('babies', i, a)).join('')}</div>
      <fieldset class="pax-seat"><legend>${esc(t('pax.seatL', 'Bebês viajam'))}</legend>
        <label><input type="radio" name="pax-seat" value="0" ${st.seat ? '' : 'checked'}> ${esc(t('pax.lap', 'No colo'))}</label>
        <label><input type="radio" name="pax-seat" value="1" ${st.seat ? 'checked' : ''}> ${esc(t('pax.seat', 'Com assento'))}</label>
      </fieldset>` : '');
  pop.querySelector('.pax-msg').textContent = missing
    ? t('pax.missing', 'Informe a idade de cada criança na data da viagem.')
    : full ? t('pax.max', 'Máximo de 9 passageiros por busca.')
      : st.babies.length && st.babies.length >= st.adults ? t('pax.babyRule', 'Cada bebê precisa de um adulto responsável.') : '';
  updateButton();
}

function updateButton() {
  const missing = st.kids.some(a => a === '');
  btn.querySelector('.pax-sum').textContent = summarize(st) + (missing ? ' · ' + t('pax.agePending', 'idade pendente') : '');
  btn.classList.toggle('warn', missing);
}

function open(validate = false) {
  fromForm();
  touched = new Set();
  showAll = validate;
  render();
  pop.hidden = false;
  backdrop.hidden = false;
  btn.setAttribute('aria-expanded', 'true');
  pop.querySelector('.step:not([disabled])')?.focus();
}

function close(focus = true) {
  if (pop.hidden) return;
  pop.hidden = true;
  backdrop.hidden = true;
  btn.setAttribute('aria-expanded', 'false');
  if (focus) btn.focus();
}

function onStep(e) {
  const b = e.target.closest('.step');
  if (!b || b.disabled) return;
  const key = b.closest('.pax-row').dataset.key, d = +b.dataset.step;
  if (key === 'adults') st.adults = Math.max(1, Math.min(MAX, st.adults + d));
  if (key === 'kids') { if (d > 0) st.kids.push(''); else st.kids.pop(); }
  if (key === 'babies') { if (d > 0) st.babies.push(0); else st.babies.pop(); }
  toForm();
  render();
  // keep focus on the same button for repeated presses
  const again = pop.querySelector(`.pax-row[data-key="${key}"] .step[data-step="${d}"]`);
  (again && !again.disabled ? again : pop.querySelector(`.pax-row[data-key="${key}"] .step:not([disabled])`))?.focus();
  if (key === 'kids' && d > 0) pop.querySelector(`select[data-kind="kids"][data-i="${st.kids.length - 1}"]`)?.focus();
}

export function init() {
  const adults = $('adults');
  if (!adults) return;
  const hide = el => { const l = el?.closest('label') || el; if (l) { l.hidden = true; l.classList.add('pax-src'); } };
  const field = document.createElement('div');
  field.className = 'pax-field';
  field.innerHTML = `<span class="pax-title" id="pax-title">${esc(t('pax.title', 'Passageiros'))}</span>
    <button type="button" id="pax-btn" class="pax-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="pax-pop" aria-describedby="pax-title">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0 2c-4 0-8 2-8 5v1h16v-1c0-3-4-5-8-5Z"/></svg>
      <span class="pax-sum"></span><span aria-hidden="true" class="caret">▾</span></button>
    <div class="pax-backdrop" hidden></div>
    <div id="pax-pop" class="pax-pop pop-card" role="dialog" aria-label="${esc(t('pax.dialog', 'Escolher passageiros'))}" hidden>
      <div class="pax-head"><span class="sheet-handle" aria-hidden="true"></span><b>${esc(t('pax.title', 'Passageiros'))}</b><button type="button" class="pax-x" aria-label="${esc(t('pax.close', 'Fechar'))}">✕</button></div>
      <div class="pax-body"></div>
      <p class="pax-msg" role="status"></p>
      <div class="pax-foot"><small>${esc(t('pax.note', 'Idades na data da viagem. Até 9 pessoas; regras de bebês e menores variam por companhia.'))}</small><button type="button" class="pax-done">${esc(t('pax.done', 'Concluir'))}</button></div>
    </div>`;
  adults.closest('label').before(field);
  hide(adults); hide($('children')); hide($('infantSeat'));
  $('ages').hidden = true;
  btn = field.querySelector('#pax-btn');
  pop = field.querySelector('#pax-pop');
  backdrop = field.querySelector('.pax-backdrop');
  backdrop.addEventListener('click', () => close(false));
  pop.querySelector('.pax-x').addEventListener('click', () => close());
  pop.addEventListener('focusout', e => {
    const s = e.target.closest?.('select[data-kind="kids"]');
    if (!s) return;
    touched.add(+s.dataset.i);
    // flag in place (a re-render here would steal focus from the next control)
    const bad = flagged('kids', +s.dataset.i, st.kids[+s.dataset.i]);
    s.classList.toggle('missing', bad);
    if (bad) s.setAttribute('aria-invalid', 'true'); else s.removeAttribute('aria-invalid');
    if (bad) pop.querySelector('.pax-msg').textContent = t('pax.missing', 'Informe a idade de cada criança na data da viagem.');
  });
  btn.addEventListener('click', () => (pop.hidden ? open() : close()));
  pop.addEventListener('click', onStep);
  pop.querySelector('.pax-done').addEventListener('click', () => {
    const i = st.kids.findIndex(a => a === '');
    if (i < 0) { close(); return; }
    showAll = true;
    render();
    pop.querySelector(`select[data-kind="kids"][data-i="${i}"]`)?.focus();
  });
  pop.addEventListener('change', e => {
    const s = e.target.closest('select[data-kind]');
    if (s) st[s.dataset.kind][+s.dataset.i] = s.value === '' ? '' : Number(s.value);
    if (e.target.name === 'pax-seat') st.seat = e.target.value === '1';
    toForm();
    render();
    if (s) pop.querySelector(`select[data-kind="${s.dataset.kind}"][data-i="${s.dataset.i}"]`)?.focus();
  });
  pop.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(); } });
  document.addEventListener('mousedown', e => { if (!pop.hidden && !field.contains(e.target)) close(false); });
  on('form:passengers', () => { if (!syncing) { fromForm(); updateButton(); if (!pop.hidden) render(); } });
  on('search:request', () => { fromForm(); updateButton(); });
  // Searching with an age still missing: open the selector where it must be fixed.
  $('search')?.addEventListener('click', () => { fromForm(); if (st.kids.some(a => a === '')) open(true); });
  fromForm();
  updateButton();
}
