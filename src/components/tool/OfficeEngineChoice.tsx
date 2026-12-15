/**
 * Escolha do motor de conversão para ferramentas "hybrid" de PDF → Office.
 * A conversão local sempre funciona; a opção de servidor só aparece quando o serviço
 * de conversão está realmente ativo (useCapabilities().caps.office). Nada é simulado.
 */
import { useEffect } from "react";
import { ServerCog } from "lucide-react";
import { useCapabilities } from "@/lib/capabilities";
import { OptionChoices } from "./opts";

export type OfficeEngine = "local" | "servidor";

export function OfficeEngineChoice({
  value,
  onChange,
  localDescription,
}: {
  value: OfficeEngine;
  onChange: (v: OfficeEngine) => void;
  localDescription: string;
}) {
  const { caps, loading } = useCapabilities();
  // se o serviço não estiver ativo, garante o modo local
  useEffect(() => {
    if (!loading && !caps.office && value === "servidor") onChange("local");
  }, [loading, caps.office, value, onChange]);
  if (!caps.office) return null;
  return (
    <div className="space-y-2" data-testid="engine-choice">
      <OptionChoices<OfficeEngine>
        label="Como converter"
        value={value}
        onChange={onChange}
        choices={[
          { value: "local", label: "No seu aparelho", description: localDescription },
          {
            value: "servidor",
            label: "Alta fidelidade (servidor)",
            description:
              "Usa um conversor em servidor para preservar melhor o layout. O arquivo é enviado para conversão e não fica guardado depois.",
          },
        ]}
      />
      {value === "servidor" && (
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <ServerCog className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Nesta opção o arquivo sai do seu aparelho e é processado no servidor de conversão.
        </p>
      )}
    </div>
  );
}
