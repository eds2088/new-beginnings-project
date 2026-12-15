// Builds public/data/airports.json from scripts/airports.txt (no build step at
// deploy time: the generated JSON is committed). Run: node scripts/build-airports.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const COUNTRIES = {
  BR: 'Brasil', AR: 'Argentina', CL: 'Chile', UY: 'Uruguai', PY: 'Paraguai', PE: 'Peru', CO: 'Colômbia', EC: 'Equador',
  BO: 'Bolívia', VE: 'Venezuela', GY: 'Guiana', SR: 'Suriname', GF: 'Guiana Francesa', PA: 'Panamá', CR: 'Costa Rica',
  SV: 'El Salvador', GT: 'Guatemala', HN: 'Honduras', NI: 'Nicarágua', BZ: 'Belize', CU: 'Cuba', DO: 'República Dominicana',
  PR: 'Porto Rico', JM: 'Jamaica', BS: 'Bahamas', AW: 'Aruba', CW: 'Curaçao', BQ: 'Bonaire', SX: 'Sint Maarten',
  TT: 'Trinidad e Tobago', BB: 'Barbados', GP: 'Guadalupe', MQ: 'Martinica', KY: 'Ilhas Cayman', MX: 'México',
  US: 'Estados Unidos', CA: 'Canadá', PT: 'Portugal', ES: 'Espanha', FR: 'França', GB: 'Reino Unido', IE: 'Irlanda',
  IT: 'Itália', DE: 'Alemanha', NL: 'Países Baixos', BE: 'Bélgica', LU: 'Luxemburgo', CH: 'Suíça', AT: 'Áustria',
  CZ: 'Tchéquia', HU: 'Hungria', PL: 'Polônia', DK: 'Dinamarca', SE: 'Suécia', NO: 'Noruega', FI: 'Finlândia',
  IS: 'Islândia', GR: 'Grécia', TR: 'Turquia', RO: 'Romênia', BG: 'Bulgária', RS: 'Sérvia', HR: 'Croácia',
  SI: 'Eslovênia', MT: 'Malta', CY: 'Chipre', AL: 'Albânia', LV: 'Letônia', EE: 'Estônia', LT: 'Lituânia',
  UA: 'Ucrânia', RU: 'Rússia', AE: 'Emirados Árabes Unidos', QA: 'Catar', IL: 'Israel', JO: 'Jordânia',
  SA: 'Arábia Saudita', OM: 'Omã', BH: 'Bahrein', KW: 'Kuwait', LB: 'Líbano', ZA: 'África do Sul', EG: 'Egito',
  MA: 'Marrocos', TN: 'Tunísia', DZ: 'Argélia', ET: 'Etiópia', KE: 'Quênia', TZ: 'Tanzânia', NG: 'Nigéria',
  GH: 'Gana', SN: 'Senegal', AO: 'Angola', MZ: 'Moçambique', CV: 'Cabo Verde', MU: 'Maurício', SC: 'Seychelles',
  RW: 'Ruanda', NA: 'Namíbia', ZW: 'Zimbábue', MG: 'Madagascar', JP: 'Japão', KR: 'Coreia do Sul', CN: 'China',
  HK: 'Hong Kong', MO: 'Macau', TW: 'Taiwan', TH: 'Tailândia', SG: 'Singapura', MY: 'Malásia', ID: 'Indonésia',
  PH: 'Filipinas', VN: 'Vietnã', KH: 'Camboja', MM: 'Mianmar', IN: 'Índia', LK: 'Sri Lanka', MV: 'Maldivas',
  NP: 'Nepal', BD: 'Bangladesh', PK: 'Paquistão', UZ: 'Uzbequistão', KZ: 'Cazaquistão', AZ: 'Azerbaijão',
  GE: 'Geórgia', AM: 'Armênia', MN: 'Mongólia', AU: 'Austrália', NZ: 'Nova Zelândia', FJ: 'Fiji',
  PF: 'Polinésia Francesa', NC: 'Nova Caledônia', GU: 'Guam',
};

const rows = [];
const seen = new Set();
for (const [n, raw] of fs.readFileSync(path.join(ROOT, 'scripts/airports.txt'), 'utf8').split('\n').entries()) {
  const line = raw.trim();
  if (!line || line.startsWith('#')) continue;
  const [code, city, name, cc, lat, lon, tz, uf = ''] = line.split('|');
  const bad = m => { throw new Error(`airports.txt:${n + 1}: ${m}: ${line}`); };
  if (!/^[A-Z]{3}$/.test(code)) bad('IATA');
  if (seen.has(code)) bad('duplicate');
  if (!COUNTRIES[cc]) bad('country');
  if (!(Math.abs(+lat) <= 90 && Math.abs(+lon) <= 180)) bad('coordinates');
  if (!/^[A-Za-z_]+\/[A-Za-z_\/]+$/.test(tz)) bad('timezone');
  if (cc === 'BR' && !/^[A-Z]{2}$/.test(uf)) bad('UF');
  seen.add(code);
  rows.push([code, city, name, cc, Math.round(+lat * 1e4) / 1e4, Math.round(+lon * 1e4) / 1e4, tz, uf]);
}
const out = {
  version: 1,
  fields: ['iata', 'city', 'name', 'cc', 'lat', 'lon', 'tz', 'uf'],
  countries: COUNTRIES,
  airports: rows,
};
fs.writeFileSync(path.join(ROOT, 'public/data/airports.json'), JSON.stringify(out) + '\n');
console.log(`public/data/airports.json: ${rows.length} airports (${rows.filter(r => r[3] === 'BR').length} in Brazil)`);
