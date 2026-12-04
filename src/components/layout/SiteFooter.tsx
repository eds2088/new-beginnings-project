import { Link } from "@tanstack/react-router";
import { Logo } from "@/components/brand/Logo";
import { BRAND } from "@/config/brand";
import { TOOLS } from "@/tools/registry";
import { CATEGORY_LABELS, type ToolCategory } from "@/tools/types";

const COLUMNS: ToolCategory[][] = [
  ["organizar", "otimizar"],
  ["converter"],
  ["editar", "seguranca", "ocr"],
  ["ia"],
];

export function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-24 border-t bg-card">
      <div className="container-page grid gap-10 py-14 md:grid-cols-[1.2fr_repeat(4,1fr)]">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            {BRAND.tagline} Ferramentas de PDF em português, feitas no Brasil. A maioria funciona
            direto no seu navegador — o arquivo não sai do seu aparelho.
          </p>
          <ul className="mt-4 space-y-1 text-sm">
            <li>
              <Link to="/sobre" className="text-muted-foreground hover:text-foreground">
                Sobre e privacidade técnica
              </Link>
            </li>
            <li>
              <Link to="/contato" className="text-muted-foreground hover:text-foreground">
                Contato
              </Link>
            </li>
          </ul>
        </div>
        {COLUMNS.map((cats) => (
          <div key={cats.join()} className="space-y-6">
            {cats.map((cat) => (
              <div key={cat}>
                <p className="mb-2 text-sm font-semibold">{CATEGORY_LABELS[cat]}</p>
                <ul className="space-y-1.5 text-sm">
                  {TOOLS.filter((t) => t.category === cat).map((t) => (
                    <li key={t.id}>
                      <Link
                        to="/$toolId"
                        params={{ toolId: t.id }}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        {t.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="border-t">
        <div className="container-page flex flex-col gap-3 py-6 text-xs text-muted-foreground md:flex-row md:items-center md:justify-between">
          <p>
            © {year} {BRAND.legal.companyName || BRAND.name}
            {BRAND.legal.cnpj ? ` · CNPJ ${BRAND.legal.cnpj}` : ""}. Todos os direitos reservados.
          </p>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-2">
            <Link to="/privacidade" className="hover:text-foreground">
              Privacidade
            </Link>
            <Link to="/termos" className="hover:text-foreground">
              Termos de uso
            </Link>
            <Link to="/cookies" className="hover:text-foreground">
              Cookies
            </Link>
            <Link to="/precos" className="hover:text-foreground">
              Preços
            </Link>
            <Link to="/blog" className="hover:text-foreground">
              Blog
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
