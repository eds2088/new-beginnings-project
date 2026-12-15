// Optional shared access code (env VOA_ACCESS_CODE), sent by the browser in
// the x-voa-code header. Comparison ignores case and surrounding spaces (people type it
// on phones), so the code itself must be LONG and RANDOM (README: 20+ characters).
//
// Brute-force protection (checkAccess):
// - constant-time comparison of SHA-256 digests (no timing hints, no length leak);
// - wrong codes are counted per client IP and hour (Netlify Blobs store "voa-guard",
//   in memory under VOA_MOCK / when Blobs is unavailable). After ACCESS_MAX_FAILS
//   (default 20, 0 = off) wrong codes in the hour, further guesses from that IP get 429
//   without being compared. A correct code is never slowed down (no store read).
// The client IP comes from Netlify's x-nf-client-connection-ip header (set by Netlify,
// and by server.js locally); X-Forwarded-For is not trusted (spoofable).
import { createHash, timingSafeEqual } from 'node:crypto';
import { memoryStore } from './alerts-store.js';
import { mockEnabled } from './providers/mock.js';

const norm = s => String(s ?? '').trim().toLowerCase();
const digest = s => createHash('sha256').update('voa-access:' + s).digest();

export function accessOk(code, env = process.env) {
  if (!env.VOA_ACCESS_CODE) return true;
  return timingSafeEqual(digest(norm(code)), digest(norm(env.VOA_ACCESS_CODE)));
}

// pt-BR text; responses also carry code 'access_denied' / 'access_locked' (api/lib/messages.js) for i18n.
export const ACCESS_ERROR = 'Código de acesso incorreto.';
export const ACCESS_LOCKED = 'Muitas tentativas com código errado. Tente de novo mais tarde.';

export const GUARD_STORE = 'voa-guard';

export function maxFails(env = process.env) {
  const n = Number.parseInt(env.ACCESS_MAX_FAILS, 10);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 10000) : 20;
}

/** Client IP from a header getter (Netlify's own header only). */
export const clientIp = get => String(get('x-nf-client-connection-ip') || '').trim().slice(0, 64) || 'unknown';

let mem = null, injected = null;
/** Tests may inject a store (null restores the default). */
export const setGuardStore = s => { injected = s; };

async function guardStore(env) {
  if (injected) return injected;
  if (mockEnabled(env) || env.VOA_GUARD_MEMORY === '1') return (mem ||= memoryStore());
  try {
    const { getStore } = await import('@netlify/blobs');
    return getStore({ name: GUARD_STORE, consistency: 'strong' });
  } catch {
    return (mem ||= memoryStore());
  }
}

const hour = now => new Date(now).toISOString().slice(0, 13); // 2027-01-14T09
const failKey = (ip, now) => `f/${createHash('sha256').update('voa-ip:' + ip).digest('hex').slice(0, 24)}/${hour(now)}`;

/**
 * null when access is allowed, else {status: 401|429, error}.
 * @param {string} code  x-voa-code header value
 */
export async function checkAccess(code, { env = process.env, ip = 'unknown', now = Date.now() } = {}) {
  if (!env.VOA_ACCESS_CODE) return null;
  if (accessOk(code, env)) return null;
  const max = maxFails(env);
  if (!max) return { status: 401, error: ACCESS_ERROR };
  try {
    const store = await guardStore(env);
    const key = failKey(ip, now);
    const fails = (await store.get(key, { type: 'json' }))?.fails || 0;
    if (fails >= max) return { status: 429, error: ACCESS_LOCKED };
    await store.setJSON(key, { fails: fails + 1 });
  } catch (e) {
    console.error('[voa] access guard unavailable', e?.message);
  }
  return { status: 401, error: ACCESS_ERROR };
}

/** Delete counters of past hours (called by the daily scheduled function). */
export async function purgeGuard(env = process.env, now = Date.now()) {
  const store = await guardStore(env);
  const { blobs = [] } = await store.list({ prefix: 'f/' });
  let n = 0;
  for (const b of blobs) if (b.key.slice(-13) < hour(now)) { await store.delete(b.key); n++; }
  return n;
}
