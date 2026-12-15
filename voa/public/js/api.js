// fetch wrapper for the backend functions at /api/<name>.
// Adds the access code header (x-voa-code), parses JSON errors into ApiError
// and applies a timeout. Use it for every new backend function.
// Emits api:done {name, method} after every successful call.
import { emit } from './state.js';
import { t } from './i18n.js';

const ACCESS_KEY = 'voa';

export class ApiError extends Error {
  constructor(message, status = 0, body = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

/** Current access code: the #access field, falling back to the remembered one. */
export function getAccessCode() {
  const el = document.getElementById('access');
  let v = el?.value || '';
  if (!v) {
    try { v = localStorage.getItem(ACCESS_KEY) || ''; } catch { /* storage blocked */ }
    if (el) el.value = v;
  }
  return v;
}

export function rememberAccessCode(v) {
  try { localStorage.setItem(ACCESS_KEY, v); } catch { /* storage blocked */ }
}

/**
 * Call /api/<name>.
 * @param {string} name   function name, e.g. 'search'
 * @param {object} [body] JSON body (POST). Omit for GET.
 * @param {{method?:string, timeout?:number, signal?:AbortSignal, query?:object}} [opts]
 * @returns {Promise<any>} parsed JSON on 2xx; throws ApiError otherwise.
 */
export async function api(name, body, { method, timeout = 90000, signal, query } = {}) {
  method = method || (body === undefined ? 'GET' : 'POST');
  const code = getAccessCode();
  const signals = [AbortSignal.timeout(timeout), signal].filter(Boolean);
  const url = '/api/' + name + (query ? '?' + new URLSearchParams(query) : '');
  let r;
  try {
    r = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Voa-Code': code },
      body: method === 'GET' || method === 'HEAD' ? undefined : JSON.stringify(body ?? {}),
      signal: signals.length > 1 && AbortSignal.any ? AbortSignal.any(signals) : signals[0],
    });
  } catch (e) {
    if (e.name === 'TimeoutError') throw new ApiError(t('api.timeout', 'Tempo limite excedido. Tente novamente.'), 0);
    if (e.name === 'AbortError') throw new ApiError(t('api.aborted', 'Consulta cancelada.'), 0);
    throw new ApiError(t('api.network', 'Falha de conexão. Verifique sua internet e tente novamente.'), 0);
  }
  let j = null;
  try { j = await r.json(); } catch { /* non-JSON body */ }
  if (r.status === 401) emit('auth:required', {});
  if (!r.ok) throw new ApiError(j?.error || t('api.failed', 'Falha na pesquisa'), r.status, j);
  rememberAccessCode(code);
  emit('api:done', { name, method }); // e.g. quota.js refreshes the monthly counter
  return j ?? {};
}
