// "Aparência e uso" (features 48–50): i18n dictionaries, summary tabs logic,
// flight share text, PWA manifest / icons / service worker rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extract, extractJs, extractHtml } from '../scripts/i18n-extract.mjs';
import en from '../public/js/locales/en.js';
import es from '../public/js/locales/es.js';
import { pickLocale, normalizeLocale, interpolate, placeholders, LOCALES } from '../public/js/lib/i18n-core.js';
import { summarize, scorer, sortToTab, TAB_SORT, shortDuration } from '../public/js/lib/summary.js';
import { offerShareText, whatsappUrl, route } from '../public/js/lib/offer-share.js';
import { render, png, svg } from '../scripts/build-icons.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ---------- i18n ---------- */

test('extractor reads t(), prefixed T() and data-i18n* attributes', () => {
  const js = "t('a.b', 'Olá {n}', {n}); T('x', \"Oi\"); t('dyn', `tem ${x}`); foo.t('no', 'x'); const T = (k) => t('mi.' + k);";
  assert.deepEqual(extractJs(js, 'mi.'), { 'a.b': 'Olá {n}', 'mi.x': 'Oi', dyn: null });
  const html = '<h1 data-i18n="h.t">Bora</h1><input data-i18n-placeholder="p.h" placeholder="digite"><label data-i18n-label="l.k">Rótulo<input></label><a data-i18n-aria="a.k" aria-label="Início">x</a>';
  assert.deepEqual(extractHtml(html), { 'h.t': 'Bora', 'p.h': 'digite', 'l.k': 'Rótulo', 'a.k': 'Início' });
});

test('every UI string has an en and es translation', () => {
  const all = extract();
  assert.ok(Object.keys(all).length > 700, 'dictionary covers the whole UI');
  const missingEn = Object.keys(all).filter(k => !(k in en));
  const missingEs = Object.keys(all).filter(k => !(k in es));
  assert.deepEqual(missingEn, [], 'missing en: run node scripts/i18n-extract.mjs --missing');
  assert.deepEqual(missingEs, [], 'missing es');
});

test('translations keep the same {placeholders} as the pt-BR text and are not empty', () => {
  const all = extract();
  const bad = [];
  for (const [k, pt] of Object.entries(all)) {
    if (pt == null) continue;
    for (const [name, d] of [['en', en], ['es', es]]) {
      if (!String(d[k] ?? '').trim()) bad.push(`${name} ${k}: empty`);
      else if (placeholders(d[k]).join() !== placeholders(pt).join()) bad.push(`${name} ${k}: ${placeholders(d[k])} vs ${placeholders(pt)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('locale choice: ?lang wins, then saved, default pt-BR (never the browser language)', () => {
  assert.equal(pickLocale('', null), 'pt-BR');
  assert.equal(pickLocale('?lang=en', 'es'), 'en');
  assert.equal(pickLocale('?lang=xx', 'es'), 'es');
  assert.equal(pickLocale('?v=1', 'EN-us'), 'en');
  assert.equal(pickLocale('', 'fr'), 'pt-BR');
  assert.equal(normalizeLocale('pt_br'), 'pt-BR');
  assert.equal(normalizeLocale('es-AR'), 'es');
  assert.deepEqual(LOCALES.map(l => l.code), ['pt-BR', 'en', 'es']);
  assert.equal(interpolate('{a} de {b} {c}', { a: 1, b: 2 }), '1 de 2 {c}');
});

/* ---------- summary tabs ---------- */

const offers = [
  { price: 3000, minutes: 900, stops: 1, currency: 'BRL' },
  { price: 2500, minutes: 1500, stops: 2, currency: 'BRL' },
  { price: 3400, minutes: 520, stops: 0, currency: 'BRL' },
  { price: NaN, minutes: 100, stops: 0 },
  { price: 2600, minutes: null, stops: null },
];

test('summarize picks best / cheapest / fastest', () => {
  const s = summarize(offers);
  assert.equal(s.cheapest.price, 2500);
  assert.equal(s.fastest.minutes, 520, 'offers without a price never win');
  const sc = scorer(offers.filter(o => Number.isFinite(o.price)));
  const best = offers.filter(o => Number.isFinite(o.price)).sort((a, b) => sc(a) - sc(b))[0];
  assert.equal(s.best, best);
  assert.deepEqual(summarize([]), { best: null, cheapest: null, fastest: null });
});

test('tabs map to #sort values and durations are short', () => {
  assert.deepEqual(TAB_SORT, { best: 'best', cheapest: 'price', fastest: 'duration' });
  assert.equal(sortToTab('duration'), 'fastest');
  assert.equal(sortToTab('bags'), null);
  assert.equal(shortDuration(515), '8h 35');
  assert.equal(shortDuration(600), '10h');
  assert.equal(shortDuration(45), '45 min');
  assert.equal(shortDuration(null), '');
});

/* ---------- share one flight ---------- */

test('flight share text (pt-BR fallback) and WhatsApp link', () => {
  const o = { airline: 'Copa Airlines', stops: 1, destination: 'MIA', segments: [{ from: 'GRU', to: 'PTY', depart: '2027-03-10 01:40' }, { from: 'PTY', to: 'MIA' }] };
  assert.equal(route(o), 'GRU → MIA');
  const txt = offerShareText(o, { url: 'https://voa.example/?v=1', price: 'R$ 2.994,00' });
  assert.match(txt, /✈️ GRU → MIA por R\$ 2\.994,00/);
  assert.match(txt, /Copa Airlines · 10\/03 01:40 · 1 conexão\(ões\)/);
  assert.match(txt, /https:\/\/voa\.example\/\?v=1$/);
  const ex = offerShareText({ kind: 'explore', name: 'Salvador', country: 'Brasil', date: '2027-03-10', back: '2027-03-17', stops: 0 }, { price: 'R$ 900' });
  assert.match(ex, /Salvador, Brasil por R\$ 900/);
  assert.match(ex, /10\/03\/2027 → 17\/03\/2027 · direto/);
  const tEn = (k, fb, v) => interpolate(en[k] ?? fb, v);
  assert.match(offerShareText(o, { price: 'R$1', t: tEn }), /GRU → MIA for R\$1/);
  assert.equal(whatsappUrl('a b&c'), 'https://wa.me/?text=a%20b%26c');
});

/* ---------- PWA ---------- */

test('manifest is valid and its icons exist (SVG + PNG, any + maskable)', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.webmanifest'), 'utf8'));
  assert.equal(m.lang, 'pt-BR');
  assert.equal(m.display, 'standalone');
  assert.ok(m.start_url && m.scope && m.name && m.short_name && m.theme_color && m.background_color);
  const purposes = new Set(m.icons.map(i => i.purpose));
  assert.ok(purposes.has('any') && purposes.has('maskable'));
  for (const i of m.icons) {
    const f = path.join(ROOT, 'public', i.src);
    assert.ok(fs.existsSync(f), i.src);
    if (i.type === 'image/png') {
      const b = fs.readFileSync(f);
      assert.equal(b.subarray(1, 4).toString(), 'PNG');
      const [w, h] = i.sizes.split('x').map(Number);
      assert.equal(b.readUInt32BE(16), w, i.src + ' width');
      assert.equal(b.readUInt32BE(20), h, i.src + ' height');
    }
  }
  assert.ok(m.icons.some(i => i.sizes === '192x192') && m.icons.some(i => i.sizes === '512x512'));
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.match(html, /<link rel="manifest" href="manifest.webmanifest">/);
  assert.match(html, /apple-touch-icon/);
});

test('icon rasterizer: maskable is full-bleed, "any" has transparent corners, PNG encodes', () => {
  const any = render(32), mask = render(32, { maskable: true });
  assert.equal(any[3], 0, 'corner transparent');
  assert.equal(mask[3], 255, 'maskable corner opaque');
  const center = (16 * 32 + 16) * 4;
  assert.equal(any[center + 3], 255);
  const p = png(32, any);
  assert.equal(p.readUInt32BE(16), 32);
  assert.match(svg(), /^<svg[^>]+viewBox="0 0 512 512"/);
});

function loadSW() {
  const handlers = {};
  const store = new Map();
  const cache = {
    async put(req, res) { store.set(typeof req === 'string' ? req : req.url, res); },
    async match(req) { return store.get(typeof req === 'string' ? req : req.url) || null; },
    async add() {},
  };
  let net = 'ok';
  const ctx = {
    self: { addEventListener: (t, fn) => { handlers[t] = fn; }, location: { origin: 'https://voa.example' }, skipWaiting() {}, clients: { claim() {} } },
    caches: { open: async () => cache, keys: async () => [], delete: async () => true },
    fetch: async req => { if (net === 'down') throw new TypeError('offline'); return { ok: true, type: 'basic', clone() { return this; }, url: req.url }; },
    URL, Request: class { constructor(u) { this.url = u; } }, Promise,
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8'), ctx);
  return { handlers, store, setNet: v => { net = v; } };
}

function fire(sw, url, { method = 'GET', mode = 'cors' } = {}) {
  let responded = null;
  sw.handlers.fetch({ request: { url, method, mode }, respondWith: p => { responded = p; } });
  return responded;
}

test('service worker never handles /api/*, caches the app shell network-first', async () => {
  const sw = loadSW();
  assert.equal(fire(sw, 'https://voa.example/api/search', { method: 'POST' }), null);
  assert.equal(fire(sw, 'https://voa.example/api/quota'), null, 'GET /api/* is not cached either');
  assert.equal(fire(sw, 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'), null, 'cross-origin untouched');
  assert.equal(fire(sw, 'https://voa.example/sw.js'), null);
  const res = await fire(sw, 'https://voa.example/css/app.css');
  assert.equal(res.ok, true);
  await new Promise(r => setTimeout(r, 0));
  assert.ok(sw.store.has('https://voa.example/css/app.css'));
  assert.ok(![...sw.store.keys()].some(k => k.includes('/api/')));
  sw.setNet('down');
  const cached = await fire(sw, 'https://voa.example/css/app.css');
  assert.equal(cached.url, 'https://voa.example/css/app.css', 'offline: served from cache');
  sw.store.set('./', { shell: true });
  assert.deepEqual(await fire(sw, 'https://voa.example/some/page', { mode: 'navigate' }), { shell: true }, 'offline navigation -> app shell');
});

test('noteKey: backend note is sent as a key the client can translate', async () => {
  const { noteKey, noteFor } = await import('../api/search.js');
  const cases = [
    [{ type: 'one', mode: 'normal' }, 'one'],
    [{ type: 'multi', mode: 'normal' }, 'multi'],
    [{ type: 'round', mode: 'normal' }, 'round'],
    [{ type: 'round', mode: 'world' }, 'explore'],
    [{ type: 'one', mode: 'br' }, 'explore'],
  ];
  for (const [b, k] of cases) {
    assert.equal(noteKey(b), k);
    assert.ok(noteFor(b).length > 10);
    assert.ok(en['note.' + k] && es['note.' + k], `note.${k} translated`);
  }
  assert.ok(en['note.cache'] && es['note.cache']);
});
