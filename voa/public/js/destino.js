// destino.js — feature 46: "Sobre o destino" panel (#destino).
// After a single-destination search (and when an Explore destination is opened)
// it calls GET /api/destino?iata=&date=&back= (Open-Meteo + static data — no
// SerpApi quota) and shows:
//  - weather: daily forecast for the trip dates (≤16 days ahead) or the same
//    dates last year as a climate reference labeled "estimativa";
//  - time zone (UTC offset, difference to Brasília, local time now);
//  - currency, language, plug types / voltage (+ adapter advice);
//  - visa for a Brazilian passport and vaccines (yellow fever);
//  - "Confirme em fontes oficiais" with links to Itamaraty / Anvisa.
// Results are cached per destination + dates in memory.
import { $, esc } from './util.js';
import { state, on } from './state.js';
import { t, pl, intlLocale, getLocale } from './i18n.js';
import { api } from './api.js';
import { weatherInfo } from './lib/country-info.js';
import { localizeCountry } from './lib/country-text.js';
import { hoursText } from './lib/itinerary.js';

const cache = new Map();
let seq = 0;

const dn = (type, code) => {
  try { return new Intl.DisplayNames([intlLocale()], { type }).of(code) || code; } catch { return code; }
};
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
const dayLabel = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString(intlLocale(), { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC' }).replace('.', '');
const deg = v => (Number.isFinite(v) ? Math.round(v) + '°' : '–');

const VISA_CLS = { domestic: 'ok', id: 'ok', free: 'ok', eta: 'warn', evisa: 'warn', visa: 'bad' };
const YF_CLS = { none: 'ok', check: 'warn', required: 'bad' };
const VISA_LABEL = {
  domestic: () => t('ds.vlDomestic', 'Viagem nacional'),
  id: () => t('ds.vlId', 'Sem visto · RG aceito'),
  free: () => t('ds.vlFree', 'Sem visto'),
  eta: () => t('ds.vlEta', 'Autorização eletrônica'),
  evisa: () => t('ds.vlEvisa', 'Visto eletrônico / na chegada'),
  visa: () => t('ds.vlVisa', 'Visto obrigatório'),
};
const YF_LABEL = {
  required: () => t('ds.yfRequired', 'Febre amarela: certificado exigido'),
  check: () => t('ds.yfCheck', 'Febre amarela: pode ser exigida'),
  none: () => t('ds.yfNone', 'Sem vacina obrigatória'),
};
const WEATHER = {
  clear: () => t('ds.wClear', 'Céu limpo'),
  fewClouds: () => t('ds.wFewClouds', 'Poucas nuvens'),
  partly: () => t('ds.wPartly', 'Parcialmente nublado'),
  cloudy: () => t('ds.wCloudy', 'Nublado'),
  fog: () => t('ds.wFog', 'Neblina'),
  drizzle: () => t('ds.wDrizzle', 'Garoa'),
  rain: () => t('ds.wRain', 'Chuva'),
  heavyRain: () => t('ds.wHeavyRain', 'Chuva forte'),
  snow: () => t('ds.wSnow', 'Neve'),
  storm: () => t('ds.wStorm', 'Tempestade'),
  none: () => t('ds.wNone', 'Sem descrição'),
};
/** weatherInfo() with its label in the UI language. */
const weather = code => {
  const wi = weatherInfo(code);
  return { ...wi, label: WEATHER[wi.key] ? WEATHER[wi.key]() : wi.label };
};

function weatherHtml(w, err) {
  if (!w) return `<div class="ds-weather"><h3>${esc(t('ds.weather', 'Tempo'))}</h3><p class="muted">${esc(err || t('ds.noWeather', 'Clima indisponível para este destino.'))}</p></div>`;
  const forecast = w.kind === 'forecast';
  const s = w.summary;
  const head = forecast
    ? t('ds.forecast', 'Previsão para {a} a {b}', { a: dayLabel(w.start), b: dayLabel(w.end) })
    : t('ds.climate', 'Clima nas mesmas datas do ano passado ({y})', { y: w.start.slice(0, 4) });
  return `<div class="ds-weather">
    <h3>${esc(forecast ? t('ds.weatherF', 'Previsão do tempo') : t('ds.weatherC', 'Clima esperado'))} ${forecast ? '' : `<span class="tag est">${esc(t('ds.estimate', 'estimativa'))}</span>`}</h3>
    <p class="tiny muted">${esc(head)}${forecast ? '' : ' · ' + esc(t('ds.climateNote', 'referência histórica, não é previsão'))}</p>
    <div class="ds-sum"><span><b>${deg(s.avgMax)}</b> / ${deg(s.avgMin)} <small>${esc(t('ds.avg', 'média máx./mín.'))}</small></span>${s.rainyDays != null ? `<span><b>${s.rainyDays}</b> <small>${esc(pl(s.rainyDays, t('ds.rainy.one', 'dia com chuva (≥1 mm)'), t('ds.rainy', 'dias com chuva (≥1 mm)')))}</small></span>` : ''}</div>
    <ol class="ds-days">${w.days.map(d => {
      const label = forecast ? dayLabel(d.date) : d.date.slice(8, 10) + '/' + d.date.slice(5, 7);
      const wi = weather(d.code);
      return `<li title="${esc(wi.label)}"><small>${esc(label)}</small><span class="ds-ico" aria-hidden="true">${wi.icon}</span><span class="sr-only">${esc(wi.label)}</span><b>${deg(d.max)}</b><small>${deg(d.min)}</small>${Number.isFinite(d.rainProb) ? `<small class="ds-rain">💧${Math.round(d.rainProb)}%</small>` : Number.isFinite(d.rain) && d.rain >= 1 ? `<small class="ds-rain">💧${Math.round(d.rain)} mm</small>` : ''}</li>`;
    }).join('')}</ol>
    <p class="tiny muted">${esc(t('ds.wsrc', 'Dados: Open-Meteo.'))}</p>
  </div>`;
}

function tile(icon, title, body, cls = '') {
  return `<div class="ds-tile ${cls}"><span class="ds-t-ico" aria-hidden="true">${icon}</span><div><h4>${esc(title)}</h4>${body}</div></div>`;
}

function infoHtml(r) {
  // visa / vaccine prose and labels in the UI language (country-text.js; pt-BR is the source)
  const i = r.info && localizeCountry({
    ...r.info,
    visaLabel: VISA_LABEL[r.info.visa?.level]?.() || r.info.visaLabel,
    yfLabel: YF_LABEL[r.info.yf]?.() || r.info.yfLabel,
  }, getLocale());
  const tz = r.time;
  const tiles = [];
  if (tz) {
    const d = tz.diffBrasilia;
    const diff = d === null ? '' : d === 0 ? t('ds.sameTz', 'mesmo horário de Brasília') : (d > 0 ? t('ds.aheadBr', '{h} à frente de Brasília', { h: hoursText(d) }) : t('ds.behindBr', '{h} atrás de Brasília', { h: hoursText(d) }));
    tiles.push(tile('🕒', t('ds.tz', 'Fuso horário'), `<p><b>${esc(tz.label)}</b> · ${esc(diff)}</p><p class="tiny muted">${esc(t('ds.now', 'Agora lá: {h}', { h: tz.localTime || '' }))} · ${esc(tz.tz)}</p>`));
  }
  if (i) {
    tiles.push(tile('💱', t('ds.currency', 'Moeda'), `<p><b>${esc(i.currency)}</b> · ${esc(cap(dn('currency', i.currency)))}</p>`));
    tiles.push(tile('🗣️', t('ds.lang', 'Idioma'), `<p>${esc(i.langs.map(l => cap(dn('language', l))).join(', '))}</p>`));
    const plug = { same: t('ds.plugSame', 'Mesmas tomadas do Brasil.'), some: t('ds.plugSome', 'Plugue fino de 2 pinos (tipo C) costuma servir; leve um adaptador universal por garantia.'), adapter: t('ds.plugAdapter', 'Precisa de adaptador.') }[i.plugAdvice] || '';
    tiles.push(tile('🔌', t('ds.plug', 'Tomada'), `<p><b>${esc(t('ds.types', 'Tipo {p}', { p: i.plugs.join(', ') }))}</b> · ${esc(i.volts)}</p><p class="tiny muted">${esc(plug)}</p>`, i.plugAdvice === 'adapter' ? 'warn' : ''));
    tiles.push(tile('🛂', t('ds.visa', 'Visto (passaporte brasileiro)'), `<p><span class="ds-badge ${VISA_CLS[i.visa.level] || ''}">${esc(i.visaLabel)}</span></p><p class="tiny">${esc(i.visa.text)}</p>`, 'wide'));
    tiles.push(tile('💉', t('ds.vaccines', 'Vacinas'), `<p><span class="ds-badge ${YF_CLS[i.yf] || ''}">${esc(i.yfLabel)}</span></p><p class="tiny">${esc(i.vaccines)}</p>`, 'wide'));
  } else {
    tiles.push(tile('ℹ️', t('ds.noInfo', 'Informações do país'), `<p class="tiny muted">${esc(t('ds.noInfoTxt', 'Ainda não temos dados de visto, vacinas e tomadas para este país.'))}</p>`, 'wide'));
  }
  return `<div class="ds-grid">${tiles.join('')}</div>`;
}

function html(r) {
  const a = r.airport;
  return `<div class="ri-head"><h2><span aria-hidden="true">${esc(r.flag || '📍')}</span> ${esc(t('ds.title', 'Sobre {city}', { city: a.city }))}</h2><span class="tiny muted">${esc(r.info?.cc ? cap(dn('region', r.info.cc)) : a.country)}${a.uf ? ' · ' + esc(a.uf) : ''} · ${esc(a.iata)}</span></div>
    ${weatherHtml(r.weather, r.weatherError)}
    ${infoHtml(r)}
    <p class="ds-warn" role="note"><b>⚠️ ${esc(t('ds.confirm', 'Confirme em fontes oficiais.'))}</b> ${esc(t('ds.confirmTxt', 'Regras de entrada e de vacinação mudam. Dados de referência revisados em {d}.', { d: r.info?.reviewed ? r.info.reviewed.split('-').reverse().join('/') : '—' }))}
      <a href="https://www.gov.br/mre/pt-br/assuntos/portal-consular" target="_blank" rel="noopener noreferrer">Itamaraty</a> ·
      <a href="https://www.gov.br/anvisa/pt-br/assuntos/paf/certificado-internacional-de-vacinacao-ou-profilaxia" target="_blank" rel="noopener noreferrer">Anvisa (CIVP)</a></p>`;
}

export async function showDestino(iata, date = '', back = '') {
  const box = $('destino');
  if (!box || !/^[A-Z]{3}$/.test(iata || '')) return;
  const key = [iata, date, back].join('|');
  const my = ++seq;
  box.hidden = false;
  box.setAttribute('aria-busy', 'true');
  if (!cache.has(key)) box.innerHTML = `<div class="ri-head"><h2>📍 ${esc(t('ds.loading', 'Sobre o destino'))}</h2></div><div class="skel" style="height:96px"></div><div class="skel" style="height:64px;margin-top:8px"></div>`;
  try {
    let r = cache.get(key);
    if (!r) {
      r = await api('destino', undefined, { query: { iata, date, back }, timeout: 15000 });
      cache.set(key, r);
    }
    if (my !== seq) return;
    box.innerHTML = html(r);
  } catch (e) {
    if (my !== seq) return;
    if (e.status === 404) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = `<div class="ri-head"><h2>📍 ${esc(t('ds.title0', 'Sobre o destino'))}</h2></div><p class="muted">${esc(t('ds.error', 'Não foi possível carregar as informações do destino agora.'))}</p>`;
  } finally {
    if (my === seq) box.removeAttribute('aria-busy');
  }
}

export function init() {
  if (!$('destino')) return;
  on('search:done', ({ query, isReturn }) => {
    if (isReturn || !query || query.mode === 'br' || query.mode === 'world' || query.mode === 'all') return;
    const s = query.type === 'multi' ? query.slices.at(-1) : query.slices[0];
    const dest = String(s?.destination || '').split(',')[0];
    showDestino(dest, s?.departure_date || '', query.type === 'round' ? query.back || '' : '');
  });
  on('offer:detail', ({ offer }) => {
    if (offer?.destination) showDestino(offer.destination, offer.date || state.lastQuery?.slices?.[0]?.departure_date || '', offer.back || '');
  });
  on('search:start', ({ query, isReturn }) => {
    if (!isReturn && ['br', 'world', 'all'].includes(query?.mode)) { const b = $('destino'); b.hidden = true; }
  });
}
