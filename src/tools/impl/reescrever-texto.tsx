import { useState } from "react";
import type { ToolModule, WorkspaceProps } from "@/tools/types";
import { AiWorkspace } from "@/components/tool/AiWorkspace";
import { AiError, AiRunButton, AI_DISCLAIMER, useAiRun } from "@/components/tool/ai-common";
import { OptionChoices } from "@/components/tool/opts";
import { blobFrom, outputName } from "@/lib/files";

type Mode =
  | "melhorar"
  | "corrigir"
  | "simplificar"
  | "formalizar"
  | "informal"
  | "resumir"
  | "email";

function Workspace(props: WorkspaceProps) {
  const [mode, setMode] = useState<Mode>("melhorar");
  const ai = useAiRun("rewrite");
  return (
    <AiWorkspace props={props} task="rewrite" allowPaste>
      {(doc, { cost }) => (
        <div className="space-y-5 rounded-3xl border bg-card p-5 sm:p-6">
          <OptionChoices
            label="O que fazer com o texto"
            value={mode}
            onChange={setMode}
            columns={3}
            choices={[
              { value: "melhorar", label: "Melhorar a escrita" },
              {
                value: "corrigir",
                label: "Só corrigir erros",
                description: "Ortografia e gramática",
              },
              { value: "simplificar", label: "Linguagem simples" },
              { value: "formalizar", label: "Tom formal" },
              { value: "informal", label: "Tom informal" },
              { value: "resumir", label: "Reduzir pela metade" },
              { value: "email", label: "Virar e-mail" },
            ]}
          />
          <AiError error={ai.error} />
          <div className="flex justify-center">
            <AiRunButton
              busy={ai.busy}
              cost={cost}
              label="Reescrever"
              onClick={async () => {
                const r = await ai.run({
                  pages: doc.pages,
                  options: { mode },
                  fileName: doc.file?.name,
                });
                if (!r) return;
                props.complete({
                  message: "Texto reescrito",
                  text: r.result.texto,
                  files: [
                    {
                      name: outputName(doc.file?.name ?? "texto", "reescrito", "txt"),
                      blob: blobFrom(r.result.texto, "txt"),
                    },
                  ],
                  extra: r.result.alteracoes.length ? (
                    <div className="rounded-2xl border p-4">
                      <p className="font-semibold">O que mudou</p>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                        {r.result.alteracoes.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  ) : undefined,
                  warnings: [AI_DISCLAIMER],
                });
              }}
            />
          </div>
        </div>
      )}
    </AiWorkspace>
  );
}

const mod: ToolModule<Record<string, never>> = { defaultOptions: {}, Workspace };
export default mod;
