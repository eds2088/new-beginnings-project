'use strict';
// Página da família: escreve o nome, monta o pedido e envia. Só consegue ENVIAR; não lê nem edita a lista do comprador.
(() => {
const cfg = window.FEIRA_CONFIG || {};
const code = location.hash.slice(1);
const VALID = /^[a-f0-9-]{36}$/.test(code) && cfg.url && cfg.key;
const $ = (q) => document.querySelector(q);
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (x) => String(x ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const num = (x) => { const n = parseFloat(String(x).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const fq = (q) => Number(q).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const money = (x) => Number(x).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const btn = (t, a, c = '') => `<button class="${c}" data-a="${esc(a)}">${t}</button>`;
const UNITS = ['un', 'kg', 'g', 'maço', 'bandeja', 'caixa', 'dúzia', 'saco'];
const ALIAS = { kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', quilo: 'kg', quilos: 'kg', g: 'g', gr: 'g', grama: 'g', gramas: 'g', un: 'un', und: 'un', unidade: 'un', unidades: 'un', maco: 'maço', macos: 'maço', bandeja: 'bandeja', bandejas: 'bandeja', caixa: 'caixa', caixas: 'caixa', cx: 'caixa', duzia: 'dúzia', duzias: 'dúzia', saco: 'saco', sacos: 'saco', pacote: 'saco', pacotes: 'saco' };
const CATALOG = 'Banana prata|Banana nanica|Banana maçã|Mamão formosa|Mamão papaia|Melão Dino|Melão amarelo|Kiwi|Pera Williams|Pêssego|Morango|Maçã|Abacaxi|Manga|Melancia|Uva|Laranja|Mexerica|Limão|Abacate|Goiaba|Maracujá|Ameixa|Caqui|Pitaya|Figo|Coco|Alface americana|Alface crespa|Rúcula|Agrião|Couve|Espinafre|Repolho|Acelga|Escarola|Brócolis|Couve-flor|Milho|Tomate cereja|Tomate italiano|Batata|Batata-doce|Cenoura|Beterraba|Abobrinha|Berinjela|Chuchu|Pepino|Abóbora|Mandioca|Mandioquinha|Inhame|Pimentão|Vagem|Quiabo|Rabanete|Alho descascado|Alho|Cebola|Cebola roxa|Salsinha|Cebolinha|Coentro|Manjericão|Hortelã|Gengibre|Alecrim|Alho-poró'.split('|');
const POP = ['Banana prata', 'Mamão formosa', 'Maçã', 'Morango', 'Kiwi', 'Tomate italiano', 'Cebola', 'Batata', 'Alho', 'Cenoura', 'Alface crespa', 'Couve', 'Limão', 'Abacaxi'];
const MACO = 'alface americana|alface crespa|rucula|agriao|couve|espinafre|acelga|escarola|salsinha|cebolinha|coentro|manjericao|hortela|alecrim|rabanete|alho-poro'.split('|');
const BANDEJA = ['morango', 'tomate cereja', 'kiwi', 'pitaya', 'figo'];
const KG = 'banana prata|banana nanica|banana maca|maca|uva|laranja|mexerica|limao|tomate italiano|batata|batata-doce|cenoura|beterraba|cebola|cebola roxa|alho|alho descascado|gengibre|abobrinha|berinjela|chuchu|pepino|mandioca|mandioquinha|inhame|pimentao|vagem|quiabo|pessego|pera williams|ameixa|caqui|goiaba|maracuja|manga|abobora'.split('|');
const unitOf = (name) => { const n = norm(name); return MACO.includes(n) ? 'maço' : BANDEJA.includes(n) ? 'bandeja' : KG.includes(n) ? 'kg' : 'un'; };
const stepOf = (u) => (u === 'kg' ? 0.5 : u === 'g' ? 100 : 1);
const KEY = 'feira-fam:' + code;
let st = { name: '', items: [], sent: [] };
try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* ok */ }
let msg = '', sending = false, status = null;
const clock = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const fmtMin = (ms) => { const m = Math.max(1, Math.round(ms / 60000)); return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + String(m % 60).padStart(2, '0'); };
async function loadStatus() { // andamento da feira publicado pelo app de quem compra
  if (!VALID) return;
  try {
    const r = await fetch(cfg.url.replace(/\/$/, '') + '/rest/v1/rpc/feira_status_get', {
      method: 'POST', headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: code }) });
    if (!r.ok) return;
    const t = await r.text(); status = t ? JSON.parse(t) : null; renderStatus();
  } catch { /* sem sinal: mantém o último */ }
}
function renderStatus() {
  const el = $('#status'), d = status;
  if (!VALID || !st.name || !d || typeof d !== 'object') { el.innerHTML = ''; return; }
  const now = Date.now(), me = d.people && d.people[st.name];
  let h = '<div class="card status">';
  if (d.state === 'done') h += `<b class="big2">✅ A feira terminou às ${clock(d.finishedAt)}</b><div>Está voltando! 🚗</div>`;
  else if (d.state === 'shopping') {
    const done = (d.bought || 0) + (d.missing || 0);
    h += `<b class="big2">🛒 Na feira desde ${clock(d.start)}</b><progress class="progress" max="${d.total || 1}" value="${done}"></progress><div>${done} de ${d.total} itens resolvidos${d.pending ? ` · faltam <b>${d.pending}</b>` : ''}</div>`;
    h += d.pending && d.etaAt ? `<div>⏱ Termina por volta de <b>${clock(d.etaAt)}</b> (≈ ${fmtMin(d.etaAt - now)})</div>` : '<div>Quase lá: só falta finalizar.</div>';
    if (now - d.updatedAt > 10 * 60e3) h += `<small class="mute">Sem novidades há ${fmtMin(now - d.updatedAt)} (pode estar sem sinal).</small>`;
  } else h += '<b class="big2">⏳ A feira ainda não começou</b>';
  if (me) h += `<div class="mine"><b>Seus itens:</b> ${me.bought} de ${me.total} comprados${me.missing.length ? ` · não achou: ${esc(me.missing.join(', '))}` : ''}${d.state === 'shopping' && me.pending.length ? ` · falta: ${esc(me.pending.join(', '))}` : ''}</div>`;
  if (me && me.spent) h += `<div class="mine">💵 Suas compras: <b>${money(me.spent)}</b>${me.saved != null ? (me.saved >= 0 ? ` · 💰 você economizou <b>${money(me.saved)}</b> em relação ao Oba Hortifruti` : ` · <b>${money(-me.saved)}</b> acima do Oba Hortifruti`) : ''}</div>`;
  else if (d.state !== 'done' && st.sent.length) h += '<div class="mine mute">Seu pedido ainda não apareceu na lista (chega quando o app de quem compra estiver aberto).</div>';
  if (me && me.notes && Object.keys(me.notes).length) h += '<div class="notes">' + Object.entries(me.notes).map(([n, t]) => `<div>💬 <b>${esc(n)}:</b> ${esc(t)}</div>`).join('') + '</div>';
  el.innerHTML = h + '</div>';
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* ok */ } };
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2400); }

function canon(raw) { // nome como no catálogo (aceita plural e sem acento); senão, como foi digitado
  const k = norm(raw).replace(/s\b/g, '');
  const hit = CATALOG.find((c) => norm(c).replace(/s\b/g, '') === k) || CATALOG.filter((c) => norm(c).replace(/s\b/g, '').startsWith(k + ' ')).find((c) => POP.includes(c));
  return hit || cap(raw.trim());
}
function parsePiece(t) { // "2 kg de tomate", "banana 3", "3 maços salsinha"
  t = t.replace(/\s+/g, ' ').replace(/^[-•*\s]+/, '').trim();
  if (!t) return null;
  let m = t.match(/^(\d+(?:[.,]\d+)?)\s*([a-zçú]+)?\s+(?:de\s+)?(.+)$/i);
  if (m && (!m[2] || ALIAS[norm(m[2])])) return { name: canon(m[3]), qty: num(m[1]), unit: m[2] ? ALIAS[norm(m[2])] : null };
  m = t.match(/^(\d+(?:[.,]\d+)?)([a-zçú]+)\s+(?:de\s+)?(.+)$/i);
  if (m && ALIAS[norm(m[2])]) return { name: canon(m[3]), qty: num(m[1]), unit: ALIAS[norm(m[2])] };
  m = t.match(/^(.+?)\s*x?(\d+(?:[.,]\d+)?)\s*([a-zçú]+)?$/i);
  if (m && (!m[3] || ALIAS[norm(m[3])])) return { name: canon(m[1]), qty: num(m[2]), unit: m[3] ? ALIAS[norm(m[3])] : null };
  return { name: canon(t), qty: 1, unit: null };
}
function addItem({ name, qty, unit }) {
  unit = unit || unitOf(name); qty = qty || 1;
  const ex = st.items.find((i) => norm(i.name) === norm(name) && i.unit === unit);
  if (ex) ex.qty = Math.round((ex.qty + qty) * 100) / 100; else st.items.push({ name, qty, unit });
}

function render() {
  const app = $('#app');
  renderStatus();
  if (!VALID) { app.innerHTML = '<div class="card"><b>Link inválido</b><p class="mute" style="margin:4px 0 0">Peça um novo link de pedido para quem faz a feira.</p></div>'; return; }
  if (!st.name) {
    app.innerHTML = `<form class="card" data-form="name"><b>Qual é o seu nome?</b><p class="mute" style="margin:4px 0 10px">Assim quem faz a feira sabe de quem é o pedido.</p>
      <input id="name" class="wide" maxlength="40" autocomplete="given-name" placeholder="Ex.: Maria" required style="min-height:52px;font-size:18px"><div class="row"><button class="primary grow" style="min-height:50px">Continuar</button></div></form>`;
    return;
  }
  $('#names').innerHTML = CATALOG.map((c) => `<option value="${esc(c)}">`).join('');
  let h = `<p style="margin:0 0 8px">Oi, <b>${esc(st.name)}</b>! Monte o seu pedido. ${btn('trocar nome', 'rename', 'ghost')}</p>`;
  if (msg) h += `<div class="okbox" role="status">${msg}</div>`;
  h += `<form class="quick" data-form="add"><input id="q" list="names" autocomplete="off" enterkeyhint="done" placeholder="Ex.: 2 kg tomate, banana…"><button class="primary" aria-label="Adicionar">＋</button></form>`;
  const pop = POP.filter((p) => !st.items.some((i) => norm(i.name) === norm(p)));
  if (pop.length) h += `<div class="chips">${pop.map((p) => `<button class="chip" data-a="add:${esc(p)}">＋ ${esc(p)}</button>`).join('')}</div>`;
  if (!st.items.length) h += '<div class="empty"><big>📝</big>Toque nos produtos acima ou digite o que precisa.</div>';
  else {
    h += `<h2>Seu pedido <span>${st.items.length} ${st.items.length === 1 ? 'item' : 'itens'}</span></h2>`;
    h += st.items.map((i, k) => `<div class="rowitem"><b>${esc(i.name)}</b>
      <div class="step"><button data-a="dec:${k}" aria-label="Menos">−</button><span>${fq(i.qty)}</span><button data-a="inc:${k}" aria-label="Mais">+</button></div>
      <select data-u="${k}" aria-label="Unidade">${UNITS.map((u) => `<option ${i.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select>
      <button class="danger" data-a="del:${k}" aria-label="Remover ${esc(i.name)}">×</button></div>`).join('');
    h += `<div class="row">${btn(sending ? 'Enviando…' : `📤 Enviar pedido (${st.items.length})`, 'send', 'primary grow')}</div>
      <div class="row">${btn('Enviar por WhatsApp', 'wa')}${btn('Limpar', 'clear', 'ghost')}</div>`;
  }
  if (st.sent.length) {
    h += '<h2>Já enviados</h2>' + st.sent.slice(0, 5).map((p, k) => `<div class="card"><b>${new Date(p.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</b> <small>· ${p.items.length} itens</small>
      <p class="mute" style="margin:4px 0">${esc(p.items.map((i) => `${i.name} (${fq(i.qty)} ${i.unit})`).join(', '))}</p>${btn('Pedir de novo', 'again:' + k)}</div>`).join('');
  }
  app.innerHTML = h;
}
const text = () => `🧺 Pedido da feira — ${st.name}\n` + st.items.map((i) => `⬜ ${i.name} — ${fq(i.qty)} ${i.unit}`).join('\n');
async function send() {
  if (sending || !st.items.length) return;
  sending = true; msg = ''; render();
  try {
    const r = await fetch(cfg.url.replace(/\/$/, '') + '/rest/v1/rpc/feira_pedido_send', {
      method: 'POST', headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_code: code, p_who: st.name, p_items: st.items.map(({ name, qty, unit }) => ({ name, qty, unit })) }),
    });
    if (!r.ok) throw Error(await r.text());
    st.sent.unshift({ at: Date.now(), items: st.items }); st.sent = st.sent.slice(0, 10); st.items = [];
    msg = '✅ Pedido enviado! Já chegou para quem faz a feira.';
  } catch (e) {
    msg = /Link inv/.test(String(e.message)) ? '⚠️ Este link não vale mais. Peça um novo.' : /cheia/.test(String(e.message)) ? '⚠️ A caixa de pedidos está cheia. Avise quem faz a feira.' : '⚠️ Sem conexão. Seu pedido está guardado: tente de novo ou use “Enviar por WhatsApp”.';
  }
  sending = false; save(); render(); setTimeout(loadStatus, 6000);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const i = b.dataset.a.indexOf(':'), a = i < 0 ? b.dataset.a : b.dataset.a.slice(0, i), v = i < 0 ? '' : b.dataset.a.slice(i + 1), k = +v;
  msg = '';
  if (a === 'add') addItem({ name: v });
  else if (a === 'inc' || a === 'dec') { const it = st.items[k]; const sp = stepOf(it.unit); it.qty = Math.max(sp, Math.round((it.qty + (a === 'inc' ? sp : -sp)) * 100) / 100); }
  else if (a === 'del') st.items.splice(k, 1);
  else if (a === 'clear') { if (!confirm('Limpar o pedido?')) return; st.items = []; }
  else if (a === 'rename') { st.name = ''; }
  else if (a === 'again') { st.sent[k].items.forEach((x) => addItem(x)); }
  else if (a === 'wa') { window.open('https://wa.me/?text=' + encodeURIComponent(text()), '_blank'); return; }
  else if (a === 'send') { send(); return; }
  save(); render();
});
document.addEventListener('submit', (e) => {
  const f = e.target.dataset.form; if (!f) return; e.preventDefault();
  if (f === 'name') { const n = $('#name').value.trim(); if (!n) return; st.name = n.slice(0, 40); save(); render(); }
  if (f === 'add') {
    const q = $('#q'), items = q.value.split(/[,;\n]/).map(parsePiece).filter(Boolean);
    if (!items.length) return;
    msg = ''; items.forEach(addItem); save(); render(); toast(items.length === 1 ? 'Adicionado' : items.length + ' itens adicionados'); $('#q').focus();
  }
});
document.addEventListener('change', (e) => {
  const u = e.target.dataset.u; if (u === undefined) return;
  const it = st.items[+u]; if (it) { it.unit = e.target.value; save(); render(); }
});
render();
loadStatus(); setInterval(() => { if (document.visibilityState === 'visible') loadStatus(); }, 15000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') loadStatus(); });
window.Pedido = { parsePiece, loadStatus }; // útil para testes
})();
