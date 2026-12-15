import { useState } from "react";
import type { ToolModule, WorkspaceProps } from "@/tools/types";
import { AiWorkspace } from "@/components/tool/AiWorkspace";
import { AiError, AiRunButton, AI_DISCLAIMER, useAiRun } from "@/components/tool/ai-common";
import { OptionChoices } from "@/components/tool/opts";
import { summaryToMarkdown } from "@/lib/ai/export";
import { blobFrom, outputName } from "@/lib/files";

type Mode = "curto" | "executivo" | "detalhado" | "topicos" | "secoes";
type Lang = "pt" | "en" | "es";

function Workspace(props: WorkspaceProps) {
  const [mode, setMode] = useState<Mode>("executivo");
  const [language, setLanguage] = useState<Lang>("pt");
  const ai = useAiRun("summarize");
  return (
    <AiWorkspace props={props} task="summarize">
      {(doc, { cost }) => (
        <div className="space-y-5 rounded-3xl border bg-card p-5 sm:p-6">
          <OptionChoices
            label="Tipo de resumo"
            value={mode}
            onChange={setMode}
            columns={3}
            choices={[
              { value: "curto", label: "Curto", description: "3 a 5 frases" },
              { value: "executivo", label: "Executivo", description: "O essencial para decidir" },
              { value: "detalhado", label: "Detalhado", description: "Cobre todas as partes" },
              { value: "topicos", label: "Em tópicos", description: "Lista objetiva" },
              { value: "secoes", label: "Por seção", description: "Capítulo a capítulo" },
            ]}
          />
          <OptionChoices
            label="Idioma do resumo"
            value={language}
            onChange={setLanguage}
            columns={3}
            choices={[
              { value: "pt", label: "Português" },
              { value: "en", label: "Inglês" },
              { value: "es", label: "Espanhol" },
            ]}
          />
          <AiError error={ai.error} />
          <div className="flex flex-col items-center gap-2">
            <AiRunButton
              busy={ai.busy}
              cost={cost}
              label="Resumir"
              onClick={async () => {
                const r = await ai.run({
                  pages: doc.pages,
                  options: { mode, language },
                  fileName: doc.file?.name,
                });
                if (!r) return;
                const md = summaryToMarkdown(r.result);
                const base = doc.file?.name ?? "texto";
                props.complete({
                  message: r.result.titulo || "Resumo pronto",
                  text: md,
                  files: [
                    { name: outputName(base, "resumo", "md"), blob: blobFrom(md, "md") },
                    {
                      name: outputName(base, "resumo", "txt"),
                      blob: blobFrom(md.replace(/^#+ /gm, "").replace(/\*\*/g, ""), "txt"),
                    },
                  ],
                  warnings: [AI_DISCLAIMER],
                  stats: [
                    { label: "Pontos principais", value: String(r.result.pontos_chave.length) },
                    { label: "Créditos usados", value: String(r.credits.used) },
                  ],
                });
              }}
            />
            <p className="text-center text-xs text-muted-foreground">
              Somente o texto extraído é enviado ao provedor de IA; o arquivo fica no seu aparelho.
            </p>
          </div>
        </div>
      )}
    </AiWorkspace>
  );
}

const mod: ToolModule<Record<string, never>> = { defaultOptions: {}, Workspace };
export default mod;
