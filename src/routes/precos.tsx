import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Check, Loader2, Zap } from "lucide-react";
import { toast } from "sonner";
import { PASSES, PLANS, formatBRL, type Period } from "@/config/plans";
import { Button } from "@/components/ui/button";
import { seo } from "@/lib/seo";
import { useAuth } from "@/lib/auth";
import { useCapabilities } from "@/lib/capabilities";
import { authHeaders } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

const FAQ = [
  {
    q: "As ferramentas grátis têm limite?",
    a: "Não há limite de uso nas ferramentas que rodam no seu aparelho. O limite prático é a memória do seu dispositivo.",
  },
  {
    q: "O que é um crédito de IA?",
    a: "Cada operação de IA consome créditos conforme o tamanho do texto: 1 crédito a cada 25 mil caracteres (cerca de 10 a 15 páginas). Uma pergunta no Conversar com PDF custa 1 crédito. Os créditos renovam todo dia à meia-noite (horário de Brasília) e não acumulam.",
  },
  {
    q: "Como funciona o pagamento?",
    a: "A assinatura é processada pelo Mercado Pago, com cobrança recorrente no cartão. Você pode cancelar quando quiser na sua conta; o acesso continua até o fim do período já pago.",
  },
  {
    q: "Posso trocar de plano?",
    a: "Sim. Ao assinar o novo plano, a assinatura anterior é cancelada automaticamente no Mercado Pago para não haver cobrança em dobro.",
  },
  {
    q: "Emitem nota fiscal?",
    a: "Sim, para assinaturas pagas, conforme os dados informados no cadastro.",
  },
];

export const Route = createFileRoute("/precos")({
  head: () =>
    seo({
      title: "Planos e preços — grátis para sempre, Pro para quem usa IA",
      description:
        "Ferramentas de PDF grátis e sem limite no navegador. Plano Pro e Empresas com mais créditos de IA, documentos maiores e recursos avançados.",
      path: "/precos",
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: FAQ.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    }),
  component: PricingPage,
});

function PricingPage() {
  const [period, setPeriod] = useState<Period>("mensal");
  const [busy, setBusy] = useState<string | null>(null);
  const { user } = useAuth();
  const { caps } = useCapabilities();

  const subscribe = async (plan: string, pass?: string) => {
    setBusy(pass ?? plan);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "content-type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify(pass ? { pass } : { plan, period }),
      });
      const body = (await res.json()) as { initPoint?: string; error?: string };
      if (!res.ok || !body.initPoint)
        throw new Error(body.error ?? "Não foi possível iniciar o pagamento.");
      window.location.href = body.initPoint;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao iniciar o pagamento.");
      setBusy(null);
    }
  };

  return (
    <div className="container-page py-12">
      <header className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-3xl font-extrabold sm:text-5xl">
          Planos simples, sem pegadinha
        </h1>
        <p className="mt-3 text-muted-foreground sm:text-lg">
          As ferramentas que rodam no seu aparelho são grátis e ilimitadas. Os planos pagos ampliam
          a inteligência artificial e os recursos em servidor.
        </p>
        <div
          role="radiogroup"
          aria-label="Período de cobrança"
          className="mx-auto mt-6 inline-flex rounded-full border bg-card p-1"
        >
          {(["mensal", "anual"] as Period[]).map((p) => (
            <button
              key={p}
              role="radio"
              aria-checked={period === p}
              onClick={() => setPeriod(p)}
              className={cn(
                "rounded-full px-5 py-2 text-sm font-semibold",
                period === p ? "bg-primary text-primary-foreground" : "text-muted-foreground",
              )}
            >
              {p === "mensal" ? "Mensal" : "Anual (economize ~33%)"}
            </button>
          ))}
        </div>
      </header>

      <div className="mx-auto mt-10 grid max-w-5xl gap-5 md:grid-cols-3">
        {PLANS.map((plan) => {
          const price = plan.priceCents[period];
          return (
            <section
              key={plan.id}
              aria-labelledby={`plano-${plan.id}`}
              className={cn(
                "flex flex-col rounded-3xl border bg-card p-6",
                plan.highlight && "border-2 border-primary shadow-[var(--shadow-pop)]",
              )}
            >
              {plan.highlight && (
                <span className="mb-3 self-start rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-foreground">
                  Mais escolhido
                </span>
              )}
              <h2 id={`plano-${plan.id}`} className="font-display text-2xl font-bold">
                {plan.name}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{plan.tagline}</p>
              <p className="mt-5">
                <span className="font-display text-4xl font-extrabold">
                  {price === 0 ? "R$ 0" : formatBRL(price)}
                </span>
                <span className="text-sm text-muted-foreground">
                  {price === 0 ? " para sempre" : period === "mensal" ? "/mês" : "/ano"}
                </span>
              </p>
              {price > 0 && period === "anual" && (
                <p className="text-xs text-muted-foreground">
                  equivale a {formatBRL(Math.round(price / 12))}/mês
                </p>
              )}
              <ul className="mt-5 flex-1 space-y-2.5">
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-2 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{" "}
                    {f}
                  </li>
                ))}
              </ul>
              <div className="mt-6">
                {plan.id === "free" ? (
                  <Button asChild variant="outline" className="h-12 w-full rounded-full">
                    <Link to="/ferramentas">Usar grátis agora</Link>
                  </Button>
                ) : !caps.payments ? (
                  <Button
                    disabled
                    className="h-12 w-full rounded-full"
                    title="Assinaturas em ativação"
                  >
                    Em breve
                  </Button>
                ) : !user ? (
                  <Button asChild className="h-12 w-full rounded-full">
                    <Link to="/conta" search={{ voltar: "/precos" }}>
                      Entrar para assinar
                    </Link>
                  </Button>
                ) : (
                  <Button
                    className="h-12 w-full rounded-full"
                    onClick={() => void subscribe(plan.id)}
                    disabled={busy !== null}
                  >
                    {busy === plan.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : null}{" "}
                    Assinar {plan.name}
                  </Button>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <section
        className="mx-auto mt-10 max-w-5xl rounded-3xl border bg-gradient-to-br from-accent/20 to-secondary p-6 sm:p-8"
        aria-labelledby="passes"
      >
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-md">
            <h2 id="passes" className="flex items-center gap-2 font-display text-2xl font-bold">
              <Zap className="h-6 w-6 text-primary" aria-hidden="true" /> Só precisa por uns dias?
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Passe Pro com pagamento único por Pix ou cartão.{" "}
              <strong>Sem renovação automática</strong> — acabou o prazo, volta ao grátis sem
              cobrança.
            </p>
          </div>
          <div className="grid flex-1 gap-3 sm:grid-cols-2 md:max-w-lg">
            {PASSES.map((p) => (
              <div key={p.id} className="rounded-2xl border bg-card p-4">
                <p className="font-semibold">{p.name}</p>
                <p className="mt-1 font-display text-2xl font-extrabold">
                  {formatBRL(p.priceCents)}
                </p>
                {!caps.payments ? (
                  <Button disabled size="sm" className="mt-3 w-full rounded-full">
                    Em breve
                  </Button>
                ) : !user ? (
                  <Button asChild size="sm" className="mt-3 w-full rounded-full">
                    <Link to="/conta" search={{ voltar: "/precos" }}>
                      Entrar para comprar
                    </Link>
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    className="mt-3 w-full rounded-full"
                    onClick={() => void subscribe("pro", p.id)}
                    disabled={busy !== null}
                  >
                    {busy === p.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : null}{" "}
                    Pagar com Pix ou cartão
                  </Button>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {!caps.payments && (
        <p className="mx-auto mt-6 max-w-2xl text-center text-sm text-muted-foreground">
          As assinaturas pagas estão em fase de ativação. Enquanto isso, todas as ferramentas que
          rodam no navegador seguem grátis.
        </p>
      )}

      <section className="mx-auto mt-16 max-w-3xl" aria-labelledby="faq-precos">
        <h2 id="faq-precos" className="font-display text-2xl font-bold">
          Dúvidas sobre planos
        </h2>
        <div className="mt-5 divide-y rounded-2xl border bg-card">
          {FAQ.map((f) => (
            <details key={f.q} className="p-5">
              <summary className="cursor-pointer font-semibold">{f.q}</summary>
              <p className="mt-2 leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
