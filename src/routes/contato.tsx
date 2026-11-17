import { createFileRoute } from "@tanstack/react-router";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/contato")({
  head: () => seo({ title: "contato", description: "contato", path: "/contato", noindex: true }),
  component: () => <div className="container-page py-16">Em construção.</div>,
});
