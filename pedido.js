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
// Produtos por seção, com ícone (emoji) ou, quando não existe emoji da fruta, uma bolinha colorida com as iniciais (#cor).
const GROUPS = {
  '🍎 Frutas': 'Banana prata|🍌,Banana nanica|🍌,Banana maçã|🍌,Mamão formosa|#f08a24,Mamão papaia|#f5a03a,Melão Dino|🍈,Melão amarelo|🍈,Kiwi|🥝,Pera Williams|🍐,Pêssego|🍑,Morango|🍓,Maçã|🍎,Abacaxi|🍍,Manga|🥭,Melancia|🍉,Uva|🍇,Laranja|🍊,Mexerica|🍊,Limão|🍋,Abacate|🥑,Goiaba|#e8627a,Maracujá|#e3b10a,Ameixa|#7b3f8c,Caqui|#ef6c1a,Pitaya|#d6336c,Figo|#6d3b7a,Coco|🥥',
  '🥬 Verduras': 'Alface americana|🥬,Alface crespa|🥬,Rúcula|🌿,Agrião|🌿,Couve|🥬,Espinafre|🥬,Repolho|🥬,Acelga|🥬,Escarola|🥬,Brócolis|🥦,Couve-flor|🥦',
  '🥕 Legumes': 'Milho|🌽,Tomate cereja|🍅,Tomate italiano|🍅,Batata|🥔,Batata-doce|🍠,Cenoura|🥕,Beterraba|#8e1b4a,Abobrinha|🥒,Berinjela|🍆,Chuchu|#7cb342,Pepino|🥒,Abóbora|🎃,Mandioca|#a1785a,Mandioquinha|#e0b83c,Inhame|#9c8468,Pimentão|🫑,Vagem|#4c9a3f,Quiabo|#5e9c45,Rabanete|#d83a52',
  '🧄 Temperos': 'Alho descascado|🧄,Alho|🧄,Cebola|🧅,Cebola roxa|🧅,Salsinha|🌿,Cebolinha|🌿,Coentro|🌿,Manjericão|🌿,Hortelã|🍃,Gengibre|#c9a36b,Alecrim|🌿,Alho-poró|#8fbf6a',
};
const ICON = {};
for (const [g, v] of Object.entries(GROUPS)) GROUPS[g] = v.split(',').map((x) => { const [n, ic] = x.split('|'); ICON[n] = ic; return n; });
const TABS = ['⭐ Mais pedidos', ...Object.keys(GROUPS)];
const PHOTOS = window.FEIRA_FOTOS || {}; // fotos (img/*.jpg) para os produtos sem emoji; ver img/CREDITOS.md
const icoHTML = (name) => { const ic = ICON[name], ph = PHOTOS[norm(name)];
  if (ph) return `<img class="ico photo" src="img/${ph}" alt="" loading="lazy">`;
  return !ic ? `<span class="ico badge2" style="--c:#7d8f82">${esc(name.slice(0, 2))}</span>` : ic[0] === '#' ? `<span class="ico badge2" style="--c:${ic}">${esc(name.slice(0, 2))}</span>` : `<span class="ico">${ic}</span>`; };
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
const POP = ['Banana prata', 'Mamão formosa', 'Maçã', 'Morango', 'Kiwi', 'Tomate italiano', 'Cebola', 'Batata', 'Alho', 'Cenoura', 'Alface crespa', 'Couve', 'Limão', 'Abacaxi'];
const MACO = 'alface americana|alface crespa|rucula|agriao|couve|espinafre|acelga|escarola|salsinha|cebolinha|coentro|manjericao|hortela|alecrim|rabanete|alho-poro'.split('|');
const BANDEJA = ['morango', 'tomate cereja', 'kiwi', 'pitaya', 'figo'];
const KG = 'banana prata|banana nanica|banana maca|maca|uva|laranja|mexerica|limao|tomate italiano|batata|batata-doce|cenoura|beterraba|cebola|cebola roxa|alho|alho descascado|gengibre|abobrinha|berinjela|chuchu|pepino|mandioca|mandioquinha|inhame|pimentao|vagem|quiabo|pessego|pera williams|ameixa|caqui|goiaba|maracuja|manga|abobora'.split('|');
const unitOf = (name) => { const n = norm(name); return MACO.includes(n) ? 'maço' : BANDEJA.includes(n) ? 'bandeja' : KG.includes(n) ? 'kg' : 'un'; };
const stepOf = (u) => (u === 'kg' ? 0.5 : u === 'g' ? 100 : 1);
const KEY = 'feira-fam:' + code;
let st = { name: '', items: [], sent: [], editOid: null };
try { st = { ...st, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* ok */ }
let msg = '', sending = false, status = null, tabSel = TABS[0];
const r2 = (x) => Math.round(x * 100) / 100;
const when = (ms) => new Date(ms).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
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
  const editing = st.editOid && st.sent.find((p) => p.oid === st.editOid);
  let h = `<p class="hello">Oi, <b>${esc(st.name)}</b>! Toque no que você quer. ${btn('trocar nome', 'rename', 'ghost small')}</p>`;
  if (msg) h += `<div class="okbox" role="status">${msg}</div>`;
  if (editing) h += `<div class="card editing"><b>✏️ Editando o pedido enviado em ${when(editing.at)}</b><div class="row">${btn('Cancelar edição', 'editCancel', 'ghost')}</div></div>`;
  else if (!st.items.length && st.sent.length) h += `<div class="row">${btn('↺ Repetir pedido anterior (' + st.sent[0].items.length + ' itens)', 'repeat', 'primary wide big')}</div><p class="mute center">Você pode mudar o que quiser antes de enviar.</p>`;
  h += `<div class="chips tabs2">${TABS.map((t) => `<button class="chip ${tabSel === t ? 'on' : ''}" data-a="tab:${t}">${t}</button>`).join('')}</div>`;
  const names = tabSel === TABS[0] ? POP : GROUPS[tabSel];
  h += '<div class="grid">' + names.map((n) => { const it = st.items.find((i) => norm(i.name) === norm(n));
    return `<div class="tile ${it ? 'on' : ''}"><button class="tbtn" data-a="tadd:${esc(n)}" aria-label="Adicionar ${esc(n)}">${icoHTML(n)}<span class="tn">${esc(n)}</span></button>
      ${it ? `<div class="tstep"><button data-a="tdec:${esc(n)}" aria-label="Menos ${esc(n)}">−</button><b>${fq(it.qty)} <small>${esc(it.unit)}</small></b><button data-a="tinc:${esc(n)}" aria-label="Mais ${esc(n)}">+</button></div>` : ''}</div>`; }).join('') + '</div>';
  h += `<form class="quick" data-form="add"><input id="q" list="names" autocomplete="off" enterkeyhint="done" placeholder="Outro item: ex. 2 kg lichia"><button class="primary" aria-label="Adicionar">＋</button></form>`;
  if (st.items.length) {
    h += `<h2 id="meu">Seu pedido <span>${st.items.length} ${st.items.length === 1 ? 'item' : 'itens'}</span></h2>`;
    h += st.items.map((i, k) => `<div class="rowitem">${icoHTML(i.name)}<b>${esc(i.name)}</b>
      <div class="step"><button data-a="dec:${k}" aria-label="Menos">−</button><span>${fq(i.qty)}</span><button data-a="inc:${k}" aria-label="Mais">+</button></div>
      <select data-u="${k}" aria-label="Unidade">${UNITS.map((u) => `<option ${i.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select>
      <button class="danger" data-a="del:${k}" aria-label="Remover ${esc(i.name)}">×</button></div>`).join('');
    h += `<div class="row">${btn('Enviar por WhatsApp', 'wa')}${btn('Limpar', 'clear', 'ghost')}</div>`;
  }
  if (st.sent.length) {
    h += '<h2>Pedidos enviados</h2>' + st.sent.slice(0, 5).map((p, k) => `<div class="card"><b>${when(p.at)}</b> <small>· ${p.items.length} itens${p.edited ? ' · editado' : ''}</small>
      <p class="sentline">${p.items.map((i) => `${icoHTML(i.name)} ${esc(i.name)} <small>${fq(i.qty)} ${esc(i.unit)}</small>`).join(' · ')}</p>
      <div class="row">${p.oid ? btn('✏️ Editar este pedido', 'edit:' + k, 'primary') : ''}${btn('Pedir de novo', 'again:' + k)}</div></div>`).join('');
  }
  app.innerHTML = h;
  const bar = $('#sendbar');
  bar.hidden = !st.items.length && !editing;
  bar.innerHTML = `<button class="primary" data-a="send" ${sending ? 'disabled' : ''}>${sending ? 'Enviando…' : editing ? `💾 Atualizar pedido (${st.items.length} ${st.items.length === 1 ? 'item' : 'itens'})` : `📤 Enviar pedido (${st.items.length} ${st.items.length === 1 ? 'item' : 'itens'})`}</button>`;
}
const text = () => `🧺 Pedido da feira — ${st.name}\n` + st.items.map((i) => `⬜ ${i.name} — ${fq(i.qty)} ${i.unit}`).join('\n');
async function send() {
  const editing = st.editOid && st.sent.find((p) => p.oid === st.editOid);
  if (sending || (!st.items.length && !editing)) return;
  if (editing && !st.items.length && !confirm('O pedido ficou vazio. Cancelar este pedido?')) return;
  sending = true; msg = ''; render();
  const oid = editing ? editing.oid : uuid(), items = st.items.map(({ name, qty, unit }) => ({ name, qty, unit }));
  try {
    const r = await fetch(cfg.url.replace(/\/$/, '') + '/rest/v1/rpc/feira_pedido_send', {
      method: 'POST', headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_code: code, p_who: st.name, p_items: items, p_oid: oid }),
    });
    if (!r.ok) throw Error(await r.text());
    if (editing) {
      if (items.length) { editing.items = items; editing.edited = true; editing.at = Date.now(); } else st.sent = st.sent.filter((p) => p !== editing);
      msg = items.length ? '✅ Pedido atualizado! Quem faz a feira já foi avisado.' : '✅ Pedido cancelado.';
    } else { st.sent.unshift({ oid, at: Date.now(), items }); st.sent = st.sent.slice(0, 10); msg = '✅ Pedido enviado! Se precisar mudar, toque em “Editar este pedido” aqui embaixo.'; }
    st.items = []; st.editOid = null;
  } catch (e) {
    msg = /Link inv/.test(String(e.message)) ? '⚠️ Este link não vale mais. Peça um novo.' : /cheia/.test(String(e.message)) ? '⚠️ A caixa de pedidos está cheia. Avise quem faz a feira.' : '⚠️ Sem conexão. Seu pedido está guardado: tente de novo ou use “Enviar por WhatsApp”.';
  }
  sending = false; save(); render(); window.scrollTo(0, 0); setTimeout(loadStatus, 6000);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const i = b.dataset.a.indexOf(':'), a = i < 0 ? b.dataset.a : b.dataset.a.slice(0, i), v = i < 0 ? '' : b.dataset.a.slice(i + 1), k = +v;
  msg = '';
  const byName = (n) => st.items.find((x) => norm(x.name) === norm(n));
  const clone = (items) => items.map((x) => ({ name: x.name, qty: x.qty, unit: x.unit }));
  if (a === 'tab') { tabSel = v; render(); return; }
  if (a === 'tadd' || a === 'tinc') { const it = byName(v); if (it) it.qty = r2(it.qty + stepOf(it.unit)); else addItem({ name: v }); if (navigator.vibrate) navigator.vibrate(10); }
  else if (a === 'tdec') { const it = byName(v); if (it) { const sp = stepOf(it.unit); if (it.qty - sp < sp / 2) st.items = st.items.filter((x) => x !== it); else it.qty = r2(it.qty - sp); } }
  else if (a === 'repeat') { st.items = clone(st.sent[0].items); st.editOid = null; toast('Pedido anterior carregado: mude o que quiser'); }
  else if (a === 'edit') { if (st.items.length && !confirm('Trocar o que está montando pelo pedido enviado, para editar?')) return; st.items = clone(st.sent[k].items); st.editOid = st.sent[k].oid; window.scrollTo(0, 0); }
  else if (a === 'editCancel') { st.items = []; st.editOid = null; }
  else if (a === 'add') addItem({ name: v });
  else if (a === 'inc' || a === 'dec') { const it = st.items[k]; const sp = stepOf(it.unit); it.qty = Math.max(sp, Math.round((it.qty + (a === 'inc' ? sp : -sp)) * 100) / 100); }
  else if (a === 'del') st.items.splice(k, 1);
  else if (a === 'clear') { if (!confirm('Limpar o pedido?')) return; st.items = []; }
  else if (a === 'rename') { st.name = ''; }
  else if (a === 'again') { st.editOid = null; st.sent[k].items.forEach((x) => addItem({ ...x })); window.scrollTo(0, 0); }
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
