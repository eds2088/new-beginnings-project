import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Comparison, ViewItem } from "@/engine/diff";
import { changesByPage, summarySentence } from "@/engine/diff-report";
import { cn } from "@/lib/utils";

/** Quantas mudanças renderizar de cada vez (documentos enormes não travam o celular). */
const CHUNK = 300;

function Gap({ item }: { item: Extract<ViewItem, { type: "gap" }> }) {
  const [open, setOpen] = useState(false);
  if (open) return <span className="text-muted-foreground">{item.text}</span>;
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="mx-0.5 inline-flex min-h-8 items-center rounded-full border border-dashed px-2.5 align-middle text-xs text-muted-foreground hover:border-primary/50 hover:text-foreground"
      aria-label={`Mostrar ${item.words} palavras sem mudança`}
      data-testid="diff-gap"
    >
      … {item.words.toLocaleString("pt-BR")} {item.words === 1 ? "palavra" : "palavras"} sem mudança
      …
    </button>
  );
}

function Change({ item }: { item: Extract<ViewItem, { type: "change" }> }) {
  return (
    <span id={`diff-mudanca-${item.id}`} className="scroll-mt-24" data-testid="diff-change">
      <span className="mr-1 inline-block rounded-full border px-1.5 align-middle text-[10px] leading-4 text-muted-foreground">
        #{item.id} · pág. {item.pageB}
      </span>
      {item.removed && (
        <del
          className="rounded bg-red-100 px-0.5 text-red-800 line-through decoration-red-700/70 dark:bg-red-950 dark:text-red-200"
          data-testid="diff-removed"
        >
          <span className="sr-only">Removido: </span>
          {item.removed}
        </del>
      )}
      {item.removed && item.added ? " " : null}
      {item.added && (
        <ins
          className="rounded bg-green-100 px-0.5 text-green-900 no-underline dark:bg-green-950 dark:text-green-200"
          data-testid="diff-added"
        >
          <span className="sr-only">Adicionado: </span>
          {item.added}
        </ins>
      )}
    </span>
  );
}

export function DiffViewer({
  cmp,
  view,
  nameA,
  nameB,
}: {
  cmp: Comparison;
  view: ViewItem[];
  nameA: string;
  nameB: string;
}) {
  const s = cmp.stats;
  const [limit, setLimit] = useState(CHUNK);
  const [current, setCurrent] = useState(0);
  const pages = useMemo(() => changesByPage(view), [view]);
  const changeIds = useMemo(
    () => view.filter((v) => v.type === "change").map((v) => (v as { id: number }).id),
    [view],
  );
  // corta a lista na mudança de número `limit`
  const visible = useMemo(() => {
    if (changeIds.length <= limit) return view;
    const lastId = changeIds[limit - 1];
    const idx = view.findIndex((v) => v.type === "change" && v.id === lastId);
    return view.slice(0, idx + 2);
  }, [view, changeIds, limit]);

  const goTo = (id: number) => {
    const pos = changeIds.indexOf(id);
    if (pos >= limit) setLimit(Math.ceil((pos + 1) / CHUNK) * CHUNK);
    setCurrent(pos);
    requestAnimationFrame(() =>
      document
        .getElementById(`diff-mudanca-${id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
  };

  return (
    <section aria-labelledby="diff-titulo" className="space-y-4" data-testid="diff-viewer">
      <div>
        <h3 id="diff-titulo" className="font-semibold">
          O que mudou
        </h3>
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{nameA}</span> (original) →{" "}
          <span className="font-medium text-foreground">{nameB}</span> (nova versão)
        </p>
        <p className="mt-1 text-sm" data-testid="diff-summary">
          {summarySentence(cmp)}
        </p>
      </div>

      {!s.identical && (
        <>
          <p className="flex flex-wrap items-center gap-3 text-sm">
            <span>
              <del className="rounded bg-red-100 px-1 text-red-800 line-through dark:bg-red-950 dark:text-red-200">
                removido
              </del>
            </span>
            <span>
              <ins className="rounded bg-green-100 px-1 text-green-900 no-underline dark:bg-green-950 dark:text-green-200">
                adicionado
              </ins>
            </span>
            <span className="text-muted-foreground">Trechos iguais ficam recolhidos.</span>
          </p>

          <nav aria-label="Páginas com mudanças" className="flex flex-wrap gap-2">
            {pages.map((p) => (
              <Button
                key={p.page}
                type="button"
                variant="outline"
                size="sm"
                className="h-11 rounded-full"
                onClick={() => goTo(p.firstId)}
                data-testid="diff-page"
              >
                Pág. {p.page}
                <span className="ml-1 text-muted-foreground">({p.count})</span>
              </Button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-11 w-11 rounded-full"
              aria-label="Mudança anterior"
              disabled={current <= 0}
              onClick={() => goTo(changeIds[Math.max(0, current - 1)])}
            >
              <ChevronUp className="h-5 w-5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-11 w-11 rounded-full"
              aria-label="Próxima mudança"
              disabled={current >= changeIds.length - 1}
              onClick={() => goTo(changeIds[Math.min(changeIds.length - 1, current + 1)])}
            >
              <ChevronDown className="h-5 w-5" />
            </Button>
            <span className="text-sm text-muted-foreground" aria-live="polite">
              Mudança {Math.min(current + 1, changeIds.length)} de {changeIds.length}
            </span>
          </div>

          <div
            className={cn(
              "max-h-[70vh] overflow-y-auto rounded-2xl border bg-background p-4 text-[15px] leading-7",
              "break-words [overflow-wrap:anywhere]",
            )}
            data-testid="diff-body"
          >
            {visible.map((v, i) => {
              const sp = v.glue || i === 0 ? null : " ";
              if (v.type === "context")
                return (
                  <span key={i}>
                    {sp}
                    <span className="text-foreground/80">{v.text}</span>
                  </span>
                );
              if (v.type === "gap")
                return (
                  <span key={i}>
                    {sp}
                    <Gap item={v} />
                  </span>
                );
              return (
                <span key={i}>
                  {sp}
                  <Change item={v} />
                </span>
              );
            })}
            {visible.length < view.length && (
              <div className="mt-4 text-center">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 rounded-full"
                  onClick={() => setLimit((l) => l + CHUNK)}
                >
                  Mostrar mais mudanças ({changeIds.length - limit} restantes)
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
