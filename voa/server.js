// Local dev server (no dependencies). Mirrors the Netlify setup:
//  - static files from public/ (publish dir) with proper content types;
//  - every netlify/functions/<name>.mjs (Netlify v2: default export
//    (Request, context) => Response, optional `config.path`) is routed at its
//    config.path, or at /api/<name> and /.netlify/functions/<name> otherwise.
// Usage: PORT=3000 node server.js   |   VOA_MOCK=1 node server.js (fixtures, no quota)
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const FUNCTIONS = path.join(ROOT, 'netlify', 'functions');

export const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.map': 'application/json; charset=utf-8',
};

/** Compile a Netlify path pattern ("/api/x", "/api/x/:id", "/api/x/*") to a matcher. */
function compile(pattern) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/\/+$/, '').split('/').map(part => {
    if (part === '*') { keys.push('0'); return '(.*)'; }
    if (part.startsWith(':')) { keys.push(part.slice(1)); return '([^/]+)'; }
    return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }).join('/') + '/?$');
  return pathname => {
    const m = pathname.match(re);
    return m ? Object.fromEntries(keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) : null;
  };
}

let routes = [];
async function loadFunctions() {
  const out = [];
  let files = [];
  try { files = await fs.readdir(FUNCTIONS); } catch { /* no functions dir */ }
  for (const file of files.filter(f => /\.(mjs|js)$/.test(f)).sort()) {
    const name = file.replace(/\.(mjs|js)$/, '');
    try {
      const mod = await import(pathToFileURL(path.join(FUNCTIONS, file)).href);
      if (typeof mod.default !== 'function') continue;
      const paths = mod.config?.path ? [].concat(mod.config.path) : ['/api/' + name];
      paths.push('/.netlify/functions/' + name);
      for (const p of paths) out.push({ name, match: compile(p), handler: mod.default });
    } catch (e) {
      console.error(`[server] failed to load function ${file}:`, e);
    }
  }
  routes = out;
  return out;
}

async function toRequest(req, port) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) v.forEach(x => headers.append(k, x)); else if (v != null) headers.set(k, v);
  }
  // like Netlify: the client IP header comes from the connection, never from the client
  headers.set('x-nf-client-connection-ip', req.socket?.remoteAddress || 'unknown');
  const hasBody = !['GET', 'HEAD'].includes(req.method) && chunks.length;
  return new Request(`http://localhost:${port}${req.url}`, {
    method: req.method,
    headers,
    body: hasBody ? Buffer.concat(chunks) : undefined,
  });
}

async function sendResponse(res, response) {
  const headers = {};
  response.headers.forEach((v, k) => {
    if (k === 'set-cookie') return;
    headers[k] = v;
  });
  const cookies = response.headers.getSetCookie?.() || [];
  if (cookies.length) headers['set-cookie'] = cookies;
  res.writeHead(response.status, headers);
  res.end(Buffer.from(await response.arrayBuffer()));
}

async function serveFunction(req, res, url, port) {
  let found;
  for (const r of routes) {
    const params = r.match(url.pathname);
    if (params) { found = { ...r, params }; break; }
  }
  if (!found) {
    // a function created while the server is running
    await loadFunctions();
    for (const r of routes) {
      const params = r.match(url.pathname);
      if (params) { found = { ...r, params }; break; }
    }
  }
  if (!found) return false;
  const request = await toRequest(req, port);
  const context = {
    params: found.params,
    ip: req.socket.remoteAddress,
    geo: {},
    site: { name: 'voa-local', url: `http://localhost:${port}` },
    deploy: { context: 'dev' },
    url,
    waitUntil: p => Promise.resolve(p).catch(e => console.error('[server] waitUntil', e)),
  };
  try {
    const response = await found.handler(request, context);
    await sendResponse(res, response instanceof Response ? response : new Response(null, { status: 204 }));
  } catch (e) {
    console.error(`[server] function ${found.name} crashed:`, e);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Erro interno.' }));
  }
  return true;
}

async function serveStatic(req, res, url) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { rel = '/'; }
  let file = path.normalize(path.join(PUBLIC, rel));
  if (file !== PUBLIC && !file.startsWith(PUBLIC + path.sep)) {
    res.writeHead(403); return res.end();
  }
  try {
    if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
  } catch {
    // extension-less unknown path -> SPA fallback to index.html; asset -> 404
    if (path.extname(file)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
    file = path.join(PUBLIC, 'index.html');
  }
  try {
    const data = await fs.readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404); res.end();
  }
}

export async function createServer(port = Number(process.env.PORT) || 3000) {
  await loadFunctions();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    try {
      if ((url.pathname.startsWith('/api/') || url.pathname.startsWith('/.netlify/functions/')) && await serveFunction(req, res, url, port)) return;
      if (url.pathname.startsWith('/api/')) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Função não encontrada.' }));
      }
      await serveStatic(req, res, url);
    } catch (e) {
      console.error('[server]', e);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  return new Promise(resolve => server.listen(port, () => resolve(server)));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  await createServer(port);
  console.log(`Voa em http://localhost:${port}${process.env.VOA_MOCK === '1' || process.env.VOA_MOCK === 'true' ? ' (MOCK: fixtures, sem consumir SerpApi)' : ''}`);
  console.log('Funções:', [...new Set(routes.map(r => r.name))].join(', ') || 'nenhuma');
}
