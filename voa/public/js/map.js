// map.js — feature 45: map of Explore destinations.
//  - Leaflet 1.9.4 (unpkg, pinned + SRI) loaded only when Explore results with
//    coordinates are on screen; OpenStreetMap tiles (© OpenStreetMap contributors).
//  - One marker per visible destination with its price label (cheapest highlighted)
//    and the origin airport; follows filters / sort (results:rendered).
//  - Clicking a marker opens a card (photo, dates, price) with
//    "Pesquisar este destino (+1 consulta)" -> emit('offer:detail') (search.js).
//  - If Leaflet / tiles cannot load (offline, blocked CDN) a simple SVG map
//    (equirectangular projection, same markers and buttons) is shown instead.
import { $, esc, money } from './util.js';
import { state, on, emit } from './state.js';
import { t, intlLocale } from './i18n.js';
import { findAirport } from './catalog.js';
import { offerKey } from './lib/offers-core.js';

export const LEAFLET = {
  version: '1.9.4',
  css: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  cssSri: 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=',
  js: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  jsSri: 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=',
  tiles: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
};

let loading = null, map = null, layer = null, mode = null, current = [], signature = '';

function loadLeaflet() {
  if (window.L?.map) return Promise.resolve(window.L);
  loading ||= new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = LEAFLET.css; css.integrity = LEAFLET.cssSri; css.crossOrigin = 'anonymous';
    document.head.append(css);
    const s = document.createElement('script');
    s.src = LEAFLET.js; s.integrity = LEAFLET.jsSri; s.crossOrigin = 'anonymous'; s.async = true;
    const timer = setTimeout(() => reject(new Error('leaflet timeout')), 12000);
    s.onload = () => { clearTimeout(timer); window.L?.map ? resolve(window.L) : reject(new Error('leaflet missing')); };
    s.onerror = () => { clearTimeout(timer); reject(new Error('leaflet failed')); };
    document.head.append(s);
  });
  return loading;
}

const withCoords = list => list.filter(o => o.kind === 'explore' && Number.isFinite(o.lat) && Number.isFinite(o.lng));
const priceShort = o => { try { return Number(o.price).toLocaleString(intlLocale(), { style: 'currency', currency: o.currency || 'BRL', maximumFractionDigits: 0 }); } catch { return money(o.price, o.currency); } };

function originAirport() {
  const code = String(state.lastQuery?.slices?.[0]?.origin || '').split(',')[0];
  const a = code && findAirport(code);
  const ap = a?.metro ? findAirport(a.airports[0]) : a;
  return ap && Number.isFinite(ap.lat) ? { code, city: ap.city, lat: ap.lat, lng: ap.lon } : null;
}

function cardHtml(o) {
  const d = o.date ? new Date(o.date + 'T00:00:00Z').toLocaleDateString(intlLocale(), { day: '2-digit', month: 'short', timeZone: 'UTC' }) : '';
  const b = o.back ? new Date(o.back + 'T00:00:00Z').toLocaleDateString(intlLocale(), { day: '2-digit', month: 'short', timeZone: 'UTC' }) : '';
  return `<div class="mp-card">
    ${o.image && /^(https:|data:image\/)/.test(o.image) ? `<img src="${esc(o.image)}" alt="" class="mp-img" loading="lazy">` : ''}
    <b>${esc(o.name || o.destination)}</b> <span class="muted">${esc(o.country || '')} · ${esc(o.destination)}</span>
    <div class="mp-meta"><b class="mp-price">${esc(money(o.price, o.currency || 'BRL'))}</b>${d ? ` · ${esc(d)}${b ? ' → ' + esc(b) : ''}` : ''}${Number.isFinite(o.stops) ? ' · ' + esc(o.stops ? t('map.stops', '{n} conexão(ões)', { n: o.stops }) : t('map.direct', 'direto')) : ''}</div>
    <button type="button" class="mp-go" data-map-search="${esc(offerKey(o))}">${esc(t('map.search', 'Pesquisar este destino'))} <span class="cost">${esc(t('map.cost', '+1 consulta'))}</span></button>
  </div>`;
}

function shell() {
  const box = $('map');
  if (!box.querySelector('#map-canvas')) {
    box.innerHTML = `<div class="ri-head"><h2><span aria-hidden="true">🗺️</span> ${esc(t('map.title', 'Mapa dos destinos'))}</h2><span class="tiny muted" id="map-count"></span></div>
      <div id="map-canvas" class="map-canvas" role="region" aria-label="${esc(t('map.aria', 'Mapa com os destinos e preços do Explore'))}"></div>
      <p class="tiny muted">${esc(t('map.hint', 'Toque num preço para ver o destino. Preços do Explore são estimativas para as datas indicadas.'))}</p>`;
  }
  return box.querySelector('#map-canvas');
}

function drawLeaflet(L, el, list) {
  if (!map) {
    map = L.map(el, { scrollWheelZoom: false, worldCopyJump: true, zoomControl: true });
    L.tileLayer(LEAFLET.tiles, { maxZoom: 12, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
    layer = L.layerGroup().addTo(map);
    map.on('popupopen', ev => {
      const el = ev.popup.getElement();
      if (el && !el.dataset.voa) {
        el.dataset.voa = '1';
        el.addEventListener('click', e2 => { e2.stopPropagation(); onClick(e2); });
      }
    });
  }
  layer.clearLayers();
  const min = Math.min(...list.map(o => o.price));
  const pts = [];
  for (const o of list) {
    const icon = L.divIcon({ className: 'mp-pin-wrap', html: `<span class="mp-pin${o.price === min ? ' cheap' : ''}">${esc(priceShort(o))}</span>`, iconSize: null, iconAnchor: [0, 0] });
    L.marker([o.lat, o.lng], { icon, title: `${o.name || o.destination} · ${priceShort(o)}`, keyboard: true, riseOnHover: true })
      .bindPopup(cardHtml(o), { maxWidth: 240, minWidth: 200 }).addTo(layer);
    pts.push([o.lat, o.lng]);
  }
  const org = originAirport();
  if (org) {
    L.marker([org.lat, org.lng], { icon: L.divIcon({ className: 'mp-pin-wrap', html: `<span class="mp-origin" title="${esc(org.city)}">✈ ${esc(org.code)}</span>`, iconSize: null }), interactive: false, keyboard: false }).addTo(layer);
    pts.push([org.lat, org.lng]);
  }
  map.invalidateSize();
  if (pts.length === 1) map.setView(pts[0], 6); else map.fitBounds(pts, { padding: [36, 36], maxZoom: 7 });
}

/** Fallback: SVG equirectangular map with price buttons. */
function drawSvg(el, list) {
  map = null;
  const org = originAirport();
  const all = [...list.map(o => [o.lat, o.lng]), ...(org ? [[org.lat, org.lng]] : [])];
  const lats = all.map(p => p[0]), lngs = all.map(p => p[1]);
  const pad = 4;
  let minLat = Math.min(...lats) - pad, maxLat = Math.max(...lats) + pad, minLng = Math.min(...lngs) - pad, maxLng = Math.max(...lngs) + pad;
  const x = lng => ((lng - minLng) / (maxLng - minLng || 1) * 100).toFixed(2) + '%';
  const y = lat => ((maxLat - lat) / (maxLat - minLat || 1) * 100).toFixed(2) + '%';
  const min = Math.min(...list.map(o => o.price));
  el.classList.add('map-fallback');
  el.innerHTML = `${org ? `<span class="mp-origin abs" style="left:${x(org.lng)};top:${y(org.lat)}">✈ ${esc(org.code)}</span>` : ''}
    ${list.map(o => `<button type="button" class="mp-pin abs${o.price === min ? ' cheap' : ''}" style="left:${x(o.lng)};top:${y(o.lat)}" data-map-open="${esc(offerKey(o))}" title="${esc(o.name || o.destination)}">${esc(priceShort(o))}</button>`).join('')}
    <div class="mp-float" hidden></div>
    <p class="map-off tiny">${esc(t('map.offline', 'Mapa simplificado (não foi possível carregar o mapa interativo).'))}</p>`;
}

async function update(visible) {
  const box = $('map');
  if (!box) return;
  const list = withCoords(visible || []);
  if (!list.length) { box.hidden = true; current = []; signature = ''; return; }
  const sig = list.map(o => offerKey(o) + o.price).join(',');
  box.hidden = false;
  current = list;
  const el = shell();
  $('map-count').textContent = t('map.count', '{n} destino(s)', { n: list.length });
  if (sig === signature && mode) { map?.invalidateSize(); return; }
  signature = sig;
  if (mode !== 'svg') {
    try {
      const L = await loadLeaflet();
      if (current !== list) return; // a newer render happened meanwhile
      mode = 'leaflet';
      drawLeaflet(L, el, list);
      return;
    } catch (e) {
      console.warn('[voa] Leaflet indisponível; usando mapa simplificado', e.message);
      mode = 'svg';
    }
  }
  drawSvg(el, list);
}

function onClick(e) {
  const go = e.target.closest('[data-map-search]');
  if (go) {
    const o = current.find(x => offerKey(x) === go.dataset.mapSearch);
    if (o && !state.busy) {
      map?.closePopup();
      emit('offer:detail', { offer: o });
      $('results-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return;
  }
  const open = e.target.closest('[data-map-open]');
  const float = $('map')?.querySelector('.mp-float');
  if (open && float) {
    const o = current.find(x => offerKey(x) === open.dataset.mapOpen);
    float.innerHTML = `<button type="button" class="mp-close" aria-label="${esc(t('map.close', 'Fechar'))}">✕</button>${cardHtml(o)}`;
    float.hidden = false;
    float.querySelector('.mp-go')?.focus();
  } else if (e.target.closest('.mp-close') && float) float.hidden = true;
}

export function init() {
  const box = $('map');
  if (!box) return;
  box.addEventListener('click', onClick);
  on('results:rendered', ({ visible }) => { update(visible); });
}
