// GET /api/quota — monthly SerpApi usage: {used, limit, month, left, persistent, account|null, mock?}.
// `used` is Voa's own counter (Netlify Blobs "voa-quota", +1 per real SerpApi call);
// `account` comes from SerpApi's account.json (free endpoint, cached 10 min) when SERPAPI_KEY is set.
// Spends NO SerpApi quota and reveals no secrets, so it does not require the access code.
import { json } from '../../api/lib/netlify.js';
import { quotaStatus } from '../../api/lib/quota.js';

export default async request => {
  if (request.method !== 'GET') return json({ error: 'Use GET' }, 405);
  try {
    return json(await quotaStatus());
  } catch (e) {
    console.error('[voa] quota', e);
    return json({ error: 'Contador de consultas indisponível.' }, 503);
  }
};

export const config = { path: '/api/quota' };
