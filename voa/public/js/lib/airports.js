// Airport catalog logic (pure, no DOM): parse public/data/airports.json,
// accent-insensitive search with ranking, metro suggestions, haversine distance
// and nearest airports. Used by public/js/catalog.js and by unit tests.
import { METROS } from './metros.js';

/** Lowercase, strip accents and punctuation: "São Paulo" -> "sao paulo". */
export const fold = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Turn the compact JSON (fields + rows) into airport objects with search keys. */
export function parseCatalog(json) {
  const f = json?.fields || [];
  const countries = json?.countries || {};
  const list = (json?.airports || []).map((row, rank) => {
    const a = Object.fromEntries(f.map((k, i) => [k, row[i]]));
    a.country = countries[a.cc] || a.cc;
    a.rank = rank;
    a.kCity = fold(a.city);
    a.kName = fold(a.name);
    a.kCountry = fold(a.country);
    a.kAll = fold([a.city, a.name, a.country, a.uf].filter(Boolean).join(' '));
    return a;
  });
  const byCode = new Map(list.map(a => [a.iata, a]));
  const metros = Object.entries(METROS).map(([code, m], rank) => ({
    iata: code,
    metro: true,
    city: m.city,
    cc: m.cc,
    country: countries[m.cc] || m.cc,
    airports: m.airports,
    name: 'Todos os aeroportos',
    rank,
    kCity: fold(m.city),
    kName: '',
    kCountry: fold(countries[m.cc] || m.cc),
    kAll: fold(m.city + ' ' + (countries[m.cc] || '')),
  }));
  return { list, byCode, metros, metroByCode: new Map(metros.map(m => [m.iata, m])) };
}

const words = s => s.split(' ').filter(Boolean);

function score(a, q, qWords) {
  if (!q) return 0;
  const code = a.iata.toLowerCase();
  if (code === q) return a.metro ? 1000 : 900;
  let s = 0;
  if (a.kCity === q) s = 800;
  else if (a.kCity.startsWith(q)) s = 600;
  else if (a.kName.startsWith(q)) s = 450;
  else if (qWords.every(w => words(a.kAll).some(x => x.startsWith(w)))) s = 350;
  else if (a.kAll.includes(q)) s = 200;
  else if (q.length === 2 && code.startsWith(q)) s = 150;
  else return 0;
  // Metro entries go right before the airports of the same city.
  if (a.metro) s += 60;
  if (a.cc === 'BR') s += 5;
  return s;
}

/**
 * Search airports and metro groups. Accent/case-insensitive, matches IATA
 * code, city, airport name, country and Brazilian state.
 * @returns {Array} airport or metro objects, best first.
 */
export function searchCatalog(cat, text, limit = 8) {
  const q = fold(text);
  if (q.length < 2) return [];
  const qWords = words(q);
  const hits = [];
  for (const a of [...cat.metros, ...cat.list]) {
    const s = score(a, q, qWords);
    if (s > 0) hits.push([s, a]);
  }
  hits.sort((x, y) => y[0] - x[0] || x[1].rank - y[1].rank);
  return hits.slice(0, limit).map(h => h[1]);
}

/**
 * Resolve free text to one code without guessing: an exact IATA/metro code,
 * or a city name that maps to one airport (or to one metro group).
 * Returns null when ambiguous or unknown.
 */
export function resolveText(cat, text) {
  const q = fold(text);
  if (!q) return null;
  const up = q.toUpperCase();
  if (/^[A-Z]{3}$/.test(up) && (cat.byCode.has(up) || cat.metroByCode.has(up))) return up;
  const metro = cat.metros.find(m => m.kCity === q);
  if (metro) return metro.iata;
  const same = cat.list.filter(a => a.kCity === q);
  if (same.length === 1) return same[0].iata;
  return null;
}

const R = 6371.0088;
const rad = d => d * Math.PI / 180;

/** Great-circle distance in km. */
export function haversineKm(lat1, lon1, lat2, lon2) {
  const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** n nearest airports to (lat, lon): [{airport, km}] sorted by distance. */
export function nearestAirports(cat, lat, lon, n = 3) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
  return cat.list
    .map(a => ({ airport: a, km: haversineKm(lat, lon, a.lat, a.lon) }))
    .sort((x, y) => x.km - y.km)
    .slice(0, n);
}

/** Short label: "GRU · São Paulo" or "SAO · São Paulo (todos)". */
export function shortLabel(cat, code) {
  const m = cat.metroByCode.get(code);
  if (m) return `${m.city} (todos)`;
  const a = cat.byCode.get(code);
  return a ? a.city : code;
}
