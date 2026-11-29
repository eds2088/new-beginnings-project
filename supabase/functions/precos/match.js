// Busca o produto mais parecido numa loja VTEX (Oba Hortifruti; Carrefour como reserva) e devolve preço + unidade.
// Usado pela Edge Function "precos" (Deno) e pelos testes locais (Node).
const STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'oba', 'kg', 'g', 'un', 'und', 'unidade', 'bem', 'querer', 'a', 'o', 'em', 'tipo', 'extra']);
const PROCESSED = /refrigerante|passata|cubos|lata\b|enlatad|sache|congelad|suco|polpa|molho|geleia|doce de|desidratad|chips|seca\b|seco\b|picad|pedaco|fatiad|em calda|pelad|cristaliz|liofiliz|farinha|tempero|sopa|creme|bolinho|biscoito|sorvete|iogurte|bebida|cha\b|nectar|refresco|xarope|conserva/;
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const tokens = (s) => norm(s).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((t) => t && !STOP.has(t) && !/^\d/.test(t)).map((t) => (t.length > 3 && t.endsWith('s') ? t.slice(0, -1) : t));
export function weightKg(name) { // "250g", "1,5kg", "3 kg", "440 G"
  const m = norm(name).match(/(\d+(?:[.,]\d+)?)\s*(kg|g)\b/);
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  return m[2] === 'kg' ? v : v / 1000;
}
export function score(query, p) {
  const q = tokens(query), n = tokens(p.productName), ns = new Set(n), qn = norm(query);
  if (!q.length) return -99;
  if (!ns.has(q[0]) && !n.some((x) => x.startsWith(q[0].slice(0, 4)))) return -99; // a 1ª palavra precisa bater
  let s = 0, hits = 0;
  for (const t of q) {
    if (ns.has(t)) { s += 10; hits++; }
    else if (t.length >= 4 && n.some((x) => x.startsWith(t.slice(0, 4)) || t.startsWith(x.slice(0, 4)))) { s += 5; hits++; }
  }
  s -= Math.max(0, n.length - q.length) * 1.5;
  const cat = norm((p.categories || [])[0] || ''), nm = norm(p.productName);
  if (cat.includes('hortifruti')) s += 12;
  if (PROCESSED.test(nm + ' ' + cat) && !PROCESSED.test(qn)) s -= 15;
  if (/organic/.test(nm) && !/organic/.test(qn)) s -= 4;
  if (/premium|importad/.test(nm) && !/premium|importad/.test(qn)) s -= 2;
  const off = (p.items && p.items[0] && p.items[0].sellers && p.items[0].sellers[0] && p.items[0].sellers[0].commertialOffer) || {};
  if (!off.Price) return -99;
  if (!off.AvailableQuantity) s -= 3;
  return s + hits;
}
export function toRef(store, host, p) {
  const it = p.items[0], off = it.sellers[0].commertialOffer;
  return {
    store, name: p.productName, url: `https://${host}/${p.linkText}/p`,
    price: off.Price, mu: it.measurementUnit === 'kg' ? 'kg' : 'un', mult: it.unitMultiplier || 1,
    wkg: it.measurementUnit === 'kg' ? null : weightKg(p.productName),
  };
}
const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36';
async function vtex(host, term) {
  const u = `https://${host}/api/catalog_system/pub/products/search?ft=${encodeURIComponent(term)}&_from=0&_to=24`;
  const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!r.ok) throw new Error(host + ' ' + r.status);
  return r.json();
}
export const STORES = [
  { store: 'Oba Hortifruti', host: 'www.obahortifruti.com.br' },
  { store: 'Carrefour', host: 'mercado.carrefour.com.br' },
];
// nomes populares → como a loja chama; e a variedade mais comum quando a pessoa não especifica
const ALIAS = { blueberry: 'mirtilo', 'blueberry gigantesca': 'mirtilo', laranja: 'laranja pera', limao: 'limao taiti', mexerica: 'mexerica ponkan', kiwi: 'kiwi verde' };
export async function findRef(raw) {
  const key = tokens(raw).join(' ');
  const name = ALIAS[key] || raw;
  const t = tokens(name);
  const tries = [...new Set([name, t.slice(0, 2).join(' '), t[0]].filter(Boolean))];
  for (const { store, host } of STORES) {
    for (const term of tries) {
      let res;
      try { res = await vtex(host, term); } catch { break; } // loja fora do ar/bloqueada: tenta a próxima
      const ranked = res.map((p) => ({ p, s: score(name, p) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
      if (ranked.length) {
        const best = toRef(store, host, ranked[0].p);
        best.alts = ranked.slice(1, 4).map((x) => toRef(store, host, x.p));
        best.exact = t.every((x) => tokens(best.name).includes(x)); // todas as palavras batem = mesmo produto; senão, "parecido"
        return best;
      }
    }
  }
  return null;
}
