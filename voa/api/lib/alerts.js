// Price alerts (POST/GET/DELETE /api/alerts + scheduled check-alerts).
//
// QUOTA (SerpApi free plan, 250/month): every check is ONE Google Flights search.
// - The daily scheduled run checks at most ALERT_MAX_DAILY alerts (default 5),
//   oldest-checked first (round robin), and manual "Verificar agora" clicks
//   count against the same daily budget.
// - Per-owner (ALERT_MAX_PER_OWNER, default 5) and site-wide (ALERT_MAX_TOTAL,
//   default 30) caps. Alerts whose departure date passed become "expired" and
//   are never searched again.
//
// Keys in the store:  a/<ownerHash>/<id>  -> alert JSON
//                     d/<YYYY-MM-DD>      -> {checks: n}  (daily budget)
// The owner token is a random secret kept in the browser; only its SHA-256 is stored.
import { createHash, randomUUID } from 'node:crypto';
import { params } from './params.js';
import { normalize } from './normalize.js';
import { serpSearch } from './providers/serpapi.js';
import { HttpError } from './errors.js';
import { notify as defaultNotify, channels } from './notify.js';

const intEnv = (v, def, max) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : def;
};
export const limits = (env = process.env) => ({
  maxDaily: intEnv(env.ALERT_MAX_DAILY, 5, 50),
  perOwner: intEnv(env.ALERT_MAX_PER_OWNER, 5, 50),
  total: intEnv(env.ALERT_MAX_TOTAL, 30, 500),
});

export const ownerHash = token => createHash('sha256').update('voa-alerts:' + token).digest('hex').slice(0, 32);
export const validOwner = t => typeof t === 'string' && /^[A-Za-z0-9_-]{20,80}$/.test(t);
const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

const EMAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]+\.[A-Za-z]{2,}$/;
const TG = /^-?\d{4,20}$/;

/** Normalize + validate a create request. Throws HttpError(400). */
export function validateAlert(body) {
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Requisição inválida.');
  const q = body.query;
  if (!q || typeof q !== 'object') throw new HttpError(400, 'Faça uma busca antes de criar o alerta.');
  if ((q.mode || 'single') !== 'single' || !['one', 'round'].includes(q.type) || (q.provider && q.provider !== 'google'))
    throw new HttpError(400, 'Alertas funcionam para buscas de destino específico (só ida ou ida e volta) no Google Flights.');
  const s = Array.isArray(q.slices) ? q.slices[0] : null;
  const query = {
    mode: 'single',
    type: q.type,
    slices: [{ origin: s?.origin, destination: s?.destination, departure_date: s?.departure_date }],
    ...(q.type === 'round' ? { back: q.back } : {}),
    adults: q.adults,
    ages: Array.isArray(q.ages) ? q.ages : [],
    cabin: ['economy', 'premium_economy', 'business', 'first'].includes(q.cabin) ? q.cabin : 'economy',
    infantSeat: !!q.infantSeat,
    currency: typeof q.currency === 'string' && /^[A-Z]{3}$/.test(q.currency) ? q.currency : 'BRL',
    provider: 'google',
  };
  try { params(query); } catch (e) { throw new HttpError(400, e.message); }
  const target = Number(body.target);
  if (!Number.isFinite(target) || target <= 0 || target > 1e8) throw new HttpError(400, 'Informe o preço-alvo (maior que zero).');
  const c = body.contact || {};
  let contact;
  if (c.type === 'email') {
    const v = String(c.value || '').trim();
    if (!EMAIL.test(v) || v.length > 200) throw new HttpError(400, 'E-mail inválido.');
    contact = { type: 'email', value: v };
  } else if (c.type === 'telegram') {
    const v = String(c.value || '').trim();
    if (!TG.test(v)) throw new HttpError(400, 'Chat id do Telegram inválido (só números, ex.: 123456789).');
    contact = { type: 'telegram', value: v };
  } else contact = { type: 'none', value: '' };
  return { query, target: Math.round(target * 100) / 100, currency: query.currency, contact, label: typeof body.label === 'string' ? body.label.slice(0, 80) : '' };
}

const paxOf = q => q.adults + (q.ages || []).length;

/** Hide the contact value and internal fields before sending an alert to the browser. */
export function publicAlert(a) {
  const c = a.contact || { type: 'none', value: '' };
  let masked = '';
  if (c.type === 'email') masked = c.value.replace(/^(.)[^@]*(@.*)$/, (m, f, d) => f + '•••' + d);
  else if (c.type === 'telegram') masked = '•••' + c.value.slice(-3);
  const { owner, ...rest } = a;
  return { ...rest, contact: { type: c.type, masked } };
}

async function readAll(store, prefix) {
  const { blobs = [] } = await store.list({ prefix });
  const out = [];
  for (const b of blobs) {
    const v = await store.get(b.key, { type: 'json' });
    if (v) out.push({ key: b.key, alert: v });
  }
  return out;
}

export async function listAlerts(store, token) {
  if (!validOwner(token)) throw new HttpError(400, 'Token de alertas inválido.');
  const items = await readAll(store, `a/${ownerHash(token)}/`);
  return items.map(x => x.alert).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function createAlert(store, token, body, { env = process.env, now = Date.now() } = {}) {
  if (!validOwner(token)) throw new HttpError(400, 'Token de alertas inválido.');
  const v = validateAlert(body);
  const L = limits(env);
  const owner = ownerHash(token);
  const mine = await readAll(store, `a/${owner}/`);
  const live = mine.filter(x => x.alert.status !== 'expired');
  if (live.length >= L.perOwner) throw new HttpError(409, `Limite de ${L.perOwner} alertas ativos por pessoa. Apague um para criar outro.`);
  const { blobs = [] } = await store.list({ prefix: 'a/' });
  if (blobs.length >= L.total) throw new HttpError(409, 'O site atingiu o limite de alertas (protege a franquia gratuita). Tente mais tarde.');
  const dup = live.find(x => JSON.stringify(x.alert.query) === JSON.stringify(v.query));
  if (dup) throw new HttpError(409, 'Você já tem um alerta para esta mesma busca.');
  const ch = channels(env);
  const a = {
    id: randomUUID().replace(/-/g, '').slice(0, 16),
    owner,
    createdAt: new Date(now).toISOString(),
    ...v,
    pax: paxOf(v.query),
    status: 'active',
    lastPrice: Number.isFinite(body.currentPrice) ? body.currentPrice : null,
    lowestPrice: Number.isFinite(body.currentPrice) ? body.currentPrice : null,
    lastCheckedAt: null,
    history: Number.isFinite(body.currentPrice) ? [[new Date(now).toISOString(), body.currentPrice]] : [],
    triggeredAt: null,
    notifiedPrice: null,
    notifiedVia: null,
    lastError: null,
    channelReady: v.contact.type === 'none' ? true : !!ch[v.contact.type],
  };
  await store.setJSON(`a/${owner}/${a.id}`, a);
  return a;
}

export async function deleteAlert(store, token, id) {
  if (!validOwner(token)) throw new HttpError(400, 'Token de alertas inválido.');
  if (typeof id !== 'string' || !/^[a-f0-9]{16}$/.test(id)) throw new HttpError(400, 'Alerta inválido.');
  const key = `a/${ownerHash(token)}/${id}`;
  if (!(await store.get(key, { type: 'json' }))) throw new HttpError(404, 'Alerta não encontrado.');
  await store.delete(key);
  return true;
}

/* ------------------------------------------------------------------ */
/* Checking (1 SerpApi search per alert)                               */
/* ------------------------------------------------------------------ */

export async function budget(store, env = process.env, now = Date.now()) {
  const d = (await store.get(`d/${today(now)}`, { type: 'json' })) || { checks: 0 };
  const max = limits(env).maxDaily;
  return { used: d.checks, max, left: Math.max(0, max - d.checks) };
}

async function spend(store, now) {
  const key = `d/${today(now)}`;
  const d = (await store.get(key, { type: 'json' })) || { checks: 0 };
  d.checks++;
  await store.setJSON(key, d);
  return d.checks;
}

/** Default search: one Google Flights call through the normal pipeline (mock-aware). */
export async function defaultSearch(query, env = process.env) {
  const j = await serpSearch(params(query), env);
  return normalize(j, query);
}

const expired = (a, now) => a.query.slices[0].departure_date < today(now);

/**
 * Check one alert (spends 1 search). Updates and saves it.
 * @returns {Promise<{alert, price, triggered, notified}>}
 */
export async function checkOne(store, key, a, { env = process.env, now = Date.now(), search = defaultSearch, notify = defaultNotify } = {}) {
  await spend(store, now);
  let price = null;
  a.lastCheckedAt = new Date(now).toISOString();
  try {
    const offers = await search(a.query, env);
    const prices = (offers || []).map(o => o.price).filter(Number.isFinite);
    price = prices.length ? Math.min(...prices) : null;
    a.lastError = price === null ? 'Nenhum voo retornado nesta verificação.' : null;
  } catch (e) {
    a.lastError = 'Consulta indisponível nesta verificação.';
  }
  let triggered = false, notified = null;
  if (price !== null) {
    a.lastPrice = price;
    a.lowestPrice = a.lowestPrice === null ? price : Math.min(a.lowestPrice, price);
    a.history = [...(a.history || []), [a.lastCheckedAt, price]].slice(-60);
    if (price <= a.target) {
      triggered = true;
      if (a.status !== 'triggered') a.triggeredAt = a.lastCheckedAt;
      a.status = 'triggered';
      // notify once per new low (no repeated messages for the same price)
      if (a.notifiedPrice === null || price < a.notifiedPrice) {
        const r = await notify(a, price, { env });
        if (r.via) { a.notifiedVia = r.via; a.notifiedPrice = price; }
        if (r.error) a.lastError = r.error;
        notified = r.via;
      }
    } else if (a.status === 'triggered') {
      a.status = 'active'; // price went back above the target
    }
  }
  await store.setJSON(key, a);
  return { alert: a, price, triggered, notified };
}

/** Manual "Verificar agora" (1 search, counts against the daily budget). */
export async function checkNow(store, token, id, opts = {}) {
  const env = opts.env || process.env, now = opts.now || Date.now();
  if (!validOwner(token)) throw new HttpError(400, 'Token de alertas inválido.');
  const key = `a/${ownerHash(token)}/${id}`;
  const a = await store.get(key, { type: 'json' });
  if (!a) throw new HttpError(404, 'Alerta não encontrado.');
  if (expired(a, now)) {
    a.status = 'expired';
    await store.setJSON(key, a);
    throw new HttpError(409, 'A data da viagem já passou; o alerta expirou.');
  }
  const b = await budget(store, env, now);
  if (b.left <= 0) throw new HttpError(429, `Limite diário de ${b.max} verificações atingido (protege a franquia). Tente amanhã.`);
  return checkOne(store, key, a, opts);
}

/**
 * Scheduled run: expire past alerts, then check the least recently checked
 * ones while the daily budget lasts.
 */
export async function runChecks(store, opts = {}) {
  const env = opts.env || process.env, now = opts.now || Date.now();
  const all = await readAll(store, 'a/');
  let expiredN = 0;
  const purgeBefore = today(now - 30 * 86400000);
  for (const x of all) {
    // forget alerts whose trip ended more than 30 days ago (frees the site-wide cap)
    if (x.alert.query.slices[0].departure_date < purgeBefore) {
      await store.delete(x.key);
      x.purged = true;
      continue;
    }
    if (x.alert.status !== 'expired' && expired(x.alert, now)) {
      x.alert.status = 'expired';
      await store.setJSON(x.key, x.alert);
      expiredN++;
    }
  }
  const due = all
    .filter(x => !x.purged && x.alert.status !== 'expired')
    .sort((a, b) => String(a.alert.lastCheckedAt || '').localeCompare(String(b.alert.lastCheckedAt || '')));
  const b = await budget(store, env, now);
  const pick = due.slice(0, b.left);
  const results = [];
  for (const x of pick) results.push(await checkOne(store, x.key, x.alert, opts));
  return {
    total: all.length,
    expired: expiredN,
    checked: results.length,
    skipped: due.length - results.length,
    triggered: results.filter(r => r.triggered).length,
    notified: results.filter(r => r.notified).length,
    budget: await budget(store, env, now),
  };
}

/** Public config for the UI (no secrets). */
export function alertsConfig(env = process.env) {
  const L = limits(env);
  return {
    channels: channels(env),
    telegramBot: typeof env.TELEGRAM_BOT_NAME === 'string' && /^[A-Za-z0-9_]{3,40}$/.test(env.TELEGRAM_BOT_NAME) ? env.TELEGRAM_BOT_NAME : null,
    maxDaily: L.maxDaily,
    perOwner: L.perOwner,
    schedule: 'diária',
  };
}
