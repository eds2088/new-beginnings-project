import { ArrowDownUp } from "lucide-react";
import type { InputFile, OptionsProps, ToolModule } from "@/tools/types";
import { buildView, compareDocuments } from "@/engine/diff";
import { buildHtmlReport, buildTextReport } from "@/engine/diff-report";
import { analyzeText } from "@/engine/text-extract";
import { pageTexts, withPdfjs } from "@/lib/pdf-extraction";
import { baseName, blobFrom, readBytes } from "@/lib/files";
import { UserError, throwIfAborted } from "@/lib/errors";
import { yieldToBrowser } from "@/lib/batch";
import { Button } from "@/components/ui/button";
import { OptionGroup, OptionSwitch } from "@/components/tool/opts";
import { DiffViewer } from "@/components/tool/DiffViewer";

interface Options {
  /** inverte qual arquivo é o original */
  swapped: boolean;
  ignoreCase: boolean;
  ignorePageNumbers: boolean;
}

function ordered(files: InputFile[], swapped: boolean): [InputFile, InputFile] {
  return swapped ? [files[1], files[0]] : [files[0], files[1]];
}

function CompareOptions({ files, value, onChange }: OptionsProps<Options>) {
  const [a, b] = files.length === 2 ? ordered(files, value.swapped) : [files[0], undefined];
  return (
    <div className="space-y-6">
      <OptionGroup title="Qual é qual">
        {files.length < 2 ? (
          <p className="text-sm text-muted-foreground">Adicione a segunda versão do documento.</p>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <dl className="min-w-0 flex-1 space-y-2 text-sm" data-testid="compare-roles">
              <div className="flex min-w-0 items-baseline gap-2">
                <dt className="w-24 shrink-0 text-muted-foreground">Original</dt>
                <dd
                  className="min-w-0 truncate font-medium"
                  data-testid="role-original"
                  title={a?.name}
                >
                  {a?.name}
                </dd>
              </div>
              <div className="flex min-w-0 items-baseline gap-2">
                <dt className="w-24 shrink-0 text-muted-foreground">Nova versão</dt>
                <dd
                  className="min-w-0 truncate font-medium"
                  data-testid="role-novo"
                  title={b?.name}
                >
                  {b?.name}
                </dd>
              </div>
            </dl>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-full"
              onClick={() => onChange({ ...value, swapped: !value.swapped })}
              data-testid="swap"
            >
              <ArrowDownUp className="h-4 w-4" aria-hidden="true" /> Inverter
            </Button>
          </div>
        )}
      </OptionGroup>
      <OptionGroup title="Opções">
        <OptionSwitch
          label="Ignorar números de página"
          description="Não aponta como mudança linhas que só têm o número da página (ex.: “3”, “Página 3 de 10”)."
          checked={value.ignorePageNumbers}
          onChange={(ignorePageNumbers) => onChange({ ...value, ignorePageNumbers })}
        />
        <OptionSwitch
          label="Ignorar maiúsculas e minúsculas"
          description="“Contrato” e “CONTRATO” contam como a mesma palavra."
          checked={value.ignoreCase}
          onChange={(ignoreCase) => onChange({ ...value, ignoreCase })}
        />
      </OptionGroup>
    </div>
  );
}

async function readTexts(
  file: InputFile,
  signal: AbortSignal,
  onProgress: (f: number) => void,
): Promise<string[]> {
  const bytes = await readBytes(file.file);
  return withPdfjs(bytes, file.name, (doc) => pageTexts(doc, { signal, onProgress }));
}

const mod: ToolModule<Options> = {
  defaultOptions: { swapped: false, ignoreCase: false, ignorePageNumbers: true },
  actionLabel: "Comparar PDFs",
  Options: CompareOptions,
  validate: (files) =>
    files.length !== 2 ? "Escolha exatamente 2 PDFs: o original e a nova versão." : null,
  run: async (files, o, ctx) => {
    const [fa, fb] = ordered(files, o.swapped);
    ctx.onProgress(0.02, `Lendo ${fa.name}…`);
    const pagesA = await readTexts(fa, ctx.signal, (f) => ctx.onProgress(0.02 + f * 0.4));
    ctx.onProgress(0.42, `Lendo ${fb.name}…`);
    const pagesB = await readTexts(fb, ctx.signal, (f) => ctx.onProgress(0.42 + f * 0.4));
    throwIfAborted(ctx.signal);

    const ta = analyzeText(pagesA);
    const tb = analyzeText(pagesB);
    const scannedA = ta.noText || ta.likelyScanned;
    const scannedB = tb.noText || tb.likelyScanned;
    if (ta.noText && tb.noText)
      throw new UserError(
        "Nenhum dos dois PDFs tem texto selecionável — parecem ser digitalizações (imagens). Use a ferramenta OCR em PDF em cada um e depois compare os resultados.",
        "NO_TEXT",
      );

    ctx.onProgress(0.85, "Comparando palavra por palavra…");
    await yieldToBrowser();
    const cmp = compareDocuments(pagesA, pagesB, {
      ignoreCase: o.ignoreCase,
      ignorePageNumbers: o.ignorePageNumbers,
    });
    const view = buildView(cmp);
    const meta = { nameA: fa.name, nameB: fb.name };
    const base = `${baseName(fb.name)}-comparacao`;
    ctx.onProgress(1, "Pronto");

    const warnings: string[] = [];
    for (const [f, scanned] of [
      [fa, scannedA],
      [fb, scannedB],
    ] as const)
      if (scanned)
        warnings.push(
          `“${f.name}” tem pouco ou nenhum texto selecionável (parece digitalizado). A comparação só considera texto: faça o OCR em PDF desse arquivo antes, para um resultado confiável.`,
        );
    if (cmp.stats.timedOut)
      warnings.push(
        "Os documentos são muito diferentes: alguns trechos foram marcados como removidos e adicionados por inteiro, em vez de palavra por palavra.",
      );
    const s = cmp.stats;
    return {
      message: s.identical ? "Nenhuma diferença no texto" : "Comparação pronta",
      files: [
        {
          name: `${base}.html`,
          blob: blobFrom(buildHtmlReport(cmp, view, meta), "html"),
          note: "relatório para abrir no navegador",
        },
        {
          name: `${base}.txt`,
          blob: blobFrom(buildTextReport(cmp, view, meta), "txt"),
          note: "resumo em texto",
        },
      ],
      stats: [
        {
          label: "Palavras adicionadas",
          value: s.added.toLocaleString("pt-BR"),
          tone: s.added ? "good" : "default",
        },
        {
          label: "Palavras removidas",
          value: s.removed.toLocaleString("pt-BR"),
          tone: s.removed ? "warn" : "default",
        },
        { label: "Páginas com mudanças", value: String(s.changedPagesB.length) },
        { label: "Trechos alterados", value: s.changes.toLocaleString("pt-BR") },
      ],
      warnings,
      extra: <DiffViewer cmp={cmp} view={view} nameA={fa.name} nameB={fb.name} />,
    };
  },
};

export default mod;
