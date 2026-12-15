import { useEffect, useState } from "react";
import { Clock, Star } from "lucide-react";
import { getFavorites, getRecents } from "@/lib/prefs";
import { getTool } from "@/tools/registry";
import type { ToolDef } from "@/tools/types";
import { ToolCard } from "@/components/tool/ToolCard";

/** Favoritos e ferramentas recentes (salvos só neste navegador). */
export function RecentFavorites() {
  const [favs, setFavs] = useState<ToolDef[]>([]);
  const [recents, setRecents] = useState<ToolDef[]>([]);
  useEffect(() => {
    const load = () => {
      setFavs(
        getFavorites()
          .map((id) => getTool(id))
          .filter((t): t is ToolDef => !!t),
      );
      setRecents(
        getRecents()
          .map((r) => getTool(r.id))
          .filter((t): t is ToolDef => !!t)
          .slice(0, 4),
      );
    };
    load();
    window.addEventListener("mz:prefs", load);
    return () => window.removeEventListener("mz:prefs", load);
  }, []);
  if (!favs.length && !recents.length) return null;
  return (
    <section className="container-page mt-12 space-y-6" aria-label="Seus atalhos">
      {favs.length > 0 && (
        <div>
          <h2 className="flex items-center gap-2 font-display text-xl font-bold">
            <Star className="h-5 w-5 fill-accent text-accent" aria-hidden="true" /> Seus favoritos
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {favs.map((t) => (
              <ToolCard key={t.id} tool={t} />
            ))}
          </div>
        </div>
      )}
      {recents.length > 0 && (
        <div>
          <h2 className="flex items-center gap-2 font-display text-xl font-bold">
            <Clock className="h-5 w-5 text-primary" aria-hidden="true" /> Usadas recentemente
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {recents.map((t) => (
              <ToolCard key={t.id} tool={t} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
