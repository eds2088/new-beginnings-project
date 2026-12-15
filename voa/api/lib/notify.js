// Price-alert notifications.
//   Telegram: TELEGRAM_BOT_TOKEN (Bot API sendMessage to the user's chat id).
//   E-mail:   RESEND_API_KEY (https://resend.com, POST /emails); sender ALERT_EMAIL_FROM
//             (default "Voa <onboarding@resend.dev>", which only delivers to the
//             Resend account owner until a domain is verified).
// Without the channel's key the alert is only marked "triggered" on the site.

export const channels = (env = process.env) => ({ telegram: !!env.TELEGRAM_BOT_TOKEN, email: !!env.RESEND_API_KEY });

const brl = (n, cur) => {
  try { return Number(n).toLocaleString('pt-BR', { style: 'currency', currency: cur || 'BRL' }); } catch { return `${n} ${cur}`; }
};

/** Google Flights link for the alert route (no quota: the user opens it). */
export function flightsLink(a) {
  const s = a.query.slices[0];
  const o = s.origin.split(',')[0], d = s.destination.split(',')[0];
  const q = `Flights from ${o} to ${d} on ${s.departure_date}${a.query.type === 'round' ? ' returning ' + a.query.back : ''}`;
  const hl = ({ en: 'en', es: 'es' })[a.query.lang] || 'pt-BR';
  return `https://www.google.com/travel/flights?hl=${hl}&curr=${encodeURIComponent(a.currency)}&q=${encodeURIComponent(q)}`;
}

export function message(a, price, siteUrl = '') {
  const s = a.query.slices[0];
  const route = `${s.origin} → ${s.destination}`;
  const dates = s.departure_date + (a.query.type === 'round' ? ` a ${a.query.back}` : '');
  const lines = [
    `✈️ Voa: o preço caiu!`,
    `${route} · ${dates}`,
    `Agora: ${brl(price, a.currency)} (sua meta: ${brl(a.target, a.currency)})`,
    `Preço para ${a.pax} ${a.pax === 1 ? 'passageiro' : 'passageiros'}, informado pelo Google Flights; confirme na compra.`,
    `Ver voos: ${flightsLink(a)}`,
  ];
  if (siteUrl) lines.push(`Gerenciar alertas: ${siteUrl}`);
  return { subject: `Voa: ${route} por ${brl(price, a.currency)}`, text: lines.join('\n') };
}

const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Send the notification for alert `a` at `price`.
 * @returns {Promise<{via: 'telegram'|'email'|null, error?: string}>}
 */
export async function notify(a, price, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const c = a.contact || {};
  const { subject, text } = message(a, price, env.URL || '');
  try {
    if (c.type === 'telegram' && env.TELEGRAM_BOT_TOKEN) {
      const r = await fetchImpl(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: c.value, text, disable_web_page_preview: true }),
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) return { via: null, error: 'Telegram respondeu HTTP ' + r.status + ' (o chat id está certo e você enviou /start ao bot?)' };
      return { via: 'telegram' };
    }
    if (c.type === 'email' && env.RESEND_API_KEY) {
      const r = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.RESEND_API_KEY },
        body: JSON.stringify({
          from: env.ALERT_EMAIL_FROM || 'Voa <onboarding@resend.dev>',
          to: [c.value],
          subject,
          text,
          html: `<div style="font-family:sans-serif;font-size:15px;line-height:1.5">${text.split('\n').map(l => `<p style="margin:0 0 6px">${escHtml(l).replace(/(https:\/\/\S+)/g, '<a href="$1">$1</a>')}</p>`).join('')}</div>`,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) return { via: null, error: 'Resend respondeu HTTP ' + r.status };
      return { via: 'email' };
    }
  } catch (e) {
    return { via: null, error: 'Falha ao notificar: ' + (e.name === 'TimeoutError' ? 'tempo esgotado' : e.message) };
  }
  return { via: null };
}

/**
 * Contact confirmation: one short message with a 6-digit code (no link, no attacker-chosen text),
 * sent once when an alert is created with an e-mail / Telegram contact. Price notifications go out
 * only after the code is typed back on the site (alerts.js verifyContact).
 * @returns {Promise<{sent: boolean, error?: string}>}
 */
export async function sendVerification(contact, code, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const text = `Voa: seu código para confirmar os alertas de preço é ${code}. Se você não pediu, ignore esta mensagem.`;
  try {
    if (contact?.type === 'telegram' && env.TELEGRAM_BOT_TOKEN) {
      const r = await fetchImpl(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: contact.value, text }),
        signal: AbortSignal.timeout(8000),
      });
      return r.ok ? { sent: true } : { sent: false, error: 'Telegram respondeu HTTP ' + r.status + ' (o chat id está certo e você enviou /start ao bot?)' };
    }
    if (contact?.type === 'email' && env.RESEND_API_KEY) {
      const r = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.RESEND_API_KEY },
        body: JSON.stringify({ from: env.ALERT_EMAIL_FROM || 'Voa <onboarding@resend.dev>', to: [contact.value], subject: `Voa: código de confirmação ${code}`, text }),
        signal: AbortSignal.timeout(8000),
      });
      return r.ok ? { sent: true } : { sent: false, error: 'Resend respondeu HTTP ' + r.status };
    }
  } catch (e) {
    return { sent: false, error: 'Falha ao enviar o código: ' + (e.name === 'TimeoutError' ? 'tempo esgotado' : e.message) };
  }
  return { sent: false };
}
