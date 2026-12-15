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
// Concurrency: the daily budget is reserved BEFORE searching with a conditional write
// (getWithMetadata + setJSON onlyIfMatch/onlyIfNew, retried), so parallel "Verificar agora"
// clicks or function instances cannot spend past ALERT_MAX_DAILY. A manual check also claims
// the alert itself (conditional write of checkingAt) and is refused within
// ALERT_MIN_CHECK_MINUTES (default 30) of the previous check. createAlert re-lists after
// writing and backs out when a concurrent create pushed it over a cap.
// The owner token is a random secret kept in the browser; only its SHA-256 is stored.
//
// Contact confirmation (anti-abuse): an alert with an e-mail / Telegram contact on a configured
// channel starts with contactVerified=false. A 6-digit code goes to that contact once at creation
// ("Reenviar" at most VERIFY_MAX_SENDS per alert, VERIFY_RESEND_MINUTES apart) and at most
// VERIFY_PER_CONTACT_DAILY codes per address/chat per day across the whole site (v/<hash>/<day>).
// Price notifications are sent only after the code is typed back (POST action 'verify'); wrong
// codes are limited to VERIFY_MAX_ATTEMPTS. Until then the alert works on the site only.
import { createHash, randomUUID, randomInt, timingSafeEqual } from 'node:crypto';
import { params } from './params.js';
import { normalize } from './normalize.js';
import { serpSearch } from './providers/serpapi.js';
import { HttpError } from './errors.js';
import { uiLang } from './validate.js';
import { notify as defaultNotify, channels, sendVerification } from './notify.js';
import { messageCode } from './messages.js';

const intEnv = (v, def, max) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : def;
};
export const limits = (env = process.env) => ({
  maxDaily: intEnv(env.ALERT_MAX_DAILY, 5, 50),
  perOwner: intEnv(env.ALERT_MAX_PER_OWNER, 5, 50),
  total: intEnv(env.ALERT_MAX_TOTAL, 30, 500),
  minCheckMinutes: intEnv(env.ALERT_MIN_CHECK_MINUTES, 30, 24 * 60),
});

/** {data, etag} of a key (etag null when the store has no conditional writes). */
async function readMeta(store, key) {
  if (store.getWithMetadata) {
    const r = await store.getWithMetadata(key, { type: 'json' });
    return r ? { data: r.data ?? null, etag: r.etag || null } : { data: null, etag: null };
  }
  return { data: await store.get(key, { type: 'json' }), etag: null };
}

/** Write only if the key is unchanged since readMeta (etag) / still absent. Returns true when written. */
async function writeIf(store, key, value, etag) {
  const res = await store.setJSON(key, value, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
  // Stores without conditional writes return undefined: accept.
  return !res || res.modified !== false;
}

const pause = i => new Promise(r => setTimeout(r, Math.random() * 20 * i));

export const ownerHash = token => createHash('sha256').update('voa-alerts:' + token).digest('hex').slice(0, 32);
export const validOwner = t => typeof t === 'string' && /^[A-Za-z0-9_-]{20,80}$/.test(t);
const today = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

export const VERIFY_MAX_SENDS = 3, VERIFY_RESEND_MINUTES = 10, VERIFY_PER_CONTACT_DAILY = 3, VERIFY_MAX_ATTEMPTS = 5;
const codeHash = (id, code) => createHash('sha256').update(`voa-verify:${id}:${code}`).digest('hex');
const contactKey = (c, now) => `v/${createHash('sha256').update(`voa-contact:${c.type}:${String(c.value).toLowerCase()}`).digest('hex').slice(0, 32)}/${today(now)}`;
/** Notifications may go to this alert's contact (no contact, or a confirmed one). */
export const contactVerified = a => !a.contact || a.contact.type === 'none' || a.contactVerified === true;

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
  // UI language of whoever created the alert (provider text in checks, Google Flights link)
  const lang = uiLang(q.lang || body.lang);
  if (lang !== 'pt-BR') query.lang = lang;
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
  const { owner, verify, ...rest } = a;
  return {
    ...rest,
    contact: { type: c.type, masked },
    contactVerified: contactVerified(a),
    verifyPending: !contactVerified(a) && !!verify?.hash,
    ...(a.lastError && messageCode(a.lastError) ? { lastErrorCode: messageCode(a.lastError).code } : {}),
  };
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

export async function createAlert(store, token, body, { env = process.env, now = Date.now(), send = sendVerification } = {}) {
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
    contactVerified: v.contact.type === 'none',
  };
  const key = `a/${owner}/${a.id}`;
  await store.setJSON(key, a);
  // Check after write: a create running at the same time may have passed the checks above
  // too. Whoever lists after both writes sees both and backs out, so the caps hold.
  const after = (await readAll(store, `a/${owner}/`)).filter(x => x.alert.status !== 'expired');
  // Canonical order (oldest first, then key): earlier alerts win, later ones back out.
  const before = x => x.alert.createdAt < a.createdAt || (x.alert.createdAt === a.createdAt && x.key < key);
  if (after.some(x => x.key !== key && before(x) && JSON.stringify(x.alert.query) === JSON.stringify(v.query))) {
    await store.delete(key);
    throw new HttpError(409, 'Você já tem um alerta para esta mesma busca.');
  }
  if (after.filter(before).length >= L.perOwner) {
    await store.delete(key);
    throw new HttpError(409, `Limite de ${L.perOwner} alertas ativos por pessoa. Apague um para criar outro.`);
  }
  const { blobs: allNow = [] } = await store.list({ prefix: 'a/' });
  if (allNow.length > L.total) {
    await store.delete(key);
    throw new HttpError(409, 'O site atingiu o limite de alertas (protege a franquia gratuita). Tente mais tarde.');
  }
  if (a.contact.type !== 'none' && a.channelReady) {
    await sendCode(store, key, a, { env, now, send });
  }
  return a;
}

/** Send (or resend) the confirmation code of alert `a` (saved at `key`); updates a.verify / a.lastError. */
async function sendCode(store, key, a, { env, now, send }) {
  const v = a.verify || { sends: 0, attempts: 0 };
  // site-wide cap per address / chat id per day (the same victim cannot be flooded with codes)
  const ck = contactKey(a.contact, now);
  for (let i = 0; i < 12; i++) {
    if (i) await pause(i);
    const { data, etag } = await readMeta(store, ck);
    const n = data?.sends || 0;
    if (n >= VERIFY_PER_CONTACT_DAILY) {
      a.lastError = 'Limite diário de códigos para este contato. Tente amanhã.';
      await store.setJSON(key, a);
      return false;
    }
    if (await writeIf(store, ck, { sends: n + 1 }, etag)) break;
    if (i === 11) return false;
  }
  const code = String(randomInt(0, 1e6)).padStart(6, '0');
  a.verify = { hash: codeHash(a.id, code), sends: v.sends + 1, attempts: 0, sentAt: new Date(now).toISOString() };
  const r = await send(a.contact, code, { env });
  a.lastError = r?.sent ? null : (r?.error || 'Não foi possível enviar o código de confirmação.');
  await store.setJSON(key, a);
  return !!r?.sent;
}

/** POST action 'resend': a new code (VERIFY_MAX_SENDS per alert, VERIFY_RESEND_MINUTES apart). */
export async function resendCode(store, token, id, { env = process.env, now = Date.now(), send = sendVerification } = {}) {
  const { key, a } = await own(store, token, id);
  if (contactVerified(a)) return a;
  if (!a.channelReady) throw new HttpError(409, 'O canal de aviso não está configurado no site.');
  const v = a.verify || { sends: 0 };
  if (v.sends >= VERIFY_MAX_SENDS) throw new HttpError(429, 'Limite de reenvios do código atingido. Apague o alerta e crie outro.');
  const since = v.sentAt ? now - Date.parse(v.sentAt) : Infinity;
  if (since < VERIFY_RESEND_MINUTES * 60000) throw new HttpError(429, `Aguarde ${Math.max(1, Math.ceil((VERIFY_RESEND_MINUTES * 60000 - since) / 60000))} min para pedir outro código.`);
  await sendCode(store, key, a, { env, now, send });
  return a;
}

/** POST action 'verify' {code}: confirms the contact (VERIFY_MAX_ATTEMPTS wrong codes per code sent). */
export async function verifyContact(store, token, id, code) {
  const { key, a } = await own(store, token, id);
  if (contactVerified(a)) return a;
  const v = a.verify;
  if (!v?.hash) throw new HttpError(409, 'Nenhum código foi enviado para este alerta.');
  if (v.attempts >= VERIFY_MAX_ATTEMPTS) throw new HttpError(429, 'Muitas tentativas. Peça um novo código.');
  const given = typeof code === 'string' || typeof code === 'number' ? String(code).replace(/\D/g, '') : '';
  const ok = given.length === 6 && timingSafeEqual(Buffer.from(codeHash(a.id, given), 'hex'), Buffer.from(v.hash, 'hex'));
  if (!ok) {
    v.attempts = (v.attempts || 0) + 1;
    await store.setJSON(key, a);
    throw new HttpError(400, 'Código incorreto.');
  }
  a.contactVerified = true;
  delete a.verify;
  a.lastError = null;
  await store.setJSON(key, a);
  return a;
}

async function own(store, token, id) {
  if (!validOwner(token)) throw new HttpError(400, 'Token de alertas inválido.');
  if (typeof id !== 'string' || !/^[a-f0-9]{16}$/.test(id)) throw new HttpError(400, 'Alerta inválido.');
  const key = `a/${ownerHash(token)}/${id}`;
  const a = await store.get(key, { type: 'json' });
  if (!a) throw new HttpError(404, 'Alerta não encontrado.');
  return { key, a };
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

/**
 * Atomically take one search from today's budget. Returns the new count, or null when the
 * budget is used up (or the counter kept conflicting).
 */
export async function reserve(store, env = process.env, now = Date.now()) {
  const key = `d/${today(now)}`;
  const max = limits(env).maxDaily;
  for (let i = 0; i < 12; i++) {
    if (i) await pause(i);
    const { data, etag } = await readMeta(store, key);
    const checks = data?.checks || 0;
    if (checks >= max) return null;
    if (await writeIf(store, key, { ...(data || {}), checks: checks + 1 }, etag)) return checks + 1;
  }
  console.error('[voa] alerts: daily budget update conflicted 12 times');
  return null;
}

const dailyLimitError = max => new HttpError(429, `Limite diário de ${max} verificações atingido (protege a franquia). Tente amanhã.`);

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
export async function checkOne(store, key, a, { env = process.env, now = Date.now(), search = defaultSearch, notify = defaultNotify, reserved = false } = {}) {
  if (!reserved && (await reserve(store, env, now)) === null) throw dailyLimitError(limits(env).maxDaily);
  delete a.checkingAt;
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
      // notify once per new low (no repeated messages for the same price), confirmed contacts only
      if (!contactVerified(a)) {
        if (a.contact?.type !== 'none') a.lastError = 'Contato não confirmado: o aviso aparece só no site.';
      } else if (a.notifiedPrice === null || price < a.notifiedPrice) {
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
  if (typeof id !== 'string' || !/^[a-f0-9]{16}$/.test(id)) throw new HttpError(400, 'Alerta inválido.');
  const key = `a/${ownerHash(token)}/${id}`;
  const { data: a, etag } = await readMeta(store, key);
  if (!a) throw new HttpError(404, 'Alerta não encontrado.');
  if (expired(a, now)) {
    a.status = 'expired';
    await store.setJSON(key, a);
    throw new HttpError(409, 'A data da viagem já passou; o alerta expirou.');
  }
  const L = limits(env);
  const minMs = L.minCheckMinutes * 60000;
  const since = a.lastCheckedAt ? now - Date.parse(a.lastCheckedAt) : Infinity;
  if (minMs && since >= 0 && since < minMs)
    throw new HttpError(429, `Este alerta foi verificado há pouco. Tente de novo em ${Math.max(1, Math.ceil((minMs - since) / 60000))} min.`);
  // Claim the alert so parallel clicks on it run one search at most (stale claims expire in 2 min).
  if (a.checkingAt && now - Date.parse(a.checkingAt) < 120000 && now >= Date.parse(a.checkingAt))
    throw new HttpError(409, 'Outra verificação está em andamento. Tente de novo em instantes.');
  const claimed = { ...a, checkingAt: new Date(now).toISOString() };
  if (!(await writeIf(store, key, claimed, etag))) throw new HttpError(409, 'Outra verificação está em andamento. Tente de novo em instantes.');
  if ((await reserve(store, env, now)) === null) {
    delete claimed.checkingAt;
    await store.setJSON(key, claimed);
    throw dailyLimitError(L.maxDaily);
  }
  return checkOne(store, key, claimed, { ...opts, reserved: true });
}

/**
 * Scheduled run: expire past alerts, then check the least recently checked
 * ones while the daily budget lasts.
 */
export async function runChecks(store, opts = {}) {
  const env = opts.env || process.env, now = opts.now || Date.now();
  const all = await readAll(store, 'a/');
  // drop yesterday's (and older) per-contact code counters
  const { blobs: counters = [] } = await store.list({ prefix: 'v/' });
  for (const b of counters) if (b.key.slice(-10) < today(now)) await store.delete(b.key);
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
  const results = [];
  for (const x of due) {
    // reserve each search atomically (manual checks may be spending at the same time)
    if ((await reserve(store, env, now)) === null) break;
    results.push(await checkOne(store, x.key, x.alert, { ...opts, reserved: true }));
  }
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
