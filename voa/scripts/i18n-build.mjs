// Merges translation chunks {key: [en, es]} into public/js/locales/en.js and es.js.
//   node scripts/i18n-build.mjs chunk1.json chunk2.json ...
// Existing entries are kept unless a chunk overrides them. Keys are sorted.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = { en: {}, es: {} };
for (const loc of ['en', 'es']) {
  const f = path.join(ROOT, `public/js/locales/${loc}.js`);
  if (fs.existsSync(f)) Object.assign(out[loc], (await import(pathToFileURL(f).href + '?' + Date.now())).default);
}
for (const file of process.argv.slice(2)) {
  for (const [k, [en, es]] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')))) { out.en[k] = en; out.es[k] = es; }
}
const NAMES = { en: 'English', es: 'Español' };
for (const loc of ['en', 'es']) {
  const keys = Object.keys(out[loc]).sort();
  const body = keys.map(k => `  ${JSON.stringify(k)}: ${JSON.stringify(out[loc][k])},`).join('\n');
  fs.writeFileSync(path.join(ROOT, `public/js/locales/${loc}.js`),
    `// ${NAMES[loc]} dictionary for i18n.js (key -> text). pt-BR is the fallback written in the code.\n// Keep {placeholders} identical to the pt-BR text. Check: node scripts/i18n-extract.mjs --missing\nexport default {\n${body}\n};\n`);
  console.log(loc, keys.length, 'keys');
}
