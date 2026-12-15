// timeline.js — price insights / history chart / date calendar for the current search (response.insights.history = [[unixSeconds, price], ...]).
//
// STATUS: placeholder created by the foundation refactor. Owner: the agent
// implementing this feature group. Replace this comment with real docs.
//
// UI container: <div id="timeline" hidden> inside #results-panel.
// Extension points to use: on('search:done', {response}) and results.registerCardSlot('body') for a per-offer segment timeline (offer.segments[].depart/arrive, offer.layovers).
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
