import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { TOOLS } from "@/tools/registry";
import { CATEGORY_LABELS, CATEGORY_ORDER, type ToolCategory } from "@/tools/types";
import { ToolCard } from "@/components/tool/ToolCard";
import { searchTools } from "@/lib/search/intent";
import { seo, breadcrumbLd } from "@/lib/seo";
import { cn } from "@/lib/utils";

const CATS: ToolCategory[] = [
  "organizar",
  "converter",
  "otimizar",
  "editar",
  "seguranca",
  "ocr",
  "ia",
];

/** Validação leve dos parâmetros de URL (sem biblioteca, para manter o bundle inicial pequeno). */
function validateSearch(raw: Record<string, unknown>): { categoria?: ToolCategory; q?: string } {
  const c =
    typeof raw.categoria === "string" && (CATS as string[]).includes(raw.categoria)
      ? (raw.categoria as ToolCategory)
      : undefined;
  const q = typeof raw.q === "string" ? raw.q.slice(0, 200) : undefined;
  return { ...(c ? { categoria: c } : {}), ...(q ? { q } : {}) };
}

export const Route = createFileRoute("/ferramentas")({
  validateSearch,
  head: () =>
    seo({
      title: `Todas as ferramentas de PDF grátis (${TOOLS.length})`,
      description:
        "Juntar, dividir, comprimir, converter, assinar, proteger, OCR e IA: todas as ferramentas de PDF em português, a maioria grátis e sem cadastro.",
      path: "/ferramentas",
      jsonLd: [
        breadcrumbLd([
          { name: "Início", path: "/" },
          { name: "Ferramentas", path: "/ferramentas" },
        ]),
        {
          "@context": "https://schema.org",
          "@type": "ItemList",
          itemListElement: TOOLS.map((t, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: t.name,
            url: `/${t.id}`,
          })),
        },
      ],
    }),
  component: ToolsPage,
});

function ToolsPage() {
  const { categoria, q: q0 } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [q, setQ] = useState(q0 ?? "");
  const hits = useMemo(() => (q.trim() ? searchTools(q, 40).map((h) => h.tool) : null), [q]);
  const cats: ToolCategory[] = categoria ? [categoria] : CATEGORY_ORDER;
  return (
    <div className="container-page py-10">
      <header className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-3xl font-extrabold sm:text-5xl">Todas as ferramentas</h1>
        <p className="mt-3 text-muted-foreground sm:text-lg">
          {TOOLS.filter((t) => t.mode !== "ai").length} ferramentas de PDF e{" "}
          {TOOLS.filter((t) => t.mode === "ai").length} de IA. Descreva o que você precisa ou
          navegue por categoria.
        </p>
        <label className="relative mx-auto mt-6 block max-w-xl">
          <span className="sr-only">Buscar ferramenta</span>
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder='Ex.: "tirar senha do PDF"'
            className="h-12 w-full rounded-full border bg-card pl-12 pr-4 text-base shadow-sm outline-none focus:border-primary"
            data-testid="tools-search"
          />
        </label>
      </header>
      {!hits && (
        <nav
          aria-label="Categorias"
          className="mt-8 flex gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:justify-center"
        >
          <button
            type="button"
            onClick={() => void navigate({ search: {} })}
            className={cn(
              "shrink-0 rounded-full border px-4 py-2 text-sm font-medium",
              !categoria && "border-primary bg-primary text-primary-foreground",
            )}
          >
            Todas
          </button>
          {CATEGORY_ORDER.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => void navigate({ search: { categoria: c } })}
              className={cn(
                "shrink-0 rounded-full border px-4 py-2 text-sm font-medium",
                categoria === c && "border-primary bg-primary text-primary-foreground",
              )}
            >
              {CATEGORY_LABELS[c]}
            </button>
          ))}
        </nav>
      )}
      {hits ? (
        <section className="mt-8">
          <h2 className="sr-only">Resultados</h2>
          {hits.length === 0 ? (
            <p className="text-center text-muted-foreground">
              Nada encontrado para “{q}”. Tente descrever de outro jeito.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
              {hits.map((t) => (
                <ToolCard key={t.id} tool={t} />
              ))}
            </div>
          )}
        </section>
      ) : (
        cats.map((c) => (
          <section key={c} className="mt-10" aria-labelledby={`cat-${c}`}>
            <h2 id={`cat-${c}`} className="font-display text-2xl font-bold">
              {CATEGORY_LABELS[c]}
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
              {TOOLS.filter((t) => t.category === c).map((t) => (
                <ToolCard key={t.id} tool={t} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
