import { createFileRoute } from "@tanstack/react-router";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/termos")({
  head: () => seo({ title: "termos", description: "termos", path: "/termos", noindex: true }),
  component: () => <div className="container-page py-16">Em construção.</div>,
});
