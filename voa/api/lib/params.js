// Translate the Voa search body into SerpApi query parameters.
// Throws Error(message in pt-BR) on invalid input; the handler maps it to 400.
import { validCode, validDate, validCurrency, isExplore } from './validate.js';

export function params(b) {
  const { slices, adults, ages, mode, type, cabin } = b;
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
    hl: 'pt-br',
    currency: validCurrency(b.currency) ? b.currency : 'BRL',
    adults: adults + ages.filter(a => a >= 12).length,
    children: ages.filter(a => a >= 2 && a < 12).length,
    infants_on_lap: b.infantSeat ? 0 : ages.filter(a => a < 2).length,
    infants_in_seat: b.infantSeat ? ages.filter(a => a < 2).length : 0,
    travel_class: ({ economy: 1, premium_economy: 2, business: 3, first: 4 })[cabin] || 1,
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
  // EXTENSION POINT (search-extras agent): add optional SerpApi filters here
  // (stops, bags, include/exclude_airlines, max_price, outbound_times, ...).
  return p;
}
