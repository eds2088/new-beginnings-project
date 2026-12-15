// QA / review fixes: provider language (hl), backend message codes, alert budget races,
// country text translations.
import test from 'node:test';
import assert from 'node:assert/strict';
import { params } from '../api/lib/params.js';
import { exploreMonthParams } from '../api/lib/cheapest.js';
import { providerLang, uiLang } from '../api/lib/validate.js';
import { flightsLink } from '../api/lib/notify.js';
import { MESSAGES, messageCode, withCodes } from '../api/lib/messages.js';
import { json, requireAccess } from '../api/lib/netlify.js';
import { memoryStore } from '../api/lib/alerts-store.js';
import { createAlert, checkNow, runChecks, budget, listAlerts, validateAlert, reserve } from '../api/lib/alerts.js';
import { COUNTRIES } from '../public/js/lib/country-info.js';
import { COUNTRY_TEXT, localizeCountry } from '../public/js/lib/country-text.js';
import { countryInfo } from '../public/js/lib/country-info.js';
import en from '../public/js/locales/en.js';
import es from '../public/js/locales/es.js';

const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const base = (extra = {}) => ({ mode: 'single', type: 'one', slices: [{ origin: 'GRU', destination: 'MIA', departure_date: day(30) }], adults: 1, ages: [], cabin: 'economy', ...extra });

/* ---------- provider language ---------- */

test('hl follows the UI language (allow-listed, default pt-br)', () => {
  assert.equal(params(base()).hl, 'pt-br');
  assert.equal(params(base({ lang: 'en' })).hl, 'en');
  assert.equal(params(base({ lang: 'es' })).hl, 'es');
  assert.equal(params(base({ lang: 'pt-BR' })).hl, 'pt-br');
  assert.equal(params(base({ lang: 'fr"; drop' })).hl, 'pt-br', 'unknown values fall back');
  assert.equal(params(base({ lang: 'en' })).gl, 'br');
  assert.equal(providerLang('en-US'), 'en');
  assert.equal(providerLang(42), 'pt-br');
  assert.equal(uiLang('es'), 'es');
  assert.equal(uiLang(undefined), 'pt-BR');
  assert.equal(exploreMonthParams({ ...base(), lang: 'es' }, '2027-03', 2).hl, 'es');
  assert.equal(exploreMonthParams(base(), '2027-03', 2).hl, 'pt-br');
});

test('alerts keep the creator language for checks and the Google Flights link', () => {
  const v = validateAlert({ query: base({ provider: 'google', currency: 'BRL' }), target: 100, lang: 'en' });
  assert.equal(v.query.lang, 'en');
  assert.equal(params(v.query).hl, 'en');
  assert.match(flightsLink({ query: v.query, currency: 'BRL' }), /hl=en&/);
  const pt = validateAlert({ query: base({ provider: 'google', currency: 'BRL' }), target: 100 });
  assert.equal(pt.query.lang, undefined, 'pt-BR alerts keep the old query shape');
  assert.match(flightsLink({ query: pt.query, currency: 'BRL' }), /hl=pt-BR&/);
});

/* ---------- message codes ---------- */

test('backend messages get stable codes (+ vars) and every code is translated', async () => {
  assert.deepEqual(messageCode('Código de acesso incorreto.'), { code: 'access_denied' });
  assert.deepEqual(messageCode('Limite de 5 alertas ativos por pessoa. Apague um para criar outro.'), { code: 'alerts_per_owner', vars: { n: '5' } });
  assert.deepEqual(messageCode('Consulta indisponível (provedor: quota). Verifique a chave, a franquia e a disponibilidade do provedor.'), { code: 'provider_unavailable', vars: { provider: 'quota' } });
  assert.equal(messageCode('algo novo'), null);
  assert.deepEqual(withCodes({ error: 'Alerta não encontrado.' }), { error: 'Alerta não encontrado.', code: 'alerts_not_found' });
  const denied = await requireAccess({ headers: new Headers({ 'x-voa-code': 'x' }) }, { VOA_ACCESS_CODE: 'segredo', VOA_MOCK: '1' });
  assert.equal(denied.status, 401);
  assert.deepEqual(await denied.json(), { error: 'Código de acesso incorreto.', code: 'access_denied' });
  assert.deepEqual(await json({ ok: 1 }).json(), { ok: 1 });
  for (const [code] of MESSAGES) {
    assert.ok(en['err.' + code], 'en missing err.' + code);
    assert.ok(es['err.' + code], 'es missing err.' + code);
  }
});

/* ---------- alert budget races ---------- */

const OWNER = 'owner_token_abcdefghijklmnop123';
const alertBody = dest => ({ query: { ...base({ provider: 'google', currency: 'BRL' }), slices: [{ origin: 'GRU', destination: dest, departure_date: day(30) }] }, target: 100, contact: { type: 'none' } });

test('alerts: parallel "Verificar agora" never spends past ALERT_MAX_DAILY', async () => {
  const store = memoryStore();
  const env = { ALERT_MAX_DAILY: '1' };
  const a = await createAlert(store, OWNER, alertBody('MIA'), { env });
  let calls = 0;
  const search = async () => { calls++; await new Promise(r => setTimeout(r, 20)); return [{ price: 900 }]; };
  const now = Date.now();
  const rs = await Promise.allSettled(Array.from({ length: 10 }, () => checkNow(store, OWNER, a.id, { env, now, search, notify: async () => ({}) })));
  assert.equal(calls, 1, 'one provider call');
  assert.equal(rs.filter(r => r.status === 'fulfilled').length, 1);
  assert.ok(rs.filter(r => r.status === 'rejected').every(r => [409, 429].includes(r.reason.status)));
  assert.deepEqual(await budget(store, env, now), { used: 1, max: 1, left: 0 });
  // different alerts in parallel: the shared daily counter is reserved atomically
  const env3 = { ALERT_MAX_DAILY: '3', ALERT_MIN_CHECK_MINUTES: '0' };
  const store2 = memoryStore();
  const ids = [];
  for (const d of ['MIA', 'MCO', 'JFK', 'LAX', 'ORD']) ids.push((await createAlert(store2, OWNER, alertBody(d), { env: { ALERT_MAX_PER_OWNER: '9' } })).id);
  calls = 0;
  await Promise.allSettled(ids.map(id => checkNow(store2, OWNER, id, { env: env3, now, search, notify: async () => ({}) })));
  assert.equal(calls, 3);
  assert.equal((await budget(store2, env3, now)).used, 3);
  const r = await runChecks(store2, { env: env3, now, search, notify: async () => ({}) });
  assert.equal(r.checked, 0, 'scheduled run sees the real remaining budget');
  assert.equal(await reserve(store2, env3, now), null);
});

test('alerts: a manual check is refused within ALERT_MIN_CHECK_MINUTES and the claim is released', async () => {
  const store = memoryStore();
  const env = { ALERT_MAX_DAILY: '9', ALERT_MIN_CHECK_MINUTES: '60' };
  const a = await createAlert(store, OWNER, alertBody('MIA'), { env });
  const search = async () => [{ price: 900 }];
  const now = Date.now();
  await checkNow(store, OWNER, a.id, { env, now, search, notify: async () => ({}) });
  await assert.rejects(checkNow(store, OWNER, a.id, { env, now: now + 10 * 60000, search }), e => e.status === 429 && /50 min/.test(e.message));
  const r = await checkNow(store, OWNER, a.id, { env, now: now + 61 * 60000, search, notify: async () => ({}) });
  assert.equal(r.alert.checkingAt, undefined);
  assert.equal((await budget(store, env, now)).used, 2);
  // budget exhausted -> claim released, no search
  const env1 = { ALERT_MAX_DAILY: '2', ALERT_MIN_CHECK_MINUTES: '0' };
  await assert.rejects(checkNow(store, OWNER, a.id, { env: env1, now: now + 62 * 60000, search }), e => e.status === 429);
  assert.equal((await listAlerts(store, OWNER))[0].checkingAt, undefined);
});

test('alerts: parallel creates cannot exceed the per-owner cap or duplicate a search', async () => {
  const store = memoryStore();
  const env = { ALERT_MAX_PER_OWNER: '2' };
  const rs = await Promise.allSettled(['MIA', 'MCO', 'JFK', 'LAX', 'ORD'].map(d => createAlert(store, OWNER, alertBody(d), { env })));
  assert.equal(rs.filter(r => r.status === 'fulfilled').length, 2, 'the first two (canonical order) are kept');
  assert.equal((await listAlerts(store, OWNER)).length, 2);
  const store2 = memoryStore();
  await Promise.allSettled([1, 2, 3].map(() => createAlert(store2, OWNER, alertBody('MIA'), { env })));
  assert.equal((await listAlerts(store2, OWNER)).length, 1);
});

/* ---------- country text ---------- */

test('country visa / vaccine notes exist in en and es for every country', () => {
  for (const lang of ['en', 'es']) {
    for (const cc of Object.keys(COUNTRIES)) {
      const row = COUNTRY_TEXT[lang][cc];
      assert.ok(row && row[0] && row[1], `${lang} ${cc}`);
    }
  }
  const us = localizeCountry(countryInfo('US'), 'en');
  assert.match(us.visa.text, /US visa/);
  assert.equal(us.visa.level, 'visa');
  assert.match(localizeCountry(countryInfo('FR'), 'es').vaccines, /Schengen/);
  assert.equal(localizeCountry(countryInfo('US'), 'pt-BR').visa.text, countryInfo('US').visa.text);
});
