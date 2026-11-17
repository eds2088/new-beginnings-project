import { TOOLS } from "@/tools/registry";
import { ToolCard } from "@/components/tool/ToolCard";

/** Página inicial provisória — substituída pela versão completa na fase de páginas. */
export function HomePage() {
  return (
    <div className="container-page py-12">
      <h1 className="font-display text-4xl font-extrabold">PDF é moleza.</h1>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {TOOLS.map((t) => (
          <ToolCard key={t.id} tool={t} />
        ))}
      </div>
    </div>
  );
}
