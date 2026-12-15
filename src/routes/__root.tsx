import { HeadContent, Link, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { CookieBanner } from "@/components/layout/CookieBanner";
import { BRAND } from "@/config/brand";
import { SITE_URL } from "@/config/site";
import { THEME_BOOT_SCRIPT } from "@/lib/prefs";
import { initAnalytics } from "@/lib/analytics";
import appCss from "../styles.css?url";
import interFont from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";
import displayFont from "@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url";

function NotFoundComponent() {
  return (
    <div className="container-page flex min-h-[60vh] max-w-xl flex-col items-center justify-center py-16 text-center">
      <p className="font-display text-7xl font-extrabold text-primary">404</p>
      <h1 className="mt-4 font-display text-2xl font-bold">Página não encontrada</h1>
      <p className="mt-2 text-muted-foreground">
        O endereço pode ter mudado. Que tal procurar a ferramenta?
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          to="/"
          className="inline-flex h-11 items-center rounded-full bg-primary px-6 font-semibold text-primary-foreground"
        >
          Ir para o início
        </Link>
        <Link
          to="/ferramentas"
          className="inline-flex h-11 items-center rounded-full border px-6 font-semibold"
        >
          Ver ferramentas
        </Link>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: BRAND.colors.primary },
      { name: "color-scheme", content: "light dark" },
      { name: "application-name", content: BRAND.name },
      { name: "apple-mobile-web-app-title", content: BRAND.shortName },
      { name: "format-detection", content: "telephone=no" },
    ],
    links: [
      // fontes do texto principal pré-carregadas (o maior elemento visível é texto)
      { rel: "preload", href: interFont, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      {
        rel: "preload",
        href: displayFont,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/brand/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
      { rel: "apple-touch-icon", href: "/brand/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
    scripts: [
      { children: THEME_BOOT_SCRIPT },
      {
        type: "application/ld+json",
        children: JSON.stringify([
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            name: BRAND.name,
            url: SITE_URL,
            logo: `${SITE_URL}/brand/logo-512.png`,
            ...(Object.values(BRAND.social).some(Boolean)
              ? { sameAs: Object.values(BRAND.social).filter(Boolean) }
              : {}),
          },
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: BRAND.name,
            url: SITE_URL,
            inLanguage: "pt-BR",
            potentialAction: {
              "@type": "SearchAction",
              target: `${SITE_URL}/ferramentas?q={search_term_string}`,
              "query-input": "required name=search_term_string",
            },
          },
        ]).replace(/</g, "\\u003c"),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  useEffect(() => initAnalytics(), []);
  return (
    <>
      <SiteHeader />
      <main id="conteudo" className="min-h-[70vh]">
        <Outlet />
      </main>
      <SiteFooter />
      <CookieBanner />
      <Toaster position="top-center" richColors closeButton />
    </>
  );
}
