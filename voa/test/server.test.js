import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server.js';

process.env.VOA_MOCK = '1';
delete process.env.VOA_ACCESS_CODE;

let server, base;
test.before(async () => {
  server = await createServer(0);
  base = `http://localhost:${server.address().port}`;
});
test.after(() => server.close());

test('static files with content types', async () => {
  const cases = { '/': 'text/html', '/css/app.css': 'text/css', '/js/app.js': 'text/javascript', '/favicon.svg': 'image/svg+xml' };
  for (const [url, type] of Object.entries(cases)) {
    const r = await fetch(base + url);
    assert.equal(r.status, 200, url);
    assert.ok(r.headers.get('content-type').startsWith(type), url + ' ' + r.headers.get('content-type'));
  }
  assert.equal((await fetch(base + '/missing.js')).status, 404);
  assert.equal((await fetch(base + '/some/route')).headers.get('content-type').startsWith('text/html'), true);
});

test('no path traversal outside public/', async () => {
  const r = await fetch(base + '/..%2fpackage.json');
  assert.notEqual(r.status, 200);
  const r2 = await fetch(base + '/%2e%2e/server.js');
  assert.notEqual(r2.status, 200);
});

test('routes /api/<name> to netlify functions (mock search)', async () => {
  const d = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
  const r = await fetch(base + '/api/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode: 'single', type: 'one', slices: [{ origin: 'GRU', destination: 'MIA', departure_date: d }], adults: 1, ages: [], cabin: 'economy' }),
  });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.ok(j.offers.length > 0 && j.mock === true);
  assert.equal((await fetch(base + '/api/search')).status, 405);
  const nf = await fetch(base + '/api/does-not-exist');
  assert.equal(nf.status, 404);
});
