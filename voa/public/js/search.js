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
import { toast } from './toast.js';
import { render, setStatus, setNote, getNote, setReturnActions } from './results.js';
import { t } from './i18n.js';

// Backend notes (api/search.js noteFor) by their stable noteKey, so they can be translated.
const NOTES = {
  explore: () => t('note.explore', 'Preços indicados pelo Explore para as datas selecionadas; confirme o valor para o grupo ao pesquisar um destino.'),
  one: () => t('note.one', 'Preços do provedor para a pesquisa; confirme na compra.'),
  multi: () => t('note.multi', 'Preço indicado pelo provedor; detalhes apenas do trecho apresentado. Confira o roteiro completo no Google Flights.'),
  round: () => t('note.round', 'Preço indicado para a viagem; detalhes de ida inicialmente. Consulte a volta para confirmar a combinação.'),
  cache: () => t('note.cache', 'Referências por passageiro, não cotação do grupo. Cache de até 48h. Brasil/exterior no cache usa catálogo limitado.'),
};
const noteText = j => (NOTES[j.noteKey] ? NOTES[j.noteKey]() : j.note || '');

export async function run(q, ret = false) {
  if (state.busy) return;
  const old = state.offers;
  state.busy = true;
  $('search').disabled = true;
  setStatus(t('search.running', 'Consultando…'));
  $('search').setAttribute('aria-busy', 'true');
  $('search').dataset.label ??= $('search').querySelector('span')?.textContent || '';
  { const sp = $('search').querySelector('span'); if (sp) sp.textContent = t('search.searching', 'Buscando voos…'); }
  // Bring the results area into view so the user sees progress (it is below the fold on phones).
  if (!ret) requestAnimationFrame(() => $('status').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  emit('search:start', { query: q, isReturn: ret });
  try {
    const j = await api('search', q);
    state.lastQuery = q;
    state.lastResponse = j;
    state.offers = j.offers || [];
    if (!ret) { state.selectedOutbound = null; state.initialOffers = []; }
    const sel = state.selectedOutbound;
    setNote((ret ? t('search.chosen', 'Ida escolhida: {dest} · {price} (referência inicial).', { dest: sel.destination, price: money(sel.price, sel.currency || 'BRL') }) + ' ' : '') +
      noteText(j) + (!state.offers.length ? ' ' + t('search.none', 'Não há resultados retornados para estes critérios; isso não significa que não existam voos.') : ''));
    setReturnActions(ret);
    render();
    emit('search:done', { query: q, isReturn: ret, response: j, offers: state.offers });
  } catch (e) {
    state.offers = old;
    if (ret) state.selectedOutbound = null;
    setStatus(e.message + ' ' + t('search.kept', 'Resultados anteriores, se houver, não foram atualizados.'));
    toast(e.message, 'error', 6000);
    emit('search:error', { query: q, isReturn: ret, error: e });
  } finally {
    state.busy = false;
    $('search').disabled = false;
    $('search').removeAttribute('aria-busy');
    { const sp = $('search').querySelector('span'); if (sp && $('search').dataset.label) sp.textContent = $('search').dataset.label; }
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
