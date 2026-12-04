import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Lightbulb } from "lucide-react";
import { getPost, POSTS } from "@/content/blog";
import { breadcrumbLd, seo } from "@/lib/seo";
import { absoluteUrl } from "@/config/site";
import { BRAND } from "@/config/brand";
import { getTool } from "@/tools/registry";
import { ToolCard } from "@/components/tool/ToolCard";
import type { ToolDef } from "@/tools/types";
import { ClientOnly } from "@tanstack/react-router";
import { AdSlot } from "@/components/layout/AdSlot";
import { PUBLIC_ENV } from "@/lib/env";

export const Route = createFileRoute("/blog/$slug")({
  loader: ({ params }) => {
    const post = getPost(params.slug);
    if (!post) throw notFound();
    return { slug: post.slug };
  },
  head: ({ loaderData }) => {
    const p = loaderData ? getPost(loaderData.slug) : undefined;
    if (!p) return {};
    return seo({
      title: p.title,
      description: p.description,
      path: `/blog/${p.slug}`,
      type: "article",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "BlogPosting",
          headline: p.title,
          description: p.description,
          datePublished: p.date,
          dateModified: p.updated ?? p.date,
          inLanguage: "pt-BR",
          mainEntityOfPage: absoluteUrl(`/blog/${p.slug}`),
          author: { "@type": "Organization", name: BRAND.name },
          publisher: {
            "@type": "Organization",
            name: BRAND.name,
            logo: { "@type": "ImageObject", url: absoluteUrl("/brand/logo-512.png") },
          },
        },
        breadcrumbLd([
          { name: "Início", path: "/" },
          { name: "Blog", path: "/blog" },
          { name: p.title, path: `/blog/${p.slug}` },
        ]),
      ],
    });
  },
  component: PostPage,
});

function PostPage() {
  const { slug } = Route.useLoaderData();
  const p = getPost(slug)!;
  const tools = p.tools.map((id) => getTool(id)).filter((t): t is ToolDef => !!t);
  const others = POSTS.filter((x) => x.slug !== p.slug).slice(0, 3);
  return (
    <article className="container-page max-w-3xl py-12">
      <nav aria-label="Trilha" className="text-sm text-muted-foreground">
        <Link to="/blog" className="hover:text-foreground">
          Blog
        </Link>
      </nav>
      <h1 className="mt-3 text-balance font-display text-3xl font-extrabold leading-tight sm:text-4xl">
        {p.title}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {new Date(p.date).toLocaleDateString("pt-BR", {
          day: "numeric",
          month: "long",
          year: "numeric",
        })}{" "}
        · {p.readingMinutes} min de leitura
      </p>
      <p className="mt-6 text-lg leading-relaxed text-muted-foreground">{p.description}</p>
      <div className="prose-tool mt-6">
        {p.body.map((b, i) => {
          if (b.type === "p") return <p key={i}>{b.text}</p>;
          if (b.type === "h2") return <h2 key={i}>{b.text}</h2>;
          if (b.type === "ul")
            return (
              <ul key={i}>
                {b.items.map((x, j) => (
                  <li key={j}>{x}</li>
                ))}
              </ul>
            );
          if (b.type === "ol")
            return (
              <ol key={i} className="list-decimal space-y-1 pl-5">
                {b.items.map((x, j) => (
                  <li key={j}>{x}</li>
                ))}
              </ol>
            );
          return (
            <p
              key={i}
              className="flex gap-3 rounded-2xl border bg-secondary p-4 text-secondary-foreground"
            >
              <Lightbulb className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />{" "}
              <span>{b.text}</span>
            </p>
          );
        })}
      </div>
      <ClientOnly>
        <AdSlot slot={PUBLIC_ENV.adsenseSlotArticle} />
      </ClientOnly>
      {tools.length > 0 && (
        <section className="mt-12" aria-labelledby="ferramentas-artigo">
          <h2 id="ferramentas-artigo" className="font-display text-xl font-bold">
            Ferramentas citadas
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {tools.map((t) => (
              <ToolCard key={t.id} tool={t} />
            ))}
          </div>
        </section>
      )}
      <section className="mt-12 border-t pt-8" aria-labelledby="mais-artigos">
        <h2 id="mais-artigos" className="font-display text-xl font-bold">
          Leia também
        </h2>
        <ul className="mt-3 space-y-2">
          {others.map((o) => (
            <li key={o.slug}>
              <Link
                to="/blog/$slug"
                params={{ slug: o.slug }}
                className="text-primary hover:underline"
              >
                {o.title}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
