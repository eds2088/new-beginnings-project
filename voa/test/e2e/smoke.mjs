// Playwright smoke test (MOCK provider — never spends SerpApi quota).
//
//   npm run e2e                       starts VOA_MOCK=1 server.js on PORT (default 4173), runs, stops it
//   VOA_MOCK=1 PORT=4173 node server.js & node test/e2e/smoke.mjs   reuses a running server
//   E2E_BASE_URL=http://localhost:3000 node test/e2e/smoke.mjs      any running (mock!) server
//
// Checks at 360px and 1280px: page loads, a mocked search renders results,
// no console errors / page errors / failed requests, no horizontal scroll.
// At 1280px also: round trip -> "Consultar volta" -> restore, Explore Brasil,
// client filter, miles comparison. "Aparência e uso": theme, quota, tabs, skeletons, PWA, i18n.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Skip when collected by a plain `node --test` run (opt in with VOA_E2E=1).
if (process.env.NODE_TEST_CONTEXT && !process.env.VOA_E2E) {
  console.log('# e2e smoke skipped under node --test (use npm run e2e)');
  process.exit(0);
}

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.PORT) || 4173;
const BASE = process.env.E2E_BASE_URL || `http://localhost:${PORT}`;
const iso = days => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const OUT = iso(30), BACK = iso(37);

const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); else console.log('  ok -', msg); };

async function up() {
  try { return (await fetch(BASE + '/', { signal: AbortSignal.timeout(1000) })).ok; } catch { return false; }
}

async function startServer() {
  if (await up()) { console.log('Using running server at', BASE); return null; }
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, VOA_MOCK: '1', PORT: String(PORT), VOA_ACCESS_CODE: '', ALERT_MAX_DAILY: '50', SEATS_AERO_KEY: process.env.SEATS_AERO_KEY ?? 'mock' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', d => { log += d; });
  child.stderr.on('data', d => { log += d; });
  for (let i = 0; i < 50; i++) {
    if (await up()) return child;
    if (child.exitCode !== null) break;
    await new Promise(r => setTimeout(r, 100));
  }
  child.kill();
  throw new Error('Server did not start:\n' + log);
}

// External assets used by the site (Leaflet 1.9.4 on unpkg, OpenStreetMap tiles)
// are served locally so the test runs offline: test/vendor/leaflet-1.9.4/ is the
// exact published 1.9.4 build (the page checks it with SRI; leaflet.js is
// stored as leaflet.js.txt so plain `node --test` does not execute it).
const VENDOR = path.join(ROOT, 'test/vendor/leaflet-1.9.4');
const TILE = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#d7e8dc"/></svg>';
function offline(page, { blockCdn = false } = {}) {
  page.route('https://unpkg.com/leaflet@1.9.4/dist/**', r => {
    if (blockCdn) return r.abort('blockedbyclient');
    const file = r.request().url().split('/').pop();
    return r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': file.endsWith('.css') ? 'text/css' : 'text/javascript' }, body: fs.readFileSync(path.join(VENDOR, file.endsWith('.js') ? file + '.txt' : file)) });
  });
  page.route('https://tile.openstreetmap.org/**', r => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'image/svg+xml' }, body: TILE }));
}

function watch(page, opts) {
  offline(page, opts);
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => { if (!r.url().startsWith('data:')) errors.push('requestfailed: ' + r.url() + ' ' + r.failure()?.errorText); });
  page.on('response', r => { if (r.status() >= 400) errors.push(`http ${r.status()}: ${r.url()}`); });
  return errors;
}

async function noHorizontalScroll(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

// On phones the filters live in a bottom sheet: open it, run fn, close it.
async function withFilters(page, fn) {
  const fab = page.locator('#filters-fab');
  const mobile = await fab.isVisible();
  if (mobile) { await fab.click(); await page.waitForSelector('#filters.open', { state: 'visible' }); await page.waitForTimeout(300); }
  await fn();
  if (mobile) { await page.click('#filters-close'); await page.waitForFunction(() => !document.getElementById('filters').classList.contains('open')); }
}

async function search(page) {
  await page.click('#search');
  await page.waitForFunction(() => !document.getElementById('search').disabled && /resultados|indispon|inválid|Confira|Selecione/.test(document.getElementById('status').textContent), null, { timeout: 15000 });
}

/** Click a card action; on phones the secondary actions sit under the card's "⋯" button. */
async function cardAction(page, art, action) {
  const sel = `${art} [data-action="${action}"]`;
  if (!(await page.isVisible(sel)) && await page.isVisible(`${art} [data-act-more]`)) await page.click(`${art} [data-act-more]`);
  await page.click(sel);
}

async function viewport(browser, width) {
  console.log(`\n[${width}px]`);
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  const errors = watch(page);
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1', null, { timeout: 10000 });
  check(await page.title() === 'Voa | Buscador de viagens', 'title');
  check(await noHorizontalScroll(page), 'no horizontal scroll on load');

  // one-way GRU -> MIA
  await page.selectOption('#type', 'one');
  await page.fill('#legs .destination', 'MIA');
  await page.fill('#legs .date', OUT);
  await search(page);
  const n = await page.locator('#results article').count();
  check(n >= 5, `one-way results rendered (${n})`);
  check(/resultados encontrados/.test(await page.textContent('#status')), 'status shows count');
  check((await page.textContent('#results article:first-child .price')).includes('R$'), 'price formatted in BRL');
  check(await noHorizontalScroll(page), 'no horizontal scroll with results');

  if (width >= 1000) {
    // client-side filter
    await page.selectOption('#stops', '0');
    const direct = await page.locator('#results article').count();
    check(direct > 0 && direct < n, `nonstop filter narrows results (${direct}/${n})`);
    await page.selectOption('#stops', '99');

    // miles comparison prefill
    await page.click('#results article:first-child button.compare');
    check(+(await page.inputValue('#cash')) > 0, 'compare with miles fills cash price');

    // round trip + return leg
    await page.selectOption('#type', 'round');
    await page.fill('#back', BACK);
    await search(page);
    const ret = page.locator('#results article button.return').first();
    check(await ret.count() === 1, 'round trip shows "Consultar volta"');
    await ret.click();
    await page.waitForFunction(() => /opções de volta/.test(document.getElementById('status').textContent), null, { timeout: 15000 });
    check(await page.locator('#restore').count() === 1, 'return options listed with restore button');
    check(/Ida escolhida/.test(await page.textContent('#note')), 'note mentions chosen outbound');
    await page.click('#restore');
    check(await page.locator('#results article button.return').count() > 0, 'restore returns to outbound list');

    // Explore Brasil
    await page.selectOption('#mode', 'br');
    await search(page);
    const ex = await page.locator('#results article').count();
    check(ex >= 3, `Explore Brasil results (${ex})`);
    check(await page.locator('#results article button.detail').count() === ex, 'explore cards offer "Pesquisar este destino"');
    check(await noHorizontalScroll(page), 'no horizontal scroll after explore');
  }

  check(errors.length === 0, 'no console errors / failed requests' + (errors.length ? ':\n    ' + errors.join('\n    ') : ''));
  await page.close();
}

// "Busca mais fácil": autocomplete + metro, swap, calendar, passengers,
// share link + prefill, recent searches, geolocation, flexible dates and
// cheapest weekend (opt-in with "+N consultas" and a confirmation click).
async function easy(browser, width) {
  console.log(`\n[${width}px — busca mais fácil]`);
  const ctx = await browser.newContext({
    viewport: { width, height: 900 }, locale: 'pt-BR',
    geolocation: { latitude: -23.561, longitude: -46.656 }, permissions: ['geolocation'],
  });
  const page = await ctx.newPage();
  const errors = watch(page);
  const apiCalls = [];
  page.on('request', r => { const m = r.url().match(/\/api\/(\w+)/); if (m) apiCalls.push(m[1]); });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1', null, { timeout: 10000 });
  const chips = sel => page.$$eval(sel + ' .ap-chip', els => els.map(e => e.dataset.code));

  // autocomplete: accent-insensitive, metro group first, Enter picks it
  check((await chips('.leg-origin')).join() === 'GRU', 'origin starts as GRU chip');
  await page.click('#legs .destination');
  await page.keyboard.type('sao pa');
  await page.waitForSelector('.leg-destination .ap-opt');
  check(await page.getAttribute('.leg-destination .ap-opt >> nth=0', 'data-code') === 'SAO', 'autocomplete suggests "São Paulo — todos" first');
  check(await page.getAttribute('#legs .destination', 'aria-expanded') === 'true', 'combobox aria-expanded');
  await page.keyboard.press('Enter');
  check((await chips('.leg-destination')).join() === 'SAO', 'Enter adds SAO chip');
  // swap
  await page.click('.ap-swap');
  check((await chips('.leg-origin')).join() === 'SAO' && (await chips('.leg-destination')).join() === 'GRU', 'swap origin/destination');
  await page.click('.ap-swap');
  // free text resolves on blur; chip removal
  await page.click('.leg-destination .ap-x');
  await page.fill('#legs .destination', 'Miami');
  await page.click('h2');
  await page.waitForFunction(() => document.querySelector('.leg-destination .ap-chip')?.dataset.code === 'MIA', null, { timeout: 3000 }).catch(() => {});
  check((await chips('.leg-destination')).join() === 'MIA', 'typed "Miami" becomes MIA chip on blur');

  // calendar range selection (round trip)
  await page.click('#legs .dp-btn');
  check(await page.isVisible('#datepicker'), 'calendar opens');
  for (const d of [OUT, BACK]) {
    for (let i = 0; i < 6 && !(await page.locator(`#datepicker .dp-day[data-date="${d}"]`).count()); i++) await page.click('#datepicker .dp-next');
    await page.click(`#datepicker .dp-day[data-date="${d}"]`);
  }
  check(await page.inputValue('#legs .date') === OUT && await page.inputValue('#back') === BACK, 'calendar fills departure and return');
  check(!(await page.isVisible('#datepicker')), 'calendar closes after range');
  await page.click('#legs .dp-btn');
  await page.keyboard.press('Escape');
  check(!(await page.isVisible('#datepicker')), 'Esc closes calendar');

  // passengers popover
  await page.click('#pax-btn');
  await page.click('.pax-row[data-key="kids"] .step[data-step="1"]');
  await page.selectOption('select[data-kind="kids"]', '5');
  await page.click('.pax-row[data-key="babies"] .step[data-step="1"]');
  await page.click('.pax-done');
  check(await page.inputValue('#children') === '2', 'steppers update hidden children count');
  check(/2 adultos, 1 criança, 1 bebê/.test(await page.textContent('#pax-btn')), 'passenger summary');
  check(await noHorizontalScroll(page), 'no horizontal scroll with new controls');

  // search -> shareable URL + share bar + recent
  await search(page);
  check(await page.locator('#results article').count() >= 5, 'search with chips/calendar/passengers works');
  const url = new URL(page.url());
  check(url.searchParams.get('o') === 'GRU' && url.searchParams.get('d') === 'MIA' && url.searchParams.get('idades') === '5,0', 'URL encodes the search');
  check(/^https:\/\/wa\.me\/\?text=/.test(await page.getAttribute('#share-wa', 'href')), 'WhatsApp share link');
  await page.click('#share-copy');
  await page.waitForFunction(() => document.querySelector('#share-bar .share-msg')?.textContent);
  check(true, 'copy link gives feedback');
  check(await page.locator('#recent-searches .recent-chip').count() === 1, 'recent search saved');

  // shared link prefills (no automatic search)
  const before = apiCalls.filter(c => c === 'search').length;
  await page.goto(url.toString(), { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1');
  check((await chips('.leg-destination')).join() === 'MIA' && await page.inputValue('#back') === BACK, 'link prefills airports and dates');
  check(/2 adultos, 1 criança, 1 bebê/.test(await page.textContent('#pax-btn')), 'link prefills passengers');
  check(/Busca carregada/.test(await page.textContent('#status')), 'link does not search automatically');
  check(apiCalls.filter(c => c === 'search').length === before, 'no provider call on load');
  // one-click repeat from recent searches
  await page.click('#recent-searches .recent-chip');
  await page.waitForFunction(() => /resultados encontrados/.test(document.getElementById('status').textContent), null, { timeout: 15000 });
  check(true, 'recent search repeats with one click');

  // geolocation -> nearest airport
  await page.click('.ap-geo');
  await page.waitForSelector('.ap-near b');
  check((await chips('.leg-origin')).join() === 'CGH', 'nearest airport from geolocation (CGH)');
  await page.click('.ap-near [data-set="SAO"]');
  check((await chips('.leg-origin')).join() === 'SAO', '"Todos de São Paulo" suggestion');

  // flexible dates: cost shown, confirmation click, capped call
  await page.click('#flex-tools summary');
  check(/\+3 consultas/.test(await page.textContent('#flex-run')), 'flexible dates shows "+3 consultas"');
  const flexBefore = apiCalls.filter(c => c === 'flex').length;
  await page.click('#flex-run');
  check(apiCalls.filter(c => c === 'flex').length === flexBefore && /Confirmar/.test(await page.textContent('#flex-run')), 'first click only asks for confirmation');
  await page.click('#flex-run');
  await page.waitForSelector('.flex-cell', { timeout: 15000 });
  check(await page.locator('.flex-cell').count() === 3, 'flexible dates matrix (3 cells)');
  await page.click('.flex-cell.best');
  check(/Datas aplicadas/.test(await page.textContent('#status')), 'clicking a cell applies its dates');
  // cheapest weekend (estimate)
  check(/\+1 consulta/.test(await page.textContent('#cheap-weekend')), 'weekend tool shows "+1 consulta"');
  await page.click('#cheap-weekend');
  await page.click('#cheap-weekend');
  await page.waitForSelector('.cheap-row', { timeout: 15000 });
  check(/estimativa/.test(await page.textContent('#cheap-out')), 'cheapest weekend labeled "estimativa"');
  check(await noHorizontalScroll(page), 'no horizontal scroll with flexible tools');
  check(apiCalls.filter(c => c === 'flex').length === 1 && apiCalls.filter(c => c === 'cheapest').length === 1, 'exactly one call per confirmed tool');

  check(errors.length === 0, 'no console errors / failed requests' + (errors.length ? ':\n    ' + errors.join('\n    ') : ''));
  await ctx.close();
}

// "Preços e moedas": currency, conversion, group/per person, bags, card simulator,
// price insights chart, booking options (+1), month calendar (+N) and one-ways (+2).
async function prices(browser, width) {
  console.log(`\n[${width}px — preços e moedas]`);
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'pt-BR' });
  const page = await ctx.newPage();
  const errors = watch(page);
  const apiCalls = [];
  page.on('request', r => { const m = r.url().match(/\/api\/([\w-]+)/); if (m) apiCalls.push(m[1]); });
  const count = name => apiCalls.filter(c => c === name).length;
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1', null, { timeout: 10000 });

  check(await page.locator('#currency option').count() >= 14 && await page.inputValue('#currency') === 'BRL', 'currency selector (>= 14 currencies, BRL default)');
  check(!(await page.isVisible('#money-tools')) && !(await page.isVisible('#filters')), 'price panel and filters hidden before the first search');
  await page.selectOption('#type', 'one');
  await page.fill('#legs .destination', 'MIA');
  await page.fill('#legs .date', OUT);
  await search(page);
  check(await page.isVisible('#money-tools'), 'money tools panel visible after a search');
  await page.waitForSelector('#results article .pm-alt', { timeout: 5000 }).catch(() => {});
  check(/US\$/.test(await page.textContent('#results article:first-child .pm-alt').catch(() => '')), 'secondary currency (≈ US$) beside price');
  check(/\/pessoa/.test(await page.textContent('#results article:first-child .pm-split').catch(() => '')), 'group total and per person shown (2 adults)');
  check(await page.isVisible('#ins-box .lvl-badge') && /Faixa típica/.test(await page.textContent('#ins-box')), 'price level badge with typical range');
  check(await page.locator('#ins-box svg.price-chart path.pc-line').count() === 1, 'price history chart (inline SVG)');
  if (width >= 1000) {
    await page.locator('#ins-box svg.price-chart').scrollIntoViewIfNeeded();
    const box = await page.locator('#ins-box svg.price-chart').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    check(await page.isVisible('#pc-tip') && /R\$/.test(await page.textContent('#pc-tip')), 'chart hover tooltip');
  }

  // bags estimate
  await page.click('#mt-bags [data-bags="1"]');
  check(/estimativa/.test(await page.textContent('#results article:first-child .pm-bags').catch(() => '')), 'bags estimate on cards labeled "estimativa"');
  check(await page.locator('#sort option[value="bags"]').count() === 1, 'sort by price with bags');
  await page.click('#mt-bags [data-bags="0"]');
  check(await page.locator('#results .pm-bags').count() === 0, 'bags off removes estimate');

  // card simulator
  await cardAction(page, '#results article:first-child', 'card-sim');
  const simPrice = Number(await page.inputValue('#cs-price'));
  check(simPrice === Number(await page.$eval('#results article:first-child .price', el => el.textContent.replace(/[^\d,]/g, '').replace(',', '.'))), 'card simulator prefilled from the flight');
  await page.check('#cs-intl');
  await page.selectOption('#cs-n', '10');
  await page.fill('#cs-int', '0');
  const out = await page.textContent('#cs-out');
  check(/IOF \(3,5%\)/.test(out) && /10x/.test(out), 'card simulator: IOF 3,5% and 10x installments');

  // booking options (+1 consulta)
  const bk = page.locator('#results article:first-child [data-action="booking"]');
  check(/\+1 consulta/.test(await bk.textContent()), 'booking button shows "+1 consulta"');
  const s0 = count('search');
  await bk.click();
  await page.waitForSelector('#results article:first-child .bk-row', { timeout: 15000 });
  check(await page.locator('#results article:first-child .bk-row').count() === 4 && count('search') === s0 + 1, 'booking options: 4 sellers with exactly one call');
  check(await page.locator('#results article:first-child .bk-form[action^="https://www.google.com/"]').count() === 4, 'each seller opens Google booking redirect');
  await page.click('#results article:first-child [data-action="booking"]');
  await page.click('#results article:first-child [data-action="booking"]');
  check(count('search') === s0 + 1, 'reopening sellers does not spend another call');

  // currency switch: no automatic search, hint with +1 consulta
  const s1 = count('search');
  await page.selectOption('#currency', 'USD');
  check(count('search') === s1 && await page.isVisible('#money-hint') && /\+1 consulta/.test(await page.textContent('#money-hint')), 'changing currency only offers a refresh (+1 consulta)');
  await page.click('#money-refresh');
  await page.waitForFunction(() => document.querySelector('#results article .price')?.textContent.includes('US$'), null, { timeout: 15000 });
  check(true, 'results formatted in USD after refresh');
  check(/R\$/.test(await page.textContent('#results article:first-child .pm-alt').catch(() => '')), 'USD prices show ≈ R$');
  check(/US\$/.test(await page.textContent('label:has(#max)')), 'max price filter label follows currency');

  // round trip: month calendar (+4) and round trip vs one-ways (+2)
  await page.selectOption('#type', 'round');
  await page.fill('#back', BACK);
  await search(page);
  await page.click('#ptools summary');
  check(/\+4 consultas/.test(await page.textContent('#cal-run')), 'month calendar shows "+4 consultas"');
  await page.click('#cal-run');
  check(count('price-calendar') === 0 && /Confirmar/.test(await page.textContent('#cal-run')), 'calendar: first click only asks to confirm');
  await page.click('#cal-run');
  await page.waitForSelector('.heat-cal', { timeout: 15000 });
  check(await page.locator('.heat-cal button.hc-day').count() === 4 && await page.locator('.heat-cal .hc-day.best').count() >= 1, 'heat calendar with 4 sampled days');
  await page.click('.heat-cal .hc-day.best');
  check(/Datas aplicadas/.test(await page.textContent('#status')), 'clicking a calendar day applies its dates');
  check(/\+2 consultas/.test(await page.textContent('#ow-run')), 'one-ways comparison shows "+2 consultas"');
  await page.click('#ow-run');
  await page.click('#ow-run');
  await page.waitForSelector('.ow-verdict', { timeout: 15000 });
  check(/mais barat|mesmo preço/.test(await page.textContent('.ow-verdict')), 'round trip vs one-ways verdict');
  check(count('price-calendar') === 1 && count('oneways') === 1, 'exactly one call per confirmed tool');
  check(await noHorizontalScroll(page), 'no horizontal scroll with price tools');
  check(errors.length === 0, 'no console errors / failed requests' + (errors.length ? ':\n    ' + errors.join('\n    ') : ''));
  await ctx.close();

  if (width < 1000) {
    // rates unavailable -> graceful fallback (no conversion, message in panel)
    const ctx2 = await browser.newContext({ viewport: { width, height: 900 } });
    const p2 = await ctx2.newPage();
    const errs2 = watch(p2);
    await p2.route('**/api/rates**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await p2.goto(BASE + '/', { waitUntil: 'load' });
    await p2.waitForFunction(() => document.documentElement.dataset.voaReady === '1');
    await p2.selectOption('#type', 'one');
    await p2.fill('#legs .destination', 'MIA');
    await p2.fill('#legs .date', OUT);
    await search(p2);
    await p2.waitForFunction(() => /indisponível/.test(document.getElementById('rates-info').textContent), null, { timeout: 5000 }).catch(() => {});
    check(await p2.locator('#results .pm-alt').count() === 0 && /indisponível/.test(await p2.textContent('#rates-info')), 'rates unavailable: conversion hidden, panel explains');
    check(errs2.length === 0, 'no errors when rates are unavailable' + (errs2.length ? ':\n    ' + errs2.join('\n    ') : ''));
    await ctx2.close();
  }
}

// "Milhas": calculator (7 programs), values per thousand, wallet + reach filter,
// per-card verdict, accrual/estimates, deep links, simulator, real award prices
// (seats.aero mock when the server has SEATS_AERO_KEY; 501 explanation otherwise).
async function milesGroup(browser, width) {
  console.log(`\n[${width}px — milhas]`);
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'pt-BR' });
  const page = await ctx.newPage();
  const errors = watch(page);
  const apiCalls = [];
  page.on('request', r => { const m = r.url().match(/\/api\/([\w-]+)/); if (m) apiCalls.push(r.method() + ' ' + m[1]); });
  const count = name => apiCalls.filter(c => c === name).length;
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1', null, { timeout: 10000 });

  const progs = await page.$$eval('#mile-program option', os => os.map(o => o.textContent));
  check(progs.length === 7 && progs.some(p => /Azul Fidelidade \(ex-TudoAzul\)/.test(p)) && progs.some(p => /Avios/.test(p)), 'calculator lists 7 programs (TudoAzul → Azul Fidelidade)');
  await page.selectOption('#mile-program', 'smiles');
  check(await page.inputValue('#rate') === '18', 'program change loads its value per thousand');
  await page.fill('#miles', '50000');
  await page.fill('#tax', '100');
  await page.fill('#cash', '3000');
  check(/Use milhas/.test(await page.textContent('#mileResult')), 'calculator verdict "Use milhas"');
  await page.fill('#cash', '500');
  check(/Pague em dinheiro/.test(await page.textContent('#mileResult')), 'calculator verdict "Pague em dinheiro"');

  // values per thousand (persisted)
  await page.click('#mi-values summary');
  await page.fill('#mi-values [data-value="smiles"]', '20');
  check(await page.inputValue('#rate') === '20' && (await page.evaluate(() => JSON.parse(localStorage.getItem('voa:miles-values')).smiles)) === 20, 'editable value per thousand saved');
  await page.click('#mv-reset');
  check(await page.inputValue('#mi-values [data-value="smiles"]') === '18', 'restore suggested values');

  // simulator
  await page.click('#mi-sim summary');
  await page.fill('#sb-price', '70'); await page.fill('#sb-disc', '0'); await page.fill('#sb-bonus', '100'); await page.fill('#sb-qty', '10000');
  check(/R\$\s?35,00/.test(await page.textContent('#sb-out')) && /20\.000/.test(await page.textContent('#sb-out')), 'buy miles: R$ 70 + 100% bonus = R$ 35/mil');
  await page.fill('#st-cost', '36'); await page.fill('#st-ratio', '1'); await page.fill('#st-bonus', '80'); await page.fill('#st-pts', '20000');
  check(/R\$\s?20,00/.test(await page.textContent('#st-out')) && /36\.000/.test(await page.textContent('#st-out')), 'transfer points: 80% bonus = R$ 20/mil');

  // wallet
  await page.fill('#mi-wallet [data-wallet="smiles"]', '200000');
  await page.waitForFunction(() => /Smiles: 200 mil/.test(document.getElementById('mw-reach').textContent), null, { timeout: 3000 }).catch(() => {});
  check(/Smiles: 200 mil/.test(await page.textContent('#mw-reach')) && (await page.evaluate(() => JSON.parse(localStorage.getItem('voa:miles-wallet')).smiles)) === 200000, 'wallet balance saved and summarized');

  // search (one-way GRU -> MIA, 2 adults)
  await page.selectOption('#type', 'one');
  await page.fill('#legs .destination', 'MIA');
  await page.fill('#legs .date', OUT);
  await search(page);
  const n = await page.locator('#results article').count();
  const reach = await page.locator('#results .mi-pill.mi-reach').count();
  check(reach > 0 && /ao alcance/.test(await page.textContent('#mw-reach')), `"Dá com suas milhas" pills (${reach}/${n})`);
  await withFilters(page, () => page.check('#f-miles-reach'));
  check(await page.locator('#results article').count() === reach, 'filter "só ao alcance das minhas milhas"');
  await page.fill('#mi-wallet [data-wallet="smiles"]', '10000');
  await page.waitForFunction(() => !document.querySelector('#results .mi-pill.mi-reach'), null, { timeout: 3000 }).catch(() => {});
  check(await page.locator('#results article').count() === 0, 'small balance: nothing within reach');
  await page.fill('#mi-wallet [data-wallet="smiles"]', '200000');
  await withFilters(page, () => page.uncheck('#f-miles-reach'));
  await page.waitForFunction(n => document.querySelectorAll('#results article').length === n, n, { timeout: 3000 }).catch(() => {});

  // per-card verdict
  const card = page.locator('#results article').first();
  await cardAction(page, '#results article:first-child', 'miles-quote');
  await card.locator('[data-mq="miles"]').fill('20000');
  await card.locator('[data-mq="taxes"]').fill('100');
  check(/Use milhas/.test(await card.locator('.mi-verdict').textContent()) && /economia de/.test(await card.locator('.mi-verdict').textContent()), 'card verdict "Use milhas" with savings');
  check(await card.locator('.mi-pill.mi-use').count() === 1, 'card badge "Use milhas"');
  await card.locator('[data-mq="miles"]').fill('900000');
  check(/Pague em dinheiro/.test(await card.locator('.mi-verdict').textContent()) && await card.locator('.mi-pill.mi-cash').count() === 1, 'card verdict "Pague em dinheiro"');
  await page.selectOption('#sort', 'duration');
  await page.selectOption('#sort', 'price');
  check(await page.locator('#results .mi-pill.mi-cash').count() === 1, 'quote survives re-render');

  // accrual + estimates + deep links
  await card.locator('details.mi-more summary').click();
  const more = await card.locator('.mi-more').textContent();
  check(/Acúmulo estimado/.test(more) && /estimativa/.test(more) && /Quanto custaria em milhas/.test(more), 'card shows accrual and award estimate (estimativa)');
  const href = await card.locator('.mi-more a.mi-chip').first().getAttribute('href');
  check(/latamairlines\.com\/br\/pt\/oferta-voos\?.*origin=GRU.*destination=MIA.*redemption=true/.test(href), 'LATAM Pass deep link prefilled');
  check(/smiles\.com\.br.*originAirport=GRU.*destinAirport=MIA/.test(await page.getAttribute('#miles-links a.mi-chip:nth-child(2)', 'href')), 'panel deep link (Smiles) prefilled');

  // real award prices
  const st = await page.evaluate(() => fetch('/api/awards').then(r => r.json()));
  if (st.enabled) {
    const s0 = count('POST search');
    check(/não usa a franquia SerpApi/.test(await page.textContent('#mi-awards')), 'award search says it does not spend SerpApi quota');
    await page.click('#aw-run');
    await page.waitForSelector('#mi-awards .aw-row', { timeout: 15000 });
    check(await page.locator('#mi-awards .aw-row').count() >= 5 && count('POST awards') === 1 && count('POST search') === s0, 'seats.aero award results (1 call, no SerpApi)');
    await card.locator('[data-action="miles-use-award"]').first().click();
    check(+(await page.locator('#results article').first().locator('[data-mq="miles"]').inputValue()) > 0, '"usar no veredito" fills the card quote');
  } else {
    check(/SEATS_AERO_KEY/.test(await page.textContent('#mi-awards')), 'awards disabled: explanation shown');
  }
  check(await noHorizontalScroll(page), 'no horizontal scroll with miles UI');
  check(errors.length === 0, 'no console errors / failed requests' + (errors.length ? ':\n    ' + errors.join('\n    ') : ''));
  await ctx.close();

  // not configured: explanation + manual entry, no POST /api/awards
  const ctx2 = await browser.newContext({ viewport: { width, height: 900 } });
  const p2 = await ctx2.newPage();
  const errs2 = watch(p2);
  await p2.route('**/api/awards', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ enabled: false, provider: null, reason: 'Preços reais em milhas não estão ativados. Configure SEATS_AERO_KEY.' }) }));
  await p2.goto(BASE + '/', { waitUntil: 'load' });
  await p2.waitForFunction(() => document.documentElement.dataset.voaReady === '1');
  await p2.waitForSelector('#mi-awards .mi-off');
  check(/SEATS_AERO_KEY/.test(await p2.textContent('#mi-awards')) && /manual/i.test(await p2.textContent('#mi-awards')) && await p2.locator('#aw-run').count() === 0, 'awards not configured: explanation + manual entry');
  check(errs2.length === 0, 'no errors when awards are disabled' + (errs2.length ? ':\n    ' + errs2.join('\n    ') : ''));
  await ctx2.close();
}

// "Filtros": instant client-side filters, counter + clear, badges, bottom sheet on phones.
async function filtersGroup(browser, width) {
  console.log(`\n[${width}px — filtros]`);
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'pt-BR' });
  const page = await ctx.newPage();
  const errors = watch(page);
  let calls = 0;
  page.on('request', r => { if (/\/api\/search/.test(r.url())) calls++; });
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1', null, { timeout: 10000 });
  await page.selectOption('#type', 'one');
  await page.fill('#legs .destination', 'MIA');
  await page.fill('#legs .date', OUT);
  await search(page);
  const cards = () => page.locator('#results article').count();
  const n = await cards();
  check(n >= 6, `results for filters (${n})`);

  // 38 badges
  check(await page.locator('#results [data-badge="cheapest"]').count() === 1 &&
    await page.locator('#results article:first-child [data-badge="cheapest"]').count() === 1, 'badge "Mais barato" on the cheapest (first) card');
  check(await page.locator('#results [data-badge="fastest"]').count() >= 1 && /Mais rápido/.test(await page.textContent('#results')), 'badge "Mais rápido"');
  check(await page.locator('#results [data-badge="best"]').count() >= 1 && /Melhor custo-benefício/.test(await page.textContent('#results')), 'badge "Melhor custo-benefício"');
  check(await page.locator('#results [data-fx="switch"]').count() === 1, 'airport change flagged on the card');
  check(await page.locator('#results-toolbar #sort').count() === 1, 'sort lives in the results toolbar');

  const chip = id => page.click(`label:has(#${id})`);
  const chipN = id => page.textContent(`[data-n="${id}"]`).then(t => +t.replace(/\D/g, ''));
  const counter = () => page.locator('#filters .flt-head .flt-count').textContent();

  if (width < 700) {
    check(await page.isVisible('#filters-fab') && !(await page.isVisible('#filters')), 'phone: filters button visible, sheet closed');
    await page.click('#filters-fab');
    await page.waitForSelector('#filters.open', { state: 'visible' });
    await page.waitForTimeout(300);
    const box = await page.locator('#filters').boundingBox();
    check(box && box.y > 0 && box.x === 0 && Math.round(box.width) === width, 'bottom sheet opens full width from the bottom');
    check(await page.getAttribute('#filters', 'aria-modal') === 'true', 'sheet is a modal dialog');
    await chip('fp-noredeye');
    const nr = await chipN('fp-noredeye');
    check(await cards() === nr && nr < n, `"Sem madrugada" instant (${nr}/${n})`);
    check(await counter() === '1' && await page.textContent('#filters-fab .flt-count') === '1', 'counter badge = 1 (sheet + button)');
    check(new RegExp(`Ver ${nr} voos?`).test(await page.textContent('#filters-apply')), 'sheet footer "Ver N voos"');
    check(await noHorizontalScroll(page), 'no horizontal scroll with sheet open');
    await page.click('#filters-apply');
    await page.waitForFunction(() => !document.getElementById('filters').classList.contains('open'));
    await page.waitForTimeout(350);
    check(!(await page.isVisible('#filters')) && await page.isVisible('#filters-fab .flt-count'), 'sheet closes with "Ver N voos"; button keeps the counter');
    await page.click('#filters-fab');
    await page.waitForSelector('#filters.open', { state: 'visible' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.getElementById('filters').classList.contains('open'));
    check(true, 'Escape closes the sheet');
    await page.click('#rt-filters');
    await page.waitForSelector('#filters.open', { state: 'visible' });
    await page.waitForTimeout(300);
    await page.click('#filters-clear2');
    check(await cards() === n && await page.locator('#filters-fab .flt-count').isHidden(), '"Limpar" restores all results and hides the counter');
    await page.click('#filters-close');
    check(await noHorizontalScroll(page), 'no horizontal scroll after the sheet');
  } else {
    // 29 price range (dual slider)
    const prices = await page.$$eval('#results article .price', els => els.map(e => +e.textContent.replace(/[^\d,]/g, '').replace(',', '.')));
    await page.evaluate(() => {
      const box = document.getElementById('fp-price');
      const hi = box.querySelector('.dr-hi'), lo = box.querySelector('.dr-lo');
      hi.value = String(+hi.max - 3 * +hi.step); hi.dispatchEvent(new Event('input', { bubbles: true }));
      lo.value = String(+lo.min + +lo.step); lo.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const lim = await page.$eval('#fp-price', b => [+b.querySelector('.dr-lo').value, +b.querySelector('.dr-hi').value]);
    const inRange = prices.filter(p => p >= lim[0] && p <= lim[1]).length;
    check(await cards() === inRange && inRange < n, `price slider ${lim.join('–')} keeps ${inRange}/${n}`);
    check(/R\$/.test(await page.textContent('#fp-price .dr-hi-out')), 'slider shows formatted prices');
    check(await counter() === '1', 'counter = 1 after the slider');
    await page.click('#filters-clear');
    check(await cards() === n && await page.locator('#filters .flt-head .flt-count').isHidden(), '"Limpar filtros" resets the slider');

    // 31 airlines checklist + "só"
    const rows = await page.locator('#fp-airlines .fp-row').count();
    check(rows >= 5 && /a partir de R\$/.test(await page.textContent('#fp-airlines')), `airline checklist with counts and min price (${rows})`);
    await page.click('#fp-airlines [data-only="Copa Airlines"]');
    const copaN = await cards();
    check(copaN >= 1 && (await page.$$eval('#results article h3', h => h.every(x => /Copa/.test(x.textContent)))), `"só Copa" (${copaN})`);
    await page.click('#fp-airlines-all');
    await page.uncheck('#fp-airlines input[value="LATAM"]');
    check(await page.$$eval('#results article h3', h => h.every(x => !/LATAM/.test(x.textContent))) && await cards() < n, 'unchecking LATAM hides its flights');
    await page.click('#filters-clear');

    // 30 alliances
    const ow = await chipN('al-oneworld');
    await page.click('label:has(input[name="fp-alliance"][value="oneworld"])');
    check(await cards() === ow, `oneworld only (${ow})`);
    await page.click('label:has(input[name="fp-alliance"][value="star"])');
    check(await cards() === ow + await chipN('al-star'), 'oneworld + Star Alliance');
    await page.click('#filters-clear');

    // 32 connection airports
    const lays = await page.$$eval('#fp-layovers input', i => i.map(x => x.value));
    check(lays.includes('PTY') && /Tocumen/.test(await page.textContent('#fp-layovers')), `connection airports listed with names (${lays.join(',')})`);
    await page.uncheck('#fp-layovers input[value="PTY"]');
    check(!/PTY →/.test(await page.textContent('#results')) && await cards() < n, 'unchecked PTY hides its connections');
    await page.click('#filters-clear');

    // 33 layover min/max
    await page.evaluate(() => {
      const lo = document.querySelector('#fp-lay .dr-lo');
      lo.value = String(+lo.min + 4 * 15); lo.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const minLay = await page.$eval('#fp-lay .dr-lo', i => +i.value);
    const lv = await cards();
    check(lv < n && /\dh/.test(await page.textContent('#fp-lay .dr-lo-out')), `min layover ${minLay} min (${lv}/${n})`);
    await page.click('#filters-clear');

    // 34 airport change / red-eye
    await chip('fp-noswitch');
    check(await cards() === n - 1 && await page.locator('#results [data-fx="switch"]').count() === 0, '"Sem troca de aeroporto"');
    await chip('fp-noswitch');
    await chip('fp-noredeye');
    check(await page.locator('#results [data-fx="redeye"]').count() === 0 && await cards() === await chipN('fp-noredeye'), '"Sem madrugada"');
    await chip('fp-noredeye');

    // 35 CO2
    await chip('fp-co2below');
    const below = await cards();
    check(below === await page.locator('#results [data-fx="co2"].fx-good').count() && below < n, `CO₂ below typical (${below})`);
    await chip('fp-co2below');
    await page.click('.fp-group[data-g="co2"] > summary');
    await page.$eval('#fp-co2max', i => { i.value = '450'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    const kgOk = await page.$$eval('#results [data-fx="co2"]', els => els.every(e => +e.textContent.match(/(\d+) kg/)[1] <= 450));
    check(kgOk && await cards() < n && /até 450 kg/.test(await page.textContent('#fp-co2max-out')), 'CO₂ max kg');
    await page.click('#filters-clear');

    // 36 comfort
    await page.click('.fp-group[data-g="comfort"] > summary');
    await chip('fp-wifi');
    const wifi = await cards();
    check(wifi === await chipN('fp-wifi') && wifi < n, `Wi-Fi on every leg (${wifi})`);
    await page.selectOption('#fp-legroom', '81');
    check(await cards() === 0 && /^0 de/.test(await page.textContent('#status')), 'legroom ≥ 81 cm: none in the mock');
    await page.click('#filters-clear');

    // 37 bag included (unknown kept unless strict)
    await page.click('.fp-group[data-g="bags"] > summary');
    check(await page.isDisabled('#fp-bagstrict'), 'strict mode only with the bag filter');
    await chip('fp-bag');
    check(await cards() === n, 'bag filter keeps "não informado" when not strict');
    await page.check('#fp-bagstrict');
    check(await cards() === 1 && await page.locator('#results [data-fx="bag"].fx-good').count() === 1, 'strict: only the fare with checked bag included');
    check(+(await counter()) === 1, 'counter counts the bag filter once');

    // several filters at once + counter + clear
    await chip('fp-noredeye');
    await page.selectOption('#stops', '0');
    check(await counter() === '3', 'counter = 3 (bag + madrugada + stops): ' + await counter());
    await page.click('#filters-clear');
    check(await cards() === n && await page.inputValue('#stops') === '99' && !(await page.isChecked('#fp-bag')), '"Limpar filtros" resets panel and core filters');
    check(await page.inputValue('#sort') === 'price', 'clear keeps the sort');
  }
  check(calls === 1, `filters never call the provider (${calls} search call)`);
  check(errors.length === 0, 'no console errors / failed requests' + (errors.length ? ':\n    ' + errors.join('\n    ') : ''));
  await ctx.close();
}

// "Resultados e informações" (39-47): timeline, logos, +1 / time zone,
// comparator, favorites, CSV / print, map, destination panel, price alerts.
async function resultsInfo(browser, width) {
  console.log(`\n[${width}px — resultados e informações]`);
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'pt-BR', acceptDownloads: true });
  await ctx.addInitScript(() => { window.__prints = 0; window.print = () => { window.__prints++; }; });
  const page = await ctx.newPage();
  const errors = watch(page);
  const calls = [];
  page.on('request', r => { const m = r.url().match(/\/api\/([\w-]+)/); if (m) calls.push(m[1] + ':' + r.method()); });
  const searches = () => calls.filter(c => c.startsWith('search:')).length;
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1', null, { timeout: 10000 });
  await page.selectOption('#type', 'one');
  await page.fill('#legs .destination', 'MIA');
  await page.fill('#legs .date', OUT);
  await search(page);
  const n = await page.locator('#results article').count();

  // 39 timeline / 40 logos / 41 +1 and time zone
  check(await page.locator('#results article .itin').count() === n, `timeline on every flight (${n})`);
  const bar = await page.$$eval('#results article:first-child .itin-bar > span', els => els.map(e => [e.className, parseFloat(e.style.flexGrow)]));
  check(bar.length === 3 && bar[0][0] === 'itin-seg' && bar[1][0].startsWith('itin-lay') && bar[0][1] > bar[1][1], 'proportional bars: flight, layover, flight');
  check(/\d{2}:\d{2}/.test(await page.textContent('#results article:first-child .itin-end')) && /GRU/.test(await page.textContent('#results article:first-child .itin-ends')), 'times and airport codes');
  check(await page.locator('#results .itin-plus').count() > 0 && /\+1/.test(await page.textContent('#results .itin-plus >> nth=0')), '"+1" arrival marker');
  check(/Miami está 2 h atrás de São Paulo|Miami está 1 h atrás de São Paulo/.test(await page.textContent('#results article:first-child .itin-tz')), 'time-zone difference note');
  check(await page.locator('#results article .offer-title .al-logo').count() === n, 'airline logo on every card');
  const initials = await page.$eval('#results article:first-child .offer-title .al-logo', el => { el.querySelector('img')?.remove(); return getComputedStyle(el, '::before').content; });
  check(/"[A-Z✈]{1,2}"/.test(initials), `logo fallback shows initials (${initials})`);
  check(await page.locator('#results article:first-child details.seg-details').count() === 1, 'segment details kept (collapsed)');

  // 42 compare (cap 4)
  const cmp = i => cardAction(page, `#results article:nth-child(${i})`, 'cmp-toggle');
  await cmp(1);
  check(await page.isVisible('#compare-tray') && await page.isDisabled('#cmp-open'), 'tray appears; needs 2 to compare');
  await cmp(2);
  check(await page.getAttribute('#results article:nth-child(2) [data-action="cmp-toggle"]', 'aria-pressed') === 'true', 'toggle pressed state');
  await page.click('#cmp-open');
  await page.waitForSelector('#cmp-dialog[open]');
  check(await page.locator('#cmp-dialog thead th').count() === 3, 'comparison table with 2 flights');
  check(await page.locator('#cmp-dialog tbody tr:first-child .cmp-best').count() === 1, 'cheapest price highlighted');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'no page scroll with comparison open');
  await page.keyboard.press('Escape');
  check(!(await page.isVisible('#cmp-dialog')), 'Esc closes comparison');
  for (const i of [3, 4, 5]) await cmp(i);
  check(await page.locator('#compare-tray .cmp-chip').count() === 4 && /até 4/.test(await page.textContent('#toasts')), 'max 4 flights, with a toast');
  check(await page.isVisible('#compare-tray .cmp-chip >> nth=0 >> .al-logo') && await page.isVisible(`#compare-tray .cmp-chip >> nth=0 >> ${width <= 700 ? '.cmp-time' : '.cmp-label'}`), 'each tray chip shows its airline logo and flight (time on phones)');
  await page.click('#cmp-clear');
  check(await page.isHidden('#compare-tray'), '"Limpar" empties the tray');

  // 43 favorites (persist across reload)
  await cardAction(page, '#results article:first-child', 'fav');
  check(await page.isVisible('#favorites') && await page.locator('#favorites .fav-item').count() === 1, 'favorite saved in the panel');
  check((await page.textContent('#fav-shortcut')).includes('1'), 'header shortcut ★ 1');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1');
  check(await page.locator('#favorites .fav-item').count() === 1, 'favorite survives reload (localStorage)');
  const before = searches();
  await page.click('#favorites [data-fav-act="rerun"]');
  await page.waitForFunction(() => /resultados encontrados/.test(document.getElementById('status').textContent), null, { timeout: 15000 });
  check(searches() === before + 1, '"Refazer busca" = exactly 1 search');
  check(await page.getAttribute('#results article:first-child [data-action="fav"]', 'aria-pressed') === 'true', 'saved flight starred in new results');

  // 44 CSV / print
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exp-csv')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  const lines = csv.trim().split(/\r\n/);
  check(/^voa-GRU-MIA-\d{4}-\d{2}-\d{2}\.csv$/.test(dl.suggestedFilename()) && lines.length === n + 1 && lines[0].includes('Origem;Destino'), `CSV download (${dl.suggestedFilename()}, ${lines.length - 1} rows)`);
  await page.click('#exp-pdf');
  check(await page.evaluate(() => window.__prints) === 1 && /GRU → MIA/.test(await page.textContent('#print-head')), 'print / PDF with summary header');
  await page.emulateMedia({ media: 'print' });
  check(await page.isHidden('#search-panel') && await page.isVisible('#results article:first-child') && await page.isHidden('#results article:first-child .actions'), 'print stylesheet shows only results');
  await page.emulateMedia({ media: 'screen' });

  // 46 destination panel (Open-Meteo mock + reference data)
  await page.waitForSelector('#destino .ds-grid', { timeout: 10000 });
  const ds = await page.textContent('#destino');
  check(/Sobre Miami/.test(ds) && /Visto obrigatório/.test(ds) && /fontes oficiais/i.test(ds) && /UTC−[45]/.test(ds) && /Tipo A, B/.test(ds), 'destination panel: visa, time zone, plugs, disclaimer');
  check(/estimativa/.test(ds) && await page.locator('#destino .ds-days li').count() >= 5, 'weather days (climate labeled estimativa)');

  // 47 alerts: create (free), check now (+1, confirmed), delete
  const s0 = searches(), a0 = calls.length;
  await page.click('#al-new');
  await page.waitForSelector('#al-dialog[open]');
  check(/1 consulta da franquia/.test(await page.textContent('#al-dialog')) && await page.isDisabled('#al-dialog input[value="telegram"]'), 'alert dialog shows cost; unconfigured channels disabled');
  await page.fill('#al-target', '99999');
  await page.click('#al-save');
  await page.waitForSelector('#alerts .al-item');
  check(await page.isVisible('#alerts') && /Ativo/.test(await page.textContent('#alerts')), 'alert created and listed');
  await page.click('#alerts [data-al="check"]');
  check(/Confirmar/.test(await page.textContent('#alerts [data-al="check"]')), '"Verificar agora" asks for confirmation');
  await page.click('#alerts [data-al="check"]');
  await page.waitForFunction(() => /Meta atingida/.test(document.getElementById('alerts').textContent), null, { timeout: 15000 });
  check(/chegou a/.test(await page.textContent('#alerts .al-banner')), 'triggered alert visible on the site');
  check(searches() === s0 && calls.slice(a0).filter(c => c === 'alerts:POST').length === 2, 'alerts never call /api/search directly');
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#alerts .al-item', { timeout: 10000 });
  check(true, 'alerts reload from the server with the browser token');
  await page.click('#alerts [data-al="delete"]');
  await page.waitForFunction(() => document.getElementById('alerts').hidden);
  check(true, 'alert deleted');

  // 45 map of Explore results + click to search a destination
  await page.selectOption('#mode', 'br');
  await search(page);
  const ex = await page.locator('#results article').count();
  await page.waitForSelector('#map .leaflet-container', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll('#map .mp-pin').length > 0);
  check(await page.locator('#map .mp-pin').count() === ex && await page.locator('#map .mp-pin.cheap').count() >= 1, `Leaflet map with ${ex} price markers`);
  check(/OpenStreetMap/.test(await page.textContent('#map .leaflet-control-attribution')), 'OSM attribution');
  const s1 = searches();
  await page.click('#map .mp-pin.cheap');
  await page.waitForSelector('#map .leaflet-popup .mp-go');
  check(/\+1 consulta/.test(await page.textContent('#map .leaflet-popup')), 'marker card shows the cost');
  await page.click('#map .leaflet-popup .mp-go');
  await page.waitForFunction(() => /resultados encontrados/.test(document.getElementById('status').textContent) && !document.querySelector('#results article .detail'), null, { timeout: 15000 });
  check(searches() === s1 + 1 && await page.isHidden('#map'), 'map click searches that destination (1 search)');
  check(await noHorizontalScroll(page), 'no horizontal scroll');
  check(errors.length === 0, 'no console errors / failed requests' + (errors.length ? ':\n    ' + errors.join('\n    ') : ''));
  await ctx.close();

  if (width < 700) {
    // CDN blocked: simplified SVG map still works
    const ctx2 = await browser.newContext({ viewport: { width, height: 900 } });
    const p2 = await ctx2.newPage();
    const errs = watch(p2, { blockCdn: true });
    await p2.goto(BASE + '/', { waitUntil: 'load' });
    await p2.waitForFunction(() => document.documentElement.dataset.voaReady === '1');
    await p2.selectOption('#type', 'one');
    await p2.selectOption('#mode', 'br');
    await p2.fill('#legs .date', OUT);
    await search(p2);
    await p2.waitForSelector('#map .map-fallback .mp-pin', { timeout: 15000 });
    await p2.click('#map .mp-pin.cheap');
    check(await p2.isVisible('#map .mp-float .mp-go'), 'fallback map (CDN blocked) with clickable prices');
    check(await noHorizontalScroll(p2), 'no horizontal scroll with fallback map');
    const unexpected = errs.filter(e => !/unpkg\.com|Failed to load resource/.test(e));
    check(unexpected.length === 0, 'only the blocked CDN failed' + (unexpected.length ? ':\n    ' + unexpected.join('\n    ') : ''));
    await ctx2.close();
  }
}

// "Aparência e uso" (48 redesign + dark mode, 49 PWA, 50 i18n + quota counter)
async function appearance(browser, width) {
  console.log(`\n[${width}px — aparência e uso]`);
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: 'light' });
  const page = await ctx.newPage();
  const errors = watch(page);
  const apiCalls = [];
  page.on('request', r => { const m = r.url().match(/\/api\/([\w-]+)/); if (m) apiCalls.push(m[1]); });
  const count = name => apiCalls.filter(c => c === name).length;
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1');

  // 50 — quota counter in the header (GET /api/quota, no SerpApi cost)
  await page.waitForSelector('#quota-pill:not([hidden])', { timeout: 10000 });
  const usedOf = async () => +(await page.getAttribute('#quota-pill', 'aria-label')).match(/^(\d+)/)[1];
  check(/^\d+ de 250 consultas usadas este mês$/.test(await page.getAttribute('#quota-pill', 'aria-label')), 'header: "X de 250 consultas usadas este mês"');
  const used0 = await usedOf();
  await page.click('#quota-pill');
  check(await page.isVisible('#quota-panel') && /Restam \d+ consultas/.test(await page.textContent('#quota-panel')) && /simulado/.test(await page.textContent('#quota-panel')), 'quota panel: searches left + mock label');
  await page.keyboard.press('Escape');
  check(await page.isHidden('#quota-panel'), 'Esc closes the quota panel');

  // 48 — design tokens, theme toggle (auto -> light -> dark), saved and applied before paint
  check(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c-primary').trim() !== ''), 'design tokens on :root');
  check(await page.getAttribute('html', 'data-theme') === 'light' && await page.getAttribute('#theme-toggle', 'data-pref') === 'auto', 'theme follows the system (light) by default');
  const bgLight = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.click('#theme-toggle'); // auto -> light
  await page.click('#theme-toggle'); // light -> dark
  check(await page.getAttribute('html', 'data-theme') === 'dark' && await page.evaluate(() => JSON.parse(localStorage.getItem('voa:theme'))) === 'dark', 'manual dark mode saved');
  check(await page.evaluate(() => getComputedStyle(document.body).backgroundColor) !== bgLight, 'dark mode changes the colors');
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1');
  check(await page.getAttribute('html', 'data-theme') === 'dark', 'dark mode persists after reload');

  // search with a slow provider: progress bar + skeleton cards, then summary tabs
  await page.route('**/api/search', async r => { await new Promise(res => setTimeout(res, 900)); await r.continue(); });
  await page.selectOption('#type', 'one');
  await page.fill('#legs .destination', 'MIA');
  await page.fill('#legs .date', OUT);
  await page.click('#search');
  await page.waitForSelector('#search-progress[role="progressbar"]', { timeout: 3000 });
  check(await page.locator('#skeletons .skel-card').count() >= 3 && await page.getAttribute('#search', 'aria-busy') === 'true', 'skeleton cards + animated progress while searching');
  await page.waitForFunction(() => !document.getElementById('search').disabled && /resultados/.test(document.getElementById('status').textContent), null, { timeout: 15000 });
  await page.waitForSelector('#skeletons', { state: 'detached' });
  await page.unroute('**/api/search');
  check(await page.locator('#results article').count() >= 5, 'results replace the skeletons');
  check(await page.locator('#summary-bar .sum-tab').count() === 3 && /Melhores/.test(await page.textContent('#summary-bar')) && /Mais baratos/.test(await page.textContent('#summary-bar')) && /Mais rápidos/.test(await page.textContent('#summary-bar')), 'summary tabs "Melhores / Mais baratos / Mais rápidos"');
  check(await page.getAttribute('.sum-tab[data-tab="cheapest"]', 'aria-pressed') === 'true', 'tab follows the current sort (price)');
  await page.click('.sum-tab[data-tab="fastest"]');
  const mins = await page.$$eval('#results article', as => as.length);
  check(await page.inputValue('#sort') === 'duration' && await page.getAttribute('.sum-tab[data-tab="fastest"]', 'aria-pressed') === 'true' && mins > 0, '"Mais rápidos" sorts by duration');
  const fastest = await page.textContent('.sum-tab[data-tab="fastest"] .st-dur');
  check((await page.textContent('#results article:first-child .offer-meta')).includes(fastest.split(' · ')[0].trim()), 'fastest tab = first card after sorting');
  await page.click('.sum-tab[data-tab="best"]');
  check(await page.inputValue('#sort') === 'best', '"Melhores" sorts by best value');
  await page.waitForFunction(n => +(document.getElementById('quota-pill').getAttribute('aria-label').match(/^(\d+)/)[1]) > n, used0, { timeout: 5000 }).catch(() => {});
  check(await usedOf() === used0 + 1, `quota counter +1 after one search (${used0} → ${await usedOf()})`);

  // share one flight (no Web Share API in headless Chromium -> WhatsApp / copy)
  await cardAction(page, '#results article:first-child', 'share');
  const wa = await page.getAttribute('#results article:first-child .share-pop a', 'href').catch(() => '');
  check(/^https:\/\/wa\.me\/\?text=.*GRU.*MIA/.test(decodeURIComponent(wa || '')), 'share a flight: WhatsApp text with the route');

  // phone bottom nav
  if (width < 700) {
    check(await page.isVisible('#bottom-nav') && await page.locator('#bottom-nav #filters-fab').count() === 1, 'phone: bottom nav (Buscar / Filtros / Favoritos / Milhas)');
    await page.click('#bn-miles');
    const inView = await page.waitForFunction(() => { const r = document.getElementById('miles-panel').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }, null, { timeout: 4000 }).then(() => true, () => false);
    check(inView, 'bottom nav "Milhas" scrolls to the miles panel');
    const navBox = await page.locator('#bottom-nav').boundingBox();
    check(navBox && Math.round(navBox.y + navBox.height) === 900 && Math.round(navBox.width) === width, 'bottom nav fixed at the bottom, full width');
  } else {
    check(!(await page.isVisible('#bottom-nav')), 'desktop: no bottom nav');
  }
  check(await noHorizontalScroll(page), 'no horizontal scroll (dark mode, results)');
  const tapTargets = await page.$$eval('#header-tools button, #header-tools select, .sum-tab, #search', els => els.filter(e => e.offsetParent).every(e => e.getBoundingClientRect().height >= 36));
  check(tapTargets, 'header / tabs / search button are comfortable tap targets');

  // 49 — PWA: manifest, service worker (never /api), install button slot
  const mf = await page.evaluate(async () => { const l = document.querySelector('link[rel="manifest"]'); const r = await fetch(l.href); return r.ok && (await r.json()).icons.length; });
  check(mf >= 4, 'manifest linked and served with icons');
  const sw = await page.evaluate(async () => { const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 5000))]); return reg ? reg.active?.scriptURL : null; });
  check(/\/sw\.js$/.test(sw || ''), 'service worker active');
  const cachedApi = await page.evaluate(async () => { const ks = await caches.keys(); for (const k of ks) { const c = await caches.open(k); if ((await c.keys()).some(r => r.url.includes('/api/'))) return true; } return false; });
  check(!cachedApi && (await page.evaluate(async () => (await caches.keys()).some(k => k.startsWith('voa-shell-')))), 'app shell cached, /api/* never cached');
  check(await page.locator('#pwa-install').count() === 1, 'install button slot in the header');

  // 50 — language switcher: English, then Spanish (reload; no search is repeated)
  const s0 = count('search');
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.selectOption('#lang', 'en')]);
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1');
  check(await page.getAttribute('html', 'lang') === 'en' && /Search flights/.test(await page.textContent('#search')) && /Ready to fly/.test(await page.textContent('.hero h1')), 'English UI after switching');
  check(/searches used this month/.test(await page.getAttribute('#quota-pill', 'aria-label') || '') || await page.isHidden('#quota-pill'), 'quota counter translated');
  check(count('search') === s0, 'switching language does not search again');
  await page.selectOption('#type', 'one');
  await page.fill('#legs .date', OUT);
  if (!(await page.textContent('.leg-destination')).includes('MIA')) await page.fill('#legs .destination', 'MIA');
  await page.click('#search');
  await page.waitForFunction(() => !document.getElementById('search').disabled && /results found/.test(document.getElementById('status').textContent), null, { timeout: 15000 });
  check(/We found/.test(await page.textContent('#summary-bar')) && /Cheapest/.test(await page.textContent('#summary-bar')), 'English results + tabs');
  check(/^R\$\s?[\d,]+\.\d{2}$/.test((await page.textContent('#results article:first-child .price')).trim()), 'numbers follow the locale (R$2,994.00)');
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.selectOption('#lang', 'es')]);
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1');
  check(await page.getAttribute('html', 'lang') === 'es' && /Buscar vuelos/.test(await page.textContent('#search')), 'Spanish UI');
  await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.selectOption('#lang', 'pt-BR')]);
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1');
  check(await page.getAttribute('html', 'lang') === 'pt-BR' && /Buscar voos/.test(await page.textContent('#search')), 'back to pt-BR');

  // access code chip when a code is saved
  await page.evaluate(() => localStorage.setItem('voa', 'qualquer'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.voaReady === '1');
  check(await page.isVisible('#access-chip') && !(await page.isVisible('#access')), 'saved access code collapses into a chip');
  await page.click('#access-chip');
  check(await page.isVisible('#access'), 'chip reopens the password field');
  check(await noHorizontalScroll(page), 'no horizontal scroll at the end');
  check(errors.length === 0, 'no console errors / failed requests' + (errors.length ? ':\n    ' + errors.join('\n    ') : ''));
  await ctx.close();
}

let server, browser;
try {
  server = await startServer();
  browser = await chromium.launch();
  await viewport(browser, 360);
  await viewport(browser, 1280);
  await easy(browser, 360);
  await easy(browser, 1280);
  await prices(browser, 360);
  await prices(browser, 1280);
  await milesGroup(browser, 360);
  await milesGroup(browser, 1280);
  await filtersGroup(browser, 360);
  await filtersGroup(browser, 1280);
  await resultsInfo(browser, 360);
  await resultsInfo(browser, 1280);
  await appearance(browser, 360);
  await appearance(browser, 1280);
} catch (e) {
  failures.push('crash: ' + (e.stack || e.message));
} finally {
  await browser?.close();
  server?.kill();
}

if (failures.length) {
  console.error('\nE2E FAILED:\n- ' + failures.join('\n- '));
  process.exit(1);
}
console.log('\nE2E smoke passed.');
