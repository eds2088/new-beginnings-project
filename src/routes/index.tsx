import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/components/home/HomePage";
import { HOME_FAQ } from "@/components/home/home-content";
import { BRAND } from "@/config/brand";
import { faqLd, seo } from "@/lib/seo";

export const Route = createFileRoute("/")({
  head: () =>
    seo({
      title: `${BRAND.name} — juntar, comprimir e converter PDF grátis, em português`,
      description: BRAND.pitch,
      path: "/",
      jsonLd: faqLd(HOME_FAQ),
    }),
  component: HomePage,
});
