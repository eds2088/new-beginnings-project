import { useState } from "react";
import type { ToolModule, WorkspaceProps } from "@/tools/types";
import { AiWorkspace } from "@/components/tool/AiWorkspace";
import { AiError, AiRunButton, AI_DISCLAIMER, useAiRun } from "@/components/tool/ai-common";
import { OptionChoices } from "@/components/tool/opts";
import { blobFrom, outputName } from "@/lib/files";

type Lang = "pt" | "en" | "es";
const LABEL: Record<Lang, string> = { pt: "português", en: "inglês", es: "espanhol" };

async function toDocx(
  pages: { page: number; texto: string }[],
  realPages: boolean,
  title: string,
): Promise<Uint8Array> {
  const { Document, Packer, Paragraph, HeadingLevel, PageBreak, TextRun } = await import("docx");
  const children: InstanceType<typeof Paragraph>[] = [
    new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
  ];
  pages.forEach((p, i) => {
    if (realPages)
      children.push(
        new Paragraph({
          children: [
            ...(i > 0 ? [new PageBreak()] : []),
            new TextRun({ text: `Página ${p.page}`, italics: true, color: "666666" }),
          ],
        }),
      );
    for (const para of p.texto.split(/\n{2,}/)) {
      children.push(
        new Paragraph({
          children: para
            .split("\n")
            .flatMap((line, li) =>
              li > 0 ? [new TextRun({ text: line, break: 1 })] : [new TextRun(line)],
            ),
        }),
      );
    }
  });
  const doc = new Document({ sections: [{ children }] });
  return new Uint8Array(await (await Packer.toBlob(doc)).arrayBuffer());
}

function Workspace(props: WorkspaceProps) {
  const [target, setTarget] = useState<Lang>("pt");
  const ai = useAiRun("translate");
  return (
    <AiWorkspace props={props} task="translate">
      {(doc, { cost }) => (
        <div className="space-y-5 rounded-3xl border bg-card p-5 sm:p-6">
          <OptionChoices
            label="Traduzir para"
            value={target}
            onChange={setTarget}
            columns={3}
            choices={[
              { value: "pt", label: "Português (Brasil)" },
              { value: "en", label: "Inglês" },
              { value: "es", label: "Espanhol" },
            ]}
          />
          <p className="text-sm text-muted-foreground">
            O texto é traduzido página por página e entregue em Word (DOCX) e texto. O layout visual
            do PDF (colunas, imagens) não é reproduzido.
          </p>
          <AiError error={ai.error} />
          <div className="flex justify-center">
            <AiRunButton
              busy={ai.busy}
              cost={cost}
              label="Traduzir"
              onClick={async () => {
                const r = await ai.run({
                  pages: doc.pages,
                  options: { target },
                  fileName: doc.file?.name,
                });
                if (!r) return;
                const base = doc.file?.name ?? "texto";
                const txt = r.result.paginas
                  .map((p) => (doc.realPages ? `--- Página ${p.page} ---\n${p.texto}` : p.texto))
                  .join("\n\n");
                props.complete({
                  message: `Tradução para ${LABEL[target]} pronta`,
                  text: txt,
                  files: [
                    {
                      name: outputName(base, `traducao-${target}`, "docx"),
                      blob: blobFrom(
                        await toDocx(r.result.paginas, doc.realPages, `Tradução — ${base}`),
                        "docx",
                      ),
                    },
                    {
                      name: outputName(base, `traducao-${target}`, "txt"),
                      blob: blobFrom(txt, "txt"),
                    },
                  ],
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
