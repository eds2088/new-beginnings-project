// share.js — shareable search links.
//  - After each search the address bar is updated (history.replaceState) with the
//    search encoded in the query string (lib/query-url.js: ?v=1&tipo=round&o=SAO&d=MIA...).
//  - Opening such a link prefills the form (it does NOT search automatically, to
//    save the free quota) and tells the user to click "Pesquisar preços".
//  - #share-bar (results panel): "Copiar link", WhatsApp and the native share sheet.
import { $, esc, money, today } from './util.js';
import { state, on } from './state.js';
import { t } from './i18n.js';
import { applyQuery } from './form.js';
import { setStatus } from './results.js';
import { decodeQuery, shareUrl, describeQuery } from './lib/query-url.js';
import { datesValid } from './lib/recent-core.js';

let bar;

function currentUrl() {
  return state.lastQuery ? shareUrl(state.lastQuery, location.href) : location.href;
}

function shareText() {
  const q = state.lastQuery;
  const prices = (state.initialOffers?.length ? state.initialOffers : state.offers).map(o => o.price).filter(n => typeof n === 'number');
  const cur = state.lastResponse?.currency || 'BRL';
  const from = prices.length ? ' — ' + t('share.from', 'a partir de {price}', { price: money(Math.min(...prices), cur) }) : '';
  return `Voa: ${describeQuery(q)}${from}`;
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0;left:0;top:0';
    document.body.append(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* ignore */ }
    ta.remove();
    return ok;
  }
}

function renderBar() {
  const url = currentUrl();
  const wa = 'https://wa.me/?text=' + encodeURIComponent(shareText() + '\n' + url);
  bar.innerHTML = `<span class="share-label">${esc(t('share.title', 'Compartilhar esta busca:'))}</span>
    <button type="button" class="secondary small" id="share-copy">${esc(t('share.copy', 'Copiar link'))}</button>
    <a class="btn-link small wa" id="share-wa" href="${esc(wa)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
    ${navigator.share ? `<button type="button" class="secondary small" id="share-native">${esc(t('share.more', 'Mais opções…'))}</button>` : ''}
    <span class="share-msg" role="status" aria-live="polite"></span>`;
  bar.hidden = false;
}

export function init() {
  const note = $('note');
  if (!note) return;
  bar = document.createElement('div');
  bar.id = 'share-bar';
  bar.className = 'share-bar';
  bar.hidden = true;
  note.after(bar);
  bar.addEventListener('click', async e => {
    const msg = bar.querySelector('.share-msg');
    if (e.target.closest('#share-copy')) {
      msg.textContent = (await copy(currentUrl())) ? t('share.copied', 'Link copiado!') : t('share.copyFail', 'Não foi possível copiar. Copie o endereço da barra do navegador.');
    } else if (e.target.closest('#share-native')) {
      try { await navigator.share({ title: 'Voa', text: shareText(), url: currentUrl() }); } catch { /* cancelled */ }
    }
  });
  on('search:done', ({ query, isReturn }) => {
    if (!isReturn && query) {
      try { history.replaceState(history.state, '', shareUrl(query, location.href)); } catch { /* sandboxed */ }
    }
    renderBar();
  });

  // Prefill from a shared link once every module (autocomplete, passengers...) is ready.
  const q = decodeQuery(location.search);
  if (q) {
    on('app:ready', () => {
      applyQuery(q);
      setStatus(datesValid(q, today)
        ? t('share.loaded', 'Busca carregada do link compartilhado. Confira e clique em Pesquisar preços (1 consulta).')
        : t('share.loadedOld', 'Busca carregada do link, mas as datas já passaram. Escolha novas datas e clique em Pesquisar preços.'));
    });
  }
}
