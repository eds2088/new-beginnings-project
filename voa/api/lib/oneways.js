// Round trip vs two one-way tickets: 2 SerpApi searches (outbound one-way +
// inbound one-way) for the searched round trip. Opt-in: confirmCalls must be 2.
import { params } from './params.js';
import { normalize } from './normalize.js';
import { validCurrency } from './validate.js';
import { HttpError } from './errors.js';
import { cheapestOffer, confirmCost } from './flex.js';
import { serpSearch } from './providers/serpapi.js';
import { onewaysPlan } from '../../public/js/lib/price-plan.js';

const pick = (o, date) => (o ? { price: o.price, airline: o.airline || null, stops: o.stops, minutes: o.minutes, date, error: null } : { price: null, airline: null, stops: null, minutes: null, date, error: 'Sem resultados' });

export async function runOneWays(body, { env = process.env, search = serpSearch } = {}) {
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Requisição inválida.');
  const plan = onewaysPlan(body);
  if (plan.error) throw new HttpError(400, plan.error);
  try { params({ ...body, departureToken: undefined, bookingToken: undefined }); } catch (e) { throw new HttpError(400, e.message); }
  confirmCost(body, plan.calls);
  const s = body.slices[0];
  const common = { ...body, mode: 'single', type: 'one', back: undefined, departureToken: undefined, bookingToken: undefined };
  const legs = [
    { ...common, slices: [{ origin: s.origin, destination: s.destination, departure_date: s.departure_date }] },
    { ...common, slices: [{ origin: s.destination, destination: s.origin, departure_date: body.back }] },
  ];
  const [outbound, inbound] = await Promise.all(legs.map(async b => {
    try {
      return pick(cheapestOffer(normalize(await search(params(b), env), b)), b.slices[0].departure_date);
    } catch (e) {
      return { ...pick(null, b.slices[0].departure_date), error: e.name === 'TimeoutError' ? 'Tempo limite' : 'Indisponível' };
    }
  }));
  if (outbound.error === 'Indisponível' && inbound.error === 'Indisponível') throw new HttpError(502, 'Consulta indisponível no provedor. Verifique a chave e a franquia.');
  return {
    calls: plan.calls,
    currency: validCurrency(body.currency) ? body.currency : 'BRL',
    outbound,
    inbound,
    total: outbound.price !== null && inbound.price !== null ? outbound.price + inbound.price : null,
    note: 'Menor preço de cada trecho só ida no Google Flights, para o mesmo grupo. Bilhetes separados: se um voo atrasar, a outra companhia não tem obrigação de remarcar.',
  };
}
