// QA round 2 / security review: booking seller flag, CSV link + headers, plurals,
// alert contact confirmation, access-code brute-force guard.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingOptions } from '../api/lib/booking.js';
import { toCsv, CSV_COLUMNS, CSV_COLUMN_IDS } from '../public/js/lib/offers-core.js';
import { pluralOne } from '../public/js/lib/i18n-core.js';
import { messageCode } from '../api/lib/messages.js';
import { confirmCost } from '../api/lib/flex.js';
import { memoryStore } from '../api/lib/alerts-store.js';
import {
  createAlert, verifyContact, resendCode, runChecks, publicAlert, listAlerts,
  VERIFY_MAX_ATTEMPTS, VERIFY_PER_CONTACT_DAILY,
} from '../api/lib/alerts.js';
import { checkAccess, accessOk, setGuardStore, clientIp } from '../api/lib/access.js';
import { requireAccess } from '../api/lib/netlify.js';
import { message } from '../api/lib/notify.js';

const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const OWNER = 'owner_token_qa2_abcdefghijklmnop';
const q = (dest = 'MIA') => ({ mode: 'single', type: 'one', slices: [{ origin: 'GRU', destination: dest, departure_date: day(30) }], adults: 1, ages: [], cabin: 'economy', provider: 'google', currency: 'BRL' });
const body = (contact, dest) => ({ query: q(dest), target: 99999, contact });

/* ---------- booking: seller flag ---------- */

test('booking options keep the provider airline flag (true / false / unknown)', () => {
  const opts = bookingOptions({ booking_options: [
    { together: { book_with: 'LATAM', airline: true, price: 10 } },
    { together: { book_with: 'Decolar', airline: false, price: 11 } },
    { together: { book_with: 'Kiwi.com', price: 12 } },
    { departing: { book_with: 'A', airline: true, price: 5 }, returning: { book_with: 'B', price: 6 } },
    { departing: { book_with: 'C', price: 5 }, returning: { book_with: 'D', price: 9 } },
  ] });
  const by = s => opts.find(o => o.seller === s);
  assert.equal(by('LATAM').airlineSeller, true);
  assert.equal(by('Decolar').airlineSeller, false);
  assert.equal(by('Kiwi.com').airlineSeller, null, 'no flag -> unknown (UI falls back to name matching)');
  assert.equal(by('A + B').airlineSeller, false, 'separate tickets: airline only when both are');
  assert.equal(by('C + D').airlineSeller, null);
});

/* ---------- CSV ---------- */

test('CSV: provider link fallback and translated headers', () => {
  const o = { kind: 'flight', price: 100, currency: 'BRL', segments: [], source: 'Google Flights' };
  const lines = toCsv([o, { ...o, link: 'https://x.example/a' }], { bom: false, linkFor: () => 'https://www.google.com/travel/flights?hl=en' }).trim().split('\r\n');
  assert.ok(lines[1].endsWith(';https://www.google.com/travel/flights?hl=en'));
  assert.ok(lines[2].endsWith(';https://x.example/a'), 'own link wins');
  assert.ok(toCsv([o], { bom: false }).trim().split('\r\n')[1].endsWith(';'), 'no fallback -> empty');
  const cols = CSV_COLUMN_IDS.map(id => id.toUpperCase());
  assert.equal(CSV_COLUMN_IDS.length, CSV_COLUMNS.length);
  assert.equal(toCsv([], { bom: false, columns: cols }).trim(), cols.join(';'));
  assert.equal(toCsv([], { bom: false, columns: ['x'] }).trim(), CSV_COLUMNS.join(';'), 'wrong length -> pt-BR headers');
});

/* ---------- plurals ---------- */

test('plurals: singular only for 1 (zero is plural) in pt-BR, en, es', () => {
  for (const l of ['pt-BR', 'en-US', 'es-ES']) {
    assert.equal(pluralOne(l, 1), true, l);
    assert.equal(pluralOne(l, 0), false, l);
    assert.equal(pluralOne(l, 2), false, l);
  }
  assert.equal(pluralOne('pt-BR', 'x'), false);
  assert.throws(() => confirmCost({ confirmCalls: 0 }, 1), e => e.message === 'Esta ação usa 1 consulta da franquia. Confirme o custo para continuar.');
  assert.deepEqual(messageCode('Esta ação usa 1 consulta da franquia. Confirme o custo para continuar.'), { code: 'confirm_cost', vars: { n: '1' } });
  assert.deepEqual(messageCode('Esta ação usa 9 consultas da franquia. Confirme o custo para continuar.'), { code: 'confirm_cost', vars: { n: '9' } });
  const msg = pax => message({ query: q(), pax, target: 1, currency: 'BRL' }, 1).text;
  assert.match(msg(1), /para 1 passageiro,/);
  assert.match(msg(2), /para 2 passageiros,/);
});

/* ---------- alert contact confirmation ---------- */

test('alerts: e-mail / Telegram contacts must be confirmed before any price notification', async () => {
  const store = memoryStore();
  const env = { RESEND_API_KEY: 'k', ALERT_MAX_DAILY: '9', ALERT_MIN_CHECK_MINUTES: '0' };
  const codes = [];
  const send = async (c, code) => { codes.push([c.value, code]); return { sent: true }; };
  const a = await createAlert(store, OWNER, body({ type: 'email', value: 'victim@example.com' }), { env, send });
  assert.equal(codes.length, 1, 'one code at creation');
  assert.match(codes[0][1], /^\d{6}$/);
  assert.equal(a.contactVerified, false);
  const pub = publicAlert(a);
  assert.equal(pub.verify, undefined, 'code hash never leaves the server');
  assert.equal(pub.verifyPending, true);
  assert.ok(!JSON.stringify(await store.get(`a/${a.owner}/${a.id}`)).includes(codes[0][1]), 'raw code not stored');

  // target already reached: the check runs, but nothing is sent to the unconfirmed address
  const sent = [];
  const notify = async x => { sent.push(x.contact.value); return { via: 'email' }; };
  const search = async () => [{ price: 100 }];
  await runChecks(store, { env, search, notify });
  let [x] = await listAlerts(store, OWNER);
  assert.equal(x.status, 'triggered');
  assert.deepEqual(sent, []);
  assert.match(x.lastError, /Contato não confirmado/);
  assert.equal(publicAlert(x).lastErrorCode, 'alerts_unverified');

  // wrong codes are limited
  for (let i = 0; i < VERIFY_MAX_ATTEMPTS; i++) await assert.rejects(verifyContact(store, OWNER, a.id, '000000' === codes[0][1] ? '111111' : '000000'), e => e.status === 400);
  await assert.rejects(verifyContact(store, OWNER, a.id, codes[0][1]), e => e.status === 429, 'locked after too many attempts');
  // resend: not too soon, then a fresh code (attempts reset)
  const now = Date.now();
  await assert.rejects(resendCode(store, OWNER, a.id, { env, now, send }), e => e.status === 429 && /Aguarde/.test(e.message));
  await resendCode(store, OWNER, a.id, { env, now: now + 11 * 60000, send });
  assert.equal(codes.length, 2);
  await assert.rejects(verifyContact(store, 'another_owner_token_xxxxxxxxx', a.id, codes[1][1]), e => e.status === 404, 'owner only');
  const ok = await verifyContact(store, OWNER, a.id, ' ' + codes[1][1].slice(0, 3) + '-' + codes[1][1].slice(3) + ' ');
  assert.equal(ok.contactVerified, true);
  assert.equal(publicAlert(ok).verifyPending, false);

  // confirmed -> notified on the next check
  await runChecks(store, { env, search: async () => [{ price: 90 }], notify, now: Date.now() + 86400000 });
  assert.deepEqual(sent, ['victim@example.com']);
  [x] = await listAlerts(store, OWNER);
  assert.equal(x.notifiedVia, 'email');
});

test('alerts: confirmation codes per address are capped site-wide per day', async () => {
  const store = memoryStore();
  const env = { TELEGRAM_BOT_TOKEN: 'T', ALERT_MAX_PER_OWNER: '9' };
  let n = 0;
  const send = async () => { n++; return { sent: true }; };
  const owners = ['owner_a_abcdefghijklmnopqrst', 'owner_b_abcdefghijklmnopqrst', 'owner_c_abcdefghijklmnopqrst', 'owner_d_abcdefghijklmnopqrst', 'owner_e_abcdefghijklmnopqrst'];
  const made = [];
  for (const o of owners) made.push(await createAlert(store, o, body({ type: 'telegram', value: '987654321' }), { env, send }));
  assert.equal(n, VERIFY_PER_CONTACT_DAILY, 'other owners cannot flood the same chat');
  assert.match(made.at(-1).lastError, /Limite diário de códigos/);
  // no channel configured -> no code, alert works on the site only
  const none = await createAlert(memoryStore(), OWNER, body({ type: 'email', value: 'a@b.co' }), { env: {}, send });
  assert.equal(none.channelReady, false);
  assert.equal(n, VERIFY_PER_CONTACT_DAILY);
  // contact 'none' needs no confirmation
  const site = await createAlert(memoryStore(), OWNER, body({ type: 'none' }), { env, send });
  assert.equal(publicAlert(site).contactVerified, true);
});

/* ---------- access code guard ---------- */

test('access code: constant-time compare, case/space-insensitive, per-IP lockout of wrong guesses', async () => {
  const store = memoryStore();
  setGuardStore(store);
  try {
    const env = { VOA_ACCESS_CODE: 'Segredo-Longo-123', ACCESS_MAX_FAILS: '3' };
    assert.equal(accessOk(' segredo-longo-123 ', env), true);
    assert.equal(accessOk('segredo', env), false);
    assert.equal(accessOk('', {}), true, 'no code configured');
    assert.equal(await checkAccess('x', { env: {} }), null);
    for (let i = 0; i < 3; i++) assert.equal((await checkAccess('nope' + i, { env, ip: '1.2.3.4' })).status, 401);
    assert.deepEqual(await checkAccess('nope', { env, ip: '1.2.3.4' }), { status: 429, error: 'Muitas tentativas com código errado. Tente de novo mais tarde.' });
    assert.equal(await checkAccess('SEGREDO-LONGO-123', { env, ip: '1.2.3.4' }), null, 'the right code is never blocked');
    assert.equal((await checkAccess('nope', { env, ip: '5.6.7.8' })).status, 401, 'other IPs unaffected');
    assert.equal((await checkAccess('nope', { env, ip: '1.2.3.4', now: Date.now() + 3600000 })).status, 401, 'next hour: counter resets');
    assert.ok(![...store._map.keys()].some(k => k.includes('1.2.3.4')), 'raw IPs are not stored');
    // Netlify header only (X-Forwarded-For is spoofable)
    assert.equal(clientIp(k => ({ 'x-forwarded-for': '9.9.9.9' })[k]), 'unknown');
    assert.equal(clientIp(k => ({ 'x-nf-client-connection-ip': '1.2.3.4' })[k]), '1.2.3.4');
    const r = await requireAccess({ headers: new Headers({ 'x-voa-code': 'bad', 'x-nf-client-connection-ip': '1.2.3.4' }) }, env);
    assert.equal(r.status, 429);
    assert.equal((await r.json()).code, 'access_locked');
    assert.equal(await checkAccess('nope', { env: { ...env, ACCESS_MAX_FAILS: '0' }, ip: '1.2.3.4' }).then(x => x.status), 401, '0 disables the lockout');
  } finally { setGuardStore(null); }
});
