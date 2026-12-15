// Search form: trip type, passengers/ages, mode, legs, building the query.
//
// Extension points:
//   registerQueryExtender(fn)  fn(query) => query | void — add fields to the
//                              /api/search body (e.g. search-extras filters).
//   registerValidator(fn)      fn(query) => string | void — return a pt-BR
//                              message to block the search.
//   readQuery()                build the query from the form (null if invalid).
//   addLeg()                   append a leg row (multi-city).
import { $, codes, today } from './util.js';
import { emit, on } from './state.js';
import { setStatus } from './results.js';

const extenders = [];
const validators = [];

export const registerQueryExtender = fn => { extenders.push(fn); };
export const registerValidator = fn => { validators.push(fn); };

export function addLeg() {
  const d = document.createElement('div');
  d.className = 'fields leg';
  d.innerHTML = `<label>Origem (IATA)<input class="origin" placeholder="GRU, CGH, VCP"></label><label>Destino (IATA)<input class="destination" placeholder="MIA, MCO"></label><label>Data<input class="date" type="date" min="${today}"></label>`;
  $('legs').append(d);
  return d;
}

function renderAges() {
  const n = Math.max(0, Math.min(8, Math.floor(+$('children').value || 0)));
  const old = [...$('ages').querySelectorAll('select')].map(e => e.value);
  $('ages').innerHTML = Array.from({ length: n }, (_, i) =>
    `<label>Idade na viagem — passageiro ${i + 1}<select required><option value="" ${old[i] == null ? 'selected' : ''}>Selecione</option>${
      Array.from({ length: 18 }, (_, j) => `<option value="${j}" ${String(j) === old[i] ? 'selected' : ''}>${j === 0 ? 'Menos de 1 ano' : j + ' anos'}</option>`).join('')
    }</select></label>`).join('');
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

/** Build the /api/search body from the form. Returns null (and shows a message) if invalid. */
export function readQuery() {
  const mode = $('mode').value, type = $('type').value;
  const slices = [...document.querySelectorAll('.leg')].map(d => ({
    origin: codes(d.querySelector('.origin').value),
    destination: codes(d.querySelector('.destination').value),
    departure_date: d.querySelector('.date').value,
  }));
  const ages = [...$('ages').querySelectorAll('select')].map(e => e.value);
  if (ages.some(x => x === '') || ages.length !== Number($('children').value)) {
    setStatus('Selecione a idade de cada criança ou adolescente.');
    return null;
  }
  if (mode === 'alternatives') slices[0].destination = codes($('alternatives').value);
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

export function init() {
  addLeg();
  $('back').min = today;
  $('legs').querySelector('.origin').value = 'GRU';
  $('children').addEventListener('input', renderAges);
  $('type').addEventListener('change', typeChange);
  $('mode').addEventListener('change', modeChange);
  $('add').addEventListener('click', () => { if ($('legs').children.length < 6) addLeg(); });
  $('search').addEventListener('click', () => {
    const query = readQuery();
    if (query) emit('search:request', { query });
  });
  on('auth:required', () => {
    $('access').scrollIntoView({ block: 'center' });
    $('access').focus();
  });
}
