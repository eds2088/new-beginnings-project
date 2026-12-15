Exact copy of `leaflet@1.9.4/dist/leaflet.js` and `leaflet.css` from npm (BSD-2-Clause, see LICENSE),
used only by `test/e2e/smoke.mjs` to answer the page's unpkg requests offline (the page verifies them with SRI).
`leaflet.js` is stored as `leaflet.js.txt` so `node --test` does not try to run it.
