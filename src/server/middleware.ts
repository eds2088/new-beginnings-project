import { BRAND } from "@/config/brand";

/**
 * Domínio canônico: .com, www.* → 301 para o domínio principal (.com.br),
 * preservando caminho e query. Ignorado em localhost/IPs e quando CANONICAL_REDIRECT=false.
 */
export function canonicalRedirect(
  request: Request,
  env: { disabled?: boolean } = {},
): Response | null {
  if (env.disabled) return null;
  const url = new URL(request.url);
  const host = (request.headers.get("x-forwarded-host") ?? url.host)
    .toLowerCase()
    .replace(/:\d+$/, "");
  if (host === "localhost" || /^[\d.]+$/.test(host) || host.endsWith(".local")) return null;
  const primary = BRAND.primaryDomain.toLowerCase();
  const aliases = new Set([
    `www.${primary}`,
    BRAND.secondaryDomain.toLowerCase(),
    `www.${BRAND.secondaryDomain.toLowerCase()}`,
  ]);
  if (!aliases.has(host)) return null;
  const target = `https://${primary}${url.pathname}${url.search}`;
  return new Response(null, {
    status: 301,
    headers: { location: target, "cache-control": "public, max-age=86400" },
  });
}

/** Cabeçalhos de segurança. A CSP completa vai em modo report-only até ser validada em produção. */
export function securityHeaders(
  headers: Headers,
  isHttps: boolean,
  extraConnect: string[] = [],
): void {
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Frame-Options", "DENY");
  headers.set(
    "Permissions-Policy",
    "geolocation=(), microphone=(), payment=(), usb=(), interest-cohort=()",
  );
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  if (isHttps) headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  // diretivas que não afetam scripts: aplicadas já
  headers.set(
    "Content-Security-Policy",
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  );
  const connect = [
    "'self'",
    "https://*.supabase.co",
    "https://plausible.io",
    "https://www.google-analytics.com",
    ...extraConnect,
  ].join(" ");
  headers.set(
    "Content-Security-Policy-Report-Only",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://plausible.io https://www.googletagmanager.com https://pagead2.googlesyndication.com",
      "worker-src 'self' blob:",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      `connect-src ${connect}`,
      "frame-src https://googleads.g.doubleclick.net https://tpc.googlesyndication.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "object-src 'none'",
      "form-action 'self'",
    ].join("; "),
  );
}
