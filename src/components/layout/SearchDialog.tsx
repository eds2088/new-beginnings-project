import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { searchTools } from "@/lib/search/intent";
import { POPULAR_TOOLS } from "@/tools/registry";
import { ToolIcon } from "@/components/tool/ToolIcon";

export default function SearchDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const results = useMemo(
    () => (q.trim() ? searchTools(q, 8).map((h) => h.tool) : POPULAR_TOOLS.slice(0, 8)),
    [q],
  );
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        placeholder='Ex.: "PDF grande demais para o WhatsApp"'
        value={q}
        onValueChange={setQ}
        aria-label="Descreva o que você quer fazer"
      />
      <CommandList>
        <CommandEmpty>Nenhuma ferramenta encontrada. Tente outras palavras.</CommandEmpty>
        <CommandGroup heading={q.trim() ? "Sugestões" : "Mais usadas"}>
          {results.map((t) => (
            <CommandItem
              key={t.id}
              value={`${t.id} ${q}`}
              onSelect={() => {
                onOpenChange(false);
                setQ("");
                void navigate({ to: "/$toolId", params: { toolId: t.id } });
              }}
              className="gap-3"
            >
              <ToolIcon name={t.icon} category={t.category} size="sm" />
              <div className="min-w-0">
                <div className="font-medium text-foreground">{t.name}</div>
                <div className="truncate text-xs text-muted-foreground">{t.description}</div>
              </div>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
