import { createFileRoute } from "@tanstack/react-router";
import { TOOLS } from "@/tools/registry";
import { POSTS } from "@/content/blog";
import { absoluteUrl } from "@/config/site";

/** Sitemap só com URLs reais, indexáveis e em pt-BR (sem hreflang para idiomas inexistentes). */
export function buildSitemap(): string {
  const today = "2026-11-17";
  const entries: { loc: string; lastmod: string; priority: string }[] = [
    { loc: "/", lastmod: today, priority: "1.0" },
    { loc: "/ferramentas", lastmod: today, priority: "0.9" },
    ...TOOLS.map((t) => ({ loc: `/${t.id}`, lastmod: today, priority: t.popular ? "0.9" : "0.8" })),
    { loc: "/fluxos", lastmod: today, priority: "0.6" },
    { loc: "/precos", lastmod: today, priority: "0.6" },
    { loc: "/blog", lastmod: today, priority: "0.6" },
    ...POSTS.map((p) => ({
      loc: `/blog/${p.slug}`,
      lastmod: p.updated ?? p.date,
      priority: "0.6",
    })),
    { loc: "/sobre", lastmod: today, priority: "0.4" },
    { loc: "/contato", lastmod: today, priority: "0.3" },
    { loc: "/privacidade", lastmod: today, priority: "0.3" },
    { loc: "/termos", lastmod: today, priority: "0.3" },
    { loc: "/cookies", lastmod: today, priority: "0.2" },
  ];
  const body = entries
    .map(
      (e) =>
        `  <url>\n    <loc>${absoluteUrl(e.loc)}</loc>\n    <lastmod>${e.lastmod}</lastmod>\n    <priority>${e.priority}</priority>\n  </url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: () =>
        new Response(buildSitemap(), {
          headers: {
            "content-type": "application/xml; charset=utf-8",
            "cache-control": "public, max-age=3600",
          },
        }),
    },
  },
});
