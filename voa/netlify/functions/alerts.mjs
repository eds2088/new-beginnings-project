// /api/alerts — price alerts stored in Netlify Blobs (memory store with VOA_MOCK=1).
//   GET    ?owner=<token>            -> {config, alerts[], budget}   (config only without owner)
//   POST   {owner, query, target, contact:{type:'telegram'|'email'|'none', value}, currentPrice?, label?}
//                                    -> {alert}   (no search: creating is free)
//   POST   {owner, action:'check', id} -> {alert, price, triggered, budget}   (+1 SerpApi search, confirmed in the UI)
//   POST   {owner, action:'verify', id, code} -> {alert}   (confirms the e-mail / Telegram contact)
//   POST   {owner, action:'resend', id}       -> {alert}   (new confirmation code, capped)
//   DELETE {owner, id}               -> {ok:true}
// The owner token is a random secret generated and kept by the browser.
// Daily checks happen in check-alerts.mjs (scheduled, capped by ALERT_MAX_DAILY).
import { json, readJson, requireAccess } from '../../api/lib/netlify.js';
import { alertStore } from '../../api/lib/alerts-store.js';
import { listAlerts, createAlert, deleteAlert, checkNow, publicAlert, alertsConfig, budget, validOwner, verifyContact, resendCode } from '../../api/lib/alerts.js';

const fail = e => {
  if (e.status) return json({ error: e.message }, e.status);
  console.error('[voa] alerts failed', e);
  return json({ error: 'Alertas indisponíveis no momento.' }, 502);
};

export default async request => {
  const denied = await requireAccess(request);
  if (denied) return denied;
  try {
    if (request.method === 'GET') {
      const owner = new URL(request.url).searchParams.get('owner') || request.headers.get('x-voa-owner') || '';
      const config = alertsConfig();
      if (!owner) return json({ config, alerts: [] });
      if (!validOwner(owner)) return json({ error: 'Token de alertas inválido.' }, 400);
      const store = await alertStore();
      const alerts = (await listAlerts(store, owner)).map(publicAlert);
      return json({ config, alerts, budget: await budget(store) });
    }
    const body = await readJson(request);
    if (!body) return json({ error: 'Requisição inválida.' }, 400);
    const store = await alertStore();
    if (request.method === 'DELETE') {
      await deleteAlert(store, body.owner, body.id);
      return json({ ok: true });
    }
    if (request.method !== 'POST') return json({ error: 'Use GET, POST ou DELETE' }, 405);
    if (body.action === 'check') {
      const r = await checkNow(store, body.owner, body.id);
      return json({ alert: publicAlert(r.alert), price: r.price, triggered: r.triggered, notified: r.notified, budget: await budget(store) });
    }
    if (body.action === 'verify') return json({ alert: publicAlert(await verifyContact(store, body.owner, body.id, body.code)) });
    if (body.action === 'resend') return json({ alert: publicAlert(await resendCode(store, body.owner, body.id)) });
    const a = await createAlert(store, body.owner, body);
    return json({ alert: publicAlert(a) }, 201);
  } catch (e) {
    return fail(e);
  }
};

export const config = { path: '/api/alerts' };
