import { PUBLIC_ENV } from "./env";
import { getConsent } from "./prefs";

/**
 * Analytics opcional e condicionado ao consentimento (LGPD).
 * Nunca envia nomes de arquivos ou conteúdo — somente eventos de uso (ferramenta, contagem).
 */
type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    gtag?: Gtag;
    dataLayer?: unknown[];
    plausible?: (event: string, opts?: { props?: Record<string, unknown> }) => void;
  }
}

let loaded = false;

export function initAnalytics(): void {
  if (typeof window === "undefined" || loaded) return;
  const consent = getConsent();
  if (!consent?.analytics) return;
  if (PUBLIC_ENV.plausibleDomain) {
    const s = document.createElement("script");
    s.defer = true;
    s.dataset.domain = PUBLIC_ENV.plausibleDomain;
    s.src = "https://plausible.io/js/script.js";
    document.head.appendChild(s);
    loaded = true;
  }
  if (PUBLIC_ENV.ga4Id) {
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(PUBLIC_ENV.ga4Id)}`;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
    window.gtag("js", new Date());
    window.gtag("config", PUBLIC_ENV.ga4Id, { anonymize_ip: true });
    loaded = true;
  }
}

export function trackEvent(
  name: string,
  props: Record<string, string | number | boolean> = {},
): void {
  if (typeof window === "undefined") return;
  try {
    window.gtag?.("event", name, props);
    window.plausible?.(name, { props });
  } catch {
    // nunca quebra a experiência por causa de analytics
  }
}
