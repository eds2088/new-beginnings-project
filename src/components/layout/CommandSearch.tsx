import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { searchTools } from "@/lib/search/intent";
import { POPULAR_TOOLS } from "@/tools/registry";
import { ToolIcon } from "@/components/tool/ToolIcon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Busca rápida (Ctrl/⌘ + K) com entendimento de intenção em português. */
export function CommandSearch({
  className,
  variant = "button",
}: {
  className?: string;
  variant?: "button" | "icon";
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("mz:open-search", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mz:open-search", onOpen);
    };
  }, []);

  const results = useMemo(
    () => (q.trim() ? searchTools(q, 8).map((h) => h.tool) : POPULAR_TOOLS.slice(0, 8)),
    [q],
  );

  return (
    <>
      {variant === "icon" ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Buscar ferramenta"
          onClick={() => setOpen(true)}
          className={className}
        >
          <Search className="h-5 w-5" />
        </Button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "flex h-10 items-center gap-2 rounded-full border border-input bg-card px-4 text-sm text-muted-foreground shadow-sm transition hover:border-primary/40",
            className,
          )}
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span className="truncate whitespace-nowrap">Buscar ferramenta…</span>
          <kbd className="ml-auto hidden rounded border bg-muted px-1.5 text-[11px] font-medium lg:inline">
            Ctrl K
          </kbd>
        </button>
      )}
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput
          placeholder='Ex.: "PDF grande demais para o WhatsApp"'
          value={q}
          onValueChange={setQ}
          aria-label="Descreva o que você quer fazer"
        />
        <CommandList>
          <CommandEmpty>Nenhuma ferramenta encontrada. Tente outras palavras.</CommandEmpty>
          <CommandGroup heading={q.trim() ? "Sugestões" : "Mais usadas"}>
            {results.map((t) => (
              <CommandItem
                key={t.id}
                value={`${t.id} ${q}`}
                onSelect={() => {
                  setOpen(false);
                  setQ("");
                  void navigate({ to: "/$toolId", params: { toolId: t.id } });
                }}
                className="gap-3"
              >
                <ToolIcon name={t.icon} category={t.category} size="sm" />
                <div className="min-w-0">
                  <div className="font-medium text-foreground">{t.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{t.description}</div>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
