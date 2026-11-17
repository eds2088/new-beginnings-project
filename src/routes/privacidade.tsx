import { createFileRoute } from "@tanstack/react-router";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/privacidade")({
  head: () =>
    seo({ title: "privacidade", description: "privacidade", path: "/privacidade", noindex: true }),
  component: () => <div className="container-page py-16">Em construção.</div>,
});
