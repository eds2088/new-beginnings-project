// Search orchestration: runs /api/search, manages the outbound -> return flow
// and the "explore -> search this destination" flow.
//
// Trigger a search from any module with: emit('search:request', {query})
// Listen to search:start / search:done / search:error for side effects.
// IMPORTANT (free SerpApi quota): one search:request = one provider call.
// Features needing several calls must ask the user first ("+N consultas").
import { $, money } from './util.js';
import { state, on, emit } from './state.js';
import { api } from './api.js';
import { render, setStatus, setNote, getNote, setReturnActions } from './results.js';

export async function run(q, ret = false) {
  if (state.busy) return;
  const old = state.offers;
  state.busy = true;
  $('search').disabled = true;
  setStatus('Consultando…');
  emit('search:start', { query: q, isReturn: ret });
  try {
    const j = await api('search', q);
    state.lastQuery = q;
    state.lastResponse = j;
    state.offers = j.offers || [];
    if (!ret) { state.selectedOutbound = null; state.initialOffers = []; }
    const sel = state.selectedOutbound;
    setNote((ret ? 'Ida escolhida: ' + sel.destination + ' · ' + money(sel.price, sel.currency || 'BRL') + ' (referência inicial). ' : '') +
      j.note + (!state.offers.length ? ' Não há resultados retornados para estes critérios; isso não significa que não existam voos.' : ''));
    setReturnActions(ret);
    render();
    emit('search:done', { query: q, isReturn: ret, response: j, offers: state.offers });
  } catch (e) {
    state.offers = old;
    if (ret) state.selectedOutbound = null;
    setStatus(e.message + ' Resultados anteriores, se houver, não foram atualizados.');
    emit('search:error', { query: q, isReturn: ret, error: e });
  } finally {
    state.busy = false;
    $('search').disabled = false;
  }
}

export function init() {
  on('search:request', ({ query, isReturn }) => run(query, !!isReturn));
  on('offer:return', ({ offer }) => {
    state.selectedOutbound = offer;
    state.initialOffers = state.offers;
    state.initialNote = getNote();
    run({ ...state.lastQuery, departureToken: offer.departureToken }, true);
  });
  on('offer:detail', ({ offer }) => {
    const q = state.lastQuery;
    run({ ...q, mode: 'single', slices: [{ ...q.slices[0], destination: offer.destination }] });
  });
  on('return:restore', () => {
    state.offers = state.initialOffers;
    state.selectedOutbound = null;
    delete state.lastQuery.departureToken;
    setNote(state.initialNote);
    setReturnActions(false);
    render();
  });
}
