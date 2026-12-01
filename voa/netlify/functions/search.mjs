import handler from '../../api/search.js';
export default async (request) => {
  const body = request.method === 'POST' ? await request.text() : '';
  let status = 200, out;
  const res = {
    status(n) { status = n; return res; },
    json(x) { out = x; return res; },
  };
  await handler({ method: request.method, headers: Object.fromEntries(request.headers), body }, res);
  return new Response(JSON.stringify(out), { status, headers: { 'Content-Type': 'application/json' } });
};
export const config = { path: '/api/search' };
