import { ClientOnly, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Cpu,
  Download,
  Lock,
  MousePointerClick,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  WifiOff,
} from "lucide-react";
import { SmartDrop } from "./SmartDrop";
import { IntentSearch } from "./IntentSearch";
import { RecentFavorites } from "./RecentFavorites";
import { HOME_FAQ } from "./home-content";
import { ToolCard } from "@/components/tool/ToolCard";
import { ToolIcon } from "@/components/tool/ToolIcon";
import { Button } from "@/components/ui/button";
import { POPULAR_TOOLS, TOOLS, toolsByCategory } from "@/tools/registry";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "@/tools/types";
import { PLANS, formatBRL } from "@/config/plans";
import { BRAND } from "@/config/brand";

const DIFFERENTIALS = [
  {
    icon: WifiOff,
    title: "Seu arquivo fica com você",
    text: "A maioria das ferramentas roda no navegador. Sem upload, sem fila, sem cópia guardada em servidor.",
  },
  {
    icon: MousePointerClick,
    title: "Diga o que precisa",
    text: "Escreva “PDF grande demais para o WhatsApp” e a gente leva você direto para a ferramenta certa.",
  },
  {
    icon: ShieldCheck,
    title: "Tarja que apaga de verdade",
    text: "Esconda CPF, CNPJ, e-mails e telefones detectados automaticamente — o conteúdo é removido, não só coberto.",
  },
  {
    icon: Smartphone,
    title: "Pensado para o celular",
    text: "Foto do documento vira PDF, páginas se reordenam com o dedo e o download é um toque.",
  },
];

const BR_FEATURES = [
  "Comprimir com meta de tamanho para portais com limite (1 MB, 2 MB, 5 MB…)",
  "Rubricar todas as páginas de um contrato de uma vez",
  "Detecção de CPF e CNPJ válidos para tarjar documentos",
  "Margens ABNT ao converter Word para PDF",
  "Extração de dados de DANFE, boletos e extratos com IA",
  "Tudo em português do Brasil, sem tradução automática esquisita",
];

export function HomePage() {
  const pro = PLANS.find((p) => p.id === "pro")!;
  return (
    <div>
      {/* HERO */}
      <section className="relative overflow-hidden border-b bg-gradient-to-b from-secondary via-background to-background">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-40 h-72 w-72 rounded-full bg-primary/15 blur-3xl"
        />
        <div className="container-page relative max-w-4xl pb-14 pt-10 text-center sm:pt-16">
          <p className="mx-auto inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground">
            <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Grátis · sem cadastro ·
            no seu aparelho
          </p>
          <h1 className="mt-5 text-balance font-display text-4xl font-extrabold leading-[1.05] sm:text-6xl">
            PDF é{" "}
            <span className="relative whitespace-nowrap text-primary">
              moleza
              <svg
                aria-hidden="true"
                viewBox="0 0 200 12"
                className="absolute -bottom-2 left-0 h-3 w-full text-accent"
              >
                <path
                  d="M2 9c40-6 120-8 196-3"
                  stroke="currentColor"
                  strokeWidth="5"
                  fill="none"
                  strokeLinecap="round"
                />
              </svg>
            </span>
            .
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-balance text-base text-muted-foreground sm:text-lg">
            Junte, divida, comprima, converta, assine, proteja e reconheça texto em PDFs — em
            português, no celular ou no computador. {TOOLS.length} ferramentas, a maioria sem enviar
            seus arquivos para lugar nenhum.
          </p>
          <div className="mx-auto mt-8 max-w-2xl">
            <ClientOnly
              fallback={<div className="h-56 rounded-3xl border-2 border-dashed bg-card" />}
            >
              <SmartDrop />
            </ClientOnly>
          </div>
          <div className="mt-6">
            <ClientOnly
              fallback={<div className="mx-auto h-11 max-w-xl rounded-full border bg-card" />}
            >
              <IntentSearch />
            </ClientOnly>
          </div>
        </div>
      </section>

      <ClientOnly>
        <RecentFavorites />
      </ClientOnly>

      {/* POPULARES */}
      <section className="container-page mt-14" aria-labelledby="populares">
        <div className="flex items-end justify-between gap-4">
          <h2 id="populares" className="font-display text-2xl font-bold sm:text-3xl">
            Mais usadas
          </h2>
          <Link
            to="/ferramentas"
            className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            Todas as {TOOLS.length} <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {POPULAR_TOOLS.slice(0, 12).map((t) => (
            <ToolCard key={t.id} tool={t} />
          ))}
        </div>
      </section>

      {/* CATEGORIAS */}
      <section className="container-page mt-16" aria-labelledby="categorias">
        <h2 id="categorias" className="font-display text-2xl font-bold sm:text-3xl">
          Tudo o que dá para fazer
        </h2>
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_ORDER.map((cat) => (
            <div key={cat} className="rounded-3xl border bg-card p-5">
              <h3 className="font-display text-lg font-bold">{CATEGORY_LABELS[cat]}</h3>
              <ul className="mt-3 space-y-1">
                {toolsByCategory(cat).map((t) => (
                  <li key={t.id}>
                    <Link
                      to="/$toolId"
                      params={{ toolId: t.id }}
                      className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-muted"
                    >
                      <ToolIcon
                        name={t.icon}
                        category={t.category}
                        size="sm"
                        className="h-7 w-7 rounded-md [&_svg]:h-3.5 [&_svg]:w-3.5"
                      />
                      <span className="font-medium">{t.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* COMO FUNCIONA */}
      <section className="mt-20 border-y bg-card py-16" aria-labelledby="como">
        <div className="container-page">
          <h2 id="como" className="text-center font-display text-2xl font-bold sm:text-3xl">
            Do arquivo ao resultado em três passos
          </h2>
          <ol className="mx-auto mt-10 grid max-w-4xl gap-8 md:grid-cols-3">
            {[
              {
                icon: Upload,
                t: "Escolha o arquivo",
                d: "Da galeria, do computador ou com a câmera. Arraste para reordenar.",
              },
              {
                icon: Cpu,
                t: "Processe no aparelho",
                d: "O navegador faz o trabalho, com bibliotecas de código aberto.",
              },
              {
                icon: Download,
                t: "Baixe ou continue",
                d: "Baixe o resultado ou mande direto para a próxima ferramenta.",
              },
            ].map((s, i) => (
              <li key={s.t} className="text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-primary">
                  <s.icon className="h-7 w-7" aria-hidden="true" />
                </span>
                <p className="mt-3 text-xs font-bold uppercase tracking-wide text-primary">
                  Passo {i + 1}
                </p>
                <h3 className="mt-1 font-display text-lg font-bold">{s.t}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* DIFERENCIAIS */}
      <section className="container-page mt-16" aria-labelledby="diferenciais">
        <h2 id="diferenciais" className="font-display text-2xl font-bold sm:text-3xl">
          Por que {BRAND.name}?
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DIFFERENTIALS.map((d) => (
            <div key={d.title} className="rounded-3xl border bg-card p-5">
              <d.icon className="h-7 w-7 text-primary" aria-hidden="true" />
              <h3 className="mt-3 font-semibold">{d.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{d.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 rounded-3xl border bg-gradient-to-br from-accent/20 to-secondary p-6 sm:p-8">
          <h3 className="font-display text-xl font-bold">
            Feito para o jeito brasileiro de lidar com papelada
          </h3>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {BR_FEATURES.map((f) => (
              <li key={f} className="flex gap-2 text-sm">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /> {f}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* IA */}
      <section className="container-page mt-16" aria-labelledby="ia">
        <div className="grid items-center gap-8 rounded-3xl border bg-brand-ink p-6 text-white sm:p-10 lg:grid-cols-2 dark:bg-card">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5 text-brand-yellow" aria-hidden="true" /> Inteligência
              artificial
            </p>
            <h2 id="ia" className="mt-4 font-display text-3xl font-bold">
              Entenda documentos longos sem ler tudo
            </h2>
            <p className="mt-3 text-white/75">
              Resuma, pergunte ao PDF com a página de referência, extraia dados de notas fiscais e
              extratos, traduza e analise contratos. Só o texto vai para a IA — e respostas sem base
              no documento são descartadas.
            </p>
            <Button
              asChild
              size="lg"
              className="mt-6 rounded-full bg-brand-yellow text-brand-ink hover:bg-brand-yellow/90"
            >
              <Link to="/ferramentas" search={{ categoria: "ia" }}>
                Ver ferramentas de IA <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {toolsByCategory("ia").map((t) => (
              <Link
                key={t.id}
                to="/$toolId"
                params={{ toolId: t.id }}
                className="rounded-2xl bg-white/5 p-4 transition hover:bg-white/10"
              >
                <p className="font-semibold">{t.name}</p>
                <p className="mt-1 text-sm text-white/65">{t.description}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* PLANOS */}
      <section className="container-page mt-16 text-center" aria-labelledby="planos">
        <h2 id="planos" className="font-display text-2xl font-bold sm:text-3xl">
          Grátis para o dia a dia. Pro para quem usa muito.
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
          As ferramentas locais são grátis e ilimitadas. O plano Pro (
          {formatBRL(pro.priceCents.mensal)}/mês) amplia os créditos de IA e libera recursos
          avançados.
        </p>
        <Button asChild variant="outline" size="lg" className="mt-6 rounded-full">
          <Link to="/precos">Comparar planos</Link>
        </Button>
      </section>

      {/* FAQ */}
      <section className="container-page mt-16 max-w-3xl" aria-labelledby="faq-home">
        <h2 id="faq-home" className="font-display text-2xl font-bold sm:text-3xl">
          Perguntas frequentes
        </h2>
        <div className="mt-5 divide-y rounded-2xl border bg-card">
          {HOME_FAQ.map((f) => (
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
    </div>
  );
}
