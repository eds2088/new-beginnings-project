import { createFileRoute } from "@tanstack/react-router";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/blog")({
  head: () => seo({ title: "blog", description: "blog", path: "/blog", noindex: true }),
  component: () => <div className="container-page py-16">Em construção.</div>,
});
