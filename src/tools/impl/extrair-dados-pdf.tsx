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
import { OptionChoices, OptionText } from "@/components/tool/opts";
import { extractToRows, extractToXlsx, toCsv } from "@/lib/ai/export";
import { blobFrom, outputName } from "@/lib/files";
import type { AiResultFor } from "@/lib/ai/contract";

type DocType = "nfe" | "contrato" | "extrato" | "curriculo" | "boleto" | "personalizado";

function ExtractView({ r }: { r: AiResultFor<"extract"> }) {
  return (
    <div className="space-y-5">
      <div className="overflow-x-auto rounded-2xl border">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Campos extraídos</caption>
          <thead className="bg-muted">
            <tr>
              <th className="p-3">Campo</th>
              <th className="p-3">Valor</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {r.campos.map((c, i) => (
              <tr key={i}>
                <td className="p-3 font-medium">{c.nome}</td>
                <td className="p-3">
                  {c.valor || <span className="text-muted-foreground">—</span>}
                  {c.pagina ? <PageRefs pages={[c.pagina]} /> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.tabelas.map((t, ti) => (
        <div key={ti} className="overflow-x-auto rounded-2xl border">
          <p className="border-b bg-muted p-3 text-sm font-semibold">
            {t.nome || `Tabela ${ti + 1}`}
          </p>
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                {t.colunas.map((c, i) => (
                  <th key={i} className="p-2.5">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {t.linhas.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="p-2.5">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {r.observacoes && <p className="text-sm text-muted-foreground">{r.observacoes}</p>}
    </div>
  );
}

function Workspace(props: WorkspaceProps) {
  const [docType, setDocType] = useState<DocType>("nfe");
  const [fields, setFields] = useState("");
  const ai = useAiRun("extract");
  return (
    <AiWorkspace props={props} task="extract">
      {(doc, { cost }) => (
        <div className="space-y-5 rounded-3xl border bg-card p-5 sm:p-6">
          <OptionChoices
            label="Tipo de documento"
            value={docType}
            onChange={setDocType}
            columns={3}
            choices={[
              { value: "nfe", label: "Nota fiscal (DANFE)" },
              { value: "boleto", label: "Boleto" },
              { value: "extrato", label: "Extrato bancário" },
              { value: "contrato", label: "Contrato" },
              { value: "curriculo", label: "Currículo" },
              { value: "personalizado", label: "Campos personalizados" },
            ]}
          />
          {docType === "personalizado" && (
            <OptionText
              label="Quais campos extrair?"
              value={fields}
              onChange={setFields}
              placeholder="Ex.: número do processo, nome do autor, valor da causa"
              hint="Separe por vírgulas."
            />
          )}
          <AiError error={ai.error} />
          <div className="flex justify-center">
            <AiRunButton
              busy={ai.busy}
              cost={cost}
              label="Extrair dados"
              onClick={async () => {
                if (docType === "personalizado" && fields.trim().length < 3) return;
                const r = await ai.run({
                  pages: doc.pages,
                  options: { docType, fields },
                  fileName: doc.file?.name,
                });
                if (!r) return;
                const base = doc.file?.name ?? "dados";
                const { fields: rows, tables } = extractToRows(r.result);
                const files = [
                  {
                    name: outputName(base, "dados", "xlsx"),
                    blob: blobFrom(await extractToXlsx(r.result), "xlsx"),
                  },
                  {
                    name: outputName(base, "dados", "csv"),
                    blob: blobFrom(toCsv(rows), "csv"),
                    note: "campos (Excel PT-BR)",
                  },
                  ...tables.map((t, i) => ({
                    name: outputName(base, `tabela-${i + 1}`, "csv"),
                    blob: blobFrom(toCsv(t.rows), "csv"),
                    note: t.name,
                  })),
                  {
                    name: outputName(base, "dados", "json"),
                    blob: blobFrom(JSON.stringify(r.result, null, 2), "json"),
                  },
                ];
                props.complete({
                  message: `${r.result.campos.length} campos extraídos`,
                  files,
                  extra: <ExtractView r={r.result} />,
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
