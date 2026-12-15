import type { InputFile, OptionsProps, ToolModule } from "@/tools/types";
import {
  MARGIN_PRESETS,
  renderPdf,
  type DocPageSize,
  type MarginPreset,
  type PageNumbering,
} from "@/engine/pdfmake-doc";
import { baseName, blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { runEach } from "@/lib/batch";
import { useCapabilities } from "@/lib/capabilities";
import { capsNow, convertOnServer, countPdfPages, pagesLabel } from "@/lib/office-convert";
import { OptionChoices, OptionGroup, OptionSlider } from "@/components/tool/opts";

type Quality = "local" | "servidor";

interface Options {
  pageSize: DocPageSize;
  margins: MarginPreset;
  fontSize: number;
  pageNumbers: PageNumbering;
  quality: Quality;
}

const LOCAL_KINDS = new Set(["docx"]);

function needsServer(f: InputFile) {
  return !LOCAL_KINDS.has(f.kind);
}

function WordOptions({ files, value, onChange }: OptionsProps<Options>) {
  const { caps } = useCapabilities();
  const set = <K extends keyof Options>(k: K, v: Options[K]) => onChange({ ...value, [k]: v });
  const legacy = files.filter(needsServer);
  const serverMode = caps.office && value.quality === "servidor";
  return (
    <div className="space-y-6">
      {legacy.length > 0 && !caps.office && (
        <p
          className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
          data-testid="legacy-warning"
        >
          {legacy.map((f) => `“${f.name}”`).join(", ")} {legacy.length === 1 ? "está" : "estão"} em
          formato .doc ou .odt, que só pode ser convertido em servidor (ainda não ativado neste
          site). Abra no Word, no LibreOffice ou no Google Docs e use “Salvar como” → .docx; depois
          envie o .docx aqui.
        </p>
      )}
      {caps.office && (
        <OptionChoices
          label="Qualidade da conversão"
          value={value.quality}
          onChange={(v) => set("quality", v)}
          choices={[
            {
              value: "local",
              label: "Rápida (no seu aparelho)",
              description:
                "O arquivo não sai do seu aparelho. Mantém textos, títulos, listas, tabelas e imagens; o layout é simplificado.",
            },
            {
              value: "servidor",
              label: "Alta fidelidade (servidor)",
              description:
                "Layout idêntico ao do Word (cabeçalhos, rodapés, colunas). O arquivo é enviado para conversão e apagado em seguida.",
            },
          ]}
        />
      )}
      {serverMode ? (
        <p className="text-sm text-muted-foreground">
          Na alta fidelidade, tamanho da página e margens seguem as do próprio documento.
        </p>
      ) : (
        <>
          <OptionChoices
            label="Tamanho da página"
            value={value.pageSize}
            onChange={(v) => set("pageSize", v)}
            choices={[
              { value: "A4", label: "A4", description: "21 × 29,7 cm (padrão no Brasil)" },
              { value: "Carta", label: "Carta", description: "21,6 × 27,9 cm" },
            ]}
          />
          <OptionChoices
            label="Margens"
            value={value.margins}
            onChange={(v) => set("margins", v)}
            columns={3}
            choices={[
              { value: "normais", label: "Normais", description: "2,5 cm em todos os lados" },
              { value: "estreitas", label: "Estreitas", description: "1,27 cm" },
              {
                value: "abnt",
                label: "ABNT",
                description: "3 cm sup./esq., 2 cm inf./dir. (NBR 14724)",
              },
            ]}
          />
          <OptionGroup title="Texto">
            <OptionSlider
              label="Tamanho base da fonte"
              value={value.fontSize}
              onChange={(v) => set("fontSize", v)}
              min={9}
              max={16}
              format={(v) => `${v} pt`}
            />
            <OptionChoices
              label="Numeração de páginas"
              value={value.pageNumbers}
              onChange={(v) => set("pageNumbers", v)}
              columns={3}
              choices={[
                { value: "nenhuma", label: "Sem números" },
                { value: "rodape", label: "No rodapé", description: "“1 de 5”, centralizado" },
                {
                  value: "topo-direita",
                  label: "Canto superior direito",
                  description: "Posição pedida pela ABNT",
                },
              ]}
            />
          </OptionGroup>
        </>
      )}
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: {
    pageSize: "A4",
    margins: "normais",
    fontSize: 11,
    pageNumbers: "nenhuma",
    quality: "local",
  },
  actionLabel: "Converter para PDF",
  Options: WordOptions,
  validate: (files) => {
    const legacy = files.find(needsServer);
    if (legacy && !capsNow().office)
      return `“${legacy.name}” é .doc ou .odt e só pode ser convertido em servidor, que ainda não está ativado. Salve o arquivo como .docx (Word, LibreOffice ou Google Docs) e envie de novo.`;
    return null;
  },
  run: async (files, o, ctx) => {
    const warnings: string[] = [];
    let pages = 0;
    const out = await runEach(files, ctx, async (f, sub) => {
      const caps = capsNow();
      if (needsServer(f) || (caps.office && o.quality === "servidor")) {
        const file = await convertOnServer(f, sub);
        return [file];
      }
      sub.onProgress(0.05, "Lendo o documento…");
      const [
        { docxToHtml },
        { htmlSourceToDocDefinition, reportWarnings },
        { loadPdfMake, convertImageToPng },
      ] = await Promise.all([
        import("@/engine/docx-pdf"),
        import("@/engine/html-pdf"),
        import("@/lib/pdfmake-browser"),
      ]);
      const pdfMakeP = loadPdfMake();
      const doc = await docxToHtml(await readBytes(f.file), { name: f.name, signal: sub.signal });
      sub.onProgress(0.35, "Organizando títulos, listas e tabelas…");
      const r = await htmlSourceToDocDefinition(doc.html, window, {
        pageSize: o.pageSize,
        margins: MARGIN_PRESETS[o.margins],
        fontSize: o.fontSize,
        pageNumbers: o.pageNumbers,
        title: baseName(f.name),
        convertImage: convertImageToPng,
        signal: sub.signal,
      });
      sub.onProgress(0.55, "Gerando o PDF…");
      const bytes = await renderPdf(await pdfMakeP, r.docDefinition, sub.signal);
      const n = await countPdfPages(bytes);
      pages += n;
      const prefix = files.length > 1 ? `${f.name}: ` : "";
      for (const w of [...doc.warnings, ...reportWarnings(r.report)]) warnings.push(prefix + w);
      return [
        { name: outputName(f.name, "", "pdf"), blob: blobFrom(bytes, "pdf"), note: pagesLabel(n) },
      ];
    });
    const size = out.reduce((s, f) => s + f.blob.size, 0);
    return {
      message:
        out.length === 1
          ? "Documento convertido em PDF"
          : `${out.length} documentos convertidos em PDF`,
      files: out,
      warnings,
      stats: [
        ...(pages ? [{ label: "Páginas", value: String(pages) }] : []),
        { label: "Tamanho", value: formatBytes(size) },
      ],
    };
  },
};

export default mod;
