// English and Spanish versions of the prose in country-info.js (visa + vaccine notes for a
// BRAZILIAN passport, reviewed 2026-12). pt-BR stays in country-info.js (the source of truth):
// when a rule changes, edit all three. Pure data; used by public/js/destino.js.
//
// Shape: TEXT[lang][cc] = [visaText | null, vaccinesText | null]; null = inherited from a group
// (SCHENGEN / MERCOSUL) or, when missing, the pt-BR text is shown.

const EN_SCHENGEN = [
  'No visa for up to 90 days in any 180 (Schengen Area). Biometric EES border control; the ETIAS authorization is planned to start in late 2026 — check whether it is already required before you fly.',
  'No vaccines required for entry. Travel insurance with at least €30,000 of cover is required in the Schengen Area.',
];
const ES_SCHENGEN = [
  'Sin visa hasta 90 días cada 180 (Espacio Schengen). Control biométrico EES en la frontera; la autorización ETIAS está prevista para fines de 2026 — confirma si ya se exige antes de embarcar.',
  'No se exige ninguna vacuna para entrar. En el Espacio Schengen se exige un seguro de viaje con cobertura mínima de € 30 000.',
];
const EN_MERCOSUL = 'No visa for up to 90 days. Brazilian passport or RG ID card accepted (in good condition; ideally issued less than 10 years ago). A driver\'s licence (CNH) is not valid.';
const ES_MERCOSUL = 'Sin visa hasta 90 días. Se acepta pasaporte o RG (documento de identidad brasileño) en buen estado; se recomienda emitido hace menos de 10 años. La licencia de conducir (CNH) no sirve.';

const SCHENGEN_CC = ['PT', 'ES', 'FR', 'IT', 'DE', 'NL', 'BE', 'CH', 'AT', 'GR', 'CZ', 'HU', 'PL', 'DK', 'SE', 'NO', 'FI', 'IS', 'HR'];
const MERCOSUL_CC = ['AR', 'UY', 'PY', 'CL', 'BO', 'PE', 'CO', 'EC'];

const EN = {
  BR: ['Domestic trip: any official photo ID is enough (RG, CNH or passport; official digital versions are accepted).', 'Yellow fever vaccine recommended for several regions of the country (Ministry of Health).'],
  AR: [null, 'No vaccines required. Yellow fever recommended for Misiones and Corrientes.'],
  UY: [null, 'No vaccines required.'],
  PY: [null, 'Yellow fever recommended; the certificate (ICVP) may be requested.'],
  CL: [null, 'No vaccines required.'],
  BO: [null, 'Yellow fever: the certificate (ICVP) may be required, especially for tropical areas. Altitude: watch for altitude sickness in La Paz/Uyuni.'],
  PE: [null, 'Yellow fever recommended for the Peruvian Amazon. Altitude in Cusco.'],
  CO: [null, 'Yellow fever recommended (required for some national parks). Fill in the Check-MIG form online before the flight.'],
  EC: [null, 'Yellow fever: the certificate (ICVP) may be required of travellers from Brazil. Galápagos has its own rules.'],
  VE: ['No visa for up to 90 days. Passport recommended (unstable consular situation — check with Itamaraty).', 'Yellow fever recommended; the ICVP may be required.'],
  US: ['US visa (B1/B2) required, with an interview at the consulate. Passport valid for the whole stay.', 'No vaccines required for tourists.'],
  CA: ['eTA (electronic authorization) only for those who held a Canadian visa in the last 10 years or hold a valid US visa and arrive by air; otherwise, a Canadian visa.', 'No vaccines required for tourists.'],
  MX: ['Mexican visa required since 2022, waived for holders of a valid visa (or residence) from the US, Canada, Japan, the UK or the Schengen Area.', 'No vaccines required.'],
  PA: ['No visa for tourism (up to 90 days). Passport valid for at least 3 months.', 'Yellow fever recommended; the ICVP may be requested from travellers from Brazil. Panama uses the US dollar (USD) alongside the balboa.'],
  CR: ['No visa for tourism. An onward ticket out of the country may be requested.', 'Yellow fever: the ICVP may be required of travellers from Brazil — check.'],
  CU: ['Tourist card (tourist visa) required, sold by the airline or online, plus the D\'Viajeros form. Health insurance required.', 'Yellow fever: the ICVP may be required of travellers from Brazil.'],
  DO: ['No visa for tourism. Fill in the e-Ticket (electronic form) before boarding.', 'No vaccines required.'],
  AW: ['No visa for up to 30 days. Online ED card required before boarding.', 'No vaccines required.'],
  CW: ['No visa for up to 30 days. Digital Immigration Card before boarding.', 'No vaccines required.'],
  GB: ['No visa for up to 6 months, but the ETA (paid electronic travel authorisation) has been required since 2025 — apply in the official UK ETA app.', 'No vaccines required.'],
  IE: ['No visa for up to 90 days (Ireland is not part of the Schengen Area). Proof of accommodation and funds may be requested.', 'No vaccines required.'],
  RU: ['No visa for up to 90 days. Beware of flight restrictions and of problems paying with international cards.', 'No vaccines required.'],
  TR: ['No visa for up to 90 days in any 180.', 'No vaccines required.'],
  AE: ['No visa for up to 90 days (stamp on arrival).', 'No vaccines required for tourists.'],
  QA: ['No visa for up to 90 days.', 'No vaccines required for tourists.'],
  IL: ['No visa for up to 90 days, but the ETA-IL electronic authorization has been required since 2025. Check Itamaraty\'s security alerts.', 'No vaccines required.'],
  EG: ['Electronic visa (e-Visa) before the trip or visa on arrival (paid in US dollars).', 'Yellow fever: the ICVP may be required of travellers from Brazil.'],
  MA: ['No visa for up to 90 days.', 'No vaccines required.'],
  ZA: ['No visa for up to 90 days. Passport with 2 blank pages.', 'Yellow fever: international certificate (ICVP) REQUIRED of travellers from Brazil (get the vaccine 10 days before).'],
  AO: ['No visa for tourism for up to 30 days per entry (exemption since 2023).', 'Yellow fever: certificate (ICVP) REQUIRED. Malaria prophylaxis recommended — see a travel medicine clinic.'],
  IN: ['Electronic visa (e-Visa) required, applied for online before the trip.', 'Yellow fever: certificate (ICVP) REQUIRED of travellers from Brazil — without it you may be quarantined.'],
  TH: ['No visa for tourism (up to 60 days under the 2024 rule; the government was discussing cutting it to 30). Digital arrival card (TDAC) required.', 'Yellow fever: certificate (ICVP) REQUIRED of travellers from Brazil.'],
  SG: ['No visa for up to 30 days. SG Arrival Card online up to 3 days before.', 'Yellow fever: certificate (ICVP) required of anyone who was in a risk country (Brazil included).'],
  ID: ['Visa on arrival (VoA) or e-VoA online, paid. Extra tourist levy in Bali.', 'Yellow fever: the ICVP may be required of travellers from Brazil.'],
  JP: ['No visa for up to 90 days (waiver for Brazilians since 30/09/2023). Visit Japan Web for immigration and customs.', 'No vaccines required.'],
  CN: ['Visa-free stays of up to 30 days for Brazilians under a temporary programme (started in 2025) — check it is still in force; otherwise, a Chinese visa.', 'Yellow fever: the ICVP may be required of travellers from Brazil.'],
  KR: ['No visa for up to 90 days. Check whether the K-ETA authorization is required on your travel date.', 'No vaccines required.'],
  AU: ['Visa required (Visitor visa, subclass 600), applied for online. ETA/eVisitor are not available to Brazilians.', 'Yellow fever: the ICVP may be required of anyone who was in a risk country in the previous 6 days.'],
  NZ: ['No visa for up to 90 days, with an NZeTA (electronic authorization) and the IVL levy paid before the trip.', 'No vaccines required.'],
};

const ES = {
  BR: ['Viaje nacional: basta un documento oficial con foto (RG, CNH o pasaporte; se aceptan las versiones digitales oficiales).', 'Fiebre amarilla recomendada para varias regiones del país (Ministerio de Salud).'],
  AR: [null, 'No se exige ninguna vacuna. Fiebre amarilla recomendada para Misiones y Corrientes.'],
  UY: [null, 'No se exige ninguna vacuna.'],
  PY: [null, 'Fiebre amarilla recomendada; pueden pedir el certificado (CIVP).'],
  CL: [null, 'No se exige ninguna vacuna.'],
  BO: [null, 'Fiebre amarilla: pueden exigir el certificado (CIVP), sobre todo para zonas tropicales. Altitud: cuidado con el mal de altura en La Paz/Uyuni.'],
  PE: [null, 'Fiebre amarilla recomendada para la Amazonía peruana. Altitud en Cusco.'],
  CO: [null, 'Fiebre amarilla recomendada (exigida en algunos parques nacionales). Formulario Check-MIG en línea antes del vuelo.'],
  EC: [null, 'Fiebre amarilla: pueden exigir el certificado (CIVP) a quien llega de Brasil. Galápagos tiene reglas propias.'],
  VE: ['Sin visa hasta 90 días. Se recomienda pasaporte (situación consular inestable — confirma con Itamaraty).', 'Fiebre amarilla recomendada; pueden exigir el CIVP.'],
  US: ['Visa estadounidense (B1/B2) obligatoria, con entrevista en el consulado. Pasaporte válido durante toda la estadía.', 'No se exige ninguna vacuna a turistas.'],
  CA: ['eTA (autorización electrónica) solo para quien tuvo visa canadiense en los últimos 10 años o tiene visa estadounidense válida y llega en avión; en los demás casos, visa canadiense.', 'No se exige ninguna vacuna a turistas.'],
  MX: ['Visa mexicana exigida desde 2022, dispensada a quien tiene visa válida (o residencia) de EE. UU., Canadá, Japón, Reino Unido o el Espacio Schengen.', 'No se exige ninguna vacuna.'],
  PA: ['Sin visa para turismo (hasta 90 días). Pasaporte con validez mínima de 3 meses.', 'Fiebre amarilla recomendada; pueden pedir el CIVP a quien llega de Brasil. Panamá usa el dólar estadounidense (USD) junto con el balboa.'],
  CR: ['Sin visa para turismo. Pueden pedir pasaje de salida del país.', 'Fiebre amarilla: pueden exigir el CIVP a quien llega de Brasil — confírmalo.'],
  CU: ['Tarjeta de turista (visa de turismo) obligatoria, vendida por la aerolínea o en línea, + formulario D\'Viajeros. Seguro médico obligatorio.', 'Fiebre amarilla: pueden exigir el CIVP a quien llega de Brasil.'],
  DO: ['Sin visa para turismo. Completa el e-Ticket (formulario electrónico) antes de embarcar.', 'No se exige ninguna vacuna.'],
  AW: ['Sin visa hasta 30 días. ED card en línea obligatoria antes de embarcar.', 'No se exige ninguna vacuna.'],
  CW: ['Sin visa hasta 30 días. Digital Immigration Card antes de embarcar.', 'No se exige ninguna vacuna.'],
  GB: ['Sin visa hasta 6 meses, pero la ETA (autorización electrónica de viaje, paga) es obligatoria desde 2025 — pídela en la app oficial UK ETA.', 'No se exige ninguna vacuna.'],
  IE: ['Sin visa hasta 90 días (Irlanda no forma parte del Espacio Schengen). Pueden pedir comprobantes de alojamiento y de fondos.', 'No se exige ninguna vacuna.'],
  RU: ['Sin visa hasta 90 días. Atención a las restricciones de vuelos y de pago con tarjetas internacionales.', 'No se exige ninguna vacuna.'],
  TR: ['Sin visa hasta 90 días cada 180.', 'No se exige ninguna vacuna.'],
  AE: ['Sin visa hasta 90 días (sello a la llegada).', 'No se exige ninguna vacuna a turistas.'],
  QA: ['Sin visa hasta 90 días.', 'No se exige ninguna vacuna a turistas.'],
  IL: ['Sin visa hasta 90 días, pero la autorización electrónica ETA-IL es obligatoria desde 2025. Revisa las alertas de seguridad de Itamaraty.', 'No se exige ninguna vacuna.'],
  EG: ['Visa electrónica (e-Visa) antes del viaje o visa a la llegada (pagada en dólares).', 'Fiebre amarilla: pueden exigir el CIVP a quien llega de Brasil.'],
  MA: ['Sin visa hasta 90 días.', 'No se exige ninguna vacuna.'],
  ZA: ['Sin visa hasta 90 días. Pasaporte con 2 páginas en blanco.', 'Fiebre amarilla: certificado internacional (CIVP) EXIGIDO a quien llega de Brasil (vacúnate 10 días antes).'],
  AO: ['Sin visa para turismo hasta 30 días por entrada (exención desde 2023).', 'Fiebre amarilla: certificado (CIVP) EXIGIDO. Se recomienda profilaxis contra la malaria — consulta un centro de medicina del viajero.'],
  IN: ['Visa electrónica (e-Visa) obligatoria, solicitada en línea antes del viaje.', 'Fiebre amarilla: certificado (CIVP) EXIGIDO a quien llega de Brasil — sin él puede haber cuarentena.'],
  TH: ['Sin visa para turismo (hasta 60 días según la regla de 2024; el gobierno discutía reducirlo a 30). Tarjeta de llegada digital (TDAC) obligatoria.', 'Fiebre amarilla: certificado (CIVP) EXIGIDO a quien llega de Brasil.'],
  SG: ['Sin visa hasta 30 días. SG Arrival Card en línea hasta 3 días antes.', 'Fiebre amarilla: certificado (CIVP) exigido a quien pasó por un país de riesgo (incluye Brasil).'],
  ID: ['Visa a la llegada (VoA) o e-VoA en línea, paga. Tasa turística extra en Bali.', 'Fiebre amarilla: pueden exigir el CIVP a quien llega de Brasil.'],
  JP: ['Sin visa hasta 90 días (exención para brasileños desde el 30/09/2023). Visit Japan Web para migración y aduana.', 'No se exige ninguna vacuna.'],
  CN: ['Exención de visa hasta 30 días para brasileños en un programa temporal (iniciado en 2025) — confirma su vigencia; fuera de ella, visa china.', 'Fiebre amarilla: pueden exigir el CIVP a quien llega de Brasil.'],
  KR: ['Sin visa hasta 90 días. Verifica si la autorización K-ETA se exige en la fecha del viaje.', 'No se exige ninguna vacuna.'],
  AU: ['Visa obligatoria (Visitor visa, subclase 600), solicitada en línea. ETA/eVisitor no valen para brasileños.', 'Fiebre amarilla: pueden exigir el CIVP a quien estuvo en un país de riesgo en los 6 días anteriores.'],
  NZ: ['Sin visa hasta 90 días, con NZeTA (autorización electrónica) + tasa IVL pagadas antes del viaje.', 'No se exige ninguna vacuna.'],
};

for (const cc of SCHENGEN_CC) { EN[cc] = EN_SCHENGEN; ES[cc] = ES_SCHENGEN; }
for (const cc of MERCOSUL_CC) { EN[cc] = [EN_MERCOSUL, EN[cc][1]]; ES[cc] = [ES_MERCOSUL, ES[cc][1]]; }

export const COUNTRY_TEXT = { en: EN, es: ES };

/**
 * Country info (from countryInfo()) with visa / vaccine prose in `locale` (pt-BR | en | es).
 * Unknown locale or country -> unchanged (pt-BR).
 */
export function localizeCountry(info, locale) {
  const row = info && COUNTRY_TEXT[locale]?.[info.cc];
  if (!row) return info;
  return {
    ...info,
    visa: { ...info.visa, text: row[0] || info.visa?.text },
    vaccines: row[1] || info.vaccines,
  };
}
