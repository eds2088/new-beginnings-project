// quota.js — visible monthly SerpApi quota counter (feature 50).
//
// Header pill "X de 250 consultas usadas este mês" from GET /api/quota (no SerpApi cost):
//  - `source: 'serpapi'` → numbers from SerpApi's account.json (+ searches Voa counted since);
//  - `source: 'contador'` → Voa's own counter (Netlify Blobs, +1 per real SerpApi call).
// Click opens a small panel with the details. Refreshes after every call that may spend
// quota (api:done from api.js). Amber at 80 %, red at 100 %. Hidden if /api/quota fails.
import { esc } from './util.js';
import { on, emit } from './state.js';
import { api } from './api.js';
import { t, intlLocale } from './i18n.js';
import { debounce } from './util.js';

const FREE = new Set(['quota', 'rates', 'destino', 'awards']);
let pill = null, panel = null, last = null;

export const level = (used, limit) => (!limit ? 'ok' : used >= limit ? 'over' : used / limit >= 0.8 ? 'warn' : 'ok');

const num = n => Number(n || 0).toLocaleString(intlLocale());

function monthName(m) {
  try { return new Date(m + '-15T12:00:00Z').toLocaleDateString(intlLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch { return m; }
}

function draw(q) {
  last = q;
  const lv = level(q.used, q.limit);
  const full = t('quota.used', '{used} de {limit} consultas usadas este mês', { used: num(q.used), limit: num(q.limit) });
  pill.hidden = false;
  pill.dataset.level = lv;
  pill.setAttribute('aria-label', full);
  pill.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#i-gauge"/></svg>
    <span class="q-short" aria-hidden="true"><b>${esc(num(q.used))}</b>/${esc(num(q.limit))}</span>
    <span class="q-long" aria-hidden="true">${esc(full)}</span>
    <span class="q-meter" aria-hidden="true"><span style="width:${Math.min(100, Math.round((q.used / Math.max(1, q.limit)) * 100))}%"></span></span>`;
  const a = q.account;
  const rows = [
    `<p class="q-big">${esc(full)}</p>`,
    `<p>${esc(t('quota.left', 'Restam {left} consultas em {month}.', { left: num(q.left), month: monthName(q.month) }))}</p>`,
    q.source === 'serpapi'
      ? `<p class="tiny">${esc(t('quota.fromAccount', 'Fonte: conta SerpApi ({plan}), atualizada a cada 10 min + consultas feitas pelo Voa desde então.', { plan: a?.plan || 'SerpApi' }))}</p>`
      : `<p class="tiny">${esc(t('quota.fromCounter', 'Fonte: contador do Voa (+1 por consulta real ao Google Flights/Explore). Respostas repetidas em 15 min vêm do cache e não contam.'))}</p>`,
    `<p class="tiny">${esc(t('quota.counter', 'Contador do Voa neste mês: {n}', { n: num(q.counter ?? q.used) }))}${q.persistent ? '' : ' · ' + esc(t('quota.memory', 'guardado só em memória (reinicia com o servidor)'))}</p>`,
    q.mock ? `<p class="tiny q-mock">${esc(t('quota.mock', 'Modo simulado (VOA_MOCK): nenhuma consulta real é gasta.'))}</p>` : '',
    lv !== 'ok' ? `<p class="q-warn">${esc(lv === 'over' ? t('quota.over', 'Franquia do mês esgotada: novas buscas no Google podem falhar até o mês virar.') : t('quota.warnTxt', 'Atenção: mais de 80% da franquia usada. Prefira buscas únicas e evite ferramentas com várias consultas.'))}</p>` : '',
  ];
  panel.innerHTML = rows.join('');
  emit('quota:update', q);
}

export async function refresh() {
  if (!pill) return;
  try {
    const q = await api('quota', undefined, { timeout: 15000 });
    if (Number.isFinite(q?.used) && Number.isFinite(q?.limit)) draw(q);
  } catch {
    if (!last) pill.hidden = true;
  }
}

export const getQuota = () => last;

export function init() {
  const tools = document.getElementById('header-tools');
  if (!tools) return;
  const wrap = document.createElement('div');
  wrap.className = 'quota-wrap';
  wrap.innerHTML = `<button type="button" id="quota-pill" class="hdr-pill quota-pill" aria-expanded="false" aria-controls="quota-panel" hidden></button>
    <div id="quota-panel" class="quota-panel" role="dialog" aria-label="${esc(t('quota.title', 'Consultas do mês'))}" hidden></div>`;
  tools.prepend(wrap);
  pill = wrap.querySelector('#quota-pill');
  panel = wrap.querySelector('#quota-panel');
  // The hero is its own stacking context (isolation + overflow:hidden) and the search card is
  // pulled up over it, so a panel inside the header would open behind the card. Host it on
  // <body> and place it under the pill in page coordinates instead.
  document.body.append(panel);
  const place = () => {
    if (panel.hidden) return;
    const r = pill.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const w = panel.offsetWidth;
    const left = Math.max(8, Math.min(r.left, vw - w - 8, window.innerWidth >= 900 ? r.right - w : Infinity));
    panel.style.top = `${Math.round(r.bottom + window.scrollY + 8)}px`;
    panel.style.left = `${Math.round(left + window.scrollX)}px`;
  };
  const close = () => { panel.hidden = true; pill.setAttribute('aria-expanded', 'false'); };
  pill.addEventListener('click', () => {
    const open = panel.hidden;
    panel.hidden = !open;
    pill.setAttribute('aria-expanded', String(open));
    place();
  });
  window.addEventListener('resize', place);
  document.addEventListener('click', e => { if (!wrap.contains(e.target) && !panel.contains(e.target)) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { close(); pill.focus(); } });
  const later = debounce(refresh, 700);
  on('api:done', ({ name }) => { if (!FREE.has(name)) later(); });
  refresh();
}
