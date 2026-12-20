'use strict';
(() => {
/* ================= Catálogo inicial ================= */
const GROUPS = {
  Frutas: 'Banana prata|Banana nanica|Banana maçã|Mamão formosa|Mamão papaia|Melão Dino|Melão amarelo|Kiwi|Pera Williams|Pêssego|Morango|Maçã|Abacaxi|Manga|Melancia|Uva|Laranja|Mexerica|Limão|Abacate|Goiaba|Maracujá|Ameixa|Caqui|Pitaya|Figo|Coco',
  Verduras: 'Alface americana|Alface crespa|Rúcula|Agrião|Couve|Espinafre|Repolho|Acelga|Escarola|Brócolis|Couve-flor',
  Legumes: 'Milho|Tomate cereja|Tomate italiano|Batata|Batata-doce|Cenoura|Beterraba|Abobrinha|Berinjela|Chuchu|Pepino|Abóbora|Mandioca|Mandioquinha|Inhame|Pimentão|Vagem|Quiabo|Rabanete',
  Temperos: 'Alho descascado|Alho|Cebola|Cebola roxa|Salsinha|Cebolinha|Coentro|Manjericão|Hortelã|Gengibre|Alecrim|Alho-poró',
};
const CATS = [...Object.keys(GROUPS), 'Outros'];
const FAVS = 'Banana prata|Mamão formosa|Melão Dino|Kiwi|Pera Williams|Pêssego|Milho|Tomate cereja|Tomate italiano|Morango|Alho descascado'.split('|');
const UNITS = ['un', 'kg', 'g', 'maço', 'bandeja', 'caixa', 'dúzia', 'saco'];
const MACO = 'alface americana|alface crespa|rucula|agriao|couve|espinafre|acelga|escarola|salsinha|cebolinha|coentro|manjericao|hortela|alecrim|rabanete|alho-poro'.split('|');
const BANDEJA = ['morango', 'tomate cereja', 'kiwi', 'pitaya', 'figo'];
const KG = 'banana prata|banana nanica|banana maca|maca|uva|laranja|mexerica|limao|tomate italiano|batata|batata-doce|cenoura|beterraba|cebola|cebola roxa|alho|alho descascado|gengibre|abobrinha|berinjela|chuchu|pepino|mandioca|mandioquinha|inhame|pimentao|vagem|quiabo|pessego|pera williams|ameixa|caqui|goiaba|maracuja|manga|abobora'.split('|');
const UNIT_ALIAS = {
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', quilo: 'kg', quilos: 'kg', k: 'kg',
  g: 'g', gr: 'g', grama: 'g', gramas: 'g',
  un: 'un', und: 'un', unid: 'un', unidade: 'un', unidades: 'un',
  maco: 'maço', macos: 'maço', bandeja: 'bandeja', bandejas: 'bandeja', caixa: 'caixa', caixas: 'caixa', cx: 'caixa',
  duzia: 'dúzia', duzias: 'dúzia', saco: 'saco', sacos: 'saco', sacola: 'saco', pacote: 'saco', pacotes: 'saco',
};
const NUM_WORDS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, meio: 0.5, meia: 0.5 };

/* ================= Utilidades ================= */
const $ = (q) => document.querySelector(q);
const norm = (x) => String(x ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const key = (x) => norm(x).replace(/\s+/g, ' ').split(' ').map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)).join(' ');
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (x) => Number(x).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (x) => { const n = parseFloat(String(x).replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const fq = (q) => Number(q).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
const btn = (t, a, c = '', extra = '') => `<button class="${c}" data-a="${esc(a)}" ${extra}>${t}</button>`;
const stepOf = (u) => (u === 'kg' ? 0.5 : u === 'g' ? 100 : 1);
const lev = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* sem espaço */ } },
};

/* ================= Estado ================= */
const cfg = window.FEIRA_CONFIG || {};
const SYNC = !!(cfg.url && cfg.key);
const UUID_RE = /^[a-f0-9-]{36}$/;
const params = new URLSearchParams(location.hash.slice(1));
let room = params.get('feira') || store.get('feira-room');
if (!UUID_RE.test(room || '')) room = uuid();
store.set('feira-room', room);
const KEY = 'feira:' + room, META = 'feira-meta:' + room;

const emptyTrip = () => ({ start: null, marks: [] }); // marks: [{id, t, cat}] = hora em que cada item foi marcado
const fresh = () => ({
  catalog: Object.entries(GROUPS).flatMap(([cat, v]) => v.split('|').map((name) => ({ name, cat }))),
  fav: [...FAVS], list: [], history: [], saved: [], trip: emptyTrip(), specs: {},
});
function normalize(o) {
  const b = fresh();
  o = o && typeof o === 'object' ? o : {};
  for (const k of ['catalog', 'fav', 'list', 'history', 'saved']) if (!Array.isArray(o[k])) o[k] = b[k];
  const fix = (i) => {
    i.id = i.id || uid();
    i.who = Array.isArray(i.who) ? i.who : [];
    i.note = typeof i.note === 'string' ? i.note.slice(0, 140) : '';
    if (i.ref && typeof i.ref !== 'object') delete i.ref;
    if (i.shares && (typeof i.shares !== 'object' || Array.isArray(i.shares))) delete i.shares;
    i.qty = num(i.qty) || 1;
    i.unit = i.unit || 'un';
    i.price = i.price === '' || i.price == null ? '' : num(i.price);
    i.status = [0, 1, 2].includes(i.status) ? i.status : 0;
    return i;
  };
  o.list.forEach(fix);
  o.history.forEach((h) => (h.items || []).forEach(fix));
  o.saved.forEach((l) => (l.items || []).forEach(fix));
  if (o.familyCode && !/^[a-f0-9-]{36}$/.test(o.familyCode)) delete o.familyCode;
  if (!Array.isArray(o.names)) o.names = [];
  if (!o.orders || typeof o.orders !== 'object' || Array.isArray(o.orders)) o.orders = {};
  if (!o.specs || typeof o.specs !== 'object' || Array.isArray(o.specs)) o.specs = {};
  if (!o.trip || typeof o.trip !== 'object' || !Array.isArray(o.trip.marks)) o.trip = emptyTrip();
  o.history.forEach((h) => { if (h.trip && !Array.isArray(h.trip.marks)) h.trip.marks = []; });
  return o;
}
let s;
try { s = normalize(JSON.parse(store.get(KEY))); } catch { s = normalize(null); }
let meta = { rev: null, dirty: false };
try { meta = { ...meta, ...JSON.parse(store.get(META)) }; } catch { /* ok */ }
let { rev, dirty } = meta;
let tab = 'Lista', catFilter = 'Todos', search = '', hideDone = false, openId = null, draft = null, shareText = '';
let noteId = null, refEditId = null, feiraIdx = 0, assignFor = [], famReady = false, busy = false, timer = null, notice = '', sheetOpen = false, sheetMode = 'falta', whoFilter = '', carryOver = true, alerts = [], newIds = new Set(), everSynced = false;

const app = $('#app');

/* ================= Sincronização (Supabase RPC) ================= */
function status(t, err = false) {
  const el = $('#sync');
  el.textContent = t;
  el.className = 'sync' + (err ? ' err' : '');
}
async function rpc(name, args) {
  const r = await fetch(cfg.url.replace(/\/$/, '') + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const t = await r.text();
  if (!r.ok) throw Error(t);
  return t ? JSON.parse(t) : null; // funções sem retorno respondem 204 sem corpo
}
function persistMeta() { store.set(META, JSON.stringify({ rev, dirty })); }
function merge(remote, local) {
  const out = structuredClone(local);
  const lk = new Set(out.list.map((i) => key(i.name) + '|' + i.unit));
  remote.list.forEach((i) => { if (!lk.has(key(i.name) + '|' + i.unit)) out.list.push(i); });
  const ck = new Set(out.catalog.map((i) => norm(i.name)));
  remote.catalog.forEach((i) => { if (!ck.has(norm(i.name))) out.catalog.push(i); });
  remote.fav.forEach((f) => { if (!out.fav.includes(f)) out.fav.push(f); });
  const hk = new Set(out.history.map((h) => h.date + '|' + h.total));
  remote.history.forEach((h) => { if (!hk.has(h.date + '|' + h.total)) out.history.push(h); });
  const sk = new Set(out.saved.map((l) => l.name));
  remote.saved.forEach((l) => { if (!sk.has(l.name)) out.saved.push(l); });
  const tk = new Set(out.trip.marks.map((m) => m.id + '|' + m.t));
  remote.trip.marks.forEach((m) => { if (!tk.has(m.id + '|' + m.t)) out.trip.marks.push(m); });
  out.trip.start = [out.trip.start, remote.trip.start].filter((x) => x != null).sort((a, b) => a - b)[0] ?? null;
  out.familyCode = out.familyCode || remote.familyCode;
  out.orders = { ...remote.orders, ...out.orders };
  Object.entries(remote.specs).forEach(([k, v]) => { if (!out.specs[k] || (v.date || 0) > (out.specs[k].date || 0)) out.specs[k] = v; });
  return normalize(out);
}
async function pull() {
  if (!SYNC || busy) return;
  busy = true;
  try {
    const r = await rpc('feira_read', { p_id: room });
    if (!r) {
      if (rev === null) { dirty = true; persistMeta(); }
    } else if (r.rev !== rev) {
      const remote = normalize(r.data), before = new Map(s.list.map((i) => [i.id, num(i.qty)]));
      if (dirty) { s = merge(remote, s); store.set(KEY, JSON.stringify(s)); } else { s = remote; store.set(KEY, JSON.stringify(s)); }
      rev = r.rev; persistMeta();
      if (everSynced) detectChanges(before);
      rerender();
    }
    everSynced = true;
    status(dirty ? '● Online · enviando…' : '● Online · sincronizado');
    await takeInbox();
    prepFamily();
  } catch { status(navigator.onLine === false ? 'Sem internet · usando dados do aparelho' : 'Servidor fora do ar · usando dados do aparelho', true); }
  finally { busy = false; }
  if (dirty) push();
}
function detectChanges(before) { // o que outra pessoa pôs na lista enquanto eu comprava
  const msgs = [];
  for (const i of s.list) {
    const who = i.who.length ? ' (' + i.who.join(', ') + ')' : '';
    if (!before.has(i.id)) { msgs.push(`➕ ${i.name} — ${fq(i.qty)} ${i.unit}${who}`); newIds.add(i.id); }
    else if (num(i.qty) > before.get(i.id) + 0.001) { msgs.push(`⬆ ${i.name}: agora ${fq(i.qty)} ${i.unit}${who}`); newIds.add(i.id); }
  }
  if (!msgs.length) return;
  alerts.push(...msgs);
  if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
}
/* ================= Economia vs Oba e alocação por pessoa ================= */
const ME = 'Eu';
const PRICE_FN = SYNC ? cfg.url.replace(/\/$/, '') + '/functions/v1/precos' : null;
const r2 = (x) => Math.round(x * 100) / 100;
const perKg = (r) => (r.mu === 'kg' ? r.price : r.wkg ? r.price / r.wkg : null);
const perPiece = (r) => (r.mu === 'kg' ? r.price * (r.mult || 1) : r.price);
function defaultConv(r, unit) { // como comparar a minha unidade com a da loja (dá para ajustar)
  const kg = perKg(r), piece = r.mu === 'kg'; // piece: a loja vende a granel e informa o peso médio de 1 unidade
  if (unit === 'kg') return kg != null ? { basis: 'kg', factor: 1, guess: false } : { basis: 'un', factor: 1, guess: true };
  if (unit === 'g') return kg != null ? { basis: 'kg', factor: 0.001, guess: false } : { basis: 'un', factor: 1, guess: true };
  if (unit === 'dúzia') return { basis: 'un', factor: 12, guess: !piece };
  if (unit === 'un') return { basis: 'un', factor: 1, guess: !piece && !!r.wkg }; // 1 unidade × 1 embalagem com peso: provável diferença
  return { basis: 'un', factor: 1, guess: true }; // saco, caixa, bandeja, maço: a quantidade varia
}
function refUnit(i) { // preço da loja convertido para a MINHA unidade
  const r = i.ref;
  if (!r || r.none || r.off || !r.price) return null;
  const base = r.basis === 'kg' ? perKg(r) : perPiece(r);
  return base == null ? null : base * (num(r.factor) || 0);
}
const paid = (i) => (i.status === 1 && i.price !== '' ? num(i.qty) * num(i.price) : 0);
function saving(i) { const u = refUnit(i); return paid(i) && u ? (u - num(i.price)) * num(i.qty) : null; }
const owners = (i) => (i.who.length ? i.who : [ME]);
function summary(items) { // total pago, quanto sairia na loja e economia — no geral e por pessoa (itens divididos igualmente)
  const per = {}; let total = 0, ref = 0, save = 0, compared = 0, bought = 0;
  for (const i of items) {
    const p = paid(i); if (!p) continue;
    const sv = saving(i); total += p; bought++;
    if (sv != null) { ref += p + sv; save += sv; compared++; }
    const os = owners(i);
    const w = weights(i);
    for (const o of os) { const x = per[o] || (per[o] = { total: 0, save: 0, ref: 0 }); x.total += p * w[o]; if (sv != null) { x.save += sv * w[o]; x.ref += (p + sv) * w[o]; } }
  }
  return { total, ref, save, compared, bought, per };
}
const findAny = (id) => s.list.find((i) => i.id === id) || s.history.flatMap((h) => h.items).find((i) => i.id === id);
const feiraOf = (id) => s.history.find((h) => h.items.some((i) => i.id === id));
function afterHistEdit(i) { // mexeu numa feira já fechada: recalcula o total e o resumo que a família vê
  const h = feiraOf(i.id); if (!h) return;
  h.total = summary(h.items).total;
  if (h === s.history[0]) {
    const fin = (s.lastDone && s.lastDone.finishedAt) || (h.trip && h.trip.end) || Date.now();
    const start = (s.lastDone && s.lastDone.start) || (h.trip && h.trip.start) || null;
    s.lastDone = { ...statusOf(h.items, 'done'), start, finishedAt: fin };
  }
}
function attachRef(i, r) {
  if (!r) { i.ref = { none: true, at: Date.now() }; return; }
  const keep = i.ref && i.ref.manual && i.ref.name === r.name ? { basis: i.ref.basis, factor: i.ref.factor, manual: true } : defaultConv(r, i.unit);
  i.ref = { ...r, ...keep, at: Date.now() };
}
const refBusy = new Set(); let refFail = 0; // última falha ao consultar preços
async function fetchRefs(items, force = false) { // busca preços no Oba (pela função do Supabase, com cache de 3 dias)
  if (!PRICE_FN) return 0;
  const need = items.filter((i) => (force || !i.ref) && !refBusy.has(i.id));
  if (!need.length) return 0;
  need.forEach((i) => refBusy.add(i.id));
  try {
    const r = await fetch(PRICE_FN, { method: 'POST', headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ names: [...new Set(need.map((i) => i.name))] }) });
    if (!r.ok) throw Error(await r.text());
    const { results } = await r.json();
    for (const old of need) {
      const i = findAny(old.id); // a lista pode ter sido sincronizada enquanto buscava
      if (i && old.name in results) { attachRef(i, results[old.name]); afterHistEdit(i); }
    }
    save(); rerender(); return need.length;
  } catch (e) { console.warn('preços:', e.message); if (force) toast('Não consegui consultar o Oba agora (servidor fora do ar?)'); refFail = Date.now(); rerender(); return 0; }
  finally { need.forEach((i) => refBusy.delete(i.id)); }
}
let refQueue = [], refTimer = null;
function queueRef(i) { if (!PRICE_FN || i.ref) return; refQueue.push(i); clearTimeout(refTimer); refTimer = setTimeout(() => { const q = refQueue; refQueue = []; fetchRefs(q); }, 1500); }
function allNames() {
  const set = new Set([ME]);
  for (const i of [...s.list, ...s.history.flatMap((h) => h.items)]) i.who.forEach((w) => set.add(w));
  s.names.forEach((n) => set.add(n));
  return [...set];
}
function toggleOwner(i, n) {
  if (!i.who.length && n !== ME) { i.who = [n]; delete i.shares; return; } // era só "Eu": passa para a pessoa (para dividir, toque em "Eu" também)
  let w = i.who.length ? [...i.who] : [ME];
  w = w.includes(n) ? w.filter((x) => x !== n) : [...w, n];
  i.who = !w.length || (w.length === 1 && w[0] === ME) ? [] : w;
  if (i.shares) { // mantém só a quantidade de quem continua no item
    const os = owners(i), keep = {};
    for (const o of os) if (i.shares[o] != null) keep[o] = i.shares[o];
    if (os.length < 2 || !Object.keys(keep).length) delete i.shares; else i.shares = keep;
  }
}
function weights(i) { // parte de cada pessoa no item: pela quantidade informada, ou dividido igual
  const os = owners(i), w = {};
  const sh = i.shares && os.length > 1 ? os.map((o) => Math.max(0, num(i.shares[o]))) : null;
  const sum = sh ? sh.reduce((a, b) => a + b, 0) : 0;
  os.forEach((o, k) => { w[o] = sum > 0 ? sh[k] / sum : 1 / os.length; });
  return w;
}
function shareOf(i, o) { const os = owners(i); return i.shares && i.shares[o] != null ? num(i.shares[o]) : r2(num(i.qty) / os.length); }
function whoChips(i) {
  let h = `<div class="whochips"><small>Para quem:</small>${allNames().map((n) => { const on = n === ME ? !i.who.length || i.who.includes(ME) : i.who.includes(n);
    return `<button class="chip ${on ? 'on' : ''}" data-a="assign:${i.id}:${esc(n)}">${n === ME ? '🙋 Eu' : esc(n)}</button>`; }).join('')}<button class="chip" data-a="assignNew:${i.id}">＋ nome</button></div>`;
  const os = owners(i);
  if (os.length > 1) { // divisão por quantidade (ex.: 1,5 kg de tomate: 0,75 para cada)
    const tot = os.reduce((a, o) => a + shareOf(i, o), 0), diff = r2(num(i.qty) - tot);
    h += `<div class="split"><small>Quanto de cada um (${esc(i.unit)}):</small>${os.map((o) => `<label>${o === ME ? '🙋 Eu' : esc(o)}<input data-sh="${i.id}|${encodeURIComponent(o)}" inputmode="decimal" value="${esc(String(shareOf(i, o)).replace('.', ','))}"></label>`).join('')}
      ${i.shares ? btn('Dividir igual', 'splitEq:' + i.id, 'ghost') : ''}
      ${Math.abs(diff) > 0.001 ? `<small class="warn">${diff > 0 ? `Faltam ${fq(diff)} ${esc(i.unit)} para fechar ${fq(i.qty)}` : `Passou ${fq(-diff)} ${esc(i.unit)} de ${fq(i.qty)}`} (os valores ficam proporcionais)</small>` : ''}</div>`;
  }
  return h;
}
const refPriceLabel = (r) => (r.mu === 'kg' ? `${money(r.price)}/kg · 1 unid. ≈ ${fq(r.mult)} kg` : `${money(r.price)} a embalagem${r.wkg ? ` de ${fq(r.wkg >= 1 ? r.wkg : r.wkg * 1000)} ${r.wkg >= 1 ? 'kg' : 'g'}` : ''}`);
function refHTML(i) {
  const r = i.ref, edit = refEditId === i.id;
  if (!r) return PRICE_FN ? `<div class="ref">${btn('🔎 Comparar com o Oba', 'refGet:' + i.id, 'ghost')}</div>` : '';
  if (r.none) return `<div class="ref mute">Sem produto parecido no Oba. ${btn('Tentar de novo', 'refGet:' + i.id, 'ghost')}</div>`;
  const u = refUnit(i), sv = saving(i);
  let h = `<div class="ref"><div><b>${esc(r.store)}:</b> <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.name)}</a>${r.exact ? '' : ' <span class="badge new">parecido</span>'}${r.guess && !r.manual && !r.off ? ' <span class="badge new">⚠️ confira a unidade</span>' : ''}</div>`;
  if (r.off) h += '<div class="mute">Não entra na comparação.</div>';
  else h += `<div>${u ? `lá: <b>${money(u)}</b> por ${esc(i.unit)}` : 'ajuste a unidade para comparar'} <small class="mute">(${refPriceLabel(r)})</small>${sv != null ? (sv >= 0 ? ` · 💰 economizou <b>${money(sv)}</b>` : ` · pagou <b>${money(-sv)}</b> a mais`) : ''}</div>`;
  if (edit) {
    const kgOk = perKg(r) != null;
    h += `<div class="conv">1 ${esc(i.unit)} = <input data-cf="${i.id}" inputmode="decimal" value="${esc(String(r.factor).replace('.', ','))}" aria-label="Quantidade equivalente">
      <select data-cb="${i.id}" aria-label="Unidade da loja">${kgOk ? `<option value="kg" ${r.basis === 'kg' ? 'selected' : ''}>kg</option>` : ''}<option value="un" ${r.basis === 'un' ? 'selected' : ''}>${r.mu === 'kg' ? 'unidade(s)' : 'embalagem(ns)'}</option></select> da loja</div>`;
    if (r.alts && r.alts.length) h += `<div class="row"><small>Trocar por:</small>${r.alts.map((a, k) => btn(esc(a.name) + ' · ' + money(a.price) + (a.mu === 'kg' ? '/kg' : ''), `refAlt:${i.id}:${k}`, 'chip')).join('')}</div>`;
    h += `<div class="row">${btn(r.off ? 'Voltar a comparar' : 'Não comparar este item', 'refOff:' + i.id, 'ghost')}${btn('🔄 Buscar de novo', 'refGet:' + i.id, 'ghost')}${btn('Pronto', 'refEdit:', 'primary')}</div>`;
  } else h += btn('ajustar', 'refEdit:' + i.id, 'ghost small');
  return h + '</div>';
}
function moneyLine(sm, who) { // "gastou R$ X · economizou R$ Y"
  const x = who ? sm.per[who] : sm; if (!x) return '';
  return `gastou <b>${money(x.total)}</b>${x.ref ? (x.save >= 0 ? ` · 💰 economizou <b>${money(x.save)}</b>` : ` · pagou <b>${money(-x.save)}</b> a mais`) + ' vs Oba' : ''}`;
}

/* ---- resumo do andamento para a família (sem lista completa, preços ou histórico) ---- */
function statusOf(list, state) {
  const people = {};
  for (const i of list) for (const w of i.who) {
    const p = people[w] || (people[w] = { total: 0, bought: 0, missing: [], pending: [], notes: {} });
    p.total++;
    if (i.note) p.notes[i.name] = i.note;
    if (i.status === 1) p.bought++; else if (i.status === 2) p.missing.push(i.name); else p.pending.push(i.name);
  }
  const sm = summary(list);
  for (const [w, p] of Object.entries(people)) { const x = sm.per[w]; if (x) { p.spent = r2(x.total); p.saved = x.ref ? r2(x.save) : null; } }
  const bought = list.filter((i) => i.status === 1).length, missing = list.filter((i) => i.status === 2).length;
  return { v: 1, state, start: s.trip.start, total: list.length, bought, missing, pending: list.length - bought - missing, people, updatedAt: Date.now() };
}
function statusData() {
  if (s.trip.start) { const e = estimate(); return { ...statusOf(s.list, 'shopping'), etaAt: Date.now() + e.sec * 1000 }; }
  if (s.lastDone && Date.now() - s.lastDone.finishedAt < 8 * 3600e3) return { ...s.lastDone, updatedAt: Date.now() };
  return statusOf(s.list, 'idle');
}
let statusTimer = null, lastStatus = '';
function scheduleStatus() { if (!SYNC) return; clearTimeout(statusTimer); statusTimer = setTimeout(publishStatus, 1500); }
async function publishStatus() {
  if (!SYNC) return;
  const d = statusData(), sig = JSON.stringify({ ...d, updatedAt: 0, etaAt: d.etaAt ? Math.round(d.etaAt / 60000) : 0 });
  if (sig === lastStatus) return;
  try { await rpc('feira_status_set', { p_room: room, p_data: d }); lastStatus = sig; } catch { /* tenta de novo na próxima mudança */ }
}
function undoOrder(prev) { // desfaz o que um pedido tinha posto na lista; o que já foi comprado/não achado fica como está
  const kept = [];
  for (const x of prev.items) {
    const it = s.list.find((i) => norm(i.name) === norm(x.name) && i.unit === x.unit);
    if (!it) continue;
    if (it.status !== 0) { kept.push(x); continue; }
    it.who = it.who.filter((w) => w !== prev.who);
    if (it.shares) delete it.shares;
    const q = Math.round((num(it.qty) - num(x.qty)) * 100) / 100;
    if (q <= 0.001) s.list = s.list.filter((i) => i !== it); else it.qty = q;
  }
  return kept;
}
async function takeInbox() { // pedidos que a família enviou (ou editou) pelo link de pedido
  let got;
  try { got = await rpc('feira_inbox_take', { p_room: room }); } catch { return; }
  if (!Array.isArray(got) || !got.length) return;
  const before = new Map(s.list.map((i) => [i.id, num(i.qty)]));
  for (const p of got) {
    const who = String(p.who || '').slice(0, 40), oid = typeof p.oid === 'string' ? p.oid : null;
    let items = (Array.isArray(p.items) ? p.items : []).slice(0, 100)
      .map((x) => ({ typed: cap(String(x.name || '').trim().slice(0, 60)), qty: num(x.qty) || 1, qtyGiven: true, unit: UNITS.includes(x.unit) ? x.unit : null, who }))
      .filter((x) => x.typed);
    const prev = oid && s.orders[oid];
    let kept = [];
    if (prev) { // edição de um pedido já recebido
      kept = undoOrder(prev);
      items = items.filter((x) => { const r = resolve(x); return !kept.some((k) => norm(k.name) === norm(r.name) && k.unit === r.unit); }); // já resolvidos não entram de novo
    }
    if (!items.length && !prev) continue;
    const rec = items.map((x) => { const r = resolve(x); return { name: r.name, unit: r.unit, qty: x.qty }; });
    addItems(items);
    if (oid) { if (rec.length || kept.length) s.orders[oid] = { who, items: [...kept, ...rec] }; else delete s.orders[oid]; }
    const names = rec.slice(0, 4).map((x) => x.name).join(', ') + (rec.length > 4 ? '…' : '');
    alerts.push(prev ? (rec.length || kept.length ? `✏️ ${who} mudou o pedido. Agora: ${names || 'só o que já foi comprado'}${kept.length ? ` (${kept.length} já resolvido${kept.length > 1 ? 's' : ''}, mantido${kept.length > 1 ? 's' : ''})` : ''}` : `🗑 ${who} cancelou o pedido`)
      : `📥 ${who} enviou ${rec.length} ${rec.length === 1 ? 'item' : 'itens'}: ${names}`);
  }
  for (const i of s.list) if (!before.has(i.id) || Math.abs(num(i.qty) - before.get(i.id)) > 0.001) newIds.add(i.id);
  save(); // grava já: a caixa foi esvaziada no servidor
  if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
  rerender();
}
async function push() {
  if (!SYNC || busy || !dirty) return;
  busy = true;
  const sent = JSON.stringify(s);
  try {
    const r = await rpc('feira_write', { p_id: room, p_rev: rev, p_data: s });
    if (r === null) { busy = false; rev = rev === null ? -1 : rev; await forcePull(); return; }
    rev = r;
    if (JSON.stringify(s) === sent) dirty = false;
    persistMeta();
    status(dirty ? '● Online · enviando…' : '● Online · salvo');
  } catch { status('Sem conexão · alterações ficam guardadas aqui', true); }
  finally { busy = false; }
  if (dirty) { clearTimeout(timer); timer = setTimeout(push, 2000); }
}
async function forcePull() { // houve conflito: junta com a versão da nuvem e tenta de novo
  rev = -1; await pull();
}
function save() {
  store.set(KEY, JSON.stringify(s));
  dirty = true; persistMeta();
  clearTimeout(timer); timer = setTimeout(push, 400);
  scheduleStatus();
}

/* ================= Regras do domínio ================= */
const catOf = (name) => (s.catalog.find((c) => norm(c.name) === norm(name)) || {}).cat || 'Outros';
function defaultUnit(name) {
  const n = norm(name);
  if (s.specs[n] && s.specs[n].unit) return s.specs[n].unit;
  for (const h of s.history) { const f = h.items.find((i) => norm(i.name) === n); if (f) return f.unit; }
  if (MACO.includes(n)) return 'maço';
  if (BANDEJA.includes(n)) return 'bandeja';
  if (KG.includes(n)) return 'kg';
  return 'un';
}
function avg(i) {
  const a = s.history.flatMap((h) => h.items).filter((x) => norm(x.name) === norm(i.name) && x.unit === i.unit && x.status === 1 && x.price !== '' && num(x.qty) > 0);
  return a.length ? a.reduce((v, x) => v + num(x.price), 0) / a.length : null;
}
function totals() {
  const t = { spent: 0, est: 0, noPrice: 0, bought: 0, missing: 0, pending: 0 };
  for (const i of s.list) {
    const q = num(i.qty), p = i.price === '' ? null : num(i.price);
    if (i.status === 1) { t.bought++; t.spent += q * (p || 0); } else if (i.status === 2) t.missing++; else t.pending++;
    if (i.status !== 2) { const u = p !== null ? p : avg(i); if (u === null) t.noPrice++; else t.est += q * u; }
  }
  return t;
}

/* ================= Tempo da feira: registro e previsão ================= */
const DEFAULT_SEC = 90;        // sem histórico: 1m30s por item
const PAUSE_MS = 10 * 60e3;    // intervalo maior que isso = pausa (café, fila...) e não conta no ritmo
const MIN_MS = 3e3;            // intervalo menor que isso = marcou vários de uma vez, ignora
function setStatus(i, st) {
  s.trip.marks = s.trip.marks.filter((m) => m.id !== i.id);
  i.status = st;
  if (st !== 0) {
    const t = Date.now();
    if (s.trip.start == null) s.trip.start = t;
    s.trip.marks.push({ id: i.id, t, cat: catOf(i.name) });
  }
  if (st === 1) queueRef(i);
}
function intervals(trip) { // tempo entre uma marcação e a anterior, com a seção do item marcado
  const out = [];
  let prev = trip.start;
  for (const m of [...trip.marks].sort((a, b) => a.t - b.t)) {
    if (prev != null) { const d = m.t - prev; if (d >= MIN_MS && d <= PAUSE_MS) out.push({ cat: m.cat, sec: d / 1000 }); }
    prev = m.t;
  }
  return out;
}
const wmean = (a) => a.reduce((v, x) => v + x.sec * x.w, 0) / a.reduce((v, x) => v + x.w, 0);
function estimate() {
  const cur = intervals(s.trip).map((x) => ({ ...x, w: 2 })); // o ritmo de hoje pesa o dobro
  const hist = s.history.flatMap((h) => (h.trip ? intervals(h.trip) : [])).map((x) => ({ ...x, w: 1 }));
  const all = [...hist, ...cur];
  const global = all.length >= 3 ? wmean(all) : DEFAULT_SEC;
  const byCat = {};
  for (const c of CATS) { const a = all.filter((x) => x.cat === c); byCat[c] = a.length >= 3 ? wmean(a) : global; }
  const pend = s.list.filter((i) => i.status === 0);
  return {
    sec: pend.reduce((v, i) => v + byCat[catOf(i.name)], 0),
    today: cur.length >= 2 ? wmean(cur) : null,
    avg: hist.length >= 3 ? wmean(hist) : null,
    samples: all.length,
    trips: s.history.filter((h) => h.trip && intervals(h.trip).length >= 3).length,
    pend,
  };
}
const pad2 = (n) => String(n).padStart(2, '0');
const fmtDur = (sec) => {
  sec = Math.round(sec);
  if (sec < 45) return sec + ' s';
  const m = Math.round(sec / 60);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + 'h' + pad2(m % 60);
};
const fmtPace = (sec) => (sec < 60 ? Math.round(sec) + 's' : Math.floor(sec / 60) + 'm' + pad2(Math.round(sec % 60)) + 's');
const clock = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/* ================= Leitura de listas do WhatsApp ================= */
const SKIP = /^(oi|ola|bom dia|boa tarde|boa noite|segue|lista|obrigad|por favor|pf|pfv|valeu|beijo|abraco|feira|ceagesp|total|tudo bem|tchau|ok|blz|certo|compre|preciso|quero|traz|pode|mensagem|ligacao)\b/;
const WA_PREFIX = /^‎?\[?\d{1,2}\/\d{1,2}\/\d{2,4}[,\s]+\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]\.?m\.?)?\]?\s*[-–]?\s*([^:]{1,40}):\s*/i;

function parseQtyToken(tok) {
  const t = norm(tok).replace(/[.,;:]+$/, '');
  if (t in NUM_WORDS) return { q: NUM_WORDS[t], unit: null };
  let m = t.match(/^(\d+)\/(\d+)$/); if (m) return { q: m[1] / m[2], unit: null };
  m = t.match(/^x?(\d+(?:[.,]\d+)?)(x|[a-z]+)?$/);
  if (!m) return null;
  const q = num(m[1]);
  if (!m[2] || m[2] === 'x') return { q, unit: null };
  return UNIT_ALIAS[m[2]] ? { q, unit: UNIT_ALIAS[m[2]] } : null;
}
function parsePiece(raw) {
  let t = raw.replace(/[\p{Extended_Pictographic}️‍‎]/gu, ' ')
    .replace(/^\s*(?:\d+\s*[.)]\s+|[•*·▪▫\-–—>]+\s*)/u, '').replace(/\s+/g, ' ').trim();
  t = t.replace(/\b(por favor|pf|pfv)\b/gi, '').replace(/[!?.]+$/, '').trim();
  if (!t) return null;
  let q = null, unit = null, tokens = t.split(' ');
  const lead = parseQtyToken(tokens[0]);
  if (lead && tokens.length > 1) {
    q = lead.q; unit = lead.unit; tokens.shift();
    if (!unit && tokens.length > 1 && UNIT_ALIAS[norm(tokens[0])]) unit = UNIT_ALIAS[norm(tokens.shift())];
    if (/^(de|do|da|dos|das)$/i.test(tokens[0]) && tokens.length > 1) tokens.shift();
  } else {
    // quantidade no final: "banana 2kg", "banana x2", "banana (2 kg)", "banana - 3"
    const m = tokens.join(' ').match(/^(.+?)[\s\-–:]*\(?\s*x?(\d+(?:[.,]\d+)?)\s*([a-zç]+)?\s*\)?$/i);
    if (m && (!m[3] || m[3].toLowerCase() === 'x' || UNIT_ALIAS[norm(m[3])])) {
      q = num(m[2]); unit = m[3] && UNIT_ALIAS[norm(m[3])] ? UNIT_ALIAS[norm(m[3])] : null; tokens = m[1].split(' ');
    }
  }
  const name = cap(tokens.join(' ').replace(/[\s\-–:,]+$/, '').trim());
  if (!name || /\d/.test(name) && !/[a-zà-ú]/i.test(name)) return null;
  return { typed: name, qty: q || 1, qtyGiven: q != null, unit };
}
function parseOrder(text) {
  const out = []; let sender = '';
  for (let line of String(text).split(/\r?\n/)) {
    line = line.trim();
    if (!line) continue;
    const m = line.match(WA_PREFIX);
    if (m) { sender = m[1].trim(); line = line.slice(m[0].length); }
    if (/R\$|^\s*(total|nao encontrei)/i.test(line) && !/ — /.test(line)) continue;
    let pieces;
    if (line.includes(' — ')) {
      // formato que o próprio app envia: "✅ Banana — 2 kg — R$ 8,00/kg"
      const [a, b = ''] = line.split(' — ');
      const hasQty = /^[\d.,/]+\s*[a-zç]*$/i.test(b.trim());
      const it = parsePiece(hasQty ? `${b.trim()} ${a}` : a);
      pieces = it ? [it] : [];
    } else {
      pieces = line.split(/[,;]|\s\+\s/).flatMap((p) => {
        const known = resolve({ typed: p.replace(/^\d+\S*\s+/, '') }).known;
        const parts = p.split(/\s+e\s+/i);
        if (known || parts.length < 2) return [p];
        const first = parts[0].trim().split(' ');
        return parts.map((x, i) => (i && x.trim().split(' ').length === 1 && first.length > 1 ? first.slice(0, -1).join(' ') + ' ' + x : x));
      }).map(parsePiece).filter(Boolean);
    }
    for (const it of pieces) {
      const n = norm(it.typed);
      const words = n.split(' ').length;
      const known = resolve(it).known;
      if (!known && (SKIP.test(n) || /[?:]/.test(it.typed) || words > 5 || n.length > 40)) continue;
      out.push({ ...it, who: sender });
    }
  }
  return out;
}
function resolve(it) {
  const k = key(it.typed);
  let hit = s.catalog.find((c) => key(c.name) === k);
  if (!hit && k.length >= 6) hit = s.catalog.find((c) => lev(key(c.name), k) <= (k.length >= 10 ? 2 : 1));
  if (!hit) { // "banana" -> favorito que começa com "banana"; ou candidato único
    const c = s.catalog.filter((x) => key(x.name).startsWith(k + ' '));
    hit = c.find((x) => s.fav.includes(x.name)) || (c.length === 1 ? c[0] : null);
  }
  const name = hit ? hit.name : it.typed;
  let cat = hit ? hit.cat : null;
  if (!cat) { const first = s.catalog.find((c) => key(c.name).split(' ')[0] === k.split(' ')[0]); cat = first ? first.cat : 'Outros'; }
  const sp = s.specs[norm(name)];
  return { name, cat, known: !!hit, unit: it.unit || defaultUnit(name), specQty: (sp && sp.qty) || null };
}
const draftQty = (x) => (x.qtyGiven === false && x.specQty ? x.specQty : x.qty || 1); // sem quantidade escrita: usa a da última compra
function addItems(items, who = '') {
  let added = 0;
  for (const it of items) {
    const r = resolve(it);
    if (!r.known && !s.catalog.some((c) => norm(c.name) === norm(r.name))) s.catalog.push({ name: r.name, cat: r.cat });
    const names = [...new Set([...(it.who ? [it.who] : []), ...(who ? [who] : [])])];
    const q = it.qtyGiven === false && r.specQty ? r.specQty : (num(it.qty) || 1);
    const ex = s.list.find((i) => norm(i.name) === norm(r.name) && i.unit === r.unit);
    if (ex) {
      ex.qty = Math.round((num(ex.qty) + q) * 100) / 100;
      if (ex.status === 2) ex.status = 0;
      names.forEach((n) => { if (!ex.who.includes(n)) ex.who.push(n); });
    } else {
      s.list.push({ id: uid(), name: r.name, qty: q, unit: r.unit, price: '', status: 0, who: names });
    }
    added++;
  }
  return added;
}

/* ================= Mensagens para a família ================= */
function itemLine(i) {
  const q = `${fq(i.qty)} ${i.unit}`, n = i.note ? ` · 💬 ${i.note}` : '';
  if (i.status === 1) return `✅ ${i.name} — ${q}` + (i.price !== '' ? ` — ${money(i.price)}/${i.unit}` : '') + n;
  if (i.status === 2) return `❌ ${i.name} — não encontrei` + n;
  return `⬜ ${i.name} — ${q}` + n;
}
const sub = (items) => items.reduce((v, i) => v + (i.status === 1 ? num(i.qty) * num(i.price || 0) : 0), 0);
function messageFor(items, title, who) {
  const sm = summary(items), x = who ? sm.per[who] : sm;
  let end = '';
  if (x && x.total) end = `\nTotal: ${money(x.total)}` + (x.ref ? `\nEconomia vs Oba Hortifruti: ${money(x.save)}` : '');
  return `🧺 ${title}\n` + items.map(itemLine).join('\n') + end;
}
const people = () => [...new Set(s.list.flatMap((i) => i.who))];
const wa = (text) => window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');

/* ================= Interface ================= */
function toast(t) {
  const el = $('#toast'); el.textContent = t; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600);
}
function itemHTML(i) {
  const p = i.price === '' ? null : num(i.price), a = avg(i), open = openId === i.id;
  const sp = s.specs[norm(i.name)], last = sp && sp.price !== '' && sp.price != null && sp.unit === i.unit ? sp.price : null;
  const meta = [`${fq(i.qty)} ${i.unit}`, p !== null ? `${money(p)}/${i.unit}` : last !== null ? `última ${money(last)}/${i.unit}` : a !== null ? `média ${money(a)}/${i.unit}` : '', i.who.length ? '👤 ' + i.who.join(', ') : ''].filter(Boolean).join(' · ');
  return `<div class="item st${i.status}${newIds.has(i.id) ? ' isnew' : ''}" data-id="${i.id}">
  <div class="line">
    <button class="chk" data-a="toggle:${i.id}" aria-label="${i.status === 1 ? 'Desmarcar' : 'Marcar como comprado'}: ${esc(i.name)}">${['○', '✓', '✕'][i.status]}</button>
    <div class="txt" data-a="open:${i.id}"><b>${esc(i.name)}${newIds.has(i.id) ? ' <span class="badge new">novo</span>' : ''}</b><small>${esc(meta)}</small>${i.note ? `<small class="note">💬 ${esc(i.note)}</small>` : ''}</div>
    <button class="pen${i.note ? ' has' : ''}" data-a="note:${i.id}" aria-label="Comentário sobre ${esc(i.name)}">✏️</button>
    <div class="step"><button data-a="dec:${i.id}" aria-label="Menos">−</button><span>${fq(i.qty)}</span><button data-a="inc:${i.id}" aria-label="Mais">+</button></div>
  </div>
  ${noteId === i.id ? `<form class="noteedit" data-form="note"><input data-n="${i.id}" maxlength="140" enterkeyhint="done" autocomplete="off" placeholder="Ex.: tá caro · tá feio, não vou comprar" value="${esc(i.note)}"><button class="primary">OK</button>${i.note ? btn('Apagar', 'noteDel:' + i.id, 'ghost') : ''}</form>` : ''}
  ${open ? `<div class="panel"><div class="row">
    <label>Quantidade<input data-f="qty" data-id="${i.id}" inputmode="decimal" value="${esc(String(i.qty).replace('.', ','))}"></label>
    <label>Unidade<select data-f="unit" data-id="${i.id}">${UNITS.map((u) => `<option ${i.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label>
    <label>Preço por ${esc(i.unit)} (R$)<input data-f="price" data-id="${i.id}" inputmode="decimal" placeholder="${last !== null ? 'última ' + num(last).toFixed(2).replace('.', ',') : a !== null ? 'média ' + a.toFixed(2).replace('.', ',') : '0,00'}" value="${i.price === '' ? '' : esc(String(i.price).replace('.', ','))}"></label>
  </div><div class="row">
    ${btn(i.status === 2 ? '↩ Voltar à lista' : '✕ Não encontrei', 'missing:' + i.id)}
    ${btn(s.fav.includes(i.name) ? '★ Favorito' : '☆ Favoritar', 'fav:' + i.name)}
    ${btn('🗑 Remover', 'remove:' + i.id, 'danger')}
  </div>${whoChips(i)}${refHTML(i)}</div>` : ''}
</div>`;
}
function listView() {
  let h = `<form class="quick" data-form="quick"><input id="quick" list="names" autocomplete="off" enterkeyhint="done" placeholder="Adicionar: 2 kg tomate, banana…"><button class="primary" aria-label="Adicionar">＋</button></form>`;
  const favs = s.fav.filter((f) => !s.list.some((i) => norm(i.name) === norm(f)));
  if (favs.length) h += `<div class="chips" aria-label="Favoritos">${favs.map((f) => `<button class="chip" data-a="add:${esc(f)}">＋ ${esc(f)}</button>`).join('')}</div>`;
  if (!s.list.length) {
    return h + `<div class="empty"><big>🛒</big>Lista vazia.<br>Toque num favorito acima, digite um produto,<br>ou cole o pedido da família na aba <b>Pedidos</b>.</div>${s.history.length ? `<div class="row">${btn('↺ Repetir a última feira (' + s.history[0].items.length + ' itens)', 'repeat:0', 'primary wide')}</div>` : ''}${savedHTML()}`;
  }
  assignFor = assignFor.filter((id) => s.list.some((i) => i.id === id));
  if (assignFor.length && allNames().length > 1) {
    const its = s.list.filter((i) => assignFor.includes(i.id)), first = its[0];
    h += `<div class="card assign"><b>Para quem é ${esc(its.map((i) => i.name).join(', '))}?</b><div class="whochips">${allNames().map((n) => { const on = n === ME ? !first.who.length || first.who.includes(ME) : first.who.includes(n);
      return `<button class="chip ${on ? 'on' : ''}" data-a="assignAll:${esc(n)}">${n === ME ? '🙋 Eu' : esc(n)}</button>`; }).join('')}<button class="chip" data-a="assignAllNew">＋ nome</button>${btn('Pronto', 'assignDone', 'primary')}</div></div>`;
  }
  if (whoFilter && !people().includes(whoFilter)) whoFilter = '';
  h += s.trip.start ? `<div class="trip">🚶 Trajeto em andamento desde ${clock(s.trip.start)}</div>` : `<div class="row">${btn('▶ Iniciar trajeto', 'startTrip', 'primary wide')}</div>`;
  const ps = people();
  if (ps.length >= 2) h += `<div class="chips" aria-label="Filtrar por pessoa">${btn('Todos (' + s.list.length + ')', 'who:', 'chip' + (!whoFilter ? ' on' : ''))}${ps.map((q) => `<button class="chip ${whoFilter === q ? 'on' : ''}" data-a="who:${esc(q)}">${esc(q)} (${s.list.filter((i) => i.who.includes(q)).length})</button>`).join('')}</div>`;
  const t = totals(), vis = s.list.filter((i) => !whoFilter || i.who.includes(whoFilter));
  h += `<div class="row"><small class="grow">${t.bought} de ${s.list.length} comprados${t.missing ? ` · ${t.missing} não achei` : ''}</small>${btn(hideDone ? 'Mostrar comprados' : 'Ocultar comprados', 'hideDone', 'ghost')}</div>`;
  const pend = vis.filter((i) => i.status === 0);
  for (const c of CATS) {
    const g = pend.filter((i) => catOf(i.name) === c);
    if (g.length) h += `<h2>${c} <span>${g.length}</span></h2>` + g.map(itemHTML).join('');
  }
  const miss = vis.filter((i) => i.status === 2);
  if (miss.length) h += `<h2>Não encontrados <span>${miss.length}</span></h2>` + miss.map(itemHTML).join('');
  const done = vis.filter((i) => i.status === 1);
  if (done.length && !hideDone) h += `<h2>Comprados <span>${done.length}</span></h2>` + done.map(itemHTML).join('');
  if (!pend.length && !miss.length) h += `<div class="empty"><big>🎉</big>Tudo comprado!</div>`;
  h += `<div class="row">${btn('✔ Finalizar feira', 'finish', 'primary grow')}</div><div class="row">${btn('Salvar lista', 'saveList')}${btn('Nova lista', 'new')}</div>`;
  return h + savedHTML();
}
const savedHTML = () => (s.saved.length ? '<h2>Listas salvas</h2>' + s.saved.map((l, k) => `<div class="card"><b>${esc(l.name)}</b> <small>· ${l.items.length} itens</small><div class="row">${btn('Usar', 'load:' + k, 'primary')}${btn('Excluir', 'delSaved:' + k, 'danger')}</div></div>`).join('') : '');

function ordersView() {
  let h = `<h2>Pedido recebido no WhatsApp</h2>
  <p class="mute" style="margin:0 0 8px">Copie a mensagem da família, cole aqui e eu separo os itens e quantidades. Dica: no Android, com o app instalado, use <b>Compartilhar → Minha Feira</b> direto do WhatsApp.</p>
  <textarea id="paste" placeholder="Cole aqui a lista (várias mensagens de uma vez também funcionam)">${esc(shareText)}</textarea>
  <div class="row"><input id="who" class="grow" list="whoNames" placeholder="Quem pediu? (ex.: Mãe)" value="${esc(store.get('feira-who') || '')}" autocomplete="off">${btn('Ler pedido', 'parse', 'primary')}</div>
  <datalist id="whoNames">${people().map((p) => `<option value="${esc(p)}">`).join('')}</datalist>`;
  if (draft) {
    h += `<div class="card preview"><b>Confira os itens (${draft.items.filter((x) => x.on).length} marcados)</b>`;
    h += draft.items.map((x, k) => `<div class="pv"><input type="checkbox" data-d="on" data-k="${k}" ${x.on ? 'checked' : ''} aria-label="Incluir ${esc(x.name)}">
      <div class="grow"><b>${esc(x.name)}</b>${x.known ? '' : ' <span class="badge new">novo</span>'}${x.who ? ` <span class="badge">${esc(x.who)}</span>` : ''}${x.typed !== x.name ? `<br><small>você escreveu “${esc(x.typed)}”</small>` : ''}</div>
      <input class="pq" data-d="qty" data-k="${k}" inputmode="decimal" value="${esc(String(x.qty).replace('.', ','))}">
      <select data-d="unit" data-k="${k}">${UNITS.map((u) => `<option ${x.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></div>`).join('');
    h += `<div class="row">${btn('Adicionar à lista', 'draftAdd', 'primary grow')}${btn('Substituir lista', 'draftReplace')}${btn('Cancelar', 'draftCancel', 'ghost')}</div></div>`;
  }
  const ps = people();
  if (s.list.length) {
    h += `<h2>Avisar a família</h2><div class="row">${btn('📤 Lista completa', 'waAll', 'primary')}${btn('Copiar', 'copyAll')}</div>`;
    if (ps.length) h += `<div class="row">${ps.map((p) => btn('Enviar para ' + esc(p), 'waWho:' + p)).join('')}</div>`;
  }
  return h;
}
function catalogView() {
  let h = `<input id="search" class="wide" type="search" placeholder="Buscar produto" value="${esc(search)}" autocomplete="off">
  <div class="chips">${['Todos', '★ Favoritos', ...CATS].map((x) => `<button class="chip ${catFilter === x ? 'on' : ''}" data-a="cat:${x}">${x}</button>`).join('')}</div>
  <form class="row" data-form="create"><input id="newName" class="grow" placeholder="Novo produto" autocomplete="off"><select id="newCat">${CATS.map((x) => `<option>${x}</option>`).join('')}</select><button class="primary">Criar</button></form>`;
  const items = s.catalog.filter((i) => (catFilter === 'Todos' || (catFilter === '★ Favoritos' ? s.fav.includes(i.name) : i.cat === catFilter)) && norm(i.name).includes(norm(search)));
  h += items.map((i) => `<div class="card row" style="margin:6px 0"><span class="grow"><b>${esc(i.name)}</b><br><small>${esc(i.cat)}</small></span>${btn(s.fav.includes(i.name) ? '★' : '☆', 'fav:' + i.name)}${btn(s.list.some((x) => norm(x.name) === norm(i.name)) ? '✓' : '＋', 'add:' + i.name, 'primary')}${btn('×', 'delCat:' + i.name, 'danger')}</div>`).join('') || '<div class="empty">Nada encontrado.</div>';
  return h;
}
function historyView() {
  const tot = s.history.reduce((v, x) => v + x.total, 0);
  let h = `<h2>${s.history.length} feiras <span>${money(tot)}</span></h2>`;
  const timed = s.history.filter((x) => x.trip && x.trip.start && x.trip.end > x.trip.start && intervals(x.trip).length >= 3);
  if (timed.length) {
    const e = estimate();
    h += `<div class="card"><b>⏱ Seu tempo na feira</b><br>Duração média: <b>${fmtDur(timed.reduce((v, x) => v + (x.trip.end - x.trip.start) / 1000, 0) / timed.length)}</b>${e.avg !== null ? ` · ritmo: <b>${fmtPace(e.avg)}</b> por item` : ''}<br><small>Baseado em ${timed.length} ${timed.length === 1 ? 'feira' : 'feiras'} com horários registrados.</small></div>`;
  }
  const dur = (x) => (x.trip && x.trip.start && x.trip.end > x.trip.start ? ` · ⏱ ${fmtDur((x.trip.end - x.trip.start) / 1000)}` : '');
  const all = summary(s.history.flatMap((x) => x.items));
  if (all.ref) h += `<div class="card savebox"><b>💰 Economia total vs Oba Hortifruti: ${money(all.save)}</b><br><small>Comparando ${all.compared} de ${all.bought} itens comprados (no Oba sairia ${money(all.ref)}; você pagou ${money(all.ref - all.save)}).</small></div>`;
  setTimeout(() => s.history.slice(0, 3).forEach((x) => fetchRefs(x.items.filter((i) => i.status === 1))), 0); // compara automaticamente as últimas feiras
  h += s.history.map((x, k) => { const sm = summary(x.items), ps = Object.keys(sm.per);
    return `<div class="card hist"><b>${esc(x.date)} — ${money(x.total)}${dur(x)}</b>
    <p>${sm.ref ? `No Oba sairia <b>${money(sm.ref)}</b> pelos ${sm.compared} itens comparados · 💰 economia <b>${money(sm.save)}</b>` : PRICE_FN ? (Date.now() - refFail < 60000 ? '<span class="warn2">⚠️ Não consegui consultar os preços do Oba agora. O servidor pode estar pausado ou sem sinal.</span>' : '<span class="mute">Comparando preços com o Oba…</span>') : ''}</p>
    ${ps.length ? '<div class="per">' + ps.map((w) => `<div><b>${w === ME ? '🙋 Eu' : esc(w)}:</b> ${moneyLine(sm, w)}</div>`).join('') + '</div>' : ''}
    <div class="row">${btn('Ver e editar itens', 'feira:' + k, 'primary')}${btn('Repetir esta lista', 'repeat:' + k)}${btn('Excluir', 'delHist:' + k, 'danger')}</div></div>`; }).join('') || '<div class="empty"><big>🧾</big>Nenhuma feira finalizada ainda.</div>';
  h += `<h2>Backup</h2><div class="row">${btn('Baixar backup', 'backup')}<label class="card" style="margin:0;padding:8px 12px">Restaurar arquivo <input id="restoreFile" type="file" accept="application/json"></label></div>`;
  return h;
}
function renderBar() {
  const bar = $('#bar');
  if (tab !== 'Lista' || !s.list.length) { bar.hidden = true; return; }
  const t = totals();
  bar.hidden = false;
  const sm = summary(s.list);
  bar.innerHTML = `<div class="nums"><div>Gasto<b>${money(t.spent)}</b>${sm.ref ? `<small class="save">💰 ${sm.save >= 0 ? money(sm.save) + ' vs Oba' : money(-sm.save) + ' a mais'}</small>` : ''}</div><div>Previsão<b>${money(t.est)}</b>${t.noPrice ? `<small>${t.noPrice} sem preço</small>` : ''}</div><button class="primary" data-a="faltaMuito">⏱ Falta muito?<small>${t.pending} ${t.pending === 1 ? 'item' : 'itens'}</small></button></div><progress max="${s.list.length}" value="${t.bought + t.missing}"></progress>`;
}
const HOW = [
  ['👪', 'Família monta o pedido', 'no link que você mandou (ou no WhatsApp)'],
  ['📤', 'Envia', 'chega aqui com aviso e o nome de quem pediu'],
  ['📥', 'Você junta os pedidos', 'vários pedidos viram uma lista só'],
  ['▶', 'Inicia o trajeto', 'o relógio começa · a família acompanha o progresso'],
  ['🛒', 'Compra', '✓ comprado · ✕ não achei · ⏱ Falta muito?', '➕ Chegou item novo? Aviso na hora, mesmo comprando'],
  ['✔', 'Finaliza', 'registra os preços · a família vê que você está voltando'],
  ['💾', 'Fica salvo', 'horários, preços, unidades e quantidades'],
];
function comoHTML() {
  return `<div class="backdrop" data-a="closeSheet"></div><div class="sheetbox" role="dialog" aria-modal="true" aria-label="Como funciona?">
  <div class="row"><b class="grow" style="font-size:20px">❓ Como funciona?</b>${btn('Fechar ✕', 'closeSheet', 'ghost')}</div>
  <ol class="flow">${HOW.map(([ic, t, d, note]) => `<li><div class="step-box"><span class="ic">${ic}</span><div><b>${t}</b><small>${d}</small></div></div>${note ? `<div class="side">${note}</div>` : ''}</li>`).join('')}
  <li class="loop">↺ Próxima feira já vem com unidade, quantidade e último preço</li></ol>
  <div class="row">${btn('Entendi', 'closeSheet', 'primary grow')}</div></div>`;
}
function finishHTML() {
  const t = totals(), now = Date.now(), started = s.trip.start;
  const noPrice = s.list.filter((i) => i.status === 1 && i.price === ''), left = s.list.filter((i) => i.status !== 1);
  let h = `<div class="backdrop" data-a="closeSheet"></div><div class="sheetbox" role="dialog" aria-modal="true" aria-label="Finalizar feira">
  <div class="row"><b class="grow" style="font-size:20px">✔ Finalizar feira</b>${btn('Voltar ✕', 'closeSheet', 'ghost')}</div>
  <div class="eta"><div><small>Gasto</small><b>${money(t.spent)}</b></div><div><small>Tempo</small><b>${started ? fmtDur((now - started) / 1000) : '—'}</b></div></div>
  <p class="mute" style="margin:4px 0">${t.bought} comprados${t.missing ? ` · ${t.missing} não achei` : ''}${t.pending ? ` · ${t.pending} não comprados` : ''}${started ? ` · ${clock(started)} → ${clock(now)}` : ''}</p>`;
  if (noPrice.length) {
    h += `<h2>Registrar preços <span>${noPrice.length}</span></h2><small class="mute">Preço por unidade. Pode deixar em branco.</small>`;
    h += noPrice.map((i) => { const sp = s.specs[norm(i.name)], last = sp && sp.price !== '' && sp.price != null && sp.unit === i.unit ? sp.price : null;
      return `<div class="row sheetitem"><span class="grow"><b>${esc(i.name)}</b> <small>${fq(i.qty)} ${esc(i.unit)}</small></span><input class="price" data-sp="${i.id}" inputmode="decimal" aria-label="Preço de ${esc(i.name)}" placeholder="${last !== null ? 'última ' + num(last).toFixed(2).replace('.', ',') : 'R$ / ' + esc(i.unit)}"></div>`; }).join('');
  }
  if (left.length) h += `<label class="card row" style="cursor:pointer"><input type="checkbox" data-s="carry" ${carryOver ? 'checked' : ''} style="width:24px;height:24px"><span class="grow">Manter na lista os ${left.length} que não comprei, para a próxima feira</span></label>`;
  return h + `<div class="row">${btn('💾 Salvar feira', 'confirmFinish', 'primary grow')}</div></div>`;
}
function shareHTML() {
  return `<div class="backdrop" data-a="closeSheet"></div><div class="sheetbox" role="dialog" aria-modal="true" aria-label="Família">
  <div class="row"><b class="grow" style="font-size:20px">👥 Família</b>${btn('Fechar ✕', 'closeSheet', 'ghost')}</div>
  <div class="card"><b>📝 Link de pedido</b><p class="mute" style="margin:4px 0 8px">Cada pessoa abre, escreve o nome e monta o pedido. Ele chega aqui com aviso. Ela <b>não vê nem edita</b> a sua lista.</p>
  ${SYNC ? `<div class="row">${btn('📤 Enviar no WhatsApp', 'famWa', 'primary grow')}${btn('Copiar link', 'famCopy')}</div>` : '<p class="mute">Precisa da sincronização com o Supabase.</p>'}</div>
  <div class="card"><b>📱 Outro celular seu</b><p class="mute" style="margin:4px 0 8px">Abre esta mesma lista (pede login). <b>Não envie para a família.</b></p><div class="row">${btn('Copiar link de acesso total', 'fullCopy')}</div></div>
  <div class="row">${btn('🔒 Sair deste aparelho', 'logout', 'danger')}</div></div>`;
}
function feiraHTML() {
  const x = s.history[feiraIdx];
  if (!x) return '<div class="backdrop" data-a="closeSheet"></div><div class="sheetbox"><div class="empty">Feira não encontrada.</div></div>';
  const sm = summary(x.items), ps = Object.keys(sm.per);
  const bought = x.items.filter((i) => i.status === 1), other = x.items.filter((i) => i.status !== 1);
  let h = `<div class="backdrop" data-a="closeSheet"></div><div class="sheetbox" role="dialog" aria-modal="true" aria-label="Feira">
  <div class="row"><b class="grow" style="font-size:20px">🧾 Feira de ${esc(x.date.split(',')[0])}</b>${btn('Fechar ✕', 'closeSheet', 'ghost')}</div>
  <div class="card savebox"><div>Você pagou <b>${money(sm.total)}</b> em ${sm.bought} itens</div>${sm.ref ? `<div>💰 Economia vs Oba: <b>${money(sm.save)}</b> <small>(${sm.compared} itens comparados; lá sairia ${money(sm.ref)})</small></div>` : ''}${(() => { const n = x.items.filter((i) => i.status === 1 && i.ref && !i.ref.off && !i.ref.none && ((i.ref.guess && !i.ref.manual) || !i.ref.exact)).length; return n ? `<div>⚠️ <b>${n}</b> ${n === 1 ? 'item' : 'itens'} com produto “parecido” ou unidade a conferir: toque em “ajustar” ou “Não comparar”.</div>` : ''; })()}
  ${ps.length ? '<div class="per">' + ps.map((w) => `<div><b>${w === ME ? '🙋 Eu' : esc(w)}:</b> ${moneyLine(sm, w)}</div>`).join('') + '</div>' : ''}</div>
  <div class="row">${btn('🔄 Atualizar preços do Oba', 'refAll:' + feiraIdx, 'ghost')}</div>
  <p class="mute" style="margin:4px 0">Mude preço, “para quem” e a comparação de cada item: os totais de cada pessoa se atualizam${feiraIdx === 0 ? ' e a família vê no link dela' : ''}.</p>`;
  h += bought.map((i) => `<div class="hitem"><div class="row" style="margin:0"><b class="grow">${esc(i.name)}</b><small>${fq(i.qty)} ${esc(i.unit)} ×</small><input class="price" data-hp="${i.id}" inputmode="decimal" aria-label="Preço de ${esc(i.name)}" value="${i.price === '' ? '' : esc(String(r2(num(i.price))).replace('.', ','))}" placeholder="R$"></div>
    ${i.note ? `<small class="note">💬 ${esc(i.note)}</small>` : ''}${whoChips(i)}${refHTML(i)}</div>`).join('');
  if (other.length) h += `<h2>Não comprados <span>${other.length}</span></h2>` + other.map((i) => `<div class="hitem mute">${['○', '✓', '✕'][i.status]} ${esc(i.name)} · ${fq(i.qty)} ${esc(i.unit)}${i.note ? ` · 💬 ${esc(i.note)}` : ''}</div>`).join('');
  return h + '</div>';
}
function renderAlerts() { // aviso de itens que outras pessoas adicionaram
  const el = $('#alerts');
  if (!alerts.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="alertbar" role="alert">${alerts.slice(-4).map((a) => `<div>${esc(a)}</div>`).join('')}${alerts.length > 4 ? `<small>+ ${alerts.length - 4} mais</small>` : ''}<div class="row">${btn('Ver na lista', 'seeAlerts', 'primary')}${btn('Ok, vi', 'clearAlerts')}</div></div>`;
}
function renderSheet() { // painel "Falta muito?"/"Como funciona?"/"Finalizar"
  const el = $('#sheet');
  el.hidden = !sheetOpen;
  document.body.classList.toggle('lock', sheetOpen);
  if (!sheetOpen) { el.innerHTML = ''; return; }
  if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // não atrapalha quem está digitando preço
  if (sheetMode === 'como') return void (el.innerHTML = comoHTML());
  if (sheetMode === 'finish') return void (el.innerHTML = finishHTML());
  if (sheetMode === 'share') return void (el.innerHTML = shareHTML());
  if (sheetMode === 'feira') { const box = el.querySelector('.sheetbox'), y = box ? box.scrollTop : 0; el.innerHTML = feiraHTML(); const nb = el.querySelector('.sheetbox'); if (nb) nb.scrollTop = y; return; }
  const t = totals(), e = estimate(), total = s.list.length, done = t.bought + t.missing, pct = total ? Math.round((done / total) * 100) : 0;
  const now = Date.now(), started = s.trip.start;
  let h = `<div class="backdrop" data-a="closeSheet"></div><div class="sheetbox" role="dialog" aria-modal="true" aria-label="Falta muito?">
  <div class="row"><b class="grow" style="font-size:20px">⏱ Falta muito?</b>${btn('Fechar ✕', 'closeSheet', 'ghost')}</div>`;
  if (!total) return void (el.innerHTML = h + '<div class="empty">A lista está vazia.</div></div>');
  h += `<div class="big">${e.pend.length ? `Faltam <b>${e.pend.length}</b> de ${total}` : '🎉 Tudo resolvido!'}</div>
  <progress class="progress" max="${total}" value="${done}"></progress>
  <div class="row"><span class="grow">${pct}% · ${t.bought} comprados${t.missing ? ` · ${t.missing} não achei` : ''}</span><span>${money(t.spent)}</span></div>`;
  if (e.pend.length) {
    h += `<div class="eta"><div><small>Tempo estimado</small><b>≈ ${fmtDur(e.sec)}</b></div><div><small>Termina por volta de</small><b>${clock(now + e.sec * 1000)}</b></div></div>`;
    const pace = [];
    if (e.today !== null) pace.push(`Hoje: ${fmtPace(e.today)} por item`);
    if (e.avg !== null) pace.push(`Sua média: ${fmtPace(e.avg)} por item (${e.trips} ${e.trips === 1 ? 'feira' : 'feiras'})`);
    h += `<p class="mute" style="margin:6px 0">${pace.length ? pace.join('<br>') : `Ainda estou aprendendo seu ritmo: contando ${fmtPace(DEFAULT_SEC)} por item.`}<br>${e.samples >= 3 ? 'A previsão considera cada seção (frutas, verduras…).' : 'Ao finalizar cada feira, a previsão fica mais precisa.'}</p>`;
  }
  if (SYNC) h += '<p class="mute" style="margin:4px 0">👪 A família acompanha este progresso pelo link de pedido.</p>';
  h += started ? `<p class="mute" style="margin:4px 0">Na feira há <b>${fmtDur((now - started) / 1000)}</b> (chegada às ${clock(started)}).</p>`
    : `<div class="row">${btn('▶ Iniciar trajeto', 'startTrip', 'primary grow')}</div><p class="mute" style="margin:0">Toque ao começar para o tempo contar desde o primeiro item.</p>`;
  if (s.trip.marks.length) h += `<div class="row">${btn('↩ Desfazer o último item marcado', 'undoLast', 'wide')}</div>`;
  if (e.pend.length) {
    h += '<h2>O que falta</h2>';
    for (const c of CATS) {
      const g = e.pend.filter((i) => catOf(i.name) === c);
      if (g.length) h += `<div class="mute" style="margin:8px 0 2px;font-size:14px">${c} · ${g.length}</div>` + g.map((i) => `<div class="row sheetitem">${btn('○', 'toggle:' + i.id, 'chk', `aria-label="Marcar ${esc(i.name)} como comprado"`)}<span class="grow"><b>${esc(i.name)}</b> <small>${fq(i.qty)} ${esc(i.unit)}${i.who.length ? ' · ' + esc(i.who.join(', ')) : ''}</small></span></div>`).join('');
    }
  } else h += `<div class="row">${btn('✔ Finalizar feira', 'finish', 'primary grow')}</div>`;
  el.innerHTML = h + '</div>';
}
function rerender() {
  const a = document.activeElement;
  if (noteId || (a && app.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) { renderBar(); renderSheet(); renderAlerts(); return; } // não atrapalha quem está digitando
  render();
}
function render() {
  const t = totals();
  $('#nav').innerHTML = [['Lista', '🛒', t.pending], ['Pedidos', '📥', 0], ['Catálogo', '📚', 0], ['Histórico', '🧾', 0]]
    .map(([n, ic, c]) => `<button class="${tab === n ? 'on' : ''}" data-a="tab:${n}"><span>${ic}</span>${n}${c ? `<i class="dot">${c}</i>` : ''}</button>`).join('');
  $('#names').innerHTML = s.catalog.map((c) => `<option value="${esc(c.name)}">`).join('');
  app.innerHTML = (notice ? `<div class="card">${esc(notice)}</div>` : '') + ({ Lista: listView, Pedidos: ordersView, Catálogo: catalogView, Histórico: historyView }[tab])();
  renderBar();
  renderSheet();
  renderAlerts();
}

/* ================= Eventos ================= */
const find = (id) => s.list.find((i) => i.id === id);
const go = (t) => { tab = t; catFilter = 'Todos'; search = ''; window.scrollTo(0, 0); };
function fromAction(a, v) {
  switch (a) {
    case 'tab': go(v); break;
    case 'cat': catFilter = v; break;
    case 'open': openId = openId === v ? null : v; break;
    case 'hideDone': hideDone = !hideDone; break;
    case 'feira': feiraIdx = +v; refEditId = null; sheetMode = 'feira'; sheetOpen = true; fetchRefs(s.history[+v].items.filter((i) => i.status === 1)); return false;
    case 'assign': { const j = v.indexOf(':'), i = findAny(v.slice(0, j)); if (!i) return false; toggleOwner(i, v.slice(j + 1)); afterHistEdit(i); break; }
    case 'assignNew': { const n = (prompt('Nome da pessoa') || '').trim().slice(0, 40); const i = findAny(v); if (!n || !i) return false; if (!s.names.includes(n)) s.names.push(n); toggleOwner(i, n); afterHistEdit(i); break; }
    case 'assignAll': case 'assignAllNew': {
      let n = v; if (a === 'assignAllNew') { n = (prompt('Nome da pessoa') || '').trim().slice(0, 40); if (!n) return false; if (!s.names.includes(n)) s.names.push(n); }
      const its = s.list.filter((i) => assignFor.includes(i.id)); if (!its.length) return false;
      const on = n === ME ? !its[0].who.length || its[0].who.includes(ME) : its[0].who.includes(n);
      its.forEach((i) => { const has = n === ME ? !i.who.length || i.who.includes(ME) : i.who.includes(n); if (has === on) toggleOwner(i, n); }); break;
    }
    case 'assignDone': assignFor = []; return false;
    case 'splitEq': { const i = findAny(v); if (!i) return false; delete i.shares; afterHistEdit(i); break; }
    case 'refEdit': {
      if (!v && refEditId) { const i = findAny(refEditId); refEditId = null; if (i && i.ref) { i.ref.manual = true; afterHistEdit(i); } break; } // "Pronto" = conferido
      refEditId = v || null; return false;
    }
    case 'refGet': { const i = findAny(v); if (i) fetchRefs([i], true); return false; }
    case 'refAll': fetchRefs(s.history[+v].items.filter((i) => i.status === 1), true); return false;
    case 'refOff': { const i = findAny(v); if (!i || !i.ref) return false; i.ref.off = !i.ref.off; afterHistEdit(i); break; }
    case 'refAlt': { const [id, k] = v.split(':'), i = findAny(id); if (!i || !i.ref || !i.ref.alts) return false;
      const alt = i.ref.alts[+k], rest = [i.ref, ...i.ref.alts].filter((x) => x !== alt).map(({ alts, basis, factor, manual, off, at, ...x }) => x);
      i.ref = { ...alt, exact: false, alts: rest.slice(0, 3), ...defaultConv(alt, i.unit), at: Date.now() }; afterHistEdit(i); break; }
    case 'note': noteId = v; return false; // abre (o cursor entra no campo logo após o desenho, no próprio toque)
    case 'noteDel': { const i = find(v); if (i) i.note = ''; noteId = null; break; }
    case 'faltaMuito': sheetMode = 'falta'; sheetOpen = true; return false;
    case 'como': sheetMode = 'como'; sheetOpen = true; return false;
    case 'who': whoFilter = v; return false;
    case 'seeAlerts': go('Lista'); return false;
    case 'clearAlerts': alerts = []; newIds.clear(); return false;
    case 'closeSheet': sheetOpen = false; return false;
    case 'startTrip': s.trip.start = Date.now(); break;
    case 'undoLast': {
      const last = [...s.trip.marks].sort((a, b) => b.t - a.t).map((m) => find(m.id)).find(Boolean);
      if (!last) return false;
      setStatus(last, 0); toast('Desfeito: ' + last.name); break;
    }
    case 'toggle': { const i = find(v); if (i) { setStatus(i, i.status === 1 ? 0 : 1); if (i.status === 1 && navigator.vibrate) navigator.vibrate(15); if (i.status === 1 && openId === v) openId = null; } break; }
    case 'missing': { const i = find(v); if (i) { setStatus(i, i.status === 2 ? 0 : 2); openId = null; } break; }
    case 'inc': case 'dec': {
      const i = find(v); if (!i) break;
      const st = stepOf(i.unit);
      i.qty = Math.max(st, Math.round((num(i.qty) + (a === 'inc' ? st : -st)) * 100) / 100);
      break;
    }
    case 'remove': s.list = s.list.filter((i) => i.id !== v); openId = null; break;
    case 'fav': s.fav = s.fav.includes(v) ? s.fav.filter((x) => x !== v) : [...s.fav, v]; break;
    case 'add': if (addItems([{ typed: v }])) toast('Adicionado: ' + v); break;
    case 'delCat': if (!confirm('Excluir "' + v + '" do catálogo?')) return false; s.catalog = s.catalog.filter((i) => i.name !== v); s.fav = s.fav.filter((i) => i !== v); break;
    case 'new': if (s.list.length && !confirm('Começar uma lista nova? A atual será guardada em "Listas salvas".')) return false;
      if (s.list.length) s.saved.push({ name: 'Rascunho ' + new Date().toLocaleString('pt-BR'), items: structuredClone(s.list) });
      s.list = []; s.trip = emptyTrip(); break;
    case 'saveList': { const n = prompt('Nome da lista', 'Feira ' + new Date().toLocaleDateString('pt-BR')); if (!n) return false; s.saved.push({ name: n, items: structuredClone(s.list) }); toast('Lista salva'); break; }
    case 'load': case 'repeat': {
      if (s.list.length && !confirm('Substituir a lista atual?')) return false;
      const src = (a === 'load' ? s.saved[+v] : s.history[+v]).items;
      s.list = src.map((i) => ({ ...structuredClone(i), id: uid(), status: 0, price: '', note: '' })); s.trip = emptyTrip(); go('Lista'); break;
    }
    case 'delSaved': if (!confirm('Excluir lista salva?')) return false; s.saved.splice(+v, 1); break;
    case 'delHist': if (!confirm('Excluir esta feira do histórico?')) return false; s.history.splice(+v, 1); break;
    case 'finish': if (!s.list.length) return false; sheetMode = 'finish'; sheetOpen = true; return false; // abre a tela de preços
    case 'confirmFinish': {
      if (!s.list.length) return false;
      const t = totals(), keep = carryOver ? s.list.filter((i) => i.status !== 1) : [];
      s.history.unshift({ date: new Date().toLocaleString('pt-BR'), total: t.spent, items: structuredClone(s.list), trip: { start: s.trip.start, end: Date.now(), marks: s.trip.marks } });
      for (const i of s.list) { // memoriza unidade, quantidade e último preço de cada produto comprado
        if (i.status !== 1) continue;
        const k = norm(i.name), old = s.specs[k] || {};
        s.specs[k] = { unit: i.unit, qty: num(i.qty) || 1, price: i.price !== '' ? num(i.price) : (old.unit === i.unit && old.price != null ? old.price : ''), date: Date.now() };
      }
      s.lastDone = { ...statusOf(s.list, 'done'), finishedAt: Date.now() }; // a família vê "terminou, está voltando"
      s.list = keep.map((i) => ({ ...structuredClone(i), id: uid(), status: 0, price: '', note: '' }));
      s.orders = {}; // pedidos desta feira não são mais editáveis
      s.trip = emptyTrip(); sheetOpen = false; alerts = []; newIds.clear(); go('Histórico');
      setTimeout(() => fetchRefs(s.history[0].items.filter((i) => i.status === 1)), 500);
      toast(keep.length ? `Feira guardada 🎉 · ${keep.length} itens ficaram para a próxima` : 'Feira guardada 🎉'); break;
    }
    case 'parse': {
      const text = $('#paste').value, who = $('#who').value.trim();
      store.set('feira-who', who);
      const items = parseOrder(text).map((x) => ({ ...x, who: x.who || who, ...resolve(x), on: true }));
      items.forEach((x) => { x.qty = draftQty(x); });
      if (!items.length) { toast('Não encontrei itens nesse texto'); return false; }
      shareText = text; draft = { items }; break;
    }
    case 'draftCancel': draft = null; break;
    case 'draftAdd': case 'draftReplace': {
      const sel = draft.items.filter((x) => x.on);
      if (!sel.length) { toast('Marque pelo menos um item'); return false; }
      if (a === 'draftReplace') { if (!confirm('Substituir a lista atual?')) return false; s.list = []; }
      const n = addItems(sel.map((x) => ({ typed: x.name, qty: num(x.qty) || 1, unit: x.unit, who: x.who })));
      draft = null; shareText = ''; go('Lista'); toast(n + ' itens na lista'); break;
    }
    case 'waAll': wa(messageFor(s.list, 'Feira Ceagesp')); return false;
    case 'waWho': wa(messageFor(s.list.filter((i) => i.who.includes(v)), 'Feira Ceagesp — pedido: ' + v, v)); return false;
    case 'copyAll': navigator.clipboard?.writeText(messageFor(s.list, 'Feira Ceagesp')).then(() => toast('Copiado!'), () => toast('Não consegui copiar')); return false;
    case 'backup': {
      const a2 = document.createElement('a');
      a2.href = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' }));
      a2.download = 'minha-feira-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a2.click(); return false;
    }
    case 'share': sheetMode = 'share'; sheetOpen = true; prepFamily(); return false;
    case 'logout': try { localStorage.removeItem('feira-auth'); sessionStorage.removeItem('feira-auth'); } catch { /* ok */ } location.reload(); return false;
    default: return false;
  }
  return true;
}
const copyText = (t, msg) => (navigator.clipboard ? navigator.clipboard.writeText(t).then(() => toast(msg), () => prompt('Copie o link', t)) : prompt('Copie o link', t));
async function prepFamily() { // registra o link da família assim que conecta, para o toque no botão ser instantâneo
  if (!SYNC || famReady) return famReady;
  try {
    if (!s.familyCode) { s.familyCode = uuid(); save(); }
    await rpc('feira_register_code', { p_room: room, p_code: s.familyCode });
    famReady = true;
  } catch (e) { console.warn('link da família:', e.message); }
  return famReady;
}
const famLink = () => { const u = new URL('pedido.html', location.href); u.search = ''; u.hash = s.familyCode; return u.href; };
async function famShare(a) {
  if (a === 'fullCopy') { copyText(location.origin + location.pathname + '#feira=' + room, 'Link de acesso total copiado'); return; }
  if (!SYNC) { toast('Precisa da sincronização com o Supabase'); return; }
  const waited = !famReady;
  if (waited && !(await prepFamily())) { toast('Sem conexão com o servidor: tente de novo em instantes'); return; }
  const link = famLink();
  if (a === 'famWa') {
    const url = 'https://wa.me/?text=' + encodeURIComponent('Oi! Monte seu pedido da feira por aqui: ' + link);
    if (waited) location.href = url; else window.open(url, '_blank'); // depois de esperar a rede, o navegador pode bloquear nova janela
  } else copyText(link, 'Link de pedido copiado');
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const i = b.dataset.a.indexOf(':');
  const a = i < 0 ? b.dataset.a : b.dataset.a.slice(0, i), v = i < 0 ? '' : b.dataset.a.slice(i + 1);
  notice = '';
  if (a !== 'note') noteId = null;
  if (a === 'closeSheet') refEditId = null; // tocar em outra coisa fecha o comentário (o texto já foi salvo)
  if (a === 'famWa' || a === 'famCopy' || a === 'fullCopy') { famShare(a); return; }
  const persist = fromAction(a, v);
  if (persist) save();
  render();
  if (a === 'note') { const el = app.querySelector(`[data-n="${v}"]`); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetOpen) { sheetOpen = false; renderSheet(); } });
document.addEventListener('submit', (e) => {
  const f = e.target.dataset.form;
  if (!f) return;
  e.preventDefault();
  if (f === 'note') { noteId = null; render(); return; }
  if (f === 'quick') {
    const el = $('#quick'), items = parseOrder(el.value);
    if (!items.length) return;
    const ids0 = new Set(s.list.map((i) => i.id));
    const n = addItems(items);
    assignFor = s.list.filter((i) => !ids0.has(i.id)).map((i) => i.id);
    el.value = ''; save(); render(); toast(n + (n === 1 ? ' item adicionado' : ' itens adicionados')); $('#quick')?.focus();
  }
  if (f === 'create') {
    const n = $('#newName').value.trim();
    if (!n) return;
    if (!s.catalog.some((c) => norm(c.name) === norm(n))) { s.catalog.push({ name: cap(n), cat: $('#newCat').value }); save(); toast('Produto criado'); }
    render();
  }
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.sh) { // quantidade de cada pessoa num item dividido
    const [id, enc] = t.dataset.sh.split('|'), i = findAny(id), o = decodeURIComponent(enc || '');
    if (i) { const os = owners(i); if (!i.shares) { i.shares = {}; os.forEach((x) => { i.shares[x] = r2(num(i.qty) / os.length); }); } i.shares[o] = Math.max(0, num(t.value)); afterHistEdit(i); save(); renderBar(); }
    return;
  }
  if (t.dataset.hp) { const i = findAny(t.dataset.hp); if (i) { i.price = t.value.trim() === '' ? '' : (num(t.value) || ''); afterHistEdit(i); save(); } return; }
  if (t.dataset.cf) { const i = findAny(t.dataset.cf); if (i && i.ref) { i.ref.factor = num(t.value); i.ref.manual = true; afterHistEdit(i); save(); renderBar(); } return; }
  if (t.dataset.n) { const i = find(t.dataset.n); if (i) { i.note = t.value.slice(0, 140); save(); } return; }
  if (t.dataset.sp) { const i = find(t.dataset.sp); if (i) { i.price = t.value.trim() === '' ? '' : (num(t.value) || ''); save(); } return; }
  if (t.id === 'search') { search = t.value; render(); const q = $('#search'); q.focus(); q.setSelectionRange(search.length, search.length); return; }
  if (t.dataset.f) { // editando item da lista sem perder o foco
    const i = find(t.dataset.id); if (!i) return;
    if (t.dataset.f === 'unit') { i.unit = t.value; if (i.ref && !i.ref.manual && !i.ref.none) Object.assign(i.ref, defaultConv(i.ref, i.unit)); save(); render(); return; }
    i[t.dataset.f] = t.dataset.f === 'price' && t.value.trim() === '' ? '' : (num(t.value) || (t.dataset.f === 'qty' ? 1 : ''));
    if (t.dataset.f === 'qty' && !num(t.value)) i.qty = 1;
    save(); renderBar();
  }
  if (t.dataset.d) { // pré-visualização do pedido
    const x = draft.items[+t.dataset.k];
    if (t.dataset.d === 'on') x.on = t.checked; else x[t.dataset.d] = t.dataset.d === 'qty' ? num(t.value) : t.value;
    if (t.dataset.d === 'on') render();
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.s === 'carry') carryOver = t.checked;
  if (t.dataset.cb) { const i = findAny(t.dataset.cb); if (i && i.ref) { const old = i.ref.basis; i.ref.basis = t.value; i.ref.manual = true; if (old !== t.value) i.ref.factor = t.value === 'kg' ? (i.unit === 'g' ? 0.001 : 1) : (i.unit === 'dúzia' ? 12 : 1); afterHistEdit(i); save(); render(); } return; }
  if (t.dataset.hp || t.dataset.cf || t.dataset.sh) { renderSheet(); render(); return; }
  if (t.dataset.f && t.dataset.f !== 'unit') { // redesenha só o item editado, sem tirar o foco do próximo campo
    const i = find(t.dataset.id), el = app.querySelector(`.item[data-id="${t.dataset.id}"]`);
    if (i && el) el.outerHTML = itemHTML(i); else render();
  }
  if (t.id === 'restoreFile' && t.files[0]) {
    t.files[0].text().then((txt) => {
      try {
        const o = JSON.parse(txt);
        if (!['catalog', 'fav', 'list', 'history', 'saved'].every((x) => Array.isArray(o[x]))) throw Error();
        if (confirm('Substituir TODOS os dados atuais pelo backup?')) { s = normalize(o); save(); render(); toast('Backup restaurado'); }
      } catch { alert('Arquivo de backup inválido'); }
    });
  }
});

/* ================= Tela sempre ligada na feira ================= */
let lock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && document.visibilityState === 'visible' && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch { lock = null; }
}
document.addEventListener('visibilitychange', () => { keepAwake(); if (document.visibilityState === 'visible') pull(); });
window.addEventListener('online', () => { pull(); });

/* ================= Login (trava de entrada) ================= */
// Só o código (hash) da senha fica no repositório. É uma trava de tela: impede o acesso casual,
// mas quem conhece o código-fonte consegue contorná-la; os dados em si são protegidos pelo link secreto da sala.
const AUTH_HASH = 'bdc33f74b0069c833b527f50c84b9b29fa59eb58a56d81ebf89c286f7833764b'; // gere outro com: node hash.mjs <login> <senha>
const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const authed = () => { try { return localStorage.getItem('feira-auth') === AUTH_HASH || sessionStorage.getItem('feira-auth') === AUTH_HASH; } catch { return false; } };
function showLogin(onOk) {
  const el = $('#login'), f = el.querySelector('form'), err = el.querySelector('.err');
  el.hidden = false; document.body.classList.add('locked');
  f.onsubmit = async (e) => {
    e.preventDefault(); err.textContent = '';
    let h = '';
    try { h = await sha(`feira-v1|${f.login.value.trim().toLowerCase()}|${f.senha.value}`); } catch { err.textContent = 'Este navegador não suporta o login (use o endereço https).'; return; }
    if (h === AUTH_HASH) {
      try { (f.lembrar.checked ? localStorage : sessionStorage).setItem('feira-auth', h); } catch { /* ok */ }
      el.hidden = true; document.body.classList.remove('locked'); onOk();
    } else { await new Promise((r) => setTimeout(r, 1000)); err.textContent = 'Login ou senha incorretos.'; f.senha.value = ''; f.senha.focus(); }
  };
  f.login.focus();
}

/* ================= Início ================= */
function boot() {
  if (params.get('feira')) history.replaceState(null, '', location.pathname + location.search); // não deixa o link secreto à vista
  const q = new URLSearchParams(location.search), shared = [q.get('title'), q.get('text'), q.get('url')].filter(Boolean).join('\n');
  if (shared) { // veio do "Compartilhar" do WhatsApp
    shareText = shared; tab = 'Pedidos';
    const items = parseOrder(shared).map((x) => { const r = { ...x, ...resolve(x), on: true }; r.qty = draftQty(r); return r; });
    if (items.length) draft = { items };
    history.replaceState(null, '', location.pathname);
  }
  if (!store.get('feira-how') && !shared && !s.list.length && !s.history.length) { store.set('feira-how', '1'); sheetMode = 'como'; sheetOpen = true; } // primeira vez: mostra como funciona
  render();
  status(SYNC ? 'Conectando…' : 'Modo local · só neste aparelho');
  keepAwake();
  setInterval(() => { if (sheetOpen && sheetMode === 'falta') renderSheet(); }, 30000); // atualiza tempo decorrido e previsão
  if (SYNC) {
    pull(); setInterval(() => { if (document.visibilityState === 'visible') pull(); }, 4000);
    setTimeout(publishStatus, 3000); setInterval(() => { if (s.trip.start) publishStatus(); }, 60000); // previsão da família se atualiza com o relógio
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  window.Feira = { parseOrder, resolve, publishStatus, get state() { return s; } }; // útil para testes
}
if (authed()) { document.body.classList.remove('locked'); boot(); } else showLogin(boot);
})();
