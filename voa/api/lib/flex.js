// Flexible dates (±1..3 days): runs a CAPPED number of Google Flights searches
// (one per date / date pair) and returns the cheapest price of each.
// QUOTA: this spends `calls` SerpApi searches. The browser shows "+N consultas"
// and must send confirmCalls === N; the server recomputes the plan and refuses
// any mismatch or anything above VOA_FLEX_MAX_CALLS (hard max 9).
import { params } from './params.js';
import { normalize } from './normalize.js';
import { validCurrency } from './validate.js';
import { HttpError, pool } from './errors.js';
import { serpSearch } from './providers/serpapi.js';
import { flexPlan, FLEX_HARD_MAX } from '../../public/js/lib/flex-plan.js';

export function flexMax(env = process.env) {
  const n = parseInt(env.VOA_FLEX_MAX_CALLS, 10);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, FLEX_HARD_MAX) : FLEX_HARD_MAX;
}

/** Cheapest offer of a list (or null). */
export const cheapestOffer = offers => offers.reduce((m, o) => (typeof o.price === 'number' && (!m || o.price < m.price) ? o : m), null);

/** Validate cost confirmation: the user must have seen and accepted exactly `calls`. */
export function confirmCost(body, calls) {
  if (body.confirmCalls !== calls) {
    throw new HttpError(409, `Esta ação usa ${calls} ${calls === 1 ? 'consulta' : 'consultas'} da franquia. Confirme o custo para continuar.`, { calls });
  }
}

export async function runFlex(body, { env = process.env, search = serpSearch, today } = {}) {
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Requisição inválida.');
  const plan = flexPlan(body, body.flex || {}, today, flexMax(env));
  if (plan.error) throw new HttpError(400, plan.error);
  confirmCost(body, plan.calls);
  // Validate the base query once (passengers, airports) before spending anything.
  try { params({ ...body, departureToken: undefined }); } catch (e) { throw new HttpError(400, e.message); }
  const cells = await pool(plan.pairs, 3, async pair => {
    const b = { ...body, departureToken: undefined, slices: [{ ...body.slices[0], departure_date: pair.depart }], back: pair.back || undefined };
    const cell = { depart: pair.depart, back: pair.back, offset: pair.offset, price: null, airline: null, stops: null, minutes: null, lowest: null, error: null };
    try {
      const j = await search(params(b), env);
      const best = cheapestOffer(normalize(j, b));
      if (best) Object.assign(cell, { price: best.price, airline: best.airline || null, stops: best.stops, minutes: best.minutes });
      if (typeof j.price_insights?.lowest_price === 'number') cell.lowest = j.price_insights.lowest_price;
    } catch (e) {
      cell.error = e.name === 'TimeoutError' ? 'Tempo limite' : 'Indisponível';
    }
    return cell;
  });
  if (cells.every(c => c.error)) throw new HttpError(502, 'Consulta indisponível no provedor. Verifique a chave e a franquia.');
  return {
    shape: body.flex.shape || (body.type === 'round' ? 'diagonal' : 'row'),
    days: body.flex.days,
    calls: plan.calls,
    currency: validCurrency(body.currency) ? body.currency : 'BRL',
    base: { depart: body.slices[0].departure_date, back: body.type === 'round' ? body.back : null },
    cells,
  };
}
