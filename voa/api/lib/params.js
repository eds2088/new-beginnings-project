// Translate the Voa search body into SerpApi query parameters.
// Throws Error(message in pt-BR) on invalid input; the handler maps it to 400.
import { validCode, validDate, validCurrency, isExplore, providerLang } from './validate.js';
import { expandMetros } from '../../public/js/lib/metros.js';

/** Expand metro codes (SAO -> GRU,CGH,VCP) in a code list string; non-strings pass through. */
export const expandCodes = s => (typeof s === 'string' && /^[A-Z]{3}(,[A-Z]{3})*$/.test(s) ? expandMetros(s).join(',') : s);

/** SerpApi passenger / cabin params shared by Google Flights and Travel Explore. */
export function paxParams(b) {
  const ages = b.ages || [];
  return {
    adults: b.adults + ages.filter(a => a >= 12).length,
    children: ages.filter(a => a >= 2 && a < 12).length,
    infants_on_lap: b.infantSeat ? 0 : ages.filter(a => a < 2).length,
    infants_in_seat: b.infantSeat ? ages.filter(a => a < 2).length : 0,
    travel_class: ({ economy: 1, premium_economy: 2, business: 3, first: 4 })[b.cabin] || 1,
  };
}

/** Validate passengers (same rules as params). Throws Error in pt-BR. */
export function checkPax(b) {
  const { adults, ages } = b;
  if (!Array.isArray(ages) || !Number.isInteger(adults) || adults < 1 || adults + ages.length > 9 ||
    ages.some(a => !Number.isInteger(a) || a < 0 || a > 17) || ages.filter(a => a < 2).length > adults)
    throw Error('Passageiros ou trechos inválidos.');
}

/** True when the body asks for booking options of one flight. */
export const hasBookingToken = b => typeof b?.bookingToken === 'string' && b.bookingToken.length > 0 && b.bookingToken.length < 12000;

export function params(b) {
  const { adults, ages, mode, type, cabin } = b;
  const slices = Array.isArray(b.slices)
    ? b.slices.map(s => (s && typeof s === 'object' ? { ...s, origin: expandCodes(s.origin), destination: expandCodes(s.destination) } : s))
    : b.slices;
  if (
    !Array.isArray(slices) || !slices.length || slices.length > 6 ||
    !Array.isArray(ages) || !Number.isInteger(adults) || adults < 1 ||
    adults + ages.length > 9 ||
    ages.some(a => !Number.isInteger(a) || a < 0 || a > 17) ||
    ages.filter(a => a < 2).length > adults
  ) throw Error('Passageiros ou trechos inválidos.');
  if (!['single', 'alternatives', 'br', 'world', 'all'].includes(mode) || !['one', 'round', 'multi'].includes(type))
    throw Error('Modo inválido.');
  const explore = isExplore(mode);
  if (explore && type === 'multi') throw Error('Exploração não aceita múltiplos trechos.');
  if (slices.some((s, i) =>
    !validCode(s.origin) || (!explore && !validCode(s.destination)) ||
    !validDate(s.departure_date) || (i && s.departure_date < slices[i - 1].departure_date)))
    throw Error('Confira aeroportos e datas.');
  if (type === 'round' && (!validDate(b.back) || b.back < slices[0].departure_date)) throw Error('Confira a data de volta.');
  if (type === 'multi' && slices.length < 2) throw Error('Inclua pelo menos dois trechos.');

  const p = {
    engine: explore ? 'google_travel_explore' : 'google_flights',
    gl: 'br',
    // provider text (airport names, amenities, baggage, fare names) in the UI language
    hl: providerLang(b.lang),
    currency: validCurrency(b.currency) ? b.currency : 'BRL',
    ...paxParams({ adults, ages, infantSeat: b.infantSeat, cabin }),
    type: ({ one: 2, round: 1, multi: 3 })[type],
  };
  if (type === 'multi') {
    p.multi_city_json = JSON.stringify(slices.map(s => ({ departure_id: s.origin, arrival_id: s.destination, date: s.departure_date })));
  } else {
    p.departure_id = slices[0].origin;
    p.outbound_date = slices[0].departure_date;
    if (type === 'round') p.return_date = b.back;
    if (!explore) p.arrival_id = slices[0].destination;
  }
  if (explore) {
    p.travel_mode = 1;
    if (mode === 'br') p.arrival_area_id = '/m/015fr';
  } else p.sort_by = 2;
  if (b.departureToken && !explore && type === 'round' && typeof b.departureToken === 'string' && b.departureToken.length < 12000)
    p.departure_token = b.departureToken;
  // Booking options for one selected flight ("Onde comprar", 1 search). SerpApi
  // does not accept departure_token together with booking_token.
  if (hasBookingToken(b) && !explore) {
    p.booking_token = b.bookingToken;
    delete p.departure_token;
  }
  // EXTENSION POINT (search-extras agent): add optional SerpApi filters here
  // (stops, bags, include/exclude_airlines, max_price, outbound_times, ...).
  return p;
}
