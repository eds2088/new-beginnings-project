// flight-timeline.js — features 39, 40, 41 ("Resultados e informações").
//  39 Visual timeline per flight: segments and layovers as proportional bars
//     with times and airport codes, plus a compact per-leg list.
//  40 Airline logos (provider airline_logo, colored initials fallback) — the
//     card header logo comes from airline-logo.js (used by results.js); the
//     timeline shows each leg's logo.
//  41 "+1" / "+2" arrival-day markers and the time-zone difference between
//     origin and destination (IANA zones from the airport catalog, DST-aware).
// Renders into the results card slot 'itinerary'. Pure logic: lib/itinerary.js.
import { esc } from './util.js';
import { on } from './state.js';
import { t } from './i18n.js';
import { registerCardSlot, render } from './results.js';
import { findAirport } from './catalog.js';
import { buildItinerary, fmtDuration, dayMark, hoursText } from './lib/itinerary.js';
import { logoBadge, installLogoFallback } from './airline-logo.js';

const tzOf = code => {
  const a = findAirport(code);
  return a?.tz || (a?.metro && a.airports?.length ? findAirport(a.airports[0])?.tz : null) || null;
};
const cityOf = code => findAirport(code)?.city || code;

const plus = n => (n ? `<sup class="itin-plus" title="${esc(t('tl.plusTitle', 'chega {n} dia(s) depois da partida', { n }))}">${esc(dayMark(n))}</sup>` : '');
const dur = m => (Number.isFinite(m) ? fmtDuration(m) : '');

/** "1 conexão" / "Direto" */
function stopsText(it) {
  const n = it.parts.filter(p => p.type === 'layover').length;
  return n === 0 ? t('tl.direct', 'Direto') : n === 1 ? t('tl.oneStop', '1 conexão') : t('tl.nStops', '{n} conexões', { n });
}

function tzNote(it) {
  if (!it.tz) return '';
  const d = it.tz.diffHours;
  const dest = cityOf(it.tz.to), orig = cityOf(it.tz.from);
  const txt = d === 0
    ? t('tl.sameTz', 'Mesmo fuso horário de {orig}.', { orig })
    : (d > 0 ? t('tl.ahead', '{dest} está {h} à frente de {orig}.', { dest, orig, h: hoursText(d) }) : t('tl.behind', '{dest} está {h} atrás de {orig}.', { dest, orig, h: hoursText(d) }));
  return `<p class="itin-tz"><span aria-hidden="true">🕒</span> ${esc(t('tl.local', 'Horários locais.'))} ${esc(txt)}</p>`;
}

function bar(it) {
  return `<div class="itin-bar" aria-hidden="true">${it.parts.map(p => p.type === 'flight'
    ? `<span class="itin-seg" style="flex-grow:${p.pct}" title="${esc(`${p.from} → ${p.to} · ${p.flight} · ${dur(p.minutes)}`)}"><i>${esc(p.flight || p.from + '–' + p.to)}</i></span>`
    : `<span class="itin-lay${p.overnight ? ' night' : ''}${p.changeOfAirport ? ' switch' : ''}" style="flex-grow:${p.pct}" title="${esc(`${t('tl.layoverIn', 'Conexão em')} ${p.code} · ${dur(p.minutes)}`)}"><i>${esc(p.code)}</i></span>`).join('')}</div>`;
}

function legs(it) {
  return `<ol class="itin-legs">${it.parts.map(p => {
    if (p.type === 'flight') {
      return `<li class="itin-leg">${logoBadge(p.airline, p.logo, 'sm')}<span class="il-main"><b>${esc(p.dep.time)}${plus(p.dep.plusDays)}</b> ${esc(p.from)} <span class="il-arrow" aria-hidden="true">→</span> <b>${esc(p.arr.time)}${plus(p.arr.plusDays)}</b> ${esc(p.to)}</span><span class="il-sub">${esc([p.airline, p.flight, dur(p.minutes), p.aircraft].filter(Boolean).join(' · '))}${p.oftenDelayed ? ` · <span class="il-warn">${esc(t('tl.delayed', 'costuma atrasar 30+ min'))}</span>` : ''}</span></li>`;
    }
    const flags = [
      p.overnight ? t('tl.overnight', 'noturna') : '',
      p.changeOfAirport ? t('tl.switch', 'troca de aeroporto ({a} → {b})', { a: p.from, b: p.to }) : '',
    ].filter(Boolean);
    return `<li class="itin-stop${p.changeOfAirport ? ' warn' : ''}"><span class="il-dot" aria-hidden="true"></span>${esc(t('tl.layover', 'Conexão em {code}', { code: p.code }))}${p.name && p.name !== p.code ? ` <small>(${esc(p.name)})</small>` : ''} · <b>${esc(dur(p.minutes) || '?')}</b>${flags.length ? ` · <span class="il-warn">${esc(flags.join(' · '))}</span>` : ''}</li>`;
  }).join('')}</ol>`;
}

export function timelineHtml(o) {
  if (o.kind !== 'flight') return '';
  const it = buildItinerary(o, tzOf);
  if (!it) return '';
  const label = t('tl.aria', 'Linha do tempo: sai {dt} de {from}, chega {at} em {to}{plus}, {dur}, {stops}.', {
    dt: it.start.time, from: it.start.code, at: it.end.time, to: it.end.code,
    plus: it.end.plusDays ? ' ' + t('tl.plusAria', '({n} dia depois)', { n: it.end.plusDays }) : '',
    dur: dur(it.total) || '', stops: stopsText(it),
  });
  return `<div class="itin" role="group" aria-label="${esc(label)}">
    <div class="itin-ends">
      <span class="itin-end"><b class="itin-time">${esc(it.start.time)}</b><span class="itin-code">${esc(it.start.code)}</span></span>
      <span class="itin-mid"><span>${esc(dur(it.total))}</span><span class="itin-stops-txt${it.parts.length === 1 ? ' direct' : ''}">${esc(stopsText(it))}</span></span>
      <span class="itin-end r"><b class="itin-time">${esc(it.end.time)}${plus(it.end.plusDays)}</b><span class="itin-code">${esc(it.end.code)}</span></span>
    </div>
    ${bar(it)}
    ${legs(it)}
    ${tzNote(it)}
  </div>`;
}

export function init() {
  installLogoFallback();
  registerCardSlot('itinerary', o => timelineHtml(o));
  // zones arrive with the catalog: refresh cards rendered before it loaded
  on('catalog:ready', () => { if (document.querySelector('#results .itin')) render(); });
}
