// airport-input.js — "Busca mais fácil": airport autocomplete with chips,
// "todos os aeroportos da cidade" (metro groups), swap origin/destination and
// nearest airport via geolocation.
//
// Enhances every leg's .origin / .destination input (form.registerLegEnhancer)
// and #alternatives. The input stays a real text input (typing "MIA" still
// works; it becomes a chip on blur / Enter / comma). Enhanced inputs expose:
//   input.apGet()  -> "SAO,MIA" (chip codes + resolved typed text; metro codes kept)
//   input.apSet(s) -> replace chips with codes from "GRU,CGH" / "SAO"
// form.readQuery() expands metro codes before sending.
// Accessibility: WAI-ARIA combobox (role=combobox, listbox, aria-activedescendant),
// Arrow keys / Enter / Escape / Backspace-removes-last-chip.
import { $, esc, codes } from './util.js';
import { on, emit } from './state.js';
import { t } from './i18n.js';
import { registerLegEnhancer, readCodes, writeCodes } from './form.js';
import { searchAirports, resolveAirport, findAirport, nearest, ready } from './catalog.js';
import { MAX_CODES, expandMetros, METROS } from './lib/metros.js';

let uid = 0;

function chipHtml(code) {
  const a = findAirport(code);
  const name = a ? (a.metro ? t('ap.allOf', '{city} (todos)', { city: a.city }) : a.city) : t('ap.unknown', 'código IATA');
  const title = a ? (a.metro ? `${a.city}: ${a.airports.join(', ')}` : `${a.name} · ${a.city}${a.uf ? ' – ' + a.uf : ''}, ${a.country}`) : code;
  return `<li class="ap-chip${a?.metro ? ' metro' : ''}" data-code="${esc(code)}" title="${esc(title)}"><b>${esc(code)}</b><span>${esc(name)}</span><button type="button" class="ap-x" aria-label="${esc(t('ap.remove', 'Remover {code}', { code }))}">×</button></li>`;
}

function optionHtml(a, id, active) {
  if (a.metro) {
    return `<li role="option" id="${id}" class="ap-opt metro" data-code="${a.iata}" aria-selected="${active}">
      <span class="ap-code">${a.iata}</span><span class="ap-main"><b>${esc(a.city)} — ${esc(t('ap.allAirports', 'todos os aeroportos'))}</b><small>${esc(a.airports.join(', '))} · ${esc(a.country)}</small></span></li>`;
  }
  return `<li role="option" id="${id}" class="ap-opt" data-code="${a.iata}" aria-selected="${active}">
    <span class="ap-code">${a.iata}</span><span class="ap-main"><b>${esc(a.city)}${a.uf ? ', ' + esc(a.uf) : ''}</b><small>${esc(a.name)} · ${esc(a.country)}</small></span></li>`;
}

/** Turn a plain text input into a chip autocomplete. Idempotent. */
export function enhance(input, { onChange } = {}) {
  if (!input || input.apGet) return input;
  const id = 'ap' + ++uid;
  const wrap = document.createElement('div');
  wrap.className = 'ap-field';
  input.replaceWith(wrap);
  const chips = document.createElement('ul');
  chips.className = 'ap-chips';
  chips.setAttribute('aria-label', t('ap.selected', 'Aeroportos escolhidos'));
  const list = document.createElement('ul');
  list.className = 'ap-list';
  list.id = id + '-list';
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  wrap.append(chips, input, list);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', list.id);
  input.autocomplete = 'off';
  input.spellcheck = false;
  const basePh = input.placeholder || t('ap.placeholder', 'Cidade ou aeroporto');

  let selected = [];
  let items = [];
  let active = -1;

  const changed = () => { onChange?.(); input.dispatchEvent(new Event('ap:change', { bubbles: true })); };

  function renderChips() {
    chips.innerHTML = selected.map(chipHtml).join('');
    chips.hidden = !selected.length;
    // Short hint next to a chip (the long one was cut off); the field wraps instead of truncating.
    input.placeholder = selected.length ? t('ap.addMore', '+ aeroporto') : basePh;
    wrap.classList.toggle('has-chips', selected.length > 0);
  }

  function add(code) {
    code = String(code || '').toUpperCase();
    if (!/^[A-Z]{3}$/.test(code) || selected.includes(code)) return false;
    // A metro replaces its own airports; an airport inside a selected metro is redundant.
    const metro = METROS[code];
    if (metro) selected = selected.filter(c => !metro.airports.includes(c));
    else if (selected.some(c => METROS[c]?.airports.includes(code))) return false;
    if (expandMetros([...selected, code]).length > MAX_CODES) {
      emit('ap:limit', { max: MAX_CODES });
      input.setCustomValidity(t('ap.limit', 'No máximo {n} aeroportos por campo.', { n: MAX_CODES }));
      input.reportValidity?.();
      setTimeout(() => input.setCustomValidity(''), 2500);
      return false;
    }
    selected.push(code);
    return true;
  }

  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  }

  function paint() {
    list.innerHTML = items.map((a, i) => optionHtml(a, `${id}-o${i}`, i === active)).join('');
    if (active >= 0) {
      input.setAttribute('aria-activedescendant', `${id}-o${active}`);
      list.children[active]?.scrollIntoView?.({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }

  function open() {
    const q = input.value.split(',').at(-1).trim();
    items = q.length >= 2 ? searchAirports(q, 8) : [];
    items = items.filter(a => !selected.includes(a.iata));
    active = items.length ? 0 : -1;
    if (!items.length) {
      if (q.length >= 2 && ready()) {
        list.innerHTML = `<li class="ap-empty" role="option" aria-disabled="true">${esc(t('ap.none', 'Nenhum aeroporto encontrado. Digite o código IATA (3 letras) se souber.'))}</li>`;
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
      } else close();
      return;
    }
    paint();
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function pick(code) {
    if (add(code)) {
      const rest = input.value.split(',').slice(0, -1).join(',');
      input.value = rest ? rest + ',' : '';
      renderChips();
      changed();
    }
    input.value = input.value.replace(/,$/, '');
    close();
  }

  /** Convert resolvable typed tokens into chips; unresolvable text stays visible. */
  function commit() {
    const left = [];
    let any = false;
    for (const tok of input.value.split(/[,;]+/).map(s => s.trim()).filter(Boolean)) {
      const code = /^[a-z]{3}$/i.test(tok) ? tok.toUpperCase() : resolveAirport(tok);
      if (code && add(code)) any = true;
      else if (!code) left.push(tok);
    }
    input.value = left.join(', ');
    if (any) { renderChips(); changed(); }
  }

  input.addEventListener('input', () => {
    if (/,\s*$/.test(input.value)) commit();
    open();
  });
  input.addEventListener('focus', () => { if (input.value.trim().length >= 2) open(); });
  input.addEventListener('blur', () => { setTimeout(() => { close(); commit(); }, 120); });
  input.addEventListener('keydown', e => {
    const isOpen = !list.hidden && items.length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) return open();
      active = (active + 1) % items.length; paint();
    } else if (e.key === 'ArrowUp' && isOpen) {
      e.preventDefault();
      active = (active - 1 + items.length) % items.length; paint();
    } else if (e.key === 'Enter') {
      if (isOpen && active >= 0) { e.preventDefault(); pick(items[active].iata); } else if (input.value.trim()) { e.preventDefault(); commit(); }
    } else if (e.key === 'Escape') {
      if (!list.hidden) { e.preventDefault(); close(); }
    } else if (e.key === 'Tab' && isOpen && active >= 0 && input.value.trim()) {
      pick(items[active].iata);
    } else if (e.key === 'Backspace' && !input.value && selected.length) {
      selected.pop(); renderChips(); changed();
    }
  });
  list.addEventListener('mousedown', e => e.preventDefault());
  list.addEventListener('click', e => {
    const li = e.target.closest('.ap-opt');
    if (li) { pick(li.dataset.code); input.focus(); }
  });
  chips.addEventListener('click', e => {
    const x = e.target.closest('.ap-x');
    if (!x || input.disabled) return;
    e.preventDefault();
    const code = x.closest('.ap-chip').dataset.code;
    selected = selected.filter(c => c !== code);
    renderChips();
    changed();
    input.focus();
  });
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target === chips) input.focus(); });

  new MutationObserver(() => wrap.classList.toggle('disabled', input.disabled))
    .observe(input, { attributes: true, attributeFilter: ['disabled'] });
  wrap.classList.toggle('disabled', input.disabled);

  input.apGet = () => {
    const typed = input.value.split(/[,;]+/).map(s => s.trim()).filter(Boolean)
      .map(tok => (/^[a-z]{3}$/i.test(tok) ? tok.toUpperCase() : resolveAirport(tok) || tok));
    return [...new Set([...selected, ...typed])].join(',');
  };
  input.apSet = value => {
    selected = [];
    input.value = '';
    for (const c of codes(value).split(',').filter(Boolean)) if (!add(c)) input.value += (input.value ? ',' : '') + c;
    renderChips();
    changed();
  };
  input.apAdd = code => { if (add(code)) { renderChips(); changed(); } };

  // Keep what the field held before enhancement (e.g. the default "GRU").
  const initial = input.value;
  input.value = '';
  if (initial) input.apSet(initial);
  else renderChips();
  return input;
}

function swap(leg) {
  const o = leg.querySelector('.origin'), d = leg.querySelector('.destination');
  if (!o || !d || d.disabled) return;
  const a = readCodes(o), b = readCodes(d);
  writeCodes(o, b);
  writeCodes(d, a);
  emit('form:swap', { origin: b, destination: a });
}

function geoMessage(err) {
  if (!window.isSecureContext) return t('geo.insecure', 'A localização só funciona em conexão segura (https).');
  if (err?.code === 1) return t('geo.denied', 'Permissão de localização negada. Digite a cidade de origem.');
  if (err?.code === 3) return t('geo.timeout', 'A localização demorou demais. Tente novamente ou digite a cidade.');
  return t('geo.unavailable', 'Não foi possível obter sua localização. Digite a cidade de origem.');
}

function showNear(leg, html) {
  let box = leg.querySelector('.ap-near');
  if (!box) {
    box = document.createElement('div');
    box.className = 'ap-near';
    box.setAttribute('role', 'status');
    leg.append(box);
  }
  box.innerHTML = html;
  box.hidden = !html;
}

const km = n => (n < 10 ? n.toFixed(1).replace('.', ',') : Math.round(n)) + ' km';

function locate(leg, btn) {
  if (!('geolocation' in navigator)) return showNear(leg, esc(t('geo.unsupported', 'Seu navegador não oferece localização.')));
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  showNear(leg, esc(t('geo.locating', 'Procurando aeroportos perto de você…')));
  navigator.geolocation.getCurrentPosition(pos => {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    const near = nearest(pos.coords.latitude, pos.coords.longitude, 4);
    if (!near.length) return showNear(leg, esc(t('geo.none', 'Catálogo de aeroportos indisponível.')));
    const [first, ...others] = near;
    writeCodes(leg.querySelector('.origin'), first.airport.iata);
    const metro = Object.entries(METROS).find(([, m]) => m.airports.includes(first.airport.iata));
    const extra = others.filter(n => n.km < 400).map(n =>
      `<button type="button" class="chip-btn" data-add="${n.airport.iata}">+ ${n.airport.iata} ${esc(n.airport.city)} · ${km(n.km)}</button>`);
    if (metro) extra.unshift(`<button type="button" class="chip-btn" data-set="${metro[0]}">${esc(t('ap.allOfCity', 'Todos de {city}', { city: metro[1].city }))} (${metro[0]})</button>`);
    showNear(leg, `<span>${esc(t('geo.nearest', 'Mais próximo de você:'))} <b>${first.airport.iata}</b> ${esc(first.airport.name)}, ${esc(first.airport.city)} · ${km(first.km)}.</span>` +
      (extra.length ? ` <span class="ap-near-more">${esc(t('geo.alsoNear', 'Também perto:'))} ${extra.join(' ')}</span>` : ''));
    emit('geo:nearest', { airport: first.airport, km: first.km });
  }, err => {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    showNear(leg, esc(geoMessage(err)));
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 });
}

function enhanceLeg(leg, index) {
  const o = leg.querySelector('.origin'), d = leg.querySelector('.destination');
  enhance(o);
  enhance(d);
  if (!leg.querySelector('.ap-swap')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ap-swap secondary';
    b.title = t('ap.swap', 'Inverter origem e destino');
    b.setAttribute('aria-label', t('ap.swap', 'Inverter origem e destino'));
    b.innerHTML = '<span aria-hidden="true">⇄</span>';
    b.addEventListener('click', () => swap(leg));
    leg.querySelector('.leg-destination')?.before(b);
  }
  if (index === 0 && !leg.querySelector('.ap-geo')) {
    const g = document.createElement('button');
    g.type = 'button';
    g.className = 'ap-geo';
    g.title = t('geo.button', 'Usar o aeroporto mais próximo de mim');
    g.setAttribute('aria-label', t('geo.button', 'Usar o aeroporto mais próximo de mim'));
    g.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm9 3h-2.07A7 7 0 0 0 13 5.07V3h-2v2.07A7 7 0 0 0 5.07 11H3v2h2.07A7 7 0 0 0 11 18.93V21h2v-2.07A7 7 0 0 0 18.93 13H21v-2Zm-9 6a5 5 0 1 1 0-10 5 5 0 0 1 0 10Z"/></svg>';
    g.addEventListener('click', () => locate(leg, g));
    o.closest('.ap-field').append(g);
    o.closest('.ap-field').classList.add('with-geo');
  }
  leg.addEventListener('click', e => {
    const b = e.target.closest('.ap-near [data-add], .ap-near [data-set]');
    if (!b) return;
    const origin = leg.querySelector('.origin');
    if (b.dataset.set) writeCodes(origin, b.dataset.set);
    else origin.apAdd?.(b.dataset.add);
    b.remove();
  });
}

export function init() {
  registerLegEnhancer(enhanceLeg);
  const alt = $('alternatives');
  if (alt) {
    alt.placeholder = t('ap.altPh', 'Ex.: Miami, Orlando, Nova York');
    enhance(alt);
  }
  on('catalog:ready', () => document.querySelectorAll('.ap-field input').forEach(i => i.apSet?.(i.apGet())));
}
