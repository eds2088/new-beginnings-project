import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { getTool } from "@/tools/registry";
import { loadToolContent } from "@/tools/loader";
import { TOOL_REDIRECTS } from "@/tools/redirects";
import { ToolPage } from "@/components/tool/ToolPage";
import { breadcrumbLd, faqLd, howToLd, seo } from "@/lib/seo";
import { CATEGORY_LABELS } from "@/tools/types";
import { BRAND } from "@/config/brand";
import { absoluteUrl } from "@/config/site";

export const Route = createFileRoute("/$toolId")({
  loader: async ({ params }) => {
    const target = TOOL_REDIRECTS[params.toolId];
    if (target) throw redirect({ to: "/$toolId", params: { toolId: target }, statusCode: 301 });
    const def = getTool(params.toolId);
    if (!def) throw notFound();
    const content = await loadToolContent(def.id);
    return { id: def.id, content };
  },
  head: ({ loaderData }) => {
    const def = loaderData ? getTool(loaderData.id) : undefined;
    if (!def || !loaderData) return {};
    const c = loaderData.content;
    const path = `/${def.id}`;
    const ld: Record<string, unknown>[] = [
      breadcrumbLd([
        { name: "Início", path: "/" },
        { name: CATEGORY_LABELS[def.category], path: `/ferramentas?categoria=${def.category}` },
        { name: def.name, path },
      ]),
      {
        "@context": "https://schema.org",
        "@type": "WebApplication",
        name: `${def.name} — ${BRAND.name}`,
        url: absoluteUrl(path),
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Qualquer (navegador)",
        inLanguage: "pt-BR",
        isAccessibleForFree: def.plan === "free",
        offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
        description: c?.metaDescription ?? def.description,
      },
    ];
    if (c?.faq.length) ld.push(faqLd(c.faq));
    if (c?.howTo.length) ld.push(howToLd(c.h1, c.howTo));
    return seo({
      title: c?.title ?? `${def.name} online grátis`,
      description: c?.metaDescription ?? def.description,
      path,
      jsonLd: ld,
    });
  },
  component: ToolRoute,
});

function ToolRoute() {
  const { id, content } = Route.useLoaderData();
  const def = getTool(id)!;
  return <ToolPage def={def} content={content} />;
}
