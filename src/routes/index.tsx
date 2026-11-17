import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/components/home/HomePage";
import { BRAND } from "@/config/brand";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/")({
  head: () =>
    seo({
      title: `${BRAND.name} — juntar, comprimir e converter PDF grátis, em português`,
      description: BRAND.pitch,
      path: "/",
    }),
  component: HomePage,
});
