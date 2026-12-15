// Stable codes for user-facing backend messages (i18n, feature 50).
// The backend keeps answering with pt-BR text in `error` (and `reason` for GET /api/awards),
// and json() in netlify.js adds `code` (+ `vars` for messages with numbers) when the text is
// one of these. The browser translates `err.<code>` with t() and falls back to the pt-BR text.
// A pattern entry captures its variables with named groups ({n}, {provider}, ...).

export const MESSAGES = [
  ['access_denied', 'Código de acesso incorreto.'],
  ['access_locked', 'Muitas tentativas com código errado. Tente de novo mais tarde.'],
  ['invalid_request', 'Requisição inválida.'],
  ['invalid_pax', 'Passageiros ou trechos inválidos.'],
  ['invalid_mode', 'Modo inválido.'],
  ['explore_multi', 'Exploração não aceita múltiplos trechos.'],
  ['check_airports_dates', 'Confira aeroportos e datas.'],
  ['check_return', 'Confira a data de volta.'],
  ['multi_min2', 'Inclua pelo menos dois trechos.'],
  ['need_serpapi', 'Configure SERPAPI_KEY (plano Free) para consultar Google Flights e Explore.'],
  ['need_travelpayouts', 'Configure TRAVELPAYOUTS_TOKEN para consultar referências.'],
  ['provider_timeout', 'Tempo limite do provedor. Tente novamente mais tarde.'],
  ['provider_unavailable', /^Consulta indisponível \(provedor: (?<provider>[^)]+)\)\. Verifique a chave, a franquia e a disponibilidade do provedor\.$/],
  ['provider_unavailable_generic', 'Consulta indisponível. Verifique a chave, a franquia e a disponibilidade do provedor.'],
  ['provider_key_quota', 'Consulta indisponível no provedor. Verifique a chave e a franquia.'],
  ['unavailable_retry', 'Consulta indisponível. Tente novamente mais tarde.'],
  ['confirm_cost', /^Esta ação usa (?<n>\d+) consultas? da franquia\. Confirme o custo para continuar\.$/],
  ['currency_unsupported', 'Moeda não suportada.'],
  ['invalid_date', 'Data inválida.'],
  ['invalid_return_date', 'Data de volta inválida.'],
  ['need_iata_pair', 'Informe origem e destino com códigos IATA.'],
  ['max_codes', /^Use no máximo (?<n>\d+) aeroportos de origem e de destino\.$/],
  ['awards_not_configured', /^Preços reais em milhas não estão ativados: não existe API gratuita/],
  ['awards_unavailable', 'Consulta de milhas indisponível. Tente novamente mais tarde.'],
  ['seats_timeout', 'seats.aero não respondeu. Tente novamente em instantes.'],
  ['seats_key', 'seats.aero recusou a chave (SEATS_AERO_KEY inválida ou plano sem acesso à Partner API).'],
  ['seats_daily', 'Limite diário do seats.aero atingido. Tente amanhã.'],
  ['seats_http', /^seats\.aero respondeu com erro \(HTTP (?<status>\d+)\)\.$/],
  ['seats_bad', 'Resposta inválida do seats.aero.'],
  ['alerts_unavailable', 'Alertas indisponíveis no momento.'],
  ['alerts_no_store', 'Alertas indisponíveis: armazenamento (Netlify Blobs) não configurado.'],
  ['alerts_token', 'Token de alertas inválido.'],
  ['alerts_search_first', 'Faça uma busca antes de criar o alerta.'],
  ['alerts_kind', 'Alertas funcionam para buscas de destino específico (só ida ou ida e volta) no Google Flights.'],
  ['alerts_target', 'Informe o preço-alvo (maior que zero).'],
  ['alerts_email', 'E-mail inválido.'],
  ['alerts_telegram', 'Chat id do Telegram inválido (só números, ex.: 123456789).'],
  ['alerts_per_owner', /^Limite de (?<n>\d+) alertas ativos por pessoa\. Apague um para criar outro\.$/],
  ['alerts_site_limit', 'O site atingiu o limite de alertas (protege a franquia gratuita). Tente mais tarde.'],
  ['alerts_duplicate', 'Você já tem um alerta para esta mesma busca.'],
  ['alerts_invalid', 'Alerta inválido.'],
  ['alerts_not_found', 'Alerta não encontrado.'],
  ['alerts_expired', 'A data da viagem já passou; o alerta expirou.'],
  ['alerts_daily', /^Limite diário de (?<n>\d+) verificações atingido \(protege a franquia\)\. Tente amanhã\.$/],
  ['alerts_too_soon', /^Este alerta foi verificado há pouco\. Tente de novo em (?<n>\d+) min\.$/],
  ['alerts_busy', 'Outra verificação está em andamento. Tente de novo em instantes.'],
  ['alerts_code_daily', 'Limite diário de códigos para este contato. Tente amanhã.'],
  ['alerts_code_unsent', 'Não foi possível enviar o código de confirmação.'],
  ['alerts_channel_off', 'O canal de aviso não está configurado no site.'],
  ['alerts_resend_max', 'Limite de reenvios do código atingido. Apague o alerta e crie outro.'],
  ['alerts_resend_wait', /^Aguarde (?<n>\d+) min para pedir outro código\.$/],
  ['alerts_no_code', 'Nenhum código foi enviado para este alerta.'],
  ['alerts_code_attempts', 'Muitas tentativas. Peça um novo código.'],
  ['alerts_code_wrong', 'Código incorreto.'],
  ['alerts_unverified', 'Contato não confirmado: o aviso aparece só no site.'],
  ['destino_iata', 'Informe um código IATA (ex.: MIA).'],
  ['destino_unavailable', 'Informações do destino indisponíveis.'],
  ['destino_not_found', 'Aeroporto não encontrado no catálogo.'],
  ['rates_unavailable', 'Cotações indisponíveis no momento.'],
  ['quota_unavailable', 'Contador de consultas indisponível.'],
];

/** {code, vars?} for a known pt-BR message, else null. */
export function messageCode(text) {
  if (typeof text !== 'string') return null;
  for (const [code, m] of MESSAGES) {
    if (typeof m === 'string') { if (m === text) return { code }; continue; }
    const hit = m.exec(text);
    if (hit) return hit.groups ? { code, vars: { ...hit.groups } } : { code };
  }
  return null;
}

/** Add `code`/`vars` (for `error`) and `reasonCode` (for `reason`) to a JSON body, in place. */
export function withCodes(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
  if (typeof body.error === 'string' && !body.code) {
    const m = messageCode(body.error);
    if (m) { body.code = m.code; if (m.vars) body.vars = m.vars; }
  }
  if (typeof body.reason === 'string' && !body.reasonCode) {
    const m = messageCode(body.reason);
    if (m) body.reasonCode = m.code;
  }
  return body;
}
