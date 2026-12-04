import { Link } from "@tanstack/react-router";
import { ScanText } from "lucide-react";
import type { ToolModule } from "@/tools/types";
import { analyzeText, buildText, type TextLayout } from "@/engine/text-extract";
import { formatPageList } from "@/engine/ranges";
import { pageTexts, withPdfjs } from "@/lib/pdf-extraction";
import { blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { runEach } from "@/lib/batch";
import { getTool } from "@/tools/registry";
import { OptionChoices, OptionGroup, OptionSwitch } from "@/components/tool/opts";

interface Options {
  markPages: boolean;
  layout: TextLayout;
}

/** Acima disto o texto não é exibido inteiro na tela (o .txt continua completo). */
const INLINE_LIMIT = 300_000;

function OcrHint({ files }: { files: string[] }) {
  const ocr = getTool("ocr-pdf");
  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-warning/50 bg-muted p-4 text-sm sm:flex-row sm:items-center"
      data-testid="ocr-hint"
    >
      <ScanText className="h-6 w-6 shrink-0 text-warning" aria-hidden="true" />
      <p className="flex-1">
        {files.length === 1 ? `“${files[0]}” parece` : `${files.join(", ")} parecem`} ser{" "}
        {files.length === 1 ? "um PDF digitalizado" : "PDFs digitalizados"} (páginas que são fotos
        ou imagens). Para transformar a imagem em texto, use o reconhecimento de texto da ferramenta{" "}
        {ocr?.name ?? "OCR em PDF"}.
      </p>
      <Link
        to="/$toolId"
        params={{ toolId: "ocr-pdf" }}
        className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 font-semibold text-primary-foreground"
      >
        Abrir {ocr?.name ?? "OCR em PDF"}
      </Link>
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: { markPages: false, layout: "paragrafos" },
  actionLabel: "Extrair texto",
  Options: ({ value, onChange }) => (
    <div className="space-y-6">
      <OptionGroup title="Formato do texto">
        <OptionChoices<TextLayout>
          label="Formato do texto"
          value={value.layout}
          onChange={(layout) => onChange({ ...value, layout })}
          choices={[
            {
              value: "paragrafos",
              label: "Juntar linhas em parágrafos",
              description: "Melhor para copiar e colar em outro documento ou e-mail.",
            },
            {
              value: "linhas",
              label: "Manter as linhas como no PDF",
              description: "Preserva as quebras de linha originais de cada página.",
            },
          ]}
        />
      </OptionGroup>
      <OptionGroup title="Opções">
        <OptionSwitch
          label="Marcar início de cada página (--- Página N ---)"
          description="Ajuda a saber de que página veio cada trecho."
          checked={value.markPages}
          onChange={(markPages) => onChange({ ...value, markPages })}
        />
      </OptionGroup>
    </div>
  ),
  run: async (files, o, ctx) => {
    const texts: { name: string; text: string }[] = [];
    const scanned: string[] = [];
    const partial: string[] = [];
    let words = 0;
    let pages = 0;
    const outputs = await runEach(files, ctx, async (file, sub) => {
      const bytes = await readBytes(file.file);
      const perPage = await withPdfjs(bytes, file.name, (doc) =>
        pageTexts(doc, {
          signal: sub.signal,
          onProgress: (f) => sub.onProgress(f * 0.95, "Lendo o texto das páginas…"),
        }),
      );
      const a = analyzeText(perPage);
      words += a.words;
      pages += a.pages;
      if (a.noText || a.likelyScanned) scanned.push(file.name);
      else if (a.emptyPages.length > 0 && a.emptyPages.length < a.pages)
        partial.push(
          `${files.length > 1 ? `“${file.name}”: ` : ""}${a.emptyPages.length === 1 ? "a página" : "as páginas"} ${formatPageList(a.emptyPages)} não ${a.emptyPages.length === 1 ? "tem" : "têm"} texto selecionável (pode${a.emptyPages.length === 1 ? "" : "m"} ser imagem digitalizada).`,
        );
      const text = buildText(perPage, o);
      texts.push({ name: file.name, text });
      return [
        {
          name: outputName(file.name, "", "txt"),
          blob: blobFrom(text, "txt"),
          note: `${a.pages} ${a.pages === 1 ? "página" : "páginas"} · ${a.words.toLocaleString("pt-BR")} palavras`,
        },
      ];
    });

    let inline =
      texts.length === 1
        ? texts[0].text
        : texts.map((t) => `===== ${t.name} =====\n\n${t.text}`).join("\n\n");
    const warnings: string[] = [...partial];
    if (inline.length > INLINE_LIMIT) {
      inline = `${inline.slice(0, INLINE_LIMIT)}\n…`;
      warnings.push(
        "O texto é muito longo para mostrar inteiro aqui; a prévia foi cortada. O arquivo .txt para baixar tem o texto completo.",
      );
    }
    const allEmpty = words === 0;
    return {
      message: allEmpty
        ? "Nenhum texto selecionável encontrado"
        : files.length === 1
          ? "Texto extraído"
          : `Texto extraído de ${files.length} PDFs`,
      files: outputs,
      text: inline,
      stats: [
        { label: "Páginas", value: pages.toLocaleString("pt-BR") },
        {
          label: "Palavras",
          value: words.toLocaleString("pt-BR"),
          tone: allEmpty ? "warn" : "good",
        },
        { label: "Tamanho", value: formatBytes(outputs.reduce((s, f) => s + f.blob.size, 0)) },
      ],
      warnings,
      extra: scanned.length ? <OcrHint files={scanned} /> : undefined,
    };
  },
};

export default mod;
