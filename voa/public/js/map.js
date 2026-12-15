// map.js — map of Explore destinations (offer.lat / offer.lng / offer.image) with Leaflet (pin exact version, e.g. leaflet@1.9.4 from unpkg/cdnjs).
//
// STATUS: placeholder created by the foundation refactor. Owner: the agent
// implementing this feature group. Replace this comment with real docs.
//
// UI container: <section id="map" hidden>.
// Extension points to use: on('results:rendered', {visible}) (offers with kind === 'explore'), emit('offer:detail', {offer}) to search a destination.
//
// Rules:
//  - Talk to other modules via the event bus (state.js: on/emit), not imports
//    of their internals. Allowed imports: util.js, state.js, api.js, i18n.js,
//    and the documented extension points of form.js / filters.js / results.js.
//  - Never spend SerpApi quota without an explicit click showing "+N consultas".
//  - All user-facing text in pt-BR (wrap strings with t() from i18n.js).
//  - init() must not throw when its container is missing.

export function init() {
  // no-op until implemented
}
