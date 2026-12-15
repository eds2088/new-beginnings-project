// Travelpayouts (Aviasales Data API) cached fares — optional reference source.
import { cachedFetch } from '../fetch.js';
import { num, text } from '../validate.js';
import { mockEnabled, mockTravelpayouts } from './mock.js';

export const TP_TTL = 60 * 60 * 1000;

// No country field: only use country filter if country is known in catalog, never infer from airport spelling.
const BR = new Set('SAO GRU CGH VCP RIO GIG SDU BSB CNF BHZ SSA REC FOR NAT MCZ JPA AJU FLN CWB POA IGU VIX BEL MAO SLZ THE CGR GYN PMW BPS IOS JJD NVT UDI RAO PVH RBR MCP BVB CGB MGF LDB JOI XAP CXJ PET STM JDO PNZ FEN ARU BAU PPB SJP'.split(' '));
const WORLD = new Set('EZE AEP BUE SCL MVD LIM BOG PTY ASU MIA MCO JFK NYC EWR FLL LAX IAH ATL DFW YYZ CUN MEX LIS MAD BCN CDG PAR LHR LON FCO ROM AMS FRA ZRH DXB DOH JNB NRT HND TYO ICN SYD'.split(' '));

export const NOTE = 'Referências por passageiro, não cotação do grupo. Cache de até 48h. Brasil/exterior no cache usa catálogo limitado.';

/** Returns an error message (string) when the request can't use the cache source. */
export function cacheUnsupported(b) {
  if (b.type === 'multi' || b.cabin !== 'economy' || b.mode === 'alternatives' || b.slices[0].origin.includes(',') || b.slices[0].destination?.includes(','))
    return 'Referências: use econômica, um aeroporto de origem e um destino ou explorar.';
  return null;
}

export const tpAvailable = (env = process.env) => mockEnabled(env) || !!env.TRAVELPAYOUTS_TOKEN;

export async function travelpayoutsOffers(b, env = process.env) {
  const s = b.slices[0];
  const q = { origin: s.origin, departure_at: s.departure_date, one_way: String(b.type === 'one'), currency: 'brl', sorting: 'price', limit: 200 };
  if (b.type === 'round') q.return_at = b.back;
  if (b.mode === 'single') q.destination = s.destination;
  const j = mockEnabled(env)
    ? await mockTravelpayouts(q, env)
    : await cachedFetch('https://api.travelpayouts.com/aviasales/v3/prices_for_dates?' + new URLSearchParams({ ...q, token: env.TRAVELPAYOUTS_TOKEN }), TP_TTL);
  return (j.data || [])
    .filter(d => num(d.price) !== null && text(d.departure_at).slice(0, 10) === s.departure_date && (b.type === 'one' ? !d.return_at : text(d.return_at).slice(0, 10) === b.back))
    .filter(d => (b.mode === 'br' ? BR.has(d.destination) : b.mode === 'world' ? WORLD.has(d.destination) : true))
    .map(d => ({
      source: 'Travelpayouts • cache',
      kind: 'cache',
      price: d.price,
      currency: 'BRL',
      destination: d.destination_airport || d.destination,
      airline: d.airline,
      minutes: num(d.duration),
      stops: num(d.transfers) === null ? null : Math.max(d.transfers, d.return_transfers || 0),
      date: d.departure_at,
      back: d.return_at,
      link: typeof d.link === 'string' && d.link.startsWith('/search/') ? 'https://www.aviasales.com' + d.link : null,
    }));
}
