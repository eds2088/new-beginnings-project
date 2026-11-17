import { createFileRoute } from "@tanstack/react-router";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/cookies")({
  head: () => seo({ title: "cookies", description: "cookies", path: "/cookies", noindex: true }),
  component: () => <div className="container-page py-16">Em construção.</div>,
});
