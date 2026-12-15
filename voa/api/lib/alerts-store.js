// Storage for price alerts.
//
// Production (Netlify): @netlify/blobs store "voa-alerts" (strong consistency).
// Development / tests (VOA_MOCK=1 or VOA_ALERTS_MEMORY=1): in-memory store with
// the same small interface, shared by every function in the process.
//
// Interface (subset of @netlify/blobs Store):
//   get(key, {type:'json'}) -> object | null
//   getWithMetadata(key, {type:'json'}) -> {data, etag} | null
//   setJSON(key, value, {onlyIfMatch?, onlyIfNew?}) -> {modified, etag}
//   delete(key)
//   list({prefix}) -> {blobs: [{key}]}
import { mockEnabled } from './providers/mock.js';
import { HttpError } from './errors.js';

export const STORE_NAME = 'voa-alerts';

export function memoryStore() {
  const m = new Map();
  const tags = new Map();
  let v = 0;
  return {
    async get(key) { return m.has(key) ? JSON.parse(m.get(key)) : null; },
    async getWithMetadata(key) { return m.has(key) ? { data: JSON.parse(m.get(key)), etag: tags.get(key), metadata: {} } : null; },
    async setJSON(key, value, opts = {}) {
      if (opts.onlyIfMatch && (!m.has(key) || tags.get(key) !== opts.onlyIfMatch)) return { modified: false };
      if (opts.onlyIfNew && m.has(key)) return { modified: false };
      m.set(key, JSON.stringify(value));
      tags.set(key, `"${++v}"`);
      return { modified: true, etag: tags.get(key) };
    },
    async delete(key) { m.delete(key); tags.delete(key); },
    async list({ prefix = '' } = {}) { return { blobs: [...m.keys()].filter(k => k.startsWith(prefix)).sort().map(key => ({ key })) }; },
    _map: m,
  };
}

let mem = null;
let injected = null;

/** Tests may inject a store (null restores the default). */
export const setAlertStore = s => { injected = s; };

export async function alertStore(env = process.env) {
  if (injected) return injected;
  if (mockEnabled(env) || env.VOA_ALERTS_MEMORY === '1') return (mem ||= memoryStore());
  try {
    const { getStore } = await import('@netlify/blobs');
    return getStore({ name: STORE_NAME, consistency: 'strong' });
  } catch (e) {
    console.error('[voa] @netlify/blobs unavailable', e);
    throw new HttpError(503, 'Alertas indisponíveis: armazenamento (Netlify Blobs) não configurado.');
  }
}
