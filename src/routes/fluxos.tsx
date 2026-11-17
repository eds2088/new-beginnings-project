import { createFileRoute } from "@tanstack/react-router";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/fluxos")({
  head: () => seo({ title: "fluxos", description: "fluxos", path: "/fluxos", noindex: true }),
  component: () => <div className="container-page py-16">Em construção.</div>,
});
