import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/layout/ContentPage";
import { LEGAL_UPDATED, TERMS } from "@/content/legal";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/termos")({
  head: () =>
    seo({
      title: "Termos de uso",
      description: "Regras de uso das ferramentas de PDF, planos, créditos de IA e assinaturas.",
      path: "/termos",
    }),
  component: () => <ContentPage title="Termos de uso" updated={LEGAL_UPDATED} sections={TERMS} />,
});
