import { createFileRoute } from "@tanstack/react-router";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/conta")({
  head: () => seo({ title: "conta", description: "conta", path: "/conta", noindex: true }),
  component: () => <div className="container-page py-16">Em construção.</div>,
});
