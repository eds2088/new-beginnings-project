// Shared app state + tiny event bus.
//
// Modules communicate through events instead of importing each other.
// Event names (payload in braces) — see docs/ARCHITECTURE.md:
//   app:ready            {}                         all modules initialized
//   search:request       {query, isReturn?}         ask search.js to run a search
//   search:start         {query, isReturn}
//   search:done          {query, isReturn, response, offers}
//   search:error         {query, isReturn, error}
//   results:rendered     {visible, total}           after every results render
//   filters:change       {}                         any filter/sort control changed
//   offer:return         {offer}                    "Consultar volta" clicked
//   offer:detail         {offer}                    "Pesquisar este destino" clicked
//   offer:compare        {offer}                    "Comparar com milhas" clicked
//   offer:action         {action, offer, el}        any custom card action (registerCardAction)
//   return:restore       {}                         back to outbound list
//   auth:required        {}                         API answered 401
//   form:change          {mode, type}               search type / mode changed
//   form:applied         {query}                    form prefilled (share link / recent search)
//   form:passengers      {adults, ages, infantSeat} passengers changed
//   form:swap            {origin, destination}      origin/destination swapped
//   catalog:ready        {count}                    airport catalog loaded
//   dates:picked         {start, end}               calendar / flexible-date selection
//   geo:nearest          {airport, km}              nearest airport found
//   flex:done            {result}                   flexible dates matrix loaded (/api/flex)
//   cheapest:done        {result}                   cheapest weekend/month loaded (/api/cheapest)
//   compare:add          {offer}                    add an offer to the comparison tray (compare.js)
//   compare:ready        {count}                    compare.js initialized
//   favorites:change     {count}                    favorites saved/removed (favorites.js)

const listeners = new Map();

export function on(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
  return () => off(event, fn);
}

export function off(event, fn) {
  listeners.get(event)?.delete(fn);
}

export function once(event, fn) {
  const un = on(event, d => { un(); fn(d); });
  return un;
}

export function emit(event, detail = {}) {
  for (const fn of [...(listeners.get(event) || [])]) {
    try { fn(detail); } catch (e) { console.error(`[voa] listener for "${event}" failed`, e); }
  }
}

export const state = {
  offers: [],            // offers currently listed (normalized by the backend)
  visible: [],           // offers shown after filters + sort (set by results.render)
  lastQuery: null,       // body of the last successful /api/search request
  lastResponse: null,    // full JSON of the last successful search (offers, note, insights, currency...)
  initialOffers: [],     // outbound list kept while browsing return options
  selectedOutbound: null,
  initialNote: '',
  busy: false,           // a search is in flight
};
