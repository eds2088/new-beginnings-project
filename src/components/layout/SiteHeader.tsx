import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Menu, User } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { BRAND } from "@/config/brand";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { CommandSearch, SearchIconButton } from "./CommandSearch";
import { ThemeToggle } from "./ThemeToggle";
import { TOOLS } from "@/tools/registry";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "@/tools/types";
import { ToolIcon } from "@/components/tool/ToolIcon";
import { ACCOUNTS_ENABLED } from "@/lib/env";

function ToolsMegaMenu({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
      {CATEGORY_ORDER.map((cat) => (
        <div key={cat}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {CATEGORY_LABELS[cat]}
          </p>
          <ul className="space-y-0.5">
            {TOOLS.filter((t) => t.category === cat).map((t) => (
              <li key={t.id}>
                <Link
                  to="/$toolId"
                  params={{ toolId: t.id }}
                  onClick={onNavigate}
                  className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm text-foreground hover:bg-muted"
                >
                  <ToolIcon
                    name={t.icon}
                    category={t.category}
                    size="sm"
                    className="h-6 w-6 rounded-md [&_svg]:h-3.5 [&_svg]:w-3.5"
                  />
                  {t.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function SiteHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!toolsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setToolsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setToolsOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [toolsOpen]);
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>
      <div className="container-page flex h-16 items-center gap-3">
        <Link to="/" className="mr-2 rounded-md">
          <Logo srLabel={`${BRAND.name} — página inicial`} />
        </Link>

        <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
          <div ref={menuRef} className="relative">
            <Button
              variant="ghost"
              className="gap-1 font-medium"
              aria-expanded={toolsOpen}
              aria-controls="menu-ferramentas"
              onClick={() => setToolsOpen((o) => !o)}
            >
              Ferramentas{" "}
              <ChevronDown
                className={`h-4 w-4 transition-transform ${toolsOpen ? "rotate-180" : ""}`}
                aria-hidden="true"
              />
            </Button>
            {toolsOpen && (
              <div
                id="menu-ferramentas"
                className="absolute left-0 top-12 z-50 w-[min(92vw,62rem)] rounded-2xl border bg-popover p-6 text-popover-foreground shadow-[var(--shadow-pop)]"
              >
                <ToolsMegaMenu onNavigate={() => setToolsOpen(false)} />
                <div className="mt-6 border-t pt-4 text-sm">
                  <Link
                    to="/ferramentas"
                    onClick={() => setToolsOpen(false)}
                    className="font-medium text-primary hover:underline"
                  >
                    Ver todas as {TOOLS.length} ferramentas →
                  </Link>
                </div>
              </div>
            )}
          </div>
          <Button variant="ghost" asChild className="font-medium">
            <Link to="/ferramentas" search={{ categoria: "ia" }}>
              IA
            </Link>
          </Button>
          <Button variant="ghost" asChild className="font-medium">
            <Link to="/fluxos">Fluxos</Link>
          </Button>
          <Button variant="ghost" asChild className="font-medium">
            <Link to="/precos">Preços</Link>
          </Button>
          <Button variant="ghost" asChild className="font-medium">
            <Link to="/blog">Blog</Link>
          </Button>
        </nav>

        <div className="ml-auto flex items-center gap-1">
          <CommandSearch className="hidden w-72 md:flex" />
          <SearchIconButton className="md:hidden" />
          <ThemeToggle />
          {ACCOUNTS_ENABLED && (
            <Button asChild variant="outline" className="hidden gap-2 sm:inline-flex">
              <Link to="/conta">
                <User className="h-4 w-4" aria-hidden="true" /> Entrar
              </Link>
            </Button>
          )}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menu">
                <Menu className="h-6 w-6" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[88vw] max-w-sm overflow-y-auto p-0">
              <SheetHeader className="border-b p-4 text-left">
                <SheetTitle>
                  <Logo />
                </SheetTitle>
              </SheetHeader>
              <nav aria-label="Menu" className="space-y-1 p-4">
                {[
                  { to: "/ferramentas", label: "Todas as ferramentas" },
                  { to: "/fluxos", label: "Fluxos (várias etapas)" },
                  { to: "/precos", label: "Preços" },
                  { to: "/blog", label: "Blog e tutoriais" },
                  ...(ACCOUNTS_ENABLED ? [{ to: "/conta", label: "Minha conta" }] : []),
                ].map((l) => (
                  <Link
                    key={l.to}
                    to={l.to}
                    onClick={() => setMobileOpen(false)}
                    className="block rounded-lg px-3 py-3 text-base font-medium hover:bg-muted"
                  >
                    {l.label}
                  </Link>
                ))}
              </nav>
              <div className="border-t p-4">
                <ToolsMegaMenu onNavigate={() => setMobileOpen(false)} />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
