import { useId } from "react";
import { Globe } from "lucide-react";
import type { OptionsProps, OutputFile, ToolModule } from "@/tools/types";
import {
  MARGIN_PRESETS,
  renderPdf,
  type DocOrientation,
  type DocPageSize,
  type MarginPreset,
  type PageNumbering,
} from "@/engine/pdfmake-doc";
import { decodeTextBytes } from "@/engine/text-pdf";
import { baseName, blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { throwIfAborted } from "@/lib/errors";
import { useCapabilities } from "@/lib/capabilities";
import { countPdfPages, pagesLabel } from "@/lib/office-convert";
import { OptionChoices, OptionGroup, OptionSlider, OptionTextarea } from "@/components/tool/opts";

interface Options {
  html: string;
  pageSize: DocPageSize;
  orientation: DocOrientation;
  margins: MarginPreset;
  fontSize: number;
  pageNumbers: PageNumbering;
}

/** Título do documento (<title>) para as propriedades do PDF. */
function htmlTitle(html: string): string | undefined {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const t = m?.[1]
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return t ? t.slice(0, 200) : undefined;
}

function UrlField() {
  const { caps } = useCapabilities();
  const id = useId();
  const hint = useId();
  return (
    <div className="space-y-1.5 rounded-2xl border border-dashed p-4" data-testid="url-disabled">
      <label htmlFor={id} className="flex items-center gap-2 text-sm font-medium">
        <Globe className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        Converter URL de site
      </label>
      <input
        id={id}
        type="url"
        disabled
        placeholder="https://…"
        aria-describedby={hint}
        className="h-11 w-full cursor-not-allowed rounded-xl border bg-muted px-3 text-base text-muted-foreground"
      />
      <p id={hint} className="text-xs text-muted-foreground">
        {caps.htmlUrl
          ? "A conversão de endereços pelo servidor ainda não está disponível nesta página."
          : "Indisponível: abrir um site exige um navegador no servidor, que ainda não foi ativado. O navegador do seu aparelho não pode ler outros sites por segurança (CORS)."}{" "}
        Alternativa: abra a página e use Imprimir → “Salvar como PDF” no seu navegador, ou salve a
        página como .html e envie aqui.
      </p>
    </div>
  );
}

function HtmlOptions({ files, value, onChange }: OptionsProps<Options>) {
  const set = <K extends keyof Options>(k: K, v: Options[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <OptionTextarea
          label={files.length ? "Código HTML adicional (opcional)" : "Código HTML"}
          value={value.html}
          onChange={(v) => set("html", v)}
          placeholder={"<h1>Título</h1>\n<p>Seu conteúdo com <strong>negrito</strong>…</p>"}
          rows={10}
        />
        <p className="text-xs text-muted-foreground">
          {files.length > 0
            ? "Cada arquivo enviado vira um PDF; o código colado aqui, se houver, vira um PDF à parte."
            : "Ou envie arquivos .html acima. Scripts não são executados e imagens só entram se estiverem embutidas (data:)."}
        </p>
      </div>
      <UrlField />
      <OptionChoices
        label="Tamanho da página"
        value={value.pageSize}
        onChange={(v) => set("pageSize", v)}
        choices={[
          { value: "A4", label: "A4", description: "21 × 29,7 cm" },
          { value: "Carta", label: "Carta", description: "21,6 × 27,9 cm" },
        ]}
      />
      <OptionChoices
        label="Orientação"
        value={value.orientation}
        onChange={(v) => set("orientation", v)}
        choices={[
          { value: "retrato", label: "Retrato" },
          { value: "paisagem", label: "Paisagem", description: "Bom para tabelas largas" },
        ]}
      />
      <OptionChoices
        label="Margens"
        value={value.margins}
        onChange={(v) => set("margins", v)}
        columns={3}
        choices={[
          { value: "normais", label: "Normais", description: "2,5 cm" },
          { value: "estreitas", label: "Estreitas", description: "1,27 cm" },
          { value: "abnt", label: "ABNT", description: "3 cm sup./esq., 2 cm inf./dir." },
        ]}
      />
      <OptionGroup title="Texto">
        <OptionSlider
          label="Tamanho base da fonte"
          value={value.fontSize}
          onChange={(v) => set("fontSize", v)}
          min={8}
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
            { value: "rodape", label: "No rodapé" },
            { value: "topo-direita", label: "Canto superior direito" },
          ]}
        />
      </OptionGroup>
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: {
    html: "",
    pageSize: "A4",
    orientation: "retrato",
    margins: "normais",
    fontSize: 11,
    pageNumbers: "nenhuma",
  },
  actionLabel: "Converter para PDF",
  Options: HtmlOptions,
  validate: (files, o) =>
    files.length === 0 && !o.html.trim() ? "Cole um código HTML ou envie um arquivo .html." : null,
  run: async (files, o, ctx) => {
    const jobs: { name: string; title: string; read: () => Promise<string> }[] = files.map((f) => ({
      name: outputName(f.name, "", "pdf"),
      title: baseName(f.name),
      read: async () => decodeTextBytes(await readBytes(f.file)).text,
    }));
    if (o.html.trim())
      jobs.push({ name: "documento-html.pdf", title: "Documento HTML", read: async () => o.html });

    const [{ htmlSourceToDocDefinition, reportWarnings }, { loadPdfMake, convertImageToPng }] =
      await Promise.all([import("@/engine/html-pdf"), import("@/lib/pdfmake-browser")]);
    const pdfMake = await loadPdfMake();
    const out: OutputFile[] = [];
    const warnings: string[] = [];
    let pages = 0;
    for (let i = 0; i < jobs.length; i++) {
      throwIfAborted(ctx.signal);
      const span = 1 / jobs.length;
      const prefix = jobs.length > 1 ? `(${i + 1}/${jobs.length}) ` : "";
      ctx.onProgress(i * span, `${prefix}Limpando o HTML…`);
      const html = await jobs[i].read();
      try {
        const r = await htmlSourceToDocDefinition(html, window, {
          pageSize: o.pageSize,
          orientation: o.orientation,
          margins: MARGIN_PRESETS[o.margins],
          fontSize: o.fontSize,
          pageNumbers: o.pageNumbers,
          title: htmlTitle(html) ?? jobs[i].title,
          convertImage: convertImageToPng,
          signal: ctx.signal,
        });
        ctx.onProgress((i + 0.4) * span, `${prefix}Gerando o PDF…`);
        const bytes = await renderPdf(pdfMake, r.docDefinition, ctx.signal);
        const n = await countPdfPages(bytes);
        pages += n;
        for (const w of reportWarnings(r.report))
          warnings.push(jobs.length > 1 ? `${jobs[i].name}: ${w}` : w);
        out.push({ name: jobs[i].name, blob: blobFrom(bytes, "pdf"), note: pagesLabel(n) });
      } catch (e) {
        if (jobs.length > 1 && e instanceof Error) e.message = `${jobs[i].name}: ${e.message}`;
        throw e;
      }
    }
    ctx.onProgress(1);
    const size = out.reduce((s, f) => s + f.blob.size, 0);
    return {
      message: out.length === 1 ? "HTML convertido em PDF" : `${out.length} PDFs criados`,
      files: out,
      warnings,
      stats: [
        { label: "Páginas", value: String(pages) },
        { label: "Tamanho", value: formatBytes(size) },
      ],
    };
  },
};

export default mod;
