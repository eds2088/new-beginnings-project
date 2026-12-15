// pwa.js — installable PWA: public/manifest.webmanifest, service worker (public/sw.js), install button.
//
// STATUS: placeholder created by the foundation refactor. Owner: the agent
// implementing this feature group. Replace this comment with real docs.
//
// UI container: #header-tools (install button); add <link rel="manifest"> in index.html <head>.
// Notes: never cache /api/* responses in the service worker without user intent; server.js already serves .webmanifest with the right content type.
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
