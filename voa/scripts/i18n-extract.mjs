// Lists every translatable string of the frontend: t('key', 'pt-BR fallback')
// calls in public/js/**/*.js (filter-panel.js / miles.js use T('k') = t('flt.k') / t('mi.k'))
// and data-i18n* attributes in public/index.html.
//
//   node scripts/i18n-extract.mjs            -> JSON {key: ptBR} on stdout
//   node scripts/i18n-extract.mjs --missing  -> keys missing in the en / es dictionaries
//
// Also imported by test/i18n.test.js (extract()).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PREFIX = { 'filter-panel.js': 'flt.', 'miles.js': 'mi.' };

/** Read one JS string literal starting at src[i] (quote char). Returns [value, end] or null. */
function literal(src, i) {
  const q = src[i];
  if (!`'"\``.includes(q)) return null;
  let out = '';
  for (let j = i + 1; j < src.length; j++) {
    const c = src[j];
    if (c === '\\') {
      const n = src[j + 1];
      out += n === 'n' ? '\n' : n === 'u' ? String.fromCharCode(parseInt(src.slice(j + 2, j + 6), 16)) : n;
      j += n === 'u' ? 5 : 1;
      continue;
    }
    if (q === '`' && c === '$' && src[j + 1] === '{') return null; // dynamic
    if (c === q) return [out, j + 1];
    out += c;
  }
  return null;
}

export function extractJs(src, prefix = '') {
  const found = {};
  const re = /(?<![\w.$])(t|T)\(\s*(['"])([\w.-]+)\2\s*(,\s*)?/g;
  let m;
  while ((m = re.exec(src))) {
    const key = (m[1] === 'T' ? prefix : '') + m[3];
    if ((m[1] === 'T' && !prefix) || key.endsWith('.')) continue; // skip the T() wrapper itself
    const lit = m[4] ? literal(src, m.index + m[0].length) : null;
    if (!(key in found) || (found[key] == null && lit)) found[key] = lit ? lit[0] : null;
  }
  return found;
}

export function extractHtml(src) {
  const found = {};
  const tagRe = /<([a-z0-9]+)\b([^>]*\bdata-i18n[^>]*)>([^<]*)/gi;
  let m;
  while ((m = tagRe.exec(src))) {
    const attrs = m[2], text = m[3].trim();
    const attr = name => attrs.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
    const add = (key, val) => { if (key && (!(key in found) || found[key] == null)) found[key] = val ?? null; };
    add(attr('data-i18n'), text);
    add(attr('data-i18n-label'), text);
    add(attr('data-i18n-placeholder'), attr('placeholder'));
    add(attr('data-i18n-aria'), attr('aria-label'));
    add(attr('data-i18n-title'), attr('title'));
  }
  return found;
}

export function extract(root = ROOT) {
  const all = {};
  const walk = dir => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) { if (f.name !== 'locales') walk(p); continue; }
      if (!f.name.endsWith('.js')) continue;
      const found = extractJs(fs.readFileSync(p, 'utf8'), PREFIX[f.name] || '');
      for (const [k, v] of Object.entries(found)) if (!(k in all) || all[k] == null) all[k] = v;
    }
  };
  walk(path.join(root, 'public/js'));
  for (const [k, v] of Object.entries(extractHtml(fs.readFileSync(path.join(root, 'public/index.html'), 'utf8')))) if (!(k in all) || all[k] == null) all[k] = v;
  return all;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = extract();
  if (process.argv.includes('--missing')) {
    const out = {};
    for (const loc of ['en', 'es']) {
      const dict = (await import(pathToFileURL(path.join(ROOT, `public/js/locales/${loc}.js`)).href)).default;
      out[loc] = Object.fromEntries(Object.entries(all).filter(([k]) => !(k in dict)));
    }
    console.log(JSON.stringify(out, null, 1));
  } else console.log(JSON.stringify(all, null, 1));
}
