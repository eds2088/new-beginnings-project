// POST /api/search — flight search (Google Flights / Explore via SerpApi,
// or Travelpayouts cache). Shape: handler(req, res) with res.status().json().
// Netlify wrapper: netlify/functions/search.mjs. Core logic lives in api/lib/.
import { params } from './lib/params.js';
import { bookingOptions, bookingBaggage } from './lib/booking.js';
import { normalize, insights } from './lib/normalize.js';
import { checkAccess, clientIp } from './lib/access.js';
import { isExplore } from './lib/validate.js';
import { serpSearch, serpAvailable } from './lib/providers/serpapi.js';
import { travelpayoutsOffers, tpAvailable, cacheUnsupported, NOTE as TP_NOTE } from './lib/providers/travelpayouts.js';
import { mockEnabled } from './lib/providers/mock.js';

export { params, normalize, insights, bookingOptions };

/** Stable id of noteFor(b) so the UI can translate it (i18n key note.<id>). */
export function noteKey(b) {
  return isExplore(b.mode) ? 'explore' : b.type === 'one' ? 'one' : b.type === 'multi' ? 'multi' : 'round';
}

export function noteFor(b) {
  if (isExplore(b.mode)) return 'Preços indicados pelo Explore para as datas selecionadas; confirme o valor para o grupo ao pesquisar um destino.';
  if (b.type === 'one') return 'Preços do provedor para a pesquisa; confirme na compra.';
  if (b.type === 'multi') return 'Preço indicado pelo provedor; detalhes apenas do trecho apresentado. Confira o roteiro completo no Google Flights.';
  return 'Preço indicado para a viagem; detalhes de ida inicialmente. Consulte a volta para confirmar a combinação.';
}

export function providerErrorMessage(e) {
  return e.name === 'TimeoutError'
    ? 'Tempo limite do provedor. Tente novamente mais tarde.'
    : 'Consulta indisponível' + (e.provider ? ' (provedor: ' + e.provider + ')' : '') + '. Verifique a chave, a franquia e a disponibilidade do provedor.';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const denied = await checkAccess(req.headers['x-voa-code'], { ip: clientIp(k => req.headers[k]) });
  if (denied) return res.status(denied.status).json({ error: denied.error });
  let b, p;
  try {
    b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    p = params(b);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
  const mock = mockEnabled();
  try {
    if (b.provider === 'cache') {
      if (!tpAvailable()) return res.status(503).json({ error: 'Configure TRAVELPAYOUTS_TOKEN para consultar referências.' });
      const unsupported = cacheUnsupported(b);
      if (unsupported) return res.status(400).json({ error: unsupported });
      const offers = await travelpayoutsOffers(b);
      return res.status(200).json({ offers, note: TP_NOTE, noteKey: 'cache', ...(mock && { mock: true }) });
    }
    if (!serpAvailable()) return res.status(503).json({ error: 'Configure SERPAPI_KEY (plano Free) para consultar Google Flights e Explore.' });
    if (p.booking_token) {
      // "Onde comprar": sellers for one selected flight (1 search, opt-in in the UI).
      const j = await serpSearch(p);
      return res.status(200).json({
        offers: [],
        bookingOptions: bookingOptions(j),
        baggage: bookingBaggage(j),
        note: 'Opções de compra informadas pelo Google Flights; preço e regras finais no site do vendedor.',
        currency: p.currency,
        ...(mock && { mock: true }),
      });
    }
    const j = await serpSearch(p);
    return res.status(200).json({
      offers: normalize(j, b),
      note: noteFor(b),
      noteKey: noteKey(b),
      currency: p.currency,
      insights: insights(j),
      // Raw SerpApi price_insights passthrough (null when absent); `insights` is the normalized form.
      price_insights: j?.price_insights && typeof j.price_insights === 'object' ? j.price_insights : null,
      ...(mock && { mock: true }),
    });
  } catch (e) {
    return res.status(502).json({ error: providerErrorMessage(e) });
  }
}
