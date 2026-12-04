/** Flags públicas (somente variáveis VITE_*, seguras para o navegador). */
export const PUBLIC_ENV = {
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined) || "",
  supabaseKey: (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) || "",
  ga4Id: (import.meta.env.VITE_GA4_ID as string | undefined) || "",
  plausibleDomain: (import.meta.env.VITE_PLAUSIBLE_DOMAIN as string | undefined) || "",
  adsenseClient: (import.meta.env.VITE_ADSENSE_CLIENT as string | undefined) || "",
  adsenseSlotTool: (import.meta.env.VITE_ADSENSE_SLOT_TOOL as string | undefined) || "",
  adsenseSlotArticle: (import.meta.env.VITE_ADSENSE_SLOT_ARTICLE as string | undefined) || "",
  sentryDsn: (import.meta.env.VITE_SENTRY_DSN as string | undefined) || "",
};

/** Contas (login, créditos, assinatura) só aparecem quando o Supabase está configurado. */
export const ACCOUNTS_ENABLED = Boolean(PUBLIC_ENV.supabaseUrl && PUBLIC_ENV.supabaseKey);
