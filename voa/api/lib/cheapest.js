// "Fim de semana mais barato" / "Mês mais barato" for one destination.
//   weekend         1 Google Travel Explore search (month + travel_duration=1)   -> estimate
//   months          2..4 Explore searches (one per month, travel_duration=2)      -> estimate
//   weekend-sample  up to 4 Google Flights searches, Fri->Sun of the month        -> real quotes (sample)
// QUOTA: opt-in only; confirmCalls must equal the plan (max 4, VOA_CHEAPEST_MAX_CALLS lowers it).
import { params, paxParams, checkPax, expandCodes } from './params.js';
import { normalize } from './normalize.js';
import { validCode, validCurrency, num, safeGoogle, providerLang } from './validate.js';
import { HttpError, pool } from './errors.js';
import { cheapestOffer, confirmCost } from './flex.js';
import { serpSearch } from './providers/serpapi.js';
import { cheapestPlan, CHEAPEST_HARD_MAX } from '../../public/js/lib/flex-plan.js';

export function cheapestMax(env = process.env) {
  const n = parseInt(env.VOA_CHEAPEST_MAX_CALLS, 10);
  return Number.isInteger(n) && n >= 1 ? Math.min(n, CHEAPEST_HARD_MAX) : CHEAPEST_HARD_MAX;
}

/** SerpApi params for an Explore query restricted to one destination and month. */
export function exploreMonthParams(body, month, duration) {
  const origin = expandCodes(body.slices[0].origin);
  const dest = expandCodes(body.slices[0].destination).split(',')[0];
  return {
    engine: 'google_travel_explore',
    gl: 'br',
    hl: providerLang(body.lang),
    currency: validCurrency(body.currency) ? body.currency : 'BRL',
    departure_id: origin,
    arrival_id: dest,
    month: Number(month.slice(5, 7)),
    travel_duration: duration,
    travel_mode: 1,
    type: 1,
    ...paxParams(body),
  };
}

/** Pick the cheapest Explore row for the wanted airports within `month` (YYYY-MM). */
export function exploreBest(j, codes, month) {
  const rows = (j?.destinations || []).filter(d =>
    codes.includes(d.destination_airport?.code) && num(d.flight_price) !== null &&
    typeof d.start_date === 'string' && d.start_date.startsWith(month));
  rows.sort((a, b) => a.flight_price - b.flight_price);
  const d = rows[0];
  if (!d) return null;
  return {
    depart: d.start_date,
    back: d.end_date || null,
    price: d.flight_price,
    airline: d.airline || null,
    stops: num(d.number_of_stops),
    minutes: num(d.flight_duration),
    link: safeGoogle(d.link),
  };
}

export async function runCheapest(body, { env = process.env, search = serpSearch, today } = {}) {
  if (!body || typeof body !== 'object' || !Array.isArray(body.slices) || !body.slices[0]) throw new HttpError(400, 'Requisição inválida.');
  const opts = body.cheapest || {};
  const plan = cheapestPlan(body, opts, today, cheapestMax(env));
  if (plan.error) throw new HttpError(400, plan.error);
  try { checkPax(body); } catch (e) { throw new HttpError(400, e.message); }
  const origin = expandCodes(body.slices[0].origin), dest = expandCodes(body.slices[0].destination);
  if (!validCode(origin) || !validCode(dest)) throw new HttpError(400, 'Confira aeroportos e datas.');
  confirmCost(body, plan.calls);
  const codes = dest.split(',');
  const currency = validCurrency(body.currency) ? body.currency : 'BRL';
  const sample = opts.kind === 'weekend-sample';

  const results = await pool(plan.items, 3, async item => {
    const row = { month: item.month || item.depart.slice(0, 7), depart: item.depart || null, back: item.back || null, price: null, airline: null, stops: null, minutes: null, link: null, error: null };
    try {
      if (sample) {
        const b = { ...body, mode: body.mode === 'alternatives' ? 'alternatives' : 'single', type: 'round', departureToken: undefined, slices: [{ ...body.slices[0], departure_date: item.depart }], back: item.back };
        const best = cheapestOffer(normalize(await search(params(b), env), b));
        if (best) Object.assign(row, { price: best.price, airline: best.airline || null, stops: best.stops, minutes: best.minutes });
      } else {
        const best = exploreBest(await search(exploreMonthParams(body, item.month, opts.kind === 'weekend' ? 1 : 2), env), codes, item.month);
        if (best) Object.assign(row, best);
      }
    } catch (e) {
      row.error = e.name === 'TimeoutError' ? 'Tempo limite' : 'Indisponível';
    }
    return row;
  });
  if (results.every(r => r.error)) throw new HttpError(502, 'Consulta indisponível no provedor. Verifique a chave e a franquia.');
  return {
    kind: opts.kind,
    calls: plan.calls,
    currency,
    estimate: !sample,
    destination: codes[0],
    results,
    note: sample
      ? 'Cotações reais do Google Flights para uma amostra de fins de semana (sexta a domingo). Outros fins de semana não foram consultados.'
      : `Estimativa do Google Travel Explore para ${codes[0]} (menor preço indicado no período); confirme pesquisando as datas.`,
  };
}
