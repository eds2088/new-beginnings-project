import { BRAND } from "./brand";

/**
 * URL canônica do site. Em produção defina VITE_SITE_URL (ex.: https://molezapdf.com.br).
 * O domínio .com deve redirecionar (301) para o .com.br — ver DEPLOY.md.
 */
export const SITE_URL: string = (
  (import.meta.env.VITE_SITE_URL as string | undefined) || `https://${BRAND.primaryDomain}`
).replace(/\/+$/, "");

export const DEFAULT_LOCALE = "pt-BR";

/**
 * Idiomas efetivamente publicados. Somente idiomas listados aqui geram hreflang
 * e entradas no sitemap. Inglês e espanhol ainda NÃO estão publicados.
 */
export const PUBLISHED_LOCALES = ["pt-BR"] as const;

export function absoluteUrl(path = "/"): string {
  if (/^https?:\/\//.test(path)) return path;
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${SITE_URL}${p === "/" ? "/" : p.replace(/\/+$/, "")}`;
}

export const OG_IMAGE = "/brand/og-default.png";

/** Limites de arquivos para processamento local (no navegador). */
export const LOCAL_LIMITS = {
  /** Acima disso avisamos que o aparelho pode ficar lento. */
  warnBytes: 150 * 1024 * 1024,
  /** Limite rígido para evitar travar o navegador (especialmente no celular). */
  maxBytes: 500 * 1024 * 1024,
  maxFiles: 50,
};
