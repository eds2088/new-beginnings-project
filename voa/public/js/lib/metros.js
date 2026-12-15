// Metropolitan (city) codes that group several airports — "Todos os aeroportos da cidade".
// Pure module (no DOM): imported by the browser (form/autocomplete/share) and by
// the backend (api/lib/params.js expands them before calling SerpApi).
// Only codes that do not clash with a real commercial airport code are listed.

export const METROS = {
  SAO: { city: 'São Paulo', cc: 'BR', airports: ['GRU', 'CGH', 'VCP'] },
  RIO: { city: 'Rio de Janeiro', cc: 'BR', airports: ['GIG', 'SDU'] },
  BHZ: { city: 'Belo Horizonte', cc: 'BR', airports: ['CNF', 'PLU'] },
  NYC: { city: 'Nova York', cc: 'US', airports: ['JFK', 'EWR', 'LGA'] },
  WAS: { city: 'Washington', cc: 'US', airports: ['IAD', 'DCA', 'BWI'] },
  CHI: { city: 'Chicago', cc: 'US', airports: ['ORD', 'MDW'] },
  ORL: { city: 'Orlando', cc: 'US', airports: ['MCO', 'SFB'] },
  YTO: { city: 'Toronto', cc: 'CA', airports: ['YYZ', 'YTZ'] },
  BUE: { city: 'Buenos Aires', cc: 'AR', airports: ['EZE', 'AEP'] },
  LON: { city: 'Londres', cc: 'GB', airports: ['LHR', 'LGW', 'STN', 'LTN', 'LCY', 'SEN'] },
  PAR: { city: 'Paris', cc: 'FR', airports: ['CDG', 'ORY', 'BVA'] },
  MIL: { city: 'Milão', cc: 'IT', airports: ['MXP', 'LIN', 'BGY'] },
  ROM: { city: 'Roma', cc: 'IT', airports: ['FCO', 'CIA'] },
  MOW: { city: 'Moscou', cc: 'RU', airports: ['SVO', 'DME'] },
  TYO: { city: 'Tóquio', cc: 'JP', airports: ['NRT', 'HND'] },
  OSA: { city: 'Osaka', cc: 'JP', airports: ['KIX', 'ITM'] },
  SEL: { city: 'Seul', cc: 'KR', airports: ['ICN', 'GMP'] },
  BJS: { city: 'Pequim', cc: 'CN', airports: ['PEK', 'PKX'] },
};

/** Max airport codes per field accepted by the backend (validCode). */
export const MAX_CODES = 10;

export const isMetro = code => Object.prototype.hasOwnProperty.call(METROS, String(code || '').toUpperCase());

/**
 * Expand metro codes into their airports. Accepts "SAO,MIA" or ['SAO','MIA'];
 * returns a unique list (order kept). Unknown codes pass through unchanged.
 */
export function expandMetros(list) {
  const arr = Array.isArray(list) ? list : String(list || '').split(/[ ,;]+/);
  const out = [];
  for (const raw of arr) {
    const c = String(raw || '').trim().toUpperCase();
    if (!c) continue;
    for (const a of isMetro(c) ? METROS[c].airports : [c]) if (!out.includes(a)) out.push(a);
  }
  return out;
}

/**
 * Inverse of expandMetros for display / short URLs: when every airport of a
 * metro is present, replace them by the metro code (first position kept).
 */
export function collapseMetros(list) {
  const arr = expandMetros(list);
  let out = [...arr];
  for (const [code, m] of Object.entries(METROS)) {
    if (m.airports.every(a => out.includes(a))) {
      const at = Math.min(...m.airports.map(a => out.indexOf(a)));
      out = out.filter(a => !m.airports.includes(a));
      out.splice(at, 0, code);
    }
  }
  return out;
}
