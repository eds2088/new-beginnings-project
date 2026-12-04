import { createFileRoute, Link } from "@tanstack/react-router";
import { POSTS } from "@/content/blog";
import { seo } from "@/lib/seo";
import { BRAND } from "@/config/brand";

export const Route = createFileRoute("/blog/")({
  head: () =>
    seo({
      title: "Blog: tutoriais de PDF em português",
      description:
        "Guias práticos para comprimir, juntar, converter, assinar, tarjar e fazer OCR em PDFs, com explicações claras e sem enrolação.",
      path: "/blog",
    }),
  component: BlogIndex,
});

function BlogIndex() {
  return (
    <div className="container-page max-w-4xl py-12">
      <h1 className="font-display text-3xl font-extrabold sm:text-5xl">Blog do {BRAND.name}</h1>
      <p className="mt-3 text-muted-foreground sm:text-lg">
        Tutoriais práticos e explicações honestas sobre PDF.
      </p>
      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {POSTS.map((p) => (
          <Link
            key={p.slug}
            to="/blog/$slug"
            params={{ slug: p.slug }}
            className="flex flex-col rounded-3xl border bg-card p-6 transition hover:border-primary/50 hover:shadow-[var(--shadow-card)]"
          >
            <p className="text-xs text-muted-foreground">
              {new Date(p.date).toLocaleDateString("pt-BR", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}{" "}
              · {p.readingMinutes} min de leitura
            </p>
            <h2 className="mt-2 font-display text-xl font-bold leading-snug">{p.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{p.description}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
