// money.js — price tools: currency selection (query.currency is accepted by the backend), price per person, budget, price-level badges from response.insights.
//
// STATUS: placeholder created by the foundation refactor. Owner: the agent
// implementing this feature group. Replace this comment with real docs.
//
// UI container: <section id="money-tools" hidden> and #header-tools (currency picker).
// Extension points to use: util.fmt (default currency/locale for money()), form.registerQueryExtender (currency), results.registerCardSlot('badges'|'body'), on('search:done') -> response.insights.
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
