// Static reference data for the destination panel (pure; used by
// api/lib/destino.js and unit tests). Keyed by ISO 3166-1 alpha-2 country.
//
// Translations of the visa / vaccine prose: country-text.js (en, es) — keep them in sync.
//
// IMPORTANT: entry rules change. These are REFERENCE notes for a traveller with
// a BRAZILIAN passport, reviewed in December 2026. The UI always says
// "confirme em fontes oficiais" (Itamaraty / consulado / Anvisa).
//
// visa.level: 'domestic' | 'id' (RG aceito) | 'free' (sem visto) | 'eta' (autorização
// eletrônica) | 'evisa' (visto eletrônico / na chegada) | 'visa' (visto consular)
// yf (febre amarela): 'required' (certificado CIVP exigido de quem vem do Brasil),
// 'check' (pode ser exigido / recomendado), 'none'.

export const INFO_REVIEWED = '2026-12';

const SCHENGEN = {
  visa: { level: 'free', text: 'Sem visto até 90 dias a cada 180 (Espaço Schengen). Controle biométrico EES na fronteira; a autorização ETIAS está prevista para começar no fim de 2026 — confirme se já é exigida antes de embarcar.' },
  yf: 'none',
  vaccines: 'Nenhuma vacina exigida para entrada. Seguro-viagem com cobertura mínima de € 30 mil é exigido no Espaço Schengen.',
};
const MERCOSUL = {
  visa: { level: 'id', text: 'Sem visto até 90 dias. Aceita passaporte ou RG brasileiro (em bom estado; recomenda-se emitido há menos de 10 anos). CNH não vale.' },
};

const C = (o) => o;

export const COUNTRIES = {
  BR: C({ langs: ['pt'], currency: 'BRL', plugs: ['N', 'C'], volts: '127 V / 220 V', visa: { level: 'domestic', text: 'Viagem nacional: basta documento oficial com foto (RG, CNH ou passaporte; versões digitais oficiais são aceitas).' }, yf: 'check', vaccines: 'Febre amarela recomendada para várias regiões do país (Ministério da Saúde).' }),
  AR: C({ langs: ['es'], currency: 'ARS', plugs: ['I', 'C'], volts: '220 V', ...MERCOSUL, yf: 'none', vaccines: 'Nenhuma vacina exigida. Febre amarela recomendada para Misiones e Corrientes.' }),
  UY: C({ langs: ['es'], currency: 'UYU', plugs: ['C', 'F', 'I', 'L'], volts: '220 V', ...MERCOSUL, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  PY: C({ langs: ['es', 'gn'], currency: 'PYG', plugs: ['C'], volts: '220 V', ...MERCOSUL, yf: 'check', vaccines: 'Febre amarela recomendada; o certificado (CIVP) pode ser pedido.' }),
  CL: C({ langs: ['es'], currency: 'CLP', plugs: ['C', 'L'], volts: '220 V', ...MERCOSUL, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  BO: C({ langs: ['es'], currency: 'BOB', plugs: ['A', 'C'], volts: '230 V', ...MERCOSUL, yf: 'check', vaccines: 'Febre amarela: certificado (CIVP) pode ser exigido, especialmente para áreas tropicais. Altitude: atenção ao mal-estar em La Paz/Uyuni.' }),
  PE: C({ langs: ['es', 'qu'], currency: 'PEN', plugs: ['A', 'B', 'C'], volts: '220 V', ...MERCOSUL, yf: 'check', vaccines: 'Febre amarela recomendada para a Amazônia peruana. Altitude em Cusco.' }),
  CO: C({ langs: ['es'], currency: 'COP', plugs: ['A', 'B'], volts: '110 V', ...MERCOSUL, yf: 'check', vaccines: 'Febre amarela recomendada (exigida para alguns parques nacionais). Formulário Check-MIG online antes do voo.' }),
  EC: C({ langs: ['es'], currency: 'USD', plugs: ['A', 'B'], volts: '120 V', ...MERCOSUL, yf: 'check', vaccines: 'Febre amarela: certificado (CIVP) pode ser exigido de quem vem do Brasil. Galápagos tem regras próprias.' }),
  VE: C({ langs: ['es'], currency: 'VES', plugs: ['A', 'B'], volts: '120 V', visa: { level: 'id', text: 'Sem visto até 90 dias. Passaporte recomendado (situação consular instável — confirme com o Itamaraty).' }, yf: 'check', vaccines: 'Febre amarela recomendada; CIVP pode ser exigido.' }),
  US: C({ langs: ['en'], currency: 'USD', plugs: ['A', 'B'], volts: '120 V', visa: { level: 'visa', text: 'Visto americano (B1/B2) obrigatório, com entrevista no consulado. Passaporte válido durante toda a estadia.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida para turistas.' }),
  CA: C({ langs: ['en', 'fr'], currency: 'CAD', plugs: ['A', 'B'], volts: '120 V', visa: { level: 'eta', text: 'eTA (autorização eletrônica) só para quem teve visto canadense nos últimos 10 anos ou tem visto americano válido e chega de avião; nos demais casos, visto canadense.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida para turistas.' }),
  MX: C({ langs: ['es'], currency: 'MXN', plugs: ['A', 'B'], volts: '127 V', visa: { level: 'visa', text: 'Visto mexicano exigido desde 2022, dispensado para quem tem visto válido dos EUA, Canadá, Japão, Reino Unido ou Espaço Schengen (ou residência nesses países).' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  PA: C({ langs: ['es'], currency: 'PAB', plugs: ['A', 'B'], volts: '120 V', visa: { level: 'free', text: 'Sem visto para turismo (até 90 dias). Passaporte com validade mínima de 3 meses.' }, yf: 'check', vaccines: 'Febre amarela recomendada; CIVP pode ser pedido a quem vem do Brasil. O Panamá usa o dólar americano (USD) junto com o balboa.' }),
  CR: C({ langs: ['es'], currency: 'CRC', plugs: ['A', 'B'], volts: '120 V', visa: { level: 'free', text: 'Sem visto para turismo. Pode ser pedida passagem de saída do país.' }, yf: 'check', vaccines: 'Febre amarela: CIVP pode ser exigido de quem vem do Brasil — confirme.' }),
  CU: C({ langs: ['es'], currency: 'CUP', plugs: ['A', 'B', 'C', 'L'], volts: '110 V / 220 V', visa: { level: 'evisa', text: 'Cartão de turista (visto de turismo) obrigatório, vendido pela companhia aérea ou online, + formulário D\'Viajeros. Seguro-saúde obrigatório.' }, yf: 'check', vaccines: 'Febre amarela: CIVP pode ser exigido de quem vem do Brasil.' }),
  DO: C({ langs: ['es'], currency: 'DOP', plugs: ['A', 'B'], volts: '120 V', visa: { level: 'free', text: 'Sem visto para turismo. Preencha o e-Ticket (formulário eletrônico) antes do embarque.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  AW: C({ langs: ['nl', 'pap'], currency: 'AWG', plugs: ['A', 'B', 'F'], volts: '127 V', visa: { level: 'free', text: 'Sem visto até 30 dias. ED card online obrigatório antes de embarcar.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  CW: C({ langs: ['nl', 'pap'], currency: 'XCG', plugs: ['A', 'B'], volts: '127 V', visa: { level: 'free', text: 'Sem visto até 30 dias. Digital Immigration Card antes de embarcar.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  PT: C({ langs: ['pt'], currency: 'EUR', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  ES: C({ langs: ['es'], currency: 'EUR', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  FR: C({ langs: ['fr'], currency: 'EUR', plugs: ['C', 'E'], volts: '230 V', ...SCHENGEN }),
  IT: C({ langs: ['it'], currency: 'EUR', plugs: ['C', 'F', 'L'], volts: '230 V', ...SCHENGEN }),
  DE: C({ langs: ['de'], currency: 'EUR', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  NL: C({ langs: ['nl'], currency: 'EUR', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  BE: C({ langs: ['nl', 'fr', 'de'], currency: 'EUR', plugs: ['C', 'E'], volts: '230 V', ...SCHENGEN }),
  CH: C({ langs: ['de', 'fr', 'it'], currency: 'CHF', plugs: ['C', 'J'], volts: '230 V', ...SCHENGEN }),
  AT: C({ langs: ['de'], currency: 'EUR', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  GR: C({ langs: ['el'], currency: 'EUR', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  CZ: C({ langs: ['cs'], currency: 'CZK', plugs: ['C', 'E'], volts: '230 V', ...SCHENGEN }),
  HU: C({ langs: ['hu'], currency: 'HUF', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  PL: C({ langs: ['pl'], currency: 'PLN', plugs: ['C', 'E'], volts: '230 V', ...SCHENGEN }),
  DK: C({ langs: ['da'], currency: 'DKK', plugs: ['C', 'F', 'K'], volts: '230 V', ...SCHENGEN }),
  SE: C({ langs: ['sv'], currency: 'SEK', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  NO: C({ langs: ['no'], currency: 'NOK', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  FI: C({ langs: ['fi', 'sv'], currency: 'EUR', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  IS: C({ langs: ['is'], currency: 'ISK', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  HR: C({ langs: ['hr'], currency: 'EUR', plugs: ['C', 'F'], volts: '230 V', ...SCHENGEN }),
  GB: C({ langs: ['en'], currency: 'GBP', plugs: ['G'], volts: '230 V', visa: { level: 'eta', text: 'Sem visto até 6 meses, mas a ETA (autorização eletrônica de viagem, paga) é obrigatória desde 2025 — peça pelo app oficial UK ETA.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  IE: C({ langs: ['en', 'ga'], currency: 'EUR', plugs: ['G'], volts: '230 V', visa: { level: 'free', text: 'Sem visto até 90 dias (a Irlanda não faz parte do Espaço Schengen). Comprovantes de hospedagem e recursos podem ser pedidos.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  RU: C({ langs: ['ru'], currency: 'RUB', plugs: ['C', 'F'], volts: '220 V', visa: { level: 'free', text: 'Sem visto até 90 dias. Atenção a restrições de voos e de pagamento com cartões internacionais.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  TR: C({ langs: ['tr'], currency: 'TRY', plugs: ['C', 'F'], volts: '230 V', visa: { level: 'free', text: 'Sem visto até 90 dias a cada 180.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  AE: C({ langs: ['ar'], currency: 'AED', plugs: ['G', 'C', 'D'], volts: '230 V', visa: { level: 'free', text: 'Sem visto até 90 dias (carimbo na chegada).' }, yf: 'none', vaccines: 'Nenhuma vacina exigida para turistas.' }),
  QA: C({ langs: ['ar'], currency: 'QAR', plugs: ['G', 'D'], volts: '240 V', visa: { level: 'free', text: 'Sem visto até 90 dias.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida para turistas.' }),
  IL: C({ langs: ['he', 'ar'], currency: 'ILS', plugs: ['C', 'H'], volts: '230 V', visa: { level: 'eta', text: 'Sem visto até 90 dias, mas a autorização eletrônica ETA-IL é obrigatória desde 2025. Confira alertas de segurança do Itamaraty.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  EG: C({ langs: ['ar'], currency: 'EGP', plugs: ['C', 'F'], volts: '220 V', visa: { level: 'evisa', text: 'Visto eletrônico (e-Visa) antes da viagem ou visto na chegada (pago em dólar).' }, yf: 'check', vaccines: 'Febre amarela: CIVP pode ser exigido de quem vem do Brasil.' }),
  MA: C({ langs: ['ar', 'fr'], currency: 'MAD', plugs: ['C', 'E'], volts: '220 V', visa: { level: 'free', text: 'Sem visto até 90 dias.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  ZA: C({ langs: ['en', 'af', 'zu'], currency: 'ZAR', plugs: ['C', 'M', 'N'], volts: '230 V', visa: { level: 'free', text: 'Sem visto até 90 dias. Passaporte com 2 páginas em branco.' }, yf: 'required', vaccines: 'Febre amarela: certificado internacional (CIVP) EXIGIDO de quem vem do Brasil (tome a vacina 10 dias antes).' }),
  AO: C({ langs: ['pt'], currency: 'AOA', plugs: ['C', 'F'], volts: '220 V', visa: { level: 'free', text: 'Sem visto para turismo até 30 dias por entrada (isenção desde 2023).' }, yf: 'required', vaccines: 'Febre amarela: certificado (CIVP) EXIGIDO. Profilaxia de malária recomendada — procure um centro de medicina do viajante.' }),
  IN: C({ langs: ['hi', 'en'], currency: 'INR', plugs: ['C', 'D', 'M'], volts: '230 V', visa: { level: 'evisa', text: 'Visto eletrônico (e-Visa) obrigatório, pedido online antes da viagem.' }, yf: 'required', vaccines: 'Febre amarela: certificado (CIVP) EXIGIDO de quem vem do Brasil — sem ele pode haver quarentena.' }),
  TH: C({ langs: ['th'], currency: 'THB', plugs: ['A', 'B', 'C', 'O'], volts: '220 V', visa: { level: 'free', text: 'Sem visto para turismo (até 60 dias pela regra de 2024; o governo discutia reduzir para 30). Cartão de chegada digital (TDAC) obrigatório.' }, yf: 'required', vaccines: 'Febre amarela: certificado (CIVP) EXIGIDO de quem vem do Brasil.' }),
  SG: C({ langs: ['en', 'zh', 'ms', 'ta'], currency: 'SGD', plugs: ['G'], volts: '230 V', visa: { level: 'free', text: 'Sem visto até 30 dias. SG Arrival Card online até 3 dias antes.' }, yf: 'required', vaccines: 'Febre amarela: certificado (CIVP) exigido de quem passou por país de risco (inclui o Brasil).' }),
  ID: C({ langs: ['id'], currency: 'IDR', plugs: ['C', 'F'], volts: '230 V', visa: { level: 'evisa', text: 'Visto na chegada (VoA) ou e-VoA online, pago. Taxa turística extra em Bali.' }, yf: 'check', vaccines: 'Febre amarela: CIVP pode ser exigido de quem vem do Brasil.' }),
  JP: C({ langs: ['ja'], currency: 'JPY', plugs: ['A', 'B'], volts: '100 V', visa: { level: 'free', text: 'Sem visto até 90 dias (isenção para brasileiros desde 30/09/2023). Visit Japan Web para imigração e alfândega.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  CN: C({ langs: ['zh'], currency: 'CNY', plugs: ['A', 'C', 'I'], volts: '220 V', visa: { level: 'free', text: 'Isenção de visto até 30 dias para brasileiros em programa temporário (iniciado em 2025) — confirme a vigência; fora dela, visto chinês.' }, yf: 'check', vaccines: 'Febre amarela: CIVP pode ser exigido de quem vem do Brasil.' }),
  KR: C({ langs: ['ko'], currency: 'KRW', plugs: ['C', 'F'], volts: '220 V', visa: { level: 'free', text: 'Sem visto até 90 dias. Verifique se a autorização K-ETA está sendo exigida na data da viagem.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
  AU: C({ langs: ['en'], currency: 'AUD', plugs: ['I'], volts: '230 V', visa: { level: 'visa', text: 'Visto obrigatório (Visitor visa, subclasse 600), pedido online. ETA/eVisitor não valem para brasileiros.' }, yf: 'check', vaccines: 'Febre amarela: CIVP pode ser exigido de quem esteve em país de risco nos 6 dias anteriores.' }),
  NZ: C({ langs: ['en', 'mi'], currency: 'NZD', plugs: ['I'], volts: '230 V', visa: { level: 'eta', text: 'Sem visto até 90 dias, com NZeTA (autorização eletrônica) + taxa IVL pagas antes da viagem.' }, yf: 'none', vaccines: 'Nenhuma vacina exigida.' }),
};

export const VISA_LABEL = {
  domestic: 'Viagem nacional',
  id: 'Sem visto · RG aceito',
  free: 'Sem visto',
  eta: 'Autorização eletrônica',
  evisa: 'Visto eletrônico / na chegada',
  visa: 'Visto obrigatório',
};

export const YF_LABEL = {
  required: 'Febre amarela: certificado exigido',
  check: 'Febre amarela: pode ser exigida',
  none: 'Sem vacina obrigatória',
};

/** Plugs used in Brazil (NBR 14136 = type N; type C fits too). */
export const BR_PLUGS = ['N', 'C'];

/** 'same' (no adapter), 'some' (C/N work in some outlets), 'adapter' (adapter needed). */
export function plugAdvice(plugs) {
  const list = (plugs || []).map(p => String(p).toUpperCase());
  if (!list.length) return null;
  if (list.every(p => BR_PLUGS.includes(p))) return 'same';
  if (list.some(p => BR_PLUGS.includes(p) || p === 'E' || p === 'F' || p === 'J' || p === 'L' || p === 'K' || p === 'H' || p === 'O')) return 'some';
  return 'adapter';
}

/** Country info merged with derived fields, or null for unknown countries. */
export function countryInfo(cc) {
  const c = COUNTRIES[String(cc || '').toUpperCase()];
  if (!c) return null;
  return {
    cc: String(cc).toUpperCase(),
    ...c,
    visaLabel: VISA_LABEL[c.visa.level],
    yfLabel: YF_LABEL[c.yf] || '',
    plugAdvice: plugAdvice(c.plugs),
    reviewed: INFO_REVIEWED,
  };
}

/** Regional-indicator flag emoji for a country code ("BR" -> 🇧🇷). */
export const flag = cc => (/^[A-Z]{2}$/i.test(cc || '') ? String.fromCodePoint(...[...cc.toUpperCase()].map(c => 0x1F1A5 + c.charCodeAt(0))) : '');

/* ------------------------------------------------------------------ */
/* Weather codes (WMO, as used by Open-Meteo)                          */
/* ------------------------------------------------------------------ */

const WMO = [
  [[0], '☀️', 'Céu limpo', 'clear'],
  [[1], '🌤️', 'Poucas nuvens', 'fewClouds'],
  [[2], '⛅', 'Parcialmente nublado', 'partly'],
  [[3], '☁️', 'Nublado', 'cloudy'],
  [[45, 48], '🌫️', 'Neblina', 'fog'],
  [[51, 53, 55, 56, 57], '🌦️', 'Garoa', 'drizzle'],
  [[61, 63, 66, 80, 81], '🌧️', 'Chuva', 'rain'],
  [[65, 67, 82], '🌧️', 'Chuva forte', 'heavyRain'],
  [[71, 73, 75, 77, 85, 86], '🌨️', 'Neve', 'snow'],
  [[95, 96, 99], '⛈️', 'Tempestade', 'storm'],
];

/** {icon, label (pt-BR), key (for the UI dictionary: ds.w*)} for a WMO weather code. */
export function weatherInfo(code) {
  const row = WMO.find(([codes]) => codes.includes(Number(code)));
  return row ? { icon: row[1], label: row[2], key: row[3] } : { icon: '🌡️', label: 'Sem descrição', key: 'none' };
}
