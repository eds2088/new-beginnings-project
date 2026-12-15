// Playwright smoke test (MOCK provider — never spends SerpApi quota).
//
//   npm run e2e                       starts VOA_MOCK=1 server.js on PORT (default 4173), runs, stops it
//   VOA_MOCK=1 PORT=4173 node server.js & node test/e2e/smoke.mjs   reuses a running server
//   E2E_BASE_URL=http://localhost:3000 node test/e2e/smoke.mjs      any running (mock!) server
//
// Checks at 360px and 1280px: page loads, a mocked search renders results,
// no console errors / page errors / failed requests, no horizontal scroll.
// At 1280px also: round trip -> "Consultar volta" -> restore, Explore Brasil,
// client filter, miles comparison.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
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
    env: { ...process.env, VOA_MOCK: '1', PORT: String(PORT), VOA_ACCESS_CODE: '' },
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

function watch(page) {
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

async function search(page) {
  await page.click('#search');
  await page.waitForFunction(() => !document.getElementById('search').disabled && /resultados|indispon|inválid|Confira|Selecione/.test(document.getElementById('status').textContent), null, { timeout: 15000 });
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

let server, browser;
try {
  server = await startServer();
  browser = await chromium.launch();
  await viewport(browser, 360);
  await viewport(browser, 1280);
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
