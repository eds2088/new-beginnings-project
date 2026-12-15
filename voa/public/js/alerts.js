// alerts.js — feature 47: price alerts.
//  - "🔔 Criar alerta" in the results toolbar (#results-actions) for
//    single-destination Google searches (só ida / ida e volta): target price,
//    contact (Telegram chat id, e-mail, or only on the site). Creating is free.
//  - #alerts panel (top of the page): my alerts with status (ativo / atingido /
//    expirado), target, last and lowest price, last check, "Verificar agora
//    (+1 consulta, confirmação)" and "Apagar".
//  - Owner = random token kept in this browser (localStorage 'voa:alerts-owner');
//    the server stores only its hash. Lose the browser data = lose access.
// Backend: /api/alerts (netlify/functions/alerts.mjs) + daily check-alerts.mjs,
// capped by ALERT_MAX_DAILY searches per day for the whole site.
import { $, esc, money, store } from './util.js';
import { state, on } from './state.js';
import { t, pl, intlLocale } from './i18n.js';
import { api, serverText } from './api.js';
import { resultsActions } from './export.js';
import { toast } from './toast.js';

const OWNER_KEY = 'voa:alerts-owner';
let config = null, alerts = [], budget = null;
const armed = new Set();

function owner(create = false) {
  let o = store.get(OWNER_KEY, null);
  if (!o && create) {
    const rnd = crypto.getRandomValues(new Uint8Array(24));
    o = 'o' + [...rnd].map(b => b.toString(16).padStart(2, '0')).join('');
    store.set(OWNER_KEY, o);
  }
  return o;
}

const eligible = q => q && q.mode === 'single' && ['one', 'round'].includes(q.type) && (q.provider || 'google') === 'google' && !state.selectedOutbound;

const fmtDay = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString(intlLocale(), { day: '2-digit', month: 'short', timeZone: 'UTC' }).replace('.', '');
const when = s => (s ? new Date(s).toLocaleString(intlLocale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

const STATUS = {
  active: () => ({ cls: 'st-active', txt: t('al.active', 'Ativo') }),
  triggered: () => ({ cls: 'st-hit', txt: t('al.triggered', '🎉 Meta atingida') }),
  expired: () => ({ cls: 'st-off', txt: t('al.expired', 'Expirado') }),
};

function routeTxt(a) {
  const s = a.query.slices[0];
  return `${s.origin.split(',')[0]} → ${s.destination.split(',')[0]}`;
}
function datesTxt(a) {
  const s = a.query.slices[0];
  return fmtDay(s.departure_date) + (a.query.type === 'round' ? ' – ' + fmtDay(a.query.back) : ` · ${t('al.oneway', 'só ida')}`);
}

function itemHtml(a) {
  const st = (STATUS[a.status] || STATUS.active)();
  const cur = a.currency || 'BRL';
  const contact = a.contact.type === 'none' ? t('al.siteOnly', 'aviso só no site')
    : a.contact.type === 'telegram' ? t('al.tg', 'Telegram {m}', { m: a.contact.masked }) : t('al.mail', 'e-mail {m}', { m: a.contact.masked });
  const notReady = a.contact.type !== 'none' && config && !config.channels?.[a.contact.type];
  const hist = (a.history || []).map(h => h[1]).filter(Number.isFinite);
  return `<li class="al-item ${st.cls}" data-alert="${esc(a.id)}">
    <div class="al-main">
      <div><b>${esc(routeTxt(a))}</b> <span class="al-st ${st.cls}">${esc(st.txt)}</span><br>
        <small>${esc(datesTxt(a))} · ${esc(pl(a.pax, t('al.pax.one', '{n} pessoa', { n: a.pax }), t('al.pax', '{n} pessoas', { n: a.pax })))} · ${esc(contact)}${notReady ? ' ' + esc(t('al.notReady', '(canal não configurado no site: aviso só aqui)')) : ''}</small></div>
      <div class="al-prices">
        <span><small>${esc(t('al.target', 'meta'))}</small><b>${esc(money(a.target, cur))}</b></span>
        <span><small>${esc(a.lastCheckedAt ? t('al.last', 'último') : t('al.atCreate', 'ao criar'))}</small><b class="${Number.isFinite(a.lastPrice) && a.lastPrice <= a.target ? 'al-good' : ''}">${Number.isFinite(a.lastPrice) ? esc(money(a.lastPrice, cur)) : '—'}</b></span>
        ${hist.length > 1 ? `<span><small>${esc(t('al.lowest', 'menor'))}</small><b>${esc(money(a.lowestPrice, cur))}</b></span>` : ''}
      </div>
    </div>
    <p class="tiny muted">${a.lastCheckedAt ? esc(t('al.checked', 'Verificado em {d}', { d: when(a.lastCheckedAt) })) : esc(t('al.notYet', 'Ainda não verificado — a verificação automática é diária.'))}${a.lastError ? ' · ' + esc(a.lastErrorCode ? serverText(a.lastErrorCode, a.lastError) : a.lastError) : ''}${a.notifiedVia ? ' · ' + esc(t('al.notified', 'aviso enviado por {v}', { v: a.notifiedVia === 'email' ? 'e-mail' : 'Telegram' })) : ''}</p>
    ${a.contact.type !== 'none' && !notReady && a.contactVerified === false ? `<form class="al-verify" data-al-verify>
      <label>${esc(t('al.codeLbl', 'Confirme o contato: digite o código de 6 dígitos que enviamos'))}
        <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required placeholder="000000"></label>
      <button type="submit" class="ri-mini">${esc(t('al.codeOk', 'Confirmar'))}</button>
      <button type="button" class="link-btn" data-al="resend">${esc(t('al.codeResend', 'Reenviar código'))}</button>
      <small class="muted">${esc(t('al.codeWhy', 'Sem a confirmação, o aviso aparece só aqui no site.'))}</small>
    </form>` : ''}
    <div class="al-actions">
      ${a.status !== 'expired' ? `<button type="button" class="secondary ri-mini" data-al="check">${esc(armed.has(a.id) ? t('al.confirm', 'Confirmar: usar 1 consulta') : t('al.checkNow', 'Verificar agora'))} <span class="cost">${esc(t('al.cost', '+1 consulta'))}</span></button>` : ''}
      <button type="button" class="link-btn" data-al="delete">${esc(t('al.delete', 'Apagar'))}</button>
    </div>
  </li>`;
}

function renderPanel() {
  const box = $('alerts');
  if (!box) return;
  box.hidden = alerts.length === 0;
  if (!alerts.length) { box.innerHTML = ''; return; }
  const hits = alerts.filter(a => a.status === 'triggered');
  box.innerHTML = `<div class="ri-head"><h2><span aria-hidden="true">🔔</span> ${esc(t('al.title', 'Alertas de preço'))} <span class="ri-count">${alerts.length}</span></h2>
    ${budget ? `<span class="tiny muted">${esc(t('al.budget', 'Verificações hoje: {u}/{m} (site todo)', { u: budget.used, m: budget.max }))}</span>` : ''}</div>
    ${hits.length ? `<p class="al-banner" role="status">🎉 ${esc(hits.length === 1 ? t('al.hit1', '{r} chegou a {p}!', { r: routeTxt(hits[0]), p: money(hits[0].lastPrice, hits[0].currency) }) : t('al.hitN', '{n} alertas atingiram a meta!', { n: hits.length }))}</p>` : ''}
    <ul class="al-list">${alerts.map(itemHtml).join('')}</ul>
    <p class="tiny muted">${esc(t('al.foot', 'Os alertas ficam ligados a este navegador. Verificação automática 1x por dia; cada verificação usa 1 consulta da franquia gratuita.'))}</p>`;
}

async function load() {
  const o = owner();
  if (!o) return;
  try {
    const r = await api('alerts', undefined, { query: { owner: o }, timeout: 15000 });
    config = r.config || config;
    alerts = r.alerts || [];
    budget = r.budget || null;
    renderPanel();
  } catch (e) {
    if (e.status !== 401) console.warn('[voa] alerts unavailable', e.message);
  }
}

async function onVerify(e) {
  const form = e.target.closest('[data-al-verify]');
  const li = form?.closest('[data-alert]');
  if (!form || !li) return;
  e.preventDefault();
  const btn = form.querySelector('[type="submit"]');
  btn.disabled = true;
  try {
    const r = await api('alerts', { owner: owner(), action: 'verify', id: li.dataset.alert, code: form.elements.code.value.trim() });
    alerts = alerts.map(a => (a.id === r.alert.id ? r.alert : a));
    renderPanel();
    toast(t('al.codeDone', 'Contato confirmado: você receberá o aviso.'), 'ok');
  } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
}

async function onPanelClick(e) {
  const btn = e.target.closest('[data-al]');
  const li = btn?.closest('[data-alert]');
  if (!btn || !li) return;
  const id = li.dataset.alert;
  if (btn.dataset.al === 'delete') {
    btn.disabled = true;
    try {
      await api('alerts', { owner: owner(), id }, { method: 'DELETE' });
      alerts = alerts.filter(a => a.id !== id);
      renderPanel();
      toast(t('al.deleted', 'Alerta apagado.'));
    } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
    return;
  }
  if (btn.dataset.al === 'resend') {
    btn.disabled = true;
    try {
      const r = await api('alerts', { owner: owner(), action: 'resend', id });
      alerts = alerts.map(a => (a.id === id ? r.alert : a));
      renderPanel();
      toast(r.alert.lastError ? (r.alert.lastErrorCode ? serverText(r.alert.lastErrorCode, r.alert.lastError) : r.alert.lastError) : t('al.codeSent', 'Código reenviado.'), r.alert.lastError ? 'warn' : 'ok');
    } catch (err) { toast(err.message, 'error'); btn.disabled = false; }
    return;
  }
  if (btn.dataset.al === 'check') {
    if (!armed.has(id)) { armed.add(id); renderPanel(); setTimeout(() => { if (armed.delete(id)) renderPanel(); }, 6000); return; }
    armed.delete(id);
    btn.disabled = true;
    btn.textContent = t('al.checking', 'Verificando…');
    try {
      const r = await api('alerts', { owner: owner(), action: 'check', id }, { timeout: 90000 });
      alerts = alerts.map(a => (a.id === id ? r.alert : a));
      budget = r.budget || budget;
      renderPanel();
      toast(r.price == null ? t('al.noPrice', 'Sem preço nesta verificação.') : r.triggered ? t('al.hitNow', '🎉 Meta atingida: {p}', { p: money(r.price, r.alert.currency) }) : t('al.now', 'Menor preço agora: {p}', { p: money(r.price, r.alert.currency) }), r.triggered ? 'ok' : 'info');
    } catch (err) { toast(err.message, 'error'); renderPanel(); }
  }
}

/* ---------------- create dialog ---------------- */

function minVisible() {
  const p = (state.visible || state.offers || []).map(o => o.price).filter(Number.isFinite);
  return p.length ? Math.min(...p) : null;
}

function dialogHtml(q) {
  const cur = state.lastResponse?.currency || q.currency || 'BRL';
  const low = minVisible();
  const suggest = low ? Math.floor(low * 0.9 / 10) * 10 : '';
  const ch = config?.channels || {};
  const max = config?.maxDaily ?? 5;
  const s = q.slices[0];
  return `<form method="dialog" class="al-form" novalidate>
    <div class="cmp-head"><span class="sheet-handle" aria-hidden="true"></span><h2 id="al-title">🔔 ${esc(t('al.new', 'Criar alerta de preço'))}</h2><button type="button" class="cmp-close" value="cancel" aria-label="${esc(t('al.close', 'Fechar'))}">✕</button></div>
    <p><b>${esc(s.origin.split(',')[0])} → ${esc(s.destination.split(',')[0])}</b> · ${esc(fmtDay(s.departure_date))}${q.type === 'round' ? ' – ' + esc(fmtDay(q.back)) : ' · ' + esc(t('al.oneway', 'só ida'))} · ${esc(pl(q.adults + (q.ages?.length || 0), t('al.pax.one', '{n} pessoa', { n: 1 }), t('al.pax', '{n} pessoas', { n: q.adults + (q.ages?.length || 0) })))}</p>
    <label>${esc(t('al.targetLbl', 'Me avise quando o total for até ({c})', { c: cur }))}
      <input id="al-target" type="number" inputmode="decimal" min="1" step="1" required value="${esc(suggest)}">
      <small>${low ? esc(t('al.lowNow', 'Menor preço agora: {p}. Sugestão: 10% abaixo.', { p: money(low, cur) })) : ''}</small>
    </label>
    <fieldset class="al-contact"><legend>${esc(t('al.how', 'Como avisar'))}</legend>
      <label class="fp-check"><input type="radio" name="al-ch" value="none" checked> ${esc(t('al.chSite', 'Só aqui no site (aparece no topo da página)'))}</label>
      <label class="fp-check"><input type="radio" name="al-ch" value="telegram" ${ch.telegram ? '' : 'disabled'}> Telegram ${ch.telegram ? '' : `<small>(${esc(t('al.off', 'não configurado neste site'))})</small>`}</label>
      <label class="fp-check"><input type="radio" name="al-ch" value="email" ${ch.email ? '' : 'disabled'}> E-mail ${ch.email ? '' : `<small>(${esc(t('al.off', 'não configurado neste site'))})</small>`}</label>
      <label id="al-tg-box" hidden>${esc(t('al.tgId', 'Seu chat id do Telegram'))}<input id="al-tg" inputmode="numeric" autocomplete="off" placeholder="123456789">
        <small>${config?.telegramBot ? esc(t('al.tgHelp1', 'Abra @{b} no Telegram e toque em Iniciar; depois descubra seu chat id (ex.: com @userinfobot).', { b: config.telegramBot })) : esc(t('al.tgHelp', 'Inicie uma conversa com o bot do site e descubra seu chat id (ex.: com @userinfobot).'))}</small></label>
      <label id="al-mail-box" hidden>${esc(t('al.mailLbl', 'Seu e-mail'))}<input id="al-mail" type="email" autocomplete="email" placeholder="voce@email.com"></label>
    </fieldset>
    <p class="al-cost">${esc(t('al.costTxt', 'Criar é grátis. Depois o site confere os alertas 1x por dia: cada verificação usa 1 consulta da franquia gratuita (no máximo {m} por dia somando todos os alertas do site).', { m: max }))}</p>
    <p class="al-err" role="alert" hidden></p>
    <div class="al-btns"><button type="button" class="secondary" value="cancel">${esc(t('al.cancel', 'Cancelar'))}</button><button type="submit" id="al-save">${esc(t('al.save', 'Criar alerta'))}</button></div>
  </form>`;
}

async function openDialog() {
  const q = state.lastQuery;
  if (!eligible(q)) { toast(t('al.onlySingle', 'Alertas funcionam em buscas de destino específico (só ida ou ida e volta).'), 'warn'); return; }
  if (!config) {
    try { config = (await api('alerts', undefined, { timeout: 15000 })).config; } catch (e) { toast(e.message, 'error'); return; }
  }
  let d = $('al-dialog');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'al-dialog';
    d.className = 'cmp-dialog al-dialog';
    d.setAttribute('aria-labelledby', 'al-title');
    document.body.append(d);
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[value="cancel"]')) d.close(); });
    d.addEventListener('change', e => {
      if (e.target.name !== 'al-ch') return;
      $('al-tg-box').hidden = e.target.value !== 'telegram';
      $('al-mail-box').hidden = e.target.value !== 'email';
    });
    d.addEventListener('submit', e => { e.preventDefault(); create(d); });
  }
  d.innerHTML = dialogHtml(q);
  if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  $('al-target').focus();
}

async function create(d) {
  const err = d.querySelector('.al-err');
  const show = m => { err.textContent = m; err.hidden = !m; };
  const target = Number($('al-target').value);
  if (!(target > 0)) { show(t('al.needTarget', 'Informe o preço-alvo.')); return; }
  const type = d.querySelector('input[name="al-ch"]:checked')?.value || 'none';
  const value = type === 'telegram' ? $('al-tg').value.trim() : type === 'email' ? $('al-mail').value.trim() : '';
  if (type !== 'none' && !value) { show(t('al.needContact', 'Informe o contato.')); return; }
  const q = { ...state.lastQuery, currency: state.lastResponse?.currency || state.lastQuery.currency || 'BRL' };
  delete q.departureToken; delete q.bookingToken;
  const save = $('al-save');
  save.disabled = true;
  try {
    const r = await api('alerts', { owner: owner(true), query: q, target, contact: { type, value }, currentPrice: minVisible() }, { timeout: 20000 });
    alerts = [...alerts, r.alert];
    d.close();
    renderPanel();
    toast(r.alert.verifyPending ? t('al.createdCode', '🔔 Alerta criado! Digite o código que enviamos para confirmar o contato.') : t('al.created', '🔔 Alerta criado! Vamos conferir o preço todo dia.'), 'ok');
    load();
  } catch (e) {
    show(e.message);
    save.disabled = false;
  }
}

function syncButton() {
  const b = $('al-new');
  if (b) b.disabled = !eligible(state.lastQuery) || !(state.offers || []).length;
}

export function init() {
  const box = $('alerts');
  if (!box) return;
  box.addEventListener('click', onPanelClick);
  box.addEventListener('submit', onVerify);
  if ($('results-panel')) {
    resultsActions().insertAdjacentHTML('beforeend', `<button type="button" class="secondary ri-mini" id="al-new" disabled title="${esc(t('al.newTitle', 'Receber aviso quando o preço desta busca cair'))}"><span aria-hidden="true">🔔</span> ${esc(t('al.newBtn', 'Criar alerta'))}</button>`);
    $('al-new').addEventListener('click', openDialog);
  }
  on('results:rendered', syncButton);
  on('return:restore', syncButton);
  load();
}
