// Turn raw SerpApi JSON into the "offer" objects the frontend renders.
// Offers keep the original fields used by the UI and add optional extras
// (logos, emissions, booking token, coordinates) for later features.
import { num, safeGoogle, isExplore, validCurrency } from './validate.js';

const currencyOf = b => (validCurrency(b?.currency) ? b.currency : 'BRL');

function emissions(c) {
  if (!c || typeof c !== 'object') return null;
  const out = {
    grams: num(c.this_flight),
    typical: num(c.typical_for_this_route),
    diffPercent: num(c.difference_percent),
  };
  return out.grams === null && out.typical === null ? null : out;
}

/** Layovers with airport name; `changeOfAirport` when SerpApi flags it. */
function layovers(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(l => l && typeof l === 'object').map(l => ({
    id: typeof l.id === 'string' ? l.id : null,
    name: typeof l.name === 'string' ? l.name : null,
    duration: num(l.duration),
    overnight: !!l.overnight,
    ...(l.change_of_airport || l.airport_change ? { changeOfAirport: true } : {}),
  }));
}

function exploreOffer(d, b) {
  return {
    source: 'Google Explore',
    price: d.flight_price,
    currency: currencyOf(b),
    destination: d.destination_airport.code,
    name: d.name,
    country: d.country,
    airline: d.airline,
    minutes: num(d.flight_duration),
    stops: num(d.number_of_stops),
    date: d.start_date,
    back: d.end_date,
    link: safeGoogle(d.link),
    kind: 'explore',
    // extras
    lat: num(d.gps_coordinates?.latitude),
    lng: num(d.gps_coordinates?.longitude),
    image: typeof d.image === 'string' ? d.image : null,
  };
}

function flightOffer(f, b) {
  const segments = f.flights.map(t => ({
    from: t.departure_airport?.id,
    to: t.arrival_airport?.id,
    depart: t.departure_airport?.time,
    arrive: t.arrival_airport?.time,
    airline: t.airline,
    flight: t.flight_number,
    aircraft: t.airplane,
    legroom: t.legroom,
    features: t.extensions || [],
    overnight: t.overnight || false,
    // extras
    fromName: t.departure_airport?.name || null,
    toName: t.arrival_airport?.name || null,
    minutes: num(t.duration),
    logo: t.airline_logo || null,
    travelClass: t.travel_class || null,
    oftenDelayed: !!t.often_delayed_by_over_30_min,
  }));
  const destination = b.departureToken ? segments[0].from : segments.at(-1).to;
  return {
    source: 'Google Flights',
    price: f.price,
    currency: currencyOf(b),
    destination,
    airline: segments.map(s => s.airline).filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(' / '),
    minutes: num(f.total_duration),
    stops: segments.length - 1,
    segments,
    layovers: layovers(f.layovers),
    features: f.extensions || [],
    departureToken: f.departure_token || null,
    kind: 'flight',
    partial: b.type !== 'one',
    returnLeg: !!b.departureToken,
    // extras
    logo: f.airline_logo || null,
    emissions: emissions(f.carbon_emissions),
    bookingToken: f.booking_token || null,
  };
}

export function normalize(j, b) {
  if (isExplore(b.mode)) {
    return (j.destinations || [])
      .filter(d =>
        num(d.flight_price) !== null && d.destination_airport?.code && d.country &&
        (b.mode === 'all' || (/^(brasil|brazil)$/i.test(d.country) === (b.mode === 'br'))) &&
        d.start_date === b.slices[0].departure_date &&
        (b.type !== 'round' || d.end_date === b.back))
      .map(d => exploreOffer(d, b));
  }
  const seen = new Set();
  return [...(j.best_flights || []), ...(j.other_flights || [])]
    .filter(f => num(f.price) !== null && f.flights?.length)
    .map(f => flightOffer(f, b))
    .filter(f => {
      const k = JSON.stringify([f.price, f.segments]);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

/** Normalize SerpApi top-level price_insights (or null). */
export function insights(j) {
  const p = j?.price_insights;
  if (!p || typeof p !== 'object') return null;
  const range = Array.isArray(p.typical_price_range) && p.typical_price_range.every(x => num(x) !== null)
    ? p.typical_price_range.slice(0, 2) : null;
  const history = Array.isArray(p.price_history)
    ? p.price_history.filter(x => Array.isArray(x) && num(x[0]) !== null && num(x[1]) !== null).map(([t, v]) => [t, v])
    : [];
  return {
    lowest: num(p.lowest_price),
    level: ['low', 'typical', 'high'].includes(p.price_level) ? p.price_level : null,
    range,
    history,
  };
}
