// Optional shared access code (env VOA_ACCESS_CODE), sent by the browser in
// the x-voa-code header. Comparison ignores case and surrounding spaces.

export function accessOk(code, env = process.env) {
  if (!env.VOA_ACCESS_CODE) return true;
  return String(code || '').trim().toLowerCase() === env.VOA_ACCESS_CODE.trim().toLowerCase();
}

// pt-BR text; responses also carry code 'access_denied' (api/lib/messages.js) for i18n.
export const ACCESS_ERROR = 'Código de acesso incorreto.';
