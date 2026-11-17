import type { OptionsProps, OutputFile, ToolModule } from "@/tools/types";
import {
  CM,
  decodeTextBytes,
  textToPdf,
  type Margins,
  type TextPageSize,
} from "@/engine/text-pdf";
import { baseName, blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { throwIfAborted } from "@/lib/errors";
import {
  OptionChoices,
  OptionGroup,
  OptionSlider,
  OptionTextarea,
} from "@/components/tool/opts";

type MarginChoice = "estreita" | "normal" | "abnt";
type LineChoice = "1.15" | "1.4" | "1.5" | "2";

interface Options {
  text: string;
  pageSize: TextPageSize;
  font: "normal" | "mono";
  fontSize: number;
  lineHeight: LineChoice;
  margins: MarginChoice;
}

const MARGINS: Record<MarginChoice, Margins> = {
  estreita: { top: 1.27 * CM, right: 1.27 * CM, bottom: 1.27 * CM, left: 1.27 * CM },
  normal: { top: 2.5 * CM, right: 2.5 * CM, bottom: 2.5 * CM, left: 2.5 * CM },
  // ABNT NBR 14724: 3 cm em cima e à esquerda, 2 cm embaixo e à direita
  abnt: { top: 3 * CM, right: 2 * CM, bottom: 2 * CM, left: 3 * CM },
};

const ENCODING_LABEL = {
  "utf-8": "UTF-8",
  "utf-16le": "UTF-16",
  "utf-16be": "UTF-16",
  "windows-1252": "Windows-1252 (ANSI)",
} as const;

function TextOptions({ files, value, onChange }: OptionsProps<Options>) {
  const set = <K extends keyof Options>(k: K, v: Options[K]) => onChange({ ...value, [k]: v });
  const chars = value.text.length;
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <OptionTextarea
          label={files.length ? "Texto adicional (opcional)" : "Texto"}
          value={value.text}
          onChange={(v) => set("text", v)}
          placeholder="Cole ou digite aqui o texto que vai virar PDF…"
          rows={10}
        />
        <p className="text-xs text-muted-foreground" data-testid="text-count">
          {chars.toLocaleString("pt-BR")} {chars === 1 ? "caractere" : "caracteres"}
          {files.length > 0
            ? " · cada arquivo enviado vira um PDF; o texto colado aqui, se houver, vira um PDF à parte."
            : " · ou envie arquivos .txt acima (cada um vira um PDF)."}
        </p>
      </div>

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
        label="Fonte"
        value={value.font}
        onChange={(v) => set("font", v)}
        choices={[
          { value: "normal", label: "Normal", description: "Helvetica (semelhante à Arial)" },
          {
            value: "mono",
            label: "Monoespaçada",
            description: "Courier: mantém colunas alinhadas, bom para código e relatórios",
          },
        ]}
      />

      <OptionGroup title="Layout">
        <OptionSlider
          label="Tamanho da fonte"
          value={value.fontSize}
          onChange={(v) => set("fontSize", v)}
          min={8}
          max={24}
          format={(v) => `${v} pt`}
        />
        <OptionChoices
          label="Espaçamento entre linhas"
          value={value.lineHeight}
          onChange={(v) => set("lineHeight", v)}
          columns={4}
          choices={[
            { value: "1.15", label: "1,15" },
            { value: "1.4", label: "1,4" },
            { value: "1.5", label: "1,5" },
            { value: "2", label: "Duplo" },
          ]}
        />
        <OptionChoices
          label="Margens"
          value={value.margins}
          onChange={(v) => set("margins", v)}
          columns={3}
          choices={[
            { value: "estreita", label: "Estreitas", description: "1,27 cm" },
            { value: "normal", label: "Normais", description: "2,5 cm" },
            {
              value: "abnt",
              label: "ABNT",
              description: "3 cm em cima e à esquerda, 2 cm embaixo e à direita",
            },
          ]}
        />
      </OptionGroup>
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: {
    text: "",
    pageSize: "A4",
    font: "normal",
    fontSize: 12,
    lineHeight: "1.4",
    margins: "normal",
  },
  actionLabel: "Converter para PDF",
  validate: (files, o) =>
    files.length === 0 && !o.text.trim() ? "Cole um texto ou envie um arquivo .txt." : null,
  Options: TextOptions,
  run: async (files, o, ctx) => {
    const jobs: { name: string; title: string; read: () => Promise<{ text: string; note?: string }> }[] =
      files.map((f) => ({
        name: outputName(f.name, "", "pdf"),
        title: baseName(f.name),
        read: async () => {
          const d = decodeTextBytes(await readBytes(f.file));
          return {
            text: d.text,
            note: d.encoding === "utf-8" ? undefined : `lido como ${ENCODING_LABEL[d.encoding]}`,
          };
        },
      }));
    if (o.text.trim())
      jobs.push({ name: "texto.pdf", title: "Texto", read: async () => ({ text: o.text }) });

    const out: OutputFile[] = [];
    const warnings = new Set<string>();
    let pages = 0;
    for (let i = 0; i < jobs.length; i++) {
      throwIfAborted(ctx.signal);
      const span = 1 / jobs.length;
      const prefix = jobs.length > 1 ? `(${i + 1}/${jobs.length}) ` : "";
      ctx.onProgress(i * span, `${prefix}Lendo o texto…`);
      const { text, note } = await jobs[i].read();
      let r;
      try {
        r = await textToPdf(text, {
          pageSize: o.pageSize,
          margins: MARGINS[o.margins],
          fontSize: o.fontSize,
          lineHeight: Number(o.lineHeight),
          monospace: o.font === "mono",
          title: jobs[i].title,
          signal: ctx.signal,
          onProgress: (f) => ctx.onProgress((i + f) * span, `${prefix}Montando as páginas…`),
        });
      } catch (e) {
        // identifica qual arquivo falhou quando há vários
        if (jobs.length > 1 && e instanceof Error) e.message = `${jobs[i].name}: ${e.message}`;
        throw e;
      }
      pages += r.pageCount;
      r.warnings.forEach((w) => warnings.add(jobs.length > 1 ? `${jobs[i].name}: ${w}` : w));
      out.push({
        name: jobs[i].name,
        blob: blobFrom(r.bytes, "pdf"),
        note: [`${r.pageCount} ${r.pageCount === 1 ? "página" : "páginas"}`, note]
          .filter(Boolean)
          .join(" · "),
      });
    }
    ctx.onProgress(1);
    const size = out.reduce((s, f) => s + f.blob.size, 0);
    return {
      message: out.length === 1 ? "Texto convertido em PDF" : `${out.length} PDFs criados`,
      files: out,
      warnings: Array.from(warnings),
      stats: [
        { label: "Páginas", value: String(pages) },
        { label: "Tamanho", value: formatBytes(size) },
      ],
    };
  },
};

export default mod;
