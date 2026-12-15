// Scheduled (daily) price-alert check. Netlify runs it once a day; it is not
// reachable by URL in production. Each checked alert = 1 SerpApi search, and the
// run stops at ALERT_MAX_DAILY (default 5) checks per day — including the
// manual "Verificar agora" clicks of the day — to protect the free quota.
// Notifies via Telegram (TELEGRAM_BOT_TOKEN) or e-mail (RESEND_API_KEY);
// otherwise the alert is only marked "triggered" and shown on the site.
// Local dev (server.js) exposes it at /api/check-alerts for manual testing.
import { json } from '../../api/lib/netlify.js';
import { alertStore } from '../../api/lib/alerts-store.js';
import { runChecks } from '../../api/lib/alerts.js';
import { mockEnabled } from '../../api/lib/providers/mock.js';
import { purgeGuard } from '../../api/lib/access.js';

export default async (request, context) => {
  // local server.js: only with the mock (never spend real quota by opening a URL)
  if (context?.deploy?.context === 'dev' && !mockEnabled()) return json({ error: 'Em desenvolvimento, rode com VOA_MOCK=1.' }, 403);
  try {
    const store = await alertStore();
    const summary = await runChecks(store);
    try { summary.guardPurged = await purgeGuard(); } catch { /* best effort */ }
    console.log('[voa] check-alerts', JSON.stringify(summary));
    return json(summary);
  } catch (e) {
    console.error('[voa] check-alerts failed', e);
    return json({ error: e.message }, e.status || 500);
  }
};

export const config = { schedule: '@daily' };
