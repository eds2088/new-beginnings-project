// Destination info for GET /api/destino?iata=MIA&date=YYYY-MM-DD&back=YYYY-MM-DD
//
// - airport / city / country / time zone from the static catalog (public/data/airports.json);
// - reference notes for a Brazilian passport (visa, vaccines, plugs, currency,
//   language) from public/js/lib/country-info.js — always "confirme em fontes oficiais";
// - weather from Open-Meteo (free, no key, NOT SerpApi):
//     trip within the 16-day forecast window -> daily forecast for the trip dates;
//     later trips -> the same dates one year earlier (archive API) labeled as
//     climate reference ("estimativa"), never as a forecast.
// Results are cached in memory for 3 h. VOA_MOCK=1 answers from
// test/fixtures/open_meteo_{forecast,archive}.json re-dated to the request.
import catalogJson from '../../public/data/airports.json' with { type: 'json' };
import { parseCatalog } from '../../public/js/lib/airports.js';
import { countryInfo, flag } from '../../public/js/lib/country-info.js';
import { tzOffset, utcLabel } from '../../public/js/lib/itinerary.js';
import { HttpError } from './errors.js';
import { mockEnabled, loadFixture } from './providers/mock.js';

export const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
export const ARCHIVE_URL = 'https://archive-api.open-meteo.com/v1/archive';
export const DESTINO_TTL = 3 * 60 * 60 * 1000;
export const FORECAST_DAYS = 16;
const MAX_DAYS = 14;
const DAY = 86400000;
const BRT = 'America/Sao_Paulo';

let catalog = null;
const cat = () => (catalog ||= parseCatalog(catalogJson));
const cache = new Map();
export const clearDestinoCache = () => cache.clear();

const iso = ms => new Date(ms).toISOString().slice(0, 10);
const addDays = (d, n) => iso(Date.parse(d + 'T00:00:00Z') + n * DAY);
const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
const okDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && iso(Date.parse(s + 'T00:00:00Z')) === s;

/** Airport record for an IATA code (metro codes resolve to their first airport). */
export function airportFor(code) {
  const c = String(code || '').toUpperCase().split(',')[0];
  if (!/^[A-Z]{3}$/.test(c)) return null;
  const m = cat().metroByCode.get(c);
  return cat().byCode.get(m ? m.airports[0] : c) || null;
}

/**
 * Which weather to fetch for a trip.
 * @returns {{kind:'forecast'|'climate', start:string, end:string}}
 */
export function weatherPlan(date, back, today = iso(Date.now())) {
  const lastForecast = addDays(today, FORECAST_DAYS - 1);
  let start = okDate(date) && date >= today ? date : today;
  let end = okDate(back) && back >= start ? back : addDays(start, 6);
  if (days(start, end) >= MAX_DAYS) end = addDays(start, MAX_DAYS - 1);
  if (start <= lastForecast) {
    if (end > lastForecast) end = lastForecast;
    return { kind: 'forecast', start, end };
  }
  // same calendar days one year earlier (archive data is complete by then)
  const back1 = d => `${Number(d.slice(0, 4)) - 1}${d.slice(4) === '-02-29' ? '-02-28' : d.slice(4)}`;
  return { kind: 'climate', start: back1(start), end: back1(end), tripStart: start, tripEnd: end };
}

/** Turn Open-Meteo "daily" arrays into day objects + a summary. */
export function summarizeDaily(daily) {
  const t = daily?.time;
  if (!Array.isArray(t) || !t.length) return null;
  const pick = (k, i) => (Array.isArray(daily[k]) && Number.isFinite(daily[k][i]) ? daily[k][i] : null);
  const list = t.map((date, i) => ({
    date,
    code: pick('weather_code', i) ?? pick('weathercode', i),
    max: pick('temperature_2m_max', i),
    min: pick('temperature_2m_min', i),
    rainProb: pick('precipitation_probability_max', i),
    rain: pick('precipitation_sum', i),
  }));
  const nums = k => list.map(d => d[k]).filter(Number.isFinite);
  const avg = a => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null);
  const rain = nums('rain');
  return {
    days: list,
    summary: {
      avgMax: avg(nums('max')),
      avgMin: avg(nums('min')),
      hottest: nums('max').length ? Math.max(...nums('max')) : null,
      coldest: nums('min').length ? Math.min(...nums('min')) : null,
      rainyDays: rain.length ? rain.filter(v => v >= 1).length : null,
      totalRain: rain.length ? Math.round(rain.reduce((a, b) => a + b, 0) * 10) / 10 : null,
    },
  };
}

async function openMeteo(url, { env, fetchImpl, plan }) {
  if (mockEnabled(env)) {
    const j = await loadFixture(plan.kind === 'forecast' ? 'open_meteo_forecast.json' : 'open_meteo_archive.json');
    const n = days(plan.start, plan.end) + 1;
    const d = j.daily;
    const out = { time: Array.from({ length: n }, (_, i) => addDays(plan.start, i)) };
    for (const [k, v] of Object.entries(d)) if (k !== 'time' && Array.isArray(v)) out[k] = Array.from({ length: n }, (_, i) => v[i % v.length]);
    return { ...j, daily: out, mock: true };
  }
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < DESTINO_TTL) return hit.data;
  const r = await fetchImpl(url, { signal: AbortSignal.timeout(7000) });
  if (!r.ok) throw new Error('open-meteo HTTP ' + r.status);
  const j = await r.json();
  if (j?.error) throw new Error('open-meteo: ' + j.reason);
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  cache.set(url, { at: Date.now(), data: j });
  return j;
}

export function weatherUrl(a, plan) {
  const common = { latitude: a.lat, longitude: a.lon, timezone: 'auto', start_date: plan.start, end_date: plan.end };
  if (plan.kind === 'forecast') {
    return FORECAST_URL + '?' + new URLSearchParams({ ...common, daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum' });
  }
  return ARCHIVE_URL + '?' + new URLSearchParams({ ...common, daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum' });
}

/** Time-zone block: offset now, difference to Brasília, local time now. */
export function timeInfo(tz, now = Date.now()) {
  const off = tzOffset(tz, now), br = tzOffset(BRT, now);
  if (off === null) return null;
  let local = null;
  try { local = new Intl.DateTimeFormat('pt-BR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(now)); } catch { /* ignore */ }
  return { tz, offset: off, label: utcLabel(off), diffBrasilia: br === null ? null : (off - br) / 60, localTime: local };
}

/**
 * Build the /api/destino answer.
 * @param {{iata:string, date?:string, back?:string}} q
 */
export async function destinoInfo(q, { env = process.env, fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  const a = airportFor(q.iata);
  if (!a) throw new HttpError(404, 'Aeroporto não encontrado no catálogo.');
  const info = countryInfo(a.cc);
  const plan = weatherPlan(q.date, q.back, iso(now));
  let weather = null, weatherError = null;
  if (Number.isFinite(a.lat) && Number.isFinite(a.lon)) {
    try {
      const j = await openMeteo(weatherUrl(a, plan), { env, fetchImpl, plan });
      const s = summarizeDaily(j.daily);
      if (s) weather = { kind: plan.kind, start: plan.start, end: plan.end, tripStart: plan.tripStart || plan.start, tripEnd: plan.tripEnd || plan.end, ...s, source: 'Open-Meteo' };
    } catch (e) {
      weatherError = 'Clima indisponível no momento.';
    }
  }
  return {
    airport: { iata: a.iata, city: a.city, name: a.name, cc: a.cc, country: a.country, uf: a.uf || null, lat: a.lat, lon: a.lon },
    flag: flag(a.cc),
    time: timeInfo(a.tz, now),
    info,
    weather,
    weatherError,
    disclaimer: 'Informações de referência para passaporte brasileiro — confirme em fontes oficiais (Itamaraty, consulado do país e Anvisa/Ministério da Saúde) antes de viajar.',
    ...(mockEnabled(env) && { mock: true }),
  };
}
