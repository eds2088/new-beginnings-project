import { ClientOnly, Link } from "@tanstack/react-router";
import {
  ChevronRight,
  Info,
  Link2,
  Lock,
  MonitorSmartphone,
  Server,
  Sparkles,
  Star,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { ToolContent, ToolDef } from "@/tools/types";
import { CATEGORY_LABELS } from "@/tools/types";
import { getTool } from "@/tools/registry";
import { ToolIcon } from "./ToolIcon";
import { ToolWorkspace } from "./ToolWorkspace";
import { getFavorites, toggleFavorite } from "@/lib/prefs";
import { cn } from "@/lib/utils";
import { AdSlot } from "@/components/layout/AdSlot";
import { PUBLIC_ENV } from "@/lib/env";

function ModeBadge({ def }: { def: ToolDef }) {
  const base = "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium";
  if (def.mode === "local")
    return (
      <span className={cn(base, "border-primary/30 bg-secondary text-secondary-foreground")}>
        <MonitorSmartphone className="h-3.5 w-3.5" aria-hidden="true" /> No seu aparelho
      </span>
    );
  if (def.mode === "hybrid")
    return (
      <span className={cn(base, "border-primary/30 bg-secondary text-secondary-foreground")}>
        <MonitorSmartphone className="h-3.5 w-3.5" aria-hidden="true" /> No seu aparelho · alta
        fidelidade opcional
      </span>
    );
  if (def.mode === "ai")
    return (
      <span className={cn(base, "border-accent bg-accent/20")}>
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> IA · requer conta
      </span>
    );
  return (
    <span className={cn(base, "bg-muted")}>
      <Server className="h-3.5 w-3.5" aria-hidden="true" /> Processado em servidor
    </span>
  );
}

function FavoriteButton({ id }: { id: string }) {
  const [fav, setFav] = useState(false);
  useEffect(() => setFav(getFavorites().includes(id)), [id]);
  return (
    <button
      type="button"
      onClick={() => setFav(toggleFavorite(id))}
      aria-pressed={fav}
      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted"
    >
      <Star className={cn("h-3.5 w-3.5", fav && "fill-accent text-accent")} aria-hidden="true" />
      {fav ? "Nos favoritos" : "Favoritar"}
    </button>
  );
}

/** Compartilhar a ferramenta (não o arquivo): link direto, pelo menu nativo no celular. */
function ShareToolButton({ name, id }: { name: string; id: string }) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    const url = `${window.location.origin}/${id}`;
    try {
      if (navigator.share) await navigator.share({ title: name, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch {
      // usuário cancelou o compartilhamento
    }
  };
  return (
    <button
      type="button"
      onClick={() => void onClick()}
      className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted"
    >
      <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
      {copied ? "Link copiado" : "Compartilhar"}
    </button>
  );
}

export function ToolPage({
  def,
  content,
  children,
}: {
  def: ToolDef;
  content: ToolContent | null;
  children?: ReactNode;
}) {
  const c: ToolContent = content ?? {
    title: def.name,
    metaDescription: def.description,
    h1: def.name,
    lead: def.description,
    howTo: [],
    sections: [],
    faq: [],
  };
  const related = def.related.map((id) => getTool(id)).filter((t): t is ToolDef => !!t);
  return (
    <div>
      <section className="border-b bg-gradient-to-b from-secondary/60 to-background">
        <div className="container-page max-w-4xl pb-8 pt-6 sm:pt-8">
          <nav
            aria-label="Trilha"
            className="mb-5 flex items-center gap-1 text-sm text-muted-foreground"
          >
            <Link to="/" className="hover:text-foreground">
              Início
            </Link>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <Link
              to="/ferramentas"
              search={{ categoria: def.category }}
              className="hover:text-foreground"
            >
              {CATEGORY_LABELS[def.category]}
            </Link>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="truncate text-foreground" aria-current="page">
              {def.name}
            </span>
          </nav>
          <div className="flex flex-col items-center text-center">
            <ToolIcon name={def.icon} category={def.category} size="lg" />
            <h1 className="mt-4 text-balance font-display text-3xl font-extrabold sm:text-4xl md:text-5xl">
              {c.h1}
            </h1>
            <p className="mt-3 max-w-2xl text-balance text-base text-muted-foreground sm:text-lg">
              {c.lead}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <ModeBadge def={def} />
              {def.plan === "free" && def.mode !== "ai" && (
                <span className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium">
                  Grátis · sem cadastro
                </span>
              )}
              {def.plan === "pro" && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-accent px-3 py-1 text-xs font-medium">
                  Plano Pro
                </span>
              )}
              {def.badge && (
                <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
                  {def.badge === "novo" ? "Novo" : "Beta"}
                </span>
              )}
              <FavoriteButton id={def.id} />
              <ShareToolButton name={def.name} id={def.id} />
            </div>
          </div>
        </div>
      </section>

      <section
        id="ferramenta"
        className="container-page max-w-4xl py-8"
        aria-label={`Ferramenta ${def.name}`}
      >
        {children ?? (
          <ClientOnly
            fallback={
              <div
                className="h-72 animate-pulse rounded-3xl border-2 border-dashed bg-card"
                aria-label="Carregando ferramenta"
              />
            }
          >
            <ToolWorkspace key={def.id} def={def} />
          </ClientOnly>
        )}
      </section>

      <div className="container-page max-w-3xl space-y-14 py-6">
        {c.howTo.length > 0 && (
          <section aria-labelledby="como-usar">
            <h2 id="como-usar" className="font-display text-2xl font-bold sm:text-3xl">
              Como {/^[A-Z]{2}/.test(c.h1) ? c.h1 : c.h1.charAt(0).toLowerCase() + c.h1.slice(1)}
            </h2>
            <ol className="mt-5 space-y-3">
              {c.howTo.map((step, i) => (
                <li key={i} className="flex gap-4">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">
                    {i + 1}
                  </span>
                  <span className="pt-1 leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {c.sections.map((s) => (
          <section key={s.heading} className="prose-tool">
            <h2>{s.heading}</h2>
            {s.body.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </section>
        ))}

        {c.limitations && c.limitations.length > 0 && (
          <section className="rounded-2xl border bg-muted/50 p-5" aria-labelledby="limitacoes">
            <h2 id="limitacoes" className="flex items-center gap-2 font-display text-lg font-bold">
              <Info className="h-5 w-5 text-primary" aria-hidden="true" /> Limitações (sendo
              transparentes)
            </h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
              {c.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </section>
        )}

        {def.mode === "local" && (
          <section className="flex gap-4 rounded-2xl border p-5" aria-label="Privacidade">
            <Lock className="mt-1 h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold">
                Seu arquivo não sai do seu aparelho
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {def.name} roda inteiramente no navegador, com bibliotecas de código aberto
                (pdf-lib, pdf.js
                {def.category === "ocr" ? ", Tesseract" : ""}
                {def.category === "seguranca" ? ", qpdf" : ""}). Não há upload: você pode até
                desligar a internet depois que a página carregar.{" "}
                <Link to="/sobre" className="text-primary underline">
                  Veja como verificar
                </Link>
                .
              </p>
            </div>
          </section>
        )}

        {c.faq.length > 0 && (
          <section aria-labelledby="faq">
            <h2 id="faq" className="font-display text-2xl font-bold sm:text-3xl">
              Perguntas frequentes
            </h2>
            <div className="mt-5 divide-y rounded-2xl border">
              {c.faq.map((f) => (
                <details key={f.q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                    {f.q}
                    <ChevronRight
                      className="h-4 w-4 shrink-0 transition-transform group-open:rotate-90"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="mt-3 leading-relaxed text-muted-foreground">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        )}

        <ClientOnly>
          <AdSlot slot={PUBLIC_ENV.adsenseSlotTool} />
        </ClientOnly>

        {related.length > 0 && (
          <section aria-labelledby="relacionadas">
            <h2 id="relacionadas" className="font-display text-2xl font-bold">
              Ferramentas relacionadas
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {related.map((t) => (
                <Link
                  key={t.id}
                  to="/$toolId"
                  params={{ toolId: t.id }}
                  className="flex items-center gap-3 rounded-2xl border bg-card p-4 transition hover:border-primary/50 hover:shadow-[var(--shadow-card)]"
                >
                  <ToolIcon name={t.icon} category={t.category} />
                  <span>
                    <span className="block font-semibold">{t.name}</span>
                    <span className="block text-sm text-muted-foreground">{t.description}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
