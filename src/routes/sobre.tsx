import { createFileRoute } from "@tanstack/react-router";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/sobre")({
  head: () => seo({ title: "sobre", description: "sobre", path: "/sobre", noindex: true }),
  component: () => <div className="container-page py-16">Em construção.</div>,
});
