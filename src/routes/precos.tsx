import { createFileRoute } from "@tanstack/react-router";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/precos")({
  head: () => seo({ title: "precos", description: "precos", path: "/precos", noindex: true }),
  component: () => <div className="container-page py-16">Em construção.</div>,
});
