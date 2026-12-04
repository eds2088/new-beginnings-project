import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/layout/ContentPage";
import { LEGAL_UPDATED, PRIVACY } from "@/content/legal";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/privacidade")({
  head: () =>
    seo({
      title: "Política de privacidade (LGPD)",
      description:
        "Como tratamos dados pessoais: a maioria das ferramentas processa seus arquivos no próprio aparelho, sem envio a servidores.",
      path: "/privacidade",
    }),
  component: () => (
    <ContentPage
      title="Política de privacidade"
      updated={LEGAL_UPDATED}
      intro="Transparência sobre o que acontece com seus dados — e, principalmente, com seus arquivos."
      sections={PRIVACY}
    />
  ),
});
