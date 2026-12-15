// Entry point (ES module). Initializes every module in order.
// Core modules first, then feature modules. A failing feature module is
// logged and skipped so the core search keeps working.
import { emit, on } from './state.js';
import * as i18n from './i18n.js';
import * as form from './form.js';
import * as filters from './filters.js';
import * as results from './results.js';
import * as search from './search.js';
import * as miles from './miles.js';
// feature groups (placeholders until implemented)
import * as catalog from './catalog.js';
// "Busca mais fácil" group
import * as airportInput from './airport-input.js';
import * as datepicker from './datepicker.js';
import * as passengers from './passengers.js';
import * as recent from './recent.js';
import * as share from './share.js';
import * as flex from './flex.js';
import * as searchExtras from './search-extras.js';
import * as money from './money.js';
import * as timeline from './timeline.js';
// "Preços e moedas" group (money.js + timeline.js above)
import * as priceTools from './price-tools.js';
import * as booking from './booking.js';
// "Filtros" group
import * as filterPanel from './filter-panel.js';
// "Resultados e informações" group
import * as flightTimeline from './flight-timeline.js';
import * as exporter from './export.js';
import * as compare from './compare.js';
import * as favorites from './favorites.js';
import * as map from './map.js';
import * as destino from './destino.js';
import * as alerts from './alerts.js';
import * as pwa from './pwa.js';
// "Aparência e uso" group
import * as theme from './theme.js';
import * as quota from './quota.js';
import * as ui from './ui.js';

const core = { i18n, form, filters, results, search, miles };
const features = { catalog, airportInput, datepicker, passengers, recent, share, flex, searchExtras, money, timeline, priceTools, booking, filterPanel, flightTimeline, exporter, compare, favorites, map, destino, alerts, theme, quota, pwa, ui };

for (const m of Object.values(core)) await m.init();
for (const [name, m] of Object.entries(features)) {
  try { await m.init?.(); } catch (e) { console.error(`[voa] feature "${name}" failed to start`, e); }
}
emit('app:ready', {});
document.documentElement.dataset.voaReady = '1';

// Result-dependent panels (filters sidebar, "Preço no bolso") appear after the first search
// (css: body:not(.searched)); before that they would only show empty controls.
on('search:done', () => document.body.classList.add('searched'));
