// Search form: trip type, passengers/ages, mode, legs, building the query.
//
// Extension points:
//   registerQueryExtender(fn)  fn(query) => query | void — add fields to the
//                              /api/search body (e.g. search-extras filters).
//   registerValidator(fn)      fn(query) => string | void — return a pt-BR
//                              message to block the search.
//   registerLegEnhancer(fn)    fn(legEl, index) — called for every leg row
//                              (existing and future), e.g. autocomplete, swap, calendar.
//   readQuery()                build the query from the form (null if invalid).
//   applyQuery(q)              prefill the form from a query (share link, recent search);
//                              emits form:applied {query}.
//   addLeg()                   append a leg row (multi-city).
//   setPassengers({adults, ages, infantSeat}) / getPassengers()
//
// Airport fields: an enhanced input (airport-input.js) exposes el.apGet() (codes
// string, metro codes kept) and el.apSet(codes). Plain inputs use el.value.
// Metro codes (SAO, NYC...) are expanded here before the query is sent.
import { $, codes, today } from './util.js';
import { emit, on } from './state.js';
import { setStatus as showStatus } from './results.js';
import { t } from './i18n.js';
import { expandMetros, MAX_CODES } from './lib/metros.js';

const extenders = [];
const validators = [];
const legEnhancers = [];

export const registerQueryExtender = fn => { extenders.push(fn); };
export const registerValidator = fn => { validators.push(fn); };

export function registerLegEnhancer(fn) {
  legEnhancers.push(fn);
  document.querySelectorAll('#legs .leg').forEach((leg, i) => runEnhancer(fn, leg, i));
}

function runEnhancer(fn, leg, i) {
  try { fn(leg, i); } catch (e) { console.error('[voa] leg enhancer failed', e); }
}

/** Codes typed/selected in an airport field (metro codes kept, e.g. "SAO,MIA"). */
export const readCodes = el => (el?.apGet ? el.apGet() : codes(el?.value));
/** Set an airport field ("GRU,CGH" or "SAO"). */
export function writeCodes(el, value) {
  if (!el) return;
  if (el.apSet) el.apSet(value || '');
  else el.value = value || '';
}

export function addLeg() {
  const d = document.createElement('div');
  d.className = 'fields leg';
  d.innerHTML = `<label class="leg-origin">${t('form.origin', 'Origem')}<input class="origin" placeholder="${t('form.originPh', 'Cidade ou aeroporto')}" autocomplete="off"></label><label class="leg-destination">${t('form.destination', 'Destino')}<input class="destination" placeholder="${t('form.destinationPh', 'Cidade ou aeroporto')}" autocomplete="off"></label><label class="leg-date">${t('form.date', 'Data')}<input class="date" type="date" min="${today}"></label>`;
  $('legs').append(d);
  if ($('mode') && $('mode').value !== 'single') d.querySelector('.destination').disabled = true;
  const i = $('legs').children.length - 1;
  legEnhancers.forEach(fn => runEnhancer(fn, d, i));
  // multi-city: the new leg starts where the previous one ends
  const prev = d.previousElementSibling;
  if (prev) chainOrigin(prev, d);
  return d;
}

/** Copy the previous leg's destination into the next leg's origin while that origin is empty. */
function chainOrigin(prev, next) {
  const dest = readCodes(prev?.querySelector('.destination'));
  const orig = next?.querySelector('.origin');
  if (dest && orig && !readCodes(orig)) writeCodes(orig, dest);
}

/** "Trecho N" labels + separators when there is more than one leg (css: #legs.multi). */
function numberLegs() {
  const legs = [...$('legs').children];
  $('legs').classList.toggle('multi', legs.length > 1);
  legs.forEach((leg, i) => { leg.dataset.title = t('form.legTitle', 'Trecho {n}', { n: i + 1 }); });
}

function renderAges() {
  const n = Math.max(0, Math.min(8, Math.floor(+$('children').value || 0)));
  const old = [...$('ages').querySelectorAll('select')].map(e => e.value);
  $('ages').innerHTML = Array.from({ length: n }, (_, i) =>
    `<label>${t('form.ageN', 'Idade na viagem — passageiro {n}', { n: i + 1 })}<select required><option value="" ${old[i] == null ? 'selected' : ''}>${t('form.pick', 'Selecione')}</option>${
      Array.from({ length: 18 }, (_, j) => `<option value="${j}" ${String(j) === old[i] ? 'selected' : ''}>${j === 0 ? t('form.under1', 'Menos de 1 ano') : t('form.years', '{n} anos', { n: j })}</option>`).join('')
    }</select></label>`).join('');
}

/** Current passengers from the form: {adults, ages (may contain '' when unset), infantSeat}. */
export function getPassengers() {
  return {
    adults: Math.max(1, Math.floor(+$('adults').value || 1)),
    ages: [...$('ages').querySelectorAll('select')].map(e => (e.value === '' ? '' : Number(e.value))),
    infantSeat: $('infantSeat').value === '1',
  };
}

/** Set passengers (ages: numbers 0–17, '' = not chosen yet). Emits form:passengers. */
export function setPassengers({ adults, ages, infantSeat } = {}) {
  if (adults != null) $('adults').value = String(Math.max(1, Math.min(9, adults)));
  if (Array.isArray(ages)) {
    $('children').value = String(ages.length);
    $('ages').innerHTML = '';
    renderAges();
    [...$('ages').querySelectorAll('select')].forEach((s, i) => { s.value = ages[i] === '' || ages[i] == null ? '' : String(ages[i]); });
  }
  if (infantSeat != null) $('infantSeat').value = infantSeat ? '1' : '0';
  emit('form:passengers', getPassengers());
}

export function modeChange() {
  const mode = $('mode').value;
  $('alternativesBox').hidden = mode !== 'alternatives';
  document.querySelectorAll('.destination').forEach(e => { e.disabled = mode !== 'single'; });
  if (mode !== 'single' && $('type').value === 'multi') {
    $('type').value = 'round';
    typeChange();
  }
  emit('form:change', { mode: $('mode').value, type: $('type').value });
}

export function typeChange() {
  const type = $('type').value;
  $('returnBox').style.display = type === 'round' ? 'flex' : 'none';
  $('add').hidden = type !== 'multi';
  if (type !== 'multi') {
    while ($('legs').children.length > 1) $('legs').lastChild.remove();
  } else {
    $('mode').value = 'single';
    if ($('legs').children.length === 1) addLeg();
    modeChange();
  }
  emit('form:change', { mode: $('mode').value, type: $('type').value });
}

const expand = s => expandMetros(s).join(',');
const CODE_LIST = /^[A-Z]{3}(,[A-Z]{3})*$/;

/**
 * Build the /api/search body from the form. Returns null (and shows a message) if invalid.
 * With {quiet: true} nothing is shown (used to preview costs while the user types).
 */
export function readQuery({ quiet = false, onInvalid = null } = {}) {
  const setStatus = quiet ? () => {} : (msg, field) => (onInvalid ? onInvalid(msg, field) : showStatus(msg));
  const mode = $('mode').value, type = $('type').value;
  const raw = [...document.querySelectorAll('.leg')].map(d => ({
    origin: readCodes(d.querySelector('.origin')),
    destination: readCodes(d.querySelector('.destination')),
    departure_date: d.querySelector('.date').value,
  }));
  const ages = [...$('ages').querySelectorAll('select')].map(e => e.value);
  if (ages.some(x => x === '') || ages.length !== Number($('children').value)) {
    setStatus(t('form.ages', 'Selecione a idade de cada criança ou adolescente.'), $('pax-button') || $('ages'));
    return null;
  }
  if (mode === 'alternatives') raw[0].destination = readCodes($('alternatives'));
  const explore = ['br', 'world', 'all'].includes(mode);
  for (const [i, s] of raw.entries()) {
    const leg = raw.length > 1 ? ' ' + t('form.legN', '(trecho {n})', { n: i + 1 }) : '';
    if (!s.origin || !CODE_LIST.test(s.origin)) {
      setStatus(t('form.pickOrigin', 'Escolha a origem{leg} na lista de sugestões (cidade, aeroporto ou código IATA).', { leg }), document.querySelectorAll('.leg')[i]?.querySelector('.origin'));
      return null;
    }
    if (!explore && (!s.destination || !CODE_LIST.test(s.destination))) {
      setStatus(t('form.pickDestination', 'Escolha o destino{leg} na lista de sugestões (cidade, aeroporto ou código IATA).', { leg }), mode === 'alternatives' ? $('alternatives') : document.querySelectorAll('.leg')[i]?.querySelector('.destination'));
      return null;
    }
    if (expandMetros(s.origin).length > MAX_CODES || expandMetros(s.destination).length > MAX_CODES) {
      setStatus(t('form.tooMany', 'Use no máximo {n} aeroportos por campo.', { n: MAX_CODES }));
      return null;
    }
  }
  const slices = raw.map(s => ({ ...s, origin: expand(s.origin), destination: explore && mode !== 'alternatives' ? s.destination && expand(s.destination) : expand(s.destination) }));
  let q = {
    mode, type, slices,
    back: $('back').value,
    adults: +$('adults').value,
    ages: ages.map(Number),
    cabin: $('cabin').value,
    infantSeat: $('infantSeat').value === '1',
    provider: $('provider').value,
  };
  for (const fn of extenders) q = fn(q) || q;
  for (const fn of validators) {
    const msg = fn(q);
    if (msg) { setStatus(msg); return null; }
  }
  return q;
}

/**
 * Prefill the form from a search body (e.g. decoded share link or a recent search).
 * Leg codes may be metro codes; `slice.display` (from query-url) is preferred for chips.
 */
export function applyQuery(q) {
  if (!q || !Array.isArray(q.slices) || !q.slices.length) return false;
  const set = (id, v) => { if (v != null && $(id) && [...($(id).options || [])].some(o => o.value === String(v))) $(id).value = String(v); };
  set('type', q.type);
  typeChange();
  set('mode', q.type === 'multi' ? 'single' : q.mode);
  modeChange();
  const want = q.type === 'multi' ? Math.min(6, Math.max(2, q.slices.length)) : 1;
  while ($('legs').children.length < want) addLeg();
  while ($('legs').children.length > want) $('legs').lastChild.remove();
  [...$('legs').children].forEach((leg, i) => {
    const s = q.slices[i] || {};
    const disp = s.display || {};
    writeCodes(leg.querySelector('.origin'), (disp.origin || []).join(',') || s.origin || '');
    if (!(q.mode === 'alternatives' && i === 0)) writeCodes(leg.querySelector('.destination'), (disp.destination || []).join(',') || s.destination || '');
    leg.querySelector('.date').value = s.departure_date || '';
  });
  if (q.mode === 'alternatives') writeCodes($('alternatives'), (q.slices[0].display?.destination || []).join(',') || q.slices[0].destination || '');
  $('back').value = q.type === 'round' ? q.back || '' : '';
  set('cabin', q.cabin);
  set('provider', q.provider);
  setPassengers({ adults: q.adults, ages: q.ages || [], infantSeat: !!q.infantSeat });
  emit('form:applied', { query: q });
  return true;
}

export function init() {
  new MutationObserver(numberLegs).observe($('legs'), { childList: true });
  addLeg();
  numberLegs();
  // a destination picked in leg N fills an empty origin in leg N+1
  $('legs').addEventListener('ap:change', e => {
    if (!e.target.classList?.contains('destination') || $('type').value !== 'multi') return;
    const leg = e.target.closest('.leg');
    if (leg?.nextElementSibling) chainOrigin(leg, leg.nextElementSibling);
  });
  $('back').min = today;
  writeCodes($('legs').querySelector('.origin'), 'GRU');
  $('children').addEventListener('input', () => { renderAges(); emit('form:passengers', getPassengers()); });
  ['adults', 'infantSeat'].forEach(id => $(id).addEventListener('input', () => emit('form:passengers', getPassengers())));
  $('ages').addEventListener('change', () => emit('form:passengers', getPassengers()));
  $('type').addEventListener('change', typeChange);
  $('mode').addEventListener('change', modeChange);
  $('add').addEventListener('click', () => { if ($('legs').children.length < 6) addLeg(); });
  $('search').addEventListener('click', () => {
    clearFormMsg();
    const query = readQuery({ onInvalid: formError });
    if (!query) return;
    // Checks the page can do before asking the server (saves a round trip).
    const legs = [...document.querySelectorAll('.leg')];
    const noDate = legs.find(l => !l.querySelector('.date').value);
    if (noDate) return formError(t('form.pickDate', 'Escolha a data da viagem.'), noDate.querySelector('.date'));
    if ($('type').value === 'round' && !$('back').value) return formError(t('form.pickBack', 'Escolha a data de volta.'), $('back'));
    emit('search:request', { query });
  });
  on('auth:required', () => {
    const empty = !$('access').value.trim();
    // Run after the "scroll to results" started by search.js, so the password field wins.
    setTimeout(() => formError(empty
      ? t('form.needCode', 'Digite a senha do site para buscar.')
      : t('form.wrongCode', 'Senha do site incorreta. Confira e tente de novo.'), $('access')), 450);
  });
}


// --- Visible feedback next to the search button (the #status line sits far below on phones). ---
function formMsgEl() {
  let el = document.getElementById('search-msg');
  if (!el) {
    el = document.createElement('p');
    el.id = 'search-msg';
    el.className = 'search-msg';
    el.setAttribute('role', 'alert');
    $('search').insertAdjacentElement('afterend', el);
  }
  return el;
}
export function clearFormMsg() {
  const el = document.getElementById('search-msg');
  if (el) { el.textContent = ''; el.hidden = true; }
  document.querySelectorAll('.field-error').forEach(e => e.classList.remove('field-error'));
}
export function formError(msg, field) {
  const el = formMsgEl();
  el.textContent = msg;
  el.hidden = false;
  showStatus(msg);
  const box = field && (field.closest('.airport-input, .chip-input, label, .field') || field);
  if (box) {
    box.classList.remove('field-error');
    void box.offsetWidth; // restart the shake animation
    box.classList.add('field-error');
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => { try { field.focus({ preventScroll: true }); } catch {} }, 350);
  }
  return null;
}
