import { useState } from "react";
import type { ToolModule, WorkspaceProps } from "@/tools/types";
import { AiWorkspace } from "@/components/tool/AiWorkspace";
import {
  AiError,
  AiRunButton,
  AI_DISCLAIMER,
  PageRefs,
  useAiRun,
} from "@/components/tool/ai-common";
import { OptionChoices } from "@/components/tool/opts";
import { analyzeToMarkdown } from "@/lib/ai/export";
import { blobFrom, outputName } from "@/lib/files";

type Mode = "clausulas" | "faltantes" | "topicos" | "perguntas";
const TITLES: Record<Mode, string> = {
  clausulas: "Cláusulas e condições importantes",
  faltantes: "Informações ausentes ou ambíguas",
  topicos: "Tópicos do documento",
  perguntas: "Perguntas e respostas para estudo",
};

function Workspace(props: WorkspaceProps) {
  const [mode, setMode] = useState<Mode>("clausulas");
  const ai = useAiRun("analyze");
  return (
    <AiWorkspace props={props} task="analyze">
      {(doc, { cost }) => (
        <div className="space-y-5 rounded-3xl border bg-card p-5 sm:p-6">
          <OptionChoices
            label="Tipo de análise"
            value={mode}
            onChange={setMode}
            columns={2}
            choices={[
              {
                value: "clausulas",
                label: "Identificar cláusulas",
                description: "Obrigações, prazos, multas, rescisão",
              },
              {
                value: "faltantes",
                label: "O que está faltando",
                description: "Dados ausentes ou ambíguos",
              },
              {
                value: "topicos",
                label: "Extrair tópicos",
                description: "Assuntos na ordem do texto",
              },
              {
                value: "perguntas",
                label: "Perguntas e respostas",
                description: "Para estudar e revisar",
              },
            ]}
          />
          <p className="text-xs text-muted-foreground">
            Análise informativa — não substitui a revisão por um profissional (por exemplo, um
            advogado).
          </p>
          <AiError error={ai.error} />
          <div className="flex justify-center">
            <AiRunButton
              busy={ai.busy}
              cost={cost}
              label="Analisar"
              onClick={async () => {
                const r = await ai.run({
                  pages: doc.pages,
                  options: { mode },
                  fileName: doc.file?.name,
                });
                if (!r) return;
                const md = `# ${TITLES[mode]}\n\n${analyzeToMarkdown(r.result)}`;
                props.complete({
                  message: TITLES[mode],
                  files: [
                    {
                      name: outputName(doc.file?.name ?? "documento", "analise", "md"),
                      blob: blobFrom(md, "md"),
                    },
                  ],
                  extra: (
                    <ol className="space-y-3">
                      {r.result.itens.map((it, i) => (
                        <li key={i} className="rounded-2xl border p-4">
                          <p className="font-semibold">
                            {it.titulo}
                            <PageRefs pages={it.paginas} />
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                            {it.detalhe}
                          </p>
                        </li>
                      ))}
                    </ol>
                  ),
                  warnings: [
                    AI_DISCLAIMER,
                    ...(r.result.observacoes ? [r.result.observacoes] : []),
                  ],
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
