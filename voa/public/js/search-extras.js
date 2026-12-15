// search-extras.js — advanced search options sent to SerpApi (stops, bags, airlines/alliances, max price, times, emissions, layover duration, max duration, flexible dates opt-in).
//
// STATUS: placeholder created by the foundation refactor. Owner: the agent
// implementing this feature group. Replace this comment with real docs.
//
// UI container: <div id="search-extras"> inside #search-panel.
// Extension points to use: form.registerQueryExtender(q => ({...q, extras})) and form.registerValidator(); backend: api/lib/params.js (marked EXTENSION POINT).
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
