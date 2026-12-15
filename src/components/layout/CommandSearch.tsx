import { lazy, Suspense, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// O diálogo (cmdk + Radix Dialog) só é baixado quando a busca é aberta — mantém o carregamento inicial leve.
const SearchDialog = lazy(() => import("./SearchDialog"));

/** Busca rápida (Ctrl/⌘ + K) com entendimento de intenção em português. */
/** Abre a busca de qualquer lugar (ex.: ícone no celular) sem duplicar o diálogo. */
export function openSearch(): void {
  window.dispatchEvent(new CustomEvent("mz:open-search"));
}

/** Botão de busca do celular: só dispara o evento (o diálogo vive no CommandSearch principal). */
export function SearchIconButton({ className }: { className?: string }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Buscar ferramenta"
      onClick={openSearch}
      className={className}
    >
      <Search className="h-5 w-5" />
    </Button>
  );
}

export function CommandSearch({
  className,
  variant = "button",
}: {
  className?: string;
  variant?: "button" | "icon";
}) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setLoaded(true);
        setOpen((o) => !o);
      }
    };
    const onOpen = () => {
      setLoaded(true);
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mz:open-search", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mz:open-search", onOpen);
    };
  }, []);

  const openSearch = () => {
    setLoaded(true);
    setOpen(true);
  };

  return (
    <>
      {variant === "icon" ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Buscar ferramenta"
          onClick={openSearch}
          className={className}
        >
          <Search className="h-5 w-5" />
        </Button>
      ) : (
        <button
          type="button"
          onClick={openSearch}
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
      {loaded && (
        <Suspense fallback={null}>
          <SearchDialog open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </>
  );
}
