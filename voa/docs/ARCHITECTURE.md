# Voa — architecture

Plain HTML/CSS + vanilla ES modules (no build step) served from `public/`,
Netlify v2 functions in `netlify/functions/`, shared backend code in `api/`.

```
public/
  index.html            semantic markup + section containers for each feature group
  favicon.svg
  css/app.css           design tokens (:root CSS variables) + base styles
  js/app.js             entry: init core modules, then feature modules (failures isolated)
  js/state.js           shared `state` + event bus (on / off / once / emit)
  js/api.js             api(name, body, opts) -> /api/<name> (x-voa-code, JSON errors, timeout)
  js/util.js            $, esc, money, fmt, codes, time, contains, addDays, debounce, store
  js/form.js            search form, readQuery(), query extenders/validators
  js/search.js          runs searches, outbound->return flow, explore->destination flow
  js/results.js         status/note/cards rendering, card slots and card actions
  js/filters.js         client-side filters + sorting (registerFilter / registerSorter)
  js/miles.js           LATAM Pass link + manual miles calculator
  js/i18n.js            t(key, fallback, vars), setLocale, applyStatic (minimal, working)
  js/catalog.js         placeholder — airports catalog (public/data/airports.json later)
  js/search-extras.js   placeholder — advanced SerpApi options
  js/money.js           placeholder — currency / price tools
  js/timeline.js        placeholder — price insights / history / calendar
  js/compare.js         placeholder — side-by-side comparison tray
  js/favorites.js       placeholder — saved offers / searches
  js/map.js             placeholder — Explore map (Leaflet)
  js/destino.js         placeholder — destination info
  js/alerts.js          placeholder — price alerts
  js/pwa.js             placeholder — manifest / service worker / install
api/
  search.js             handler(req,res) + exports params, normalize, insights, noteFor
  lib/validate.js       validCode, validDate, validCurrency, num, text, safeGoogle, isExplore
  lib/params.js         body -> SerpApi params (EXTENSION POINT comment for new params)
  lib/normalize.js      SerpApi JSON -> offers; insights(price_insights)
  lib/fetch.js          cachedFetch (in-memory TTL cache, 1 retry on timeout), ProviderError
  lib/access.js         accessOk(code) — VOA_ACCESS_CODE check (case/space-insensitive)
  lib/netlify.js        toNetlify(handler), json(), readJson(), requireAccess()
  lib/providers/serpapi.js        serpSearch(params) (mock-aware), MissingKeyError
  lib/providers/travelpayouts.js  travelpayoutsOffers(body) (mock-aware)
  lib/providers/mock.js           fixtures provider (VOA_MOCK=1)
netlify/functions/search.mjs      Netlify v2 wrapper, config.path = /api/search
server.js               local dev server (static + generic function router)
test/*.test.js          node --test unit tests
test/fixtures/*.json    SerpApi / Travelpayouts fixtures
test/e2e/smoke.mjs      Playwright smoke (self-contained)
```

## Frontend

### Boot
`index.html` loads `js/app.js` as a module. `app.js` calls `init()` of the core
modules (`i18n, form, filters, results, search, miles`) then each feature module
inside try/catch, emits `app:ready` and sets `<html data-voa-ready="1">`.
A new module: create `public/js/<name>.js` exporting `init()`, import it in
`app.js` and add it to `features`.

### Page containers (one per feature group)
All are present in `index.html`; feature containers start `hidden` — remove
`hidden` when there is content.

| id | where | owner |
|---|---|---|
| `#header-tools` | header, right side | i18n (language), money (currency), pwa (install) |
| `#alerts` | top of `<main>` | alerts.js |
| `#search-panel` | search form | form.js |
| `#search-extras` | inside the form, above the buttons | search-extras.js |
| `#filters` / `#filters-extra` | left column | filters.js (+ registered filters) |
| `#money-tools` | right column, top | money.js |
| `#miles-panel` | right column | miles.js |
| `#destino` | right column | destino.js |
| `#map` | right column | map.js |
| `#results-panel` → `#status`, `#note`, `#timeline`, `#destinations`, `#returnActions`, `#results` | right column | results.js / timeline.js |
| `#favorites` | right column, bottom | favorites.js |
| `#compare-tray` | fixed bottom bar | compare.js |
| `#site-footer` | footer | — |

### Event bus (`state.js`)
`on(event, fn)` returns an unsubscribe function; `emit(event, detail)`;
listener errors are caught and logged (`console.error`, which fails the e2e).

| event | payload | emitted by |
|---|---|---|
| `app:ready` | `{}` | app.js |
| `search:request` | `{query, isReturn?}` | form.js (button) / anyone → search.js runs it |
| `search:start` | `{query, isReturn}` | search.js |
| `search:done` | `{query, isReturn, response, offers}` | search.js (`response` has `offers, note, currency, insights, mock?`) |
| `search:error` | `{query, isReturn, error}` | search.js (`error` is `ApiError` with `.status`) |
| `results:rendered` | `{visible, total}` | results.js after each render |
| `filters:change` | `{}` | filters.js (any input inside `#filters`) → results re-render |
| `offer:return` | `{offer}` | "Consultar volta" → search.js |
| `offer:detail` | `{offer}` | "Pesquisar este destino" → search.js |
| `offer:compare` | `{offer}` | "Comparar com milhas" → miles.js |
| `offer:action` | `{action, offer, el}` | any `[data-action]` click in a card |
| `return:restore` | `{}` | "Voltar à lista de idas" → search.js |
| `auth:required` | `{}` | api.js on HTTP 401 → form.js focuses `#access` |
| `form:change` | `{mode, type}` | form.js |
| `i18n:change` | `{locale}` | i18n.js `setLocale` |

Shared `state`: `offers, lastQuery, lastResponse, initialOffers, selectedOutbound, initialNote, busy`.

### Extension points
- **form.js** `registerQueryExtender(q => q)` adds fields to the `/api/search`
  body; `registerValidator(q => 'mensagem' | undefined)` blocks a search;
  `readQuery()`, `addLeg()`.
- **results.js** `registerCardSlot(slot, (offer, index) => html)` with slots
  `badges`, `body`, `actions`, `footer`; `registerCardAction(name, (offer, el, index) => …)`
  for buttons with `data-action="name"`; `render()`, `setStatus`, `setNote`.
  Cards are `<article class="offer" data-index>` (index into `state.offers`).
  Always escape provider data with `esc()`.
- **filters.js** `registerFilter(id, offer => bool)`, `registerSorter(value, label, cmp)`;
  put controls in `#filters-extra` (input events re-render automatically).
- **util.js** `fmt.currency` / `fmt.locale` are the defaults of `money()`.
- **i18n.js** `t(key, ptBrFallback, vars)` — wrap new user-facing strings.
- **api.js** `api(name, body?, {method, timeout, signal, query})` for every backend call.
- **CSS**: reuse tokens from `:root`; append a labeled block at the end of `app.css`
  or add `public/css/<feature>.css` linked in `<head>`.

### Offer shape (from the backend)
Flight (`kind: 'flight'`): `source, price, currency, destination, airline, minutes,
stops, segments[{from,to,depart,arrive,airline,flight,aircraft,legroom,features,
overnight,fromName,toName,minutes,logo,travelClass,oftenDelayed}], layovers[{id,name,
duration,overnight}], features, departureToken, bookingToken, logo,
emissions{grams,typical,diffPercent}|null, partial, returnLeg`.
Explore (`kind: 'explore'`): `source, price, currency, destination, name, country,
airline, minutes, stops, date, back, link, lat, lng, image`.
Cache (`kind: 'cache'`): Travelpayouts reference per passenger.
Search response: `{offers, note, currency, insights: {lowest, level, range, history[[unixSec, price]]}|null, mock?}`.

## Backend

### Quota rules (SerpApi free plan: 250 searches/month)
- One user click = at most one provider call, unless the UI showed "+N consultas"
  and the user confirmed. Multi-call features (flexible dates, calendar,
  booking options) must be opt-in and capped server-side as well.
- Responses are cached in memory for 15 min (per instance).
- Never call serpapi.com in development or tests: use `VOA_MOCK=1`.

### Adding a function
1. Create `netlify/functions/<name>.mjs`:
   ```js
   import { json, readJson, requireAccess } from '../../api/lib/netlify.js';
   import { serpSearch } from '../../api/lib/providers/serpapi.js';
   export default async (request, context) => {
     const denied = requireAccess(request); if (denied) return denied;
     const body = await readJson(request);
     if (!body) return json({ error: 'Requisição inválida.' }, 400);
     // ...
     return json({ ok: true });
   };
   export const config = { path: '/api/<name>' };
   ```
   Or write a `handler(req, res)` in `api/<name>.js` and export `toNetlify(handler)`.
2. Put reusable logic in `api/lib/` and test it in `test/<name>.test.js`.
3. `server.js` picks the function up automatically (config.path, or
   `/api/<name>` when no path; `:param` and `*` patterns supported; `context.params`).
4. npm deps (e.g. `@netlify/blobs`) go in `package.json`; Netlify installs them.
   Blobs are not available locally without Netlify CLI — provide an in-memory
   fallback when `VOA_MOCK=1`.
5. Document new env vars in README.

### Mock provider (`VOA_MOCK=1`)
`api/lib/providers/mock.js` answers from `test/fixtures/`:

| request | fixture |
|---|---|
| google_flights (one-way, multi, round outbound) | `google_flights_one_way.json` (round: adds `departure_token`, drops `booking_token`) |
| google_flights + `departure_token` | `google_flights_return.json` |
| google_flights + `booking_token` | `google_flights_booking_options.json` |
| google_travel_explore | `google_travel_explore.json` |
| Travelpayouts prices_for_dates | `travelpayouts_prices.json` |

It shifts fixture dates to the requested dates, relabels first origin / last
destination to the requested airports, labels `search_parameters.currency`
with the requested currency (prices are not converted), shifts
`price_history` to end "now", and replaces logo/image URLs with inline SVG
(no external requests). Destination `ZZZ` → no results; `ERR` → provider
error (502). `VOA_MOCK_DELAY=ms` simulates latency. `VOA_FIXTURES_DIR`
overrides the fixtures folder. Fixtures are not deployed; never set VOA_MOCK on Netlify.

## Testing
```
npm test        # node --test test/*.test.js (unit + mock + server routing)
npm run dev     # VOA_MOCK=1 node server.js -> http://localhost:3000
npm run e2e     # Playwright smoke; starts/stops its own mock server on PORT=4173
```
The smoke test reuses a server already listening on `PORT`/`E2E_BASE_URL`.
It checks 360px and 1280px: mocked search renders, no console errors /
failed requests / HTTP ≥ 400, no horizontal scroll; at 1280px also filters,
miles prefill, round trip return flow and Explore Brasil. Feature agents
should extend `test/e2e/smoke.mjs` with their own checks.
A plain `node --test` also collects `test/e2e/smoke.mjs` but it exits
immediately unless `VOA_E2E=1`.
