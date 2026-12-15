import { createFileRoute } from "@tanstack/react-router";
import { ContentPage } from "@/components/layout/ContentPage";
import { COOKIES, LEGAL_UPDATED } from "@/content/legal";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/cookies")({
  head: () =>
    seo({
      title: "Cookies e armazenamento local",
      description: "O que guardamos no seu navegador e como mudar sua escolha.",
      path: "/cookies",
    }),
  component: () => (
    <ContentPage title="Cookies e armazenamento local" updated={LEGAL_UPDATED} sections={COOKIES} />
  ),
});
