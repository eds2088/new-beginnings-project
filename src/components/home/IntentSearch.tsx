import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { searchTools } from "@/lib/search/intent";
import { ToolIcon } from "@/components/tool/ToolIcon";

const EXAMPLES = [
  "meu PDF está muito grande para o WhatsApp",
  "juntar três documentos",
  "tirar a senha da fatura",
  "esconder CPF do documento",
  "transformar foto em PDF",
];

/** Busca por intenção em linguagem natural (100% local, sem IA paga). */
export function IntentSearch() {
  const [q, setQ] = useState("");
  const hits = useMemo(() => (q.trim().length >= 2 ? searchTools(q, 5) : []), [q]);
  return (
    <div className="relative mx-auto w-full max-w-xl text-left">
      <label htmlFor="intent" className="sr-only">
        Descreva o que você precisa fazer
      </label>
      <Search
        className="pointer-events-none absolute left-4 top-[1.4rem] h-5 w-5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <input
        id="intent"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder='Diga o que precisa: "PDF grande demais para o WhatsApp"'
        className="h-11 w-full rounded-full border bg-card pl-12 pr-4 text-base shadow-sm outline-none focus:border-primary"
        autoComplete="off"
        data-testid="intent-search"
        role="combobox"
        aria-expanded={hits.length > 0}
        aria-controls="intent-results"
      />
      {hits.length > 0 && (
        <ul
          id="intent-results"
          role="listbox"
          className="absolute inset-x-0 top-12 z-30 overflow-hidden rounded-2xl border bg-popover shadow-[var(--shadow-pop)]"
        >
          {hits.map(({ tool }, i) => (
            <li key={tool.id} role="option" aria-selected={i === 0}>
              <Link
                to="/$toolId"
                params={{ toolId: tool.id }}
                className="flex items-center gap-3 p-3 hover:bg-muted"
                data-testid={`intent-hit-${tool.id}`}
              >
                <ToolIcon name={tool.icon} category={tool.category} size="sm" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{tool.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {tool.description}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!q && (
        <p className="mt-2 hidden flex-wrap justify-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:flex">
          Experimente:
          {EXAMPLES.slice(0, 3).map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setQ(e)}
              className="underline decoration-dotted underline-offset-2 hover:text-foreground"
            >
              “{e}”
            </button>
          ))}
        </p>
      )}
    </div>
  );
}
