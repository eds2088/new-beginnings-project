// Helpers for Netlify v2 functions: (Request, context) => Response.
//
// - toNetlify(handler): wraps a Vercel/Express-style handler(req, res) where
//   res has .status(n).json(x), so the same code runs on Netlify and server.js.
// - json(body, status): JSON Response with no-store caching; known pt-BR messages in
//   `error` / `reason` get a stable `code` / `reasonCode` (messages.js) for the UI to translate.
// - readJson(request): parse body, returning null on invalid JSON.
// - requireAccess(request): async; a 401 Response when the access code is wrong, 429 after
//   too many wrong codes from the same IP (api/lib/access.js).
import { checkAccess, clientIp } from './access.js';
import { withCodes } from './messages.js';

export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(withCodes(body)), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });

export async function readJson(request) {
  try { return JSON.parse(await request.text()); } catch { return null; }
}

/** null when allowed, else a 401 (wrong code) / 429 (too many wrong codes from this IP) Response. */
export async function requireAccess(request, env = process.env) {
  const r = await checkAccess(request.headers.get('x-voa-code'), { env, ip: clientIp(k => request.headers.get(k)) });
  return r ? json({ error: r.error }, r.status) : null;
}

export function toNetlify(handler) {
  return async request => {
    const body = request.method === 'POST' ? await request.text() : '';
    let status = 200, out;
    const res = {
      status(n) { status = n; return res; },
      json(x) { out = x; return res; },
    };
    await handler({ method: request.method, headers: Object.fromEntries(request.headers), body }, res);
    return json(out, status);
  };
}
