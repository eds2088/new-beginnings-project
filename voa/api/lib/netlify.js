// Helpers for Netlify v2 functions: (Request, context) => Response.
//
// - toNetlify(handler): wraps a Vercel/Express-style handler(req, res) where
//   res has .status(n).json(x), so the same code runs on Netlify and server.js.
// - json(body, status): JSON Response with no-store caching; known pt-BR messages in
//   `error` / `reason` get a stable `code` / `reasonCode` (messages.js) for the UI to translate.
// - readJson(request): parse body, returning null on invalid JSON.
// - requireAccess(request): returns a 401 Response when the access code is wrong.
import { accessOk, ACCESS_ERROR } from './access.js';
import { withCodes } from './messages.js';

export const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(withCodes(body)), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });

export async function readJson(request) {
  try { return JSON.parse(await request.text()); } catch { return null; }
}

export function requireAccess(request, env = process.env) {
  return accessOk(request.headers.get('x-voa-code'), env) ? null : json({ error: ACCESS_ERROR }, 401);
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
