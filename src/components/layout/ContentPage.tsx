import type { ReactNode } from "react";

export interface ContentSection {
  heading: string;
  paragraphs?: string[];
  list?: string[];
}

/** Página de conteúdo textual (legal/institucional) com sumário. */
export function ContentPage({
  title,
  intro,
  updated,
  sections,
  children,
}: {
  title: string;
  intro?: string;
  updated?: string;
  sections: ContentSection[];
  children?: ReactNode;
}) {
  const slug = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  return (
    <article className="container-page max-w-3xl py-12">
      <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{title}</h1>
      {updated && (
        <p className="mt-2 text-sm text-muted-foreground">Última atualização: {updated}</p>
      )}
      {intro && <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{intro}</p>}
      {sections.length > 4 && (
        <nav aria-label="Nesta página" className="mt-6 rounded-2xl border bg-card p-4 text-sm">
          <p className="font-semibold">Nesta página</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            {sections.map((s) => (
              <li key={s.heading}>
                <a href={`#${slug(s.heading)}`} className="text-primary hover:underline">
                  {s.heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="prose-tool mt-6">
        {sections.map((s) => (
          <section key={s.heading} id={slug(s.heading)} className="scroll-mt-24">
            <h2>{s.heading}</h2>
            {s.paragraphs?.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
            {s.list && (
              <ul>
                {s.list.map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      {children}
    </article>
  );
}
