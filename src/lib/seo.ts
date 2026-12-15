import { BRAND } from "@/config/brand";
import { OG_IMAGE, absoluteUrl } from "@/config/site";

export interface SeoInput {
  title: string;
  description: string;
  path: string;
  image?: string;
  type?: "website" | "article";
  noindex?: boolean;
  /** dados estruturados schema.org */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

/** Gera meta tags, canonical e JSON-LD para o head() das rotas. */
export function seo(i: SeoInput) {
  const url = absoluteUrl(i.path);
  const image = absoluteUrl(i.image ?? OG_IMAGE);
  const title = i.title.includes(BRAND.name) ? i.title : `${i.title} | ${BRAND.name}`;
  const meta = [
    { title },
    { name: "description", content: i.description },
    { property: "og:title", content: title },
    { property: "og:description", content: i.description },
    { property: "og:url", content: url },
    { property: "og:image", content: image },
    { property: "og:image:width", content: "1200" },
    { property: "og:image:height", content: "630" },
    { property: "og:type", content: i.type ?? "website" },
    { property: "og:site_name", content: BRAND.name },
    { property: "og:locale", content: "pt_BR" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: i.description },
    { name: "twitter:image", content: image },
    ...(i.noindex ? [{ name: "robots", content: "noindex, nofollow" }] : []),
  ];
  const links = [
    { rel: "canonical", href: url },
    // apenas pt-BR publicado: hreflang aponta para a própria página (sem versões inexistentes)
    { rel: "alternate", hrefLang: "pt-BR", href: url },
    { rel: "alternate", hrefLang: "x-default", href: url },
  ];
  const ld = i.jsonLd ? (Array.isArray(i.jsonLd) ? i.jsonLd : [i.jsonLd]) : [];
  const scripts = ld.map((d) => ({
    type: "application/ld+json",
    children: JSON.stringify(d).replace(/</g, "\\u003c"),
  }));
  return { meta, links, scripts };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: absoluteUrl(it.path),
    })),
  };
}

export function faqLd(faq: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

export function howToLd(name: string, steps: string[]) {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name,
    step: steps.map((s, i) => ({ "@type": "HowToStep", position: i + 1, text: s })),
  };
}
