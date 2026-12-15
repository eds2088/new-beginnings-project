// Month price calendar: a CAPPED sample of departure dates in one month
// (one Google Flights search each; round trips keep the searched trip length).
// QUOTA: opt-in; confirmCalls must equal the plan; max 8 (VOA_CALENDAR_MAX_CALLS lowers it).
import { params } from './params.js';
import { normalize } from './normalize.js';
import { validCurrency } from './validate.js';
import { HttpError, pool } from './errors.js';
import { cheapestOffer, confirmCost } from './flex.js';
import { serpSearch } from './providers/serpapi.js';
import { calendarPlan, CALENDAR_HARD_MAX } from '../../public/js/lib/price-plan.js';

export function calendarMax(env = process.env) {
  const n = parseInt(env.VOA_CALENDAR_MAX_CALLS, 10);
  return Number.isInteger(n) && n >= 2 ? Math.min(n, CALENDAR_HARD_MAX) : CALENDAR_HARD_MAX;
}

export async function runPriceCalendar(body, { env = process.env, search = serpSearch, today } = {}) {
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Requisição inválida.');
  const opts = body.calendar || {};
  const plan = calendarPlan(body, opts, today, calendarMax(env));
  if (plan.error) throw new HttpError(400, plan.error);
  try { params({ ...body, departureToken: undefined, bookingToken: undefined }); } catch (e) { throw new HttpError(400, e.message); }
  confirmCost(body, plan.calls);
  const days = await pool(plan.items, 3, async item => {
    const b = { ...body, departureToken: undefined, bookingToken: undefined, slices: [{ ...body.slices[0], departure_date: item.depart }], back: item.back || undefined };
    const cell = { depart: item.depart, back: item.back, price: null, airline: null, stops: null, minutes: null, level: null, error: null };
    try {
      const j = await search(params(b), env);
      const best = cheapestOffer(normalize(j, b));
      if (best) Object.assign(cell, { price: best.price, airline: best.airline || null, stops: best.stops, minutes: best.minutes });
      if (['low', 'typical', 'high'].includes(j.price_insights?.price_level)) cell.level = j.price_insights.price_level;
    } catch (e) {
      cell.error = e.name === 'TimeoutError' ? 'Tempo limite' : 'Indisponível';
    }
    return cell;
  });
  if (days.every(c => c.error)) throw new HttpError(502, 'Consulta indisponível no provedor. Verifique a chave e a franquia.');
  return {
    month: opts.month,
    samples: plan.calls,
    calls: plan.calls,
    tripDays: plan.tripDays,
    currency: validCurrency(body.currency) ? body.currency : 'BRL',
    days,
    note: `Amostra de ${plan.calls} datas do mês (cotações reais do Google Flights). Dias sem cor não foram consultados.`,
  };
}
