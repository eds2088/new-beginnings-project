// export.js — feature 44: export the results on screen.
//  - "⬇ CSV": the visible list (after filters + sort) as CSV with BOM, ";" and
//    decimal comma (opens right in Excel / Google Sheets pt-BR). lib/offers-core.js toCsv().
//  - "🖨 PDF": window.print() with a print stylesheet (css/results-info.css @media print):
//    only the summary + flight cards, no form / filters / buttons; the browser's
//    "Salvar como PDF" produces the file. A print header (#print-head) shows the
//    search, the date and the provider disclaimer.
// Buttons live in #results-actions (inside the results toolbar). No provider calls.
import { $, esc } from './util.js';
import { state, on } from './state.js';
import { t, pl, intlLocale } from './i18n.js';
import { toCsv, csvName, CSV_COLUMNS, CSV_COLUMN_IDS } from './lib/offers-core.js';
import { providerUrl } from './results.js';
import { toast } from './toast.js';

/** Shared container for result-level actions (export, alerts). */
export function resultsActions() {
  let box = $('results-actions');
  if (box) return box;
  box = document.createElement('div');
  box.id = 'results-actions';
  box.className = 'results-actions';
  const bar = $('results-toolbar');
  if (bar) bar.append(box);
  else $('results-panel')?.insertBefore(box, $('results'));
  return box;
}

function download(text, name) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function exportCsv() {
  const list = state.visible || [];
  if (!list.length) { toast(t('exp.empty', 'Nada para exportar: nenhum resultado visível.'), 'warn'); return; }
  const columns = CSV_COLUMN_IDS.map((id, i) => t('exp.col.' + id, CSV_COLUMNS[i]));
  download(toCsv(list, { columns, linkFor: () => providerUrl() }), csvName(state.lastQuery));
  toast(t('exp.done', 'Planilha baixada ({n} resultados).', { n: list.length }), 'ok');
}

function summary() {
  const q = state.lastQuery;
  if (!q) return '';
  const s = q.slices?.[0] || {};
  const route = `${s.origin || ''} → ${s.destination || t('exp.anywhere', 'vários destinos')}`;
  const dates = s.departure_date + (q.type === 'round' && q.back ? ' a ' + q.back : '');
  const pax = q.adults + (q.ages?.length || 0);
  return `${route} · ${dates} · ${pl(pax, t('exp.pax.one', '{n} passageiro', { n: pax }), t('exp.pax', '{n} passageiros', { n: pax }))}${state.selectedOutbound ? ' · ' + t('exp.return', 'opções de volta') : ''}`;
}

function fillPrintHead() {
  let h = $('print-head');
  if (!h) {
    h = document.createElement('div');
    h.id = 'print-head';
    h.className = 'print-only';
    $('results-panel')?.prepend(h);
  }
  const n = (state.visible || []).length;
  h.innerHTML = `<p class="ph-brand">voa.</p><h2>${esc(summary() || t('exp.results', 'Resultados'))}</h2>
    <p>${esc(pl(n, t('exp.generated.one', 'Gerado em {d} · {n} resultado · preços informados pelo provedor no momento da busca; confirme na compra.', { d: new Date().toLocaleString(intlLocale()), n }), t('exp.generated', 'Gerado em {d} · {n} resultados · preços informados pelo provedor no momento da busca; confirme na compra.', { d: new Date().toLocaleString(intlLocale()), n })))}</p>`;
}

export function printResults() {
  if (!(state.visible || []).length) { toast(t('exp.empty', 'Nada para exportar: nenhum resultado visível.'), 'warn'); return; }
  fillPrintHead();
  window.print();
}

function sync() {
  const has = (state.visible || []).length > 0;
  for (const id of ['exp-csv', 'exp-pdf']) { const b = $(id); if (b) b.disabled = !has; }
}

export function init() {
  if (!$('results-panel')) return;
  const box = resultsActions();
  box.insertAdjacentHTML('beforeend', `<button type="button" class="secondary ri-mini" id="exp-csv" disabled title="${esc(t('exp.csvTitle', 'Baixar a lista visível como planilha (CSV)'))}"><span aria-hidden="true">⬇</span> CSV</button>
    <button type="button" class="secondary ri-mini" id="exp-pdf" disabled title="${esc(t('exp.pdfTitle', 'Imprimir ou salvar como PDF'))}"><span aria-hidden="true">🖨</span> ${esc(t('exp.pdf', 'PDF / imprimir'))}</button>`);
  $('exp-csv').addEventListener('click', exportCsv);
  $('exp-pdf').addEventListener('click', printResults);
  window.addEventListener('beforeprint', fillPrintHead);
  on('results:rendered', sync);
}
