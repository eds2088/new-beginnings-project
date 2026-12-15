// Booking options for one selected flight (SerpApi google_flights + booking_token).
// One user click = one provider call (opt-in button "+1 consulta" in the UI).
// Each option: who sells it, price, fare title and how to open it on Google
// (booking_request is a POST to google.com/travel/clk; the UI renders a form).
import { num, text } from './validate.js';

const MAX_FIELDS = 12;

/** Only Google endpoints; post_data parsed into form fields. */
export function bookingRequest(r) {
  if (!r || typeof r.url !== 'string' || !/^https:\/\/www\.google\.com\//.test(r.url)) return null;
  const fields = [...new URLSearchParams(text(r.post_data))].slice(0, MAX_FIELDS);
  return { url: r.url, fields };
}

const strings = a => (Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 8) : []);

function one(o) {
  return {
    seller: text(o.book_with) || 'Vendedor não informado',
    price: num(o.price),
    title: text(o.option_title) || null,
    features: strings(o.extensions),
    baggage: strings(o.baggage_prices),
    // SerpApi `airline: true` = sold by the airline itself; null when the provider says nothing.
    airlineSeller: typeof o.airline === 'boolean' ? o.airline : null,
    request: bookingRequest(o.booking_request),
  };
}

/** Normalize booking_options[] (together, or separate departing + returning tickets). */
export function bookingOptions(j) {
  const out = [];
  for (const b of Array.isArray(j?.booking_options) ? j.booking_options : []) {
    if (b?.together) {
      const { request, ...o } = one(b.together);
      out.push({ ...o, separate: false, requests: request ? [{ ...request, label: o.seller }] : [] });
    } else if (b?.departing || b?.returning) {
      const d = b.departing ? one(b.departing) : null, r = b.returning ? one(b.returning) : null;
      const parts = [d, r].filter(Boolean);
      const price = parts.every(p => p.price !== null) ? parts.reduce((s, p) => s + p.price, 0) : null;
      out.push({
        seller: parts.map(p => p.seller).join(' + '),
        price,
        title: 'Bilhetes separados',
        features: parts.flatMap(p => p.features),
        baggage: parts.flatMap(p => p.baggage),
        airlineSeller: parts.every(p => p.airlineSeller === null) ? null : parts.every(p => p.airlineSeller === true),
        separate: true,
        requests: [[d, 'Ida'], [r, 'Volta']].filter(([p]) => p?.request).map(([p, l]) => ({ ...p.request, label: `${l}: ${p.seller}` })),
      });
    }
  }
  return out.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
}

/** Provider baggage notes (strings) for the selected flight, if any. */
export const bookingBaggage = j => strings(j?.baggage_prices?.together || j?.baggage_prices?.departing);
