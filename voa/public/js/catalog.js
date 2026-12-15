// catalog.js — airport/city catalog for autocomplete, names and geolocation.
//
// Data: public/data/airports.json (513 airports, every Brazilian airport with
// regular flights, plus major airports worldwide; generated from
// scripts/airports.txt by scripts/build-airports.mjs). Metro groups
// ("todos os aeroportos da cidade": SAO, RIO, NYC, LON...) come from js/lib/metros.js.
//
// API (other modules may import it):
//   loadAirports()           Promise<catalog>  (cached; init() already awaits it)
//   ready()                  true once loaded
//   findAirport(code)        airport or metro object | null
//   searchAirports(text, n)  ranked airports + metro groups (accent-insensitive)
//   resolveAirport(text)     exact code or unambiguous city -> code | null
//   nearest(lat, lon, n)     [{airport, km}]
//   label(code)              "São Paulo" / "São Paulo (todos)" / code
// Airport object: {iata, city, name, cc, country, uf, lat, lon, tz}; metro: {iata, metro:true, city, airports[]}.
// Emits catalog:ready {count}.
import { emit } from './state.js';
import { parseCatalog, searchCatalog, resolveText, nearestAirports, shortLabel } from './lib/airports.js';

let cat = null;
let loading = null;

export function loadAirports() {
  if (cat) return Promise.resolve(cat);
  loading ||= fetch(new URL('../data/airports.json', import.meta.url))
    .then(r => { if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); })
    .then(j => (cat = parseCatalog(j)));
  return loading;
}

export const ready = () => !!cat;
export const findAirport = code => (cat ? cat.metroByCode.get(code) || cat.byCode.get(code) || null : null);
export const searchAirports = (text, limit = 8) => (cat ? searchCatalog(cat, text, limit) : []);
export const resolveAirport = text => (cat ? resolveText(cat, text) : null);
export const nearest = (lat, lon, n = 3) => (cat ? nearestAirports(cat, lat, lon, n) : []);
export const label = code => (cat ? shortLabel(cat, code) : code);

export async function init() {
  try {
    await loadAirports();
    emit('catalog:ready', { count: cat.list.length });
  } catch (e) {
    // The form keeps working with plain IATA codes.
    console.warn('[voa] airport catalog unavailable', e);
  }
}
