import { useEffect, useState } from "react";
import type { InputFile, OptionsProps, ToolModule } from "@/tools/types";
import type { DocPageSize } from "@/engine/pdfmake-doc";
import type { SheetOrientation, WorkbookData } from "@/engine/xlsx-pdf";
import { baseName, blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { runEach } from "@/lib/batch";
import { useCapabilities } from "@/lib/capabilities";
import { capsNow, convertOnServer, countPdfPages, pagesLabel } from "@/lib/office-convert";
import { OptionChoices, OptionGroup, OptionSlider, OptionSwitch } from "@/components/tool/opts";

type Quality = "local" | "servidor";

interface Options {
  pageSize: DocPageSize;
  orientation: SheetOrientation;
  margins: "normais" | "estreitas";
  fontSize: number;
  fitWidth: boolean;
  headerRow: boolean;
  gridLines: boolean;
  sheetTitles: boolean;
  /** Escolhas explícitas por arquivo: id do arquivo → nome da aba → incluir? */
  sheets: Record<string, Record<string, boolean>>;
  quality: Quality;
}

const needsServer = (f: InputFile) => f.kind !== "xlsx";

/** Leitura da planilha compartilhada entre a escolha de abas e a conversão (lê uma vez só). */
const cache = new WeakMap<File, Promise<WorkbookData>>();
function readCached(f: InputFile): Promise<WorkbookData> {
  let p = cache.get(f.file);
  if (!p) {
    p = (async () => {
      const { readWorkbook } = await import("@/engine/xlsx-pdf");
      return readWorkbook(await readBytes(f.file), { name: f.name });
    })();
    p.catch(() => cache.delete(f.file));
    cache.set(f.file, p);
  }
  return p;
}

function included(o: Options, fileId: string, sheet: { name: string; hidden: boolean }): boolean {
  return o.sheets[fileId]?.[sheet.name] ?? !sheet.hidden;
}

interface SheetInfo {
  name: string;
  hidden: boolean;
  empty: boolean;
}

function SheetPicker({
  file,
  value,
  onChange,
}: {
  file: InputFile;
  value: Options;
  onChange: (o: Options) => void;
}) {
  const [state, setState] = useState<{ sheets?: SheetInfo[]; error?: string }>({});
  useEffect(() => {
    let alive = true;
    readCached(file)
      .then((d) => {
        if (alive)
          setState({
            sheets: d.sheets.map((s) => ({
              name: s.name,
              hidden: s.hidden,
              empty: !s.rows.length,
            })),
          });
      })
      .catch(
        (e: unknown) => alive && setState({ error: e instanceof Error ? e.message : String(e) }),
      );
    return () => {
      alive = false;
    };
  }, [file]);

  if (state.error)
    return (
      <p className="text-sm text-destructive" role="alert">
        {file.name}: {state.error}
      </p>
    );
  if (!state.sheets)
    return <p className="text-sm text-muted-foreground">Lendo as abas de {file.name}…</p>;
  return (
    <div className="space-y-1" data-testid="sheet-picker">
      {state.sheets.map((s) => (
        <OptionSwitch
          key={s.name}
          label={s.name}
          description={
            [s.hidden && "oculta no Excel", s.empty && "vazia"].filter(Boolean).join(" · ") ||
            undefined
          }
          checked={included(value, file.id, s)}
          onChange={(v) =>
            onChange({
              ...value,
              sheets: { ...value.sheets, [file.id]: { ...value.sheets[file.id], [s.name]: v } },
            })
          }
        />
      ))}
    </div>
  );
}

function ExcelOptions({ files, value, onChange }: OptionsProps<Options>) {
  const { caps } = useCapabilities();
  const set = <K extends keyof Options>(k: K, v: Options[K]) => onChange({ ...value, [k]: v });
  const legacy = files.filter(needsServer);
  const serverMode = caps.office && value.quality === "servidor";
  const local = files.filter((f) => !needsServer(f));
  return (
    <div className="space-y-6">
      {legacy.length > 0 && !caps.office && (
        <p
          className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
          data-testid="legacy-warning"
        >
          {legacy.map((f) => `“${f.name}”`).join(", ")} {legacy.length === 1 ? "está" : "estão"} em
          formato .xls ou .ods, que só pode ser convertido em servidor (ainda não ativado neste
          site). Abra no Excel, no LibreOffice Calc ou no Google Planilhas e salve como .xlsx.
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
              description: "O arquivo não sai do seu aparelho. Tabelas com valores formatados.",
            },
            {
              value: "servidor",
              label: "Alta fidelidade (servidor)",
              description:
                "Usa as configurações de impressão da planilha, com gráficos e imagens. O arquivo é enviado para conversão e apagado em seguida.",
            },
          ]}
        />
      )}
      {!serverMode && (
        <>
          {local.length > 0 && (
            <OptionGroup
              title="Abas"
              description="Escolha quais abas entram no PDF. Cada aba começa numa página nova."
            >
              {local.map((f) => (
                <div key={f.id} className="space-y-1">
                  {local.length > 1 && <p className="text-sm font-medium">{f.name}</p>}
                  <SheetPicker file={f} value={value} onChange={onChange} />
                </div>
              ))}
            </OptionGroup>
          )}
          <OptionChoices
            label="Orientação"
            value={value.orientation}
            onChange={(v) => set("orientation", v)}
            columns={3}
            choices={[
              {
                value: "auto",
                label: "Automática",
                description: "Paisagem só se a tabela for larga",
              },
              { value: "retrato", label: "Retrato" },
              { value: "paisagem", label: "Paisagem" },
            ]}
          />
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
            label="Margens"
            value={value.margins}
            onChange={(v) => set("margins", v)}
            choices={[
              {
                value: "normais",
                label: "Normais",
                description: "1,9 cm em cima/embaixo, 1,8 cm nas laterais",
              },
              {
                value: "estreitas",
                label: "Estreitas",
                description: "1,9 cm em cima/embaixo, 0,6 cm nas laterais",
              },
            ]}
          />
          <OptionGroup title="Tabela">
            <OptionSlider
              label="Tamanho da fonte"
              value={value.fontSize}
              onChange={(v) => set("fontSize", v)}
              min={6}
              max={12}
              format={(v) => `${v} pt`}
            />
            <OptionSwitch
              label="Ajustar à largura da página"
              description="Diminui a fonte para todas as colunas caberem. Desligado, as colunas que sobram continuam nas páginas seguintes."
              checked={value.fitWidth}
              onChange={(v) => set("fitWidth", v)}
            />
            <OptionSwitch
              label="Primeira linha como cabeçalho"
              description="Em negrito, com fundo e repetida no alto de cada página."
              checked={value.headerRow}
              onChange={(v) => set("headerRow", v)}
            />
            <OptionSwitch
              label="Linhas de grade"
              checked={value.gridLines}
              onChange={(v) => set("gridLines", v)}
            />
            <OptionSwitch
              label="Nome da aba como título"
              checked={value.sheetTitles}
              onChange={(v) => set("sheetTitles", v)}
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
    orientation: "auto",
    margins: "normais",
    fontSize: 9,
    fitWidth: true,
    headerRow: true,
    gridLines: true,
    sheetTitles: true,
    sheets: {},
    quality: "local",
  },
  actionLabel: "Converter para PDF",
  Options: ExcelOptions,
  validate: (files) => {
    const legacy = files.find(needsServer);
    if (legacy && !capsNow().office)
      return `“${legacy.name}” é .xls ou .ods e só pode ser convertido em servidor, que ainda não está ativado. Salve como .xlsx e envie de novo.`;
    return null;
  },
  run: async (files, o, ctx) => {
    const warnings: string[] = [];
    let pages = 0;
    let sheetsDone = 0;
    let scaled = false;
    const out = await runEach(files, ctx, async (f, sub) => {
      if (needsServer(f) || (capsNow().office && o.quality === "servidor"))
        return [await convertOnServer(f, sub)];
      sub.onProgress(0.05, "Lendo a planilha…");
      const [
        { assertCellLimit, sheetsDocDefinition, SHEET_MARGINS },
        { renderPdf },
        { loadPdfMake },
      ] = await Promise.all([
        import("@/engine/xlsx-pdf"),
        import("@/engine/pdfmake-doc"),
        import("@/lib/pdfmake-browser"),
      ]);
      const pdfMakeP = loadPdfMake();
      const data = await readCached(f);
      const chosen = data.sheets.filter((s) => included(o, f.id, s));
      const prefix = files.length > 1 ? `${f.name}: ` : "";
      if (!chosen.length) throw new Error(`${prefix}nenhuma aba foi escolhida.`);
      assertCellLimit(chosen);
      sub.onProgress(0.3, "Montando as tabelas…");
      const r = sheetsDocDefinition(chosen, {
        pageSize: o.pageSize,
        orientation: o.orientation,
        margins: SHEET_MARGINS[o.margins],
        fontSize: o.fontSize,
        fitWidth: o.fitWidth,
        headerRow: o.headerRow,
        gridLines: o.gridLines,
        sheetTitles: o.sheetTitles,
        title: baseName(f.name),
      });
      sub.onProgress(0.5, "Gerando o PDF…");
      const bytes = await renderPdf(await pdfMakeP, r.docDefinition, sub.signal);
      const n = await countPdfPages(bytes);
      pages += n;
      sheetsDone += r.plans.length;
      const empty = chosen.filter((s) => !s.rows.length).map((s) => s.name);
      if (empty.length)
        warnings.push(
          `${prefix}${empty.length === 1 ? "A aba" : "As abas"} ${empty.map((s) => `“${s}”`).join(", ")} ${empty.length === 1 ? "está vazia e foi pulada" : "estão vazias e foram puladas"}.`,
        );
      const withImages = chosen.filter((s) => s.hasImages).map((s) => `“${s.name}”`);
      if (withImages.length)
        warnings.push(
          `${prefix}Imagens e gráficos (${withImages.join(", ")}) não são incluídos na conversão local.`,
        );
      for (const p of r.plans) {
        if (p.fontSize < o.fontSize) scaled = true;
        if (p.sheet.usedPrintArea)
          warnings.push(
            `${prefix}“${p.sheet.name}”: usada a área de impressão definida na planilha (${p.sheet.range}).`,
          );
        if (p.blocks.length > 1)
          warnings.push(
            `${prefix}“${p.sheet.name}” é larga demais: as colunas foram divididas em ${p.blocks.length} partes, em páginas seguidas.`,
          );
      }
      return [
        { name: outputName(f.name, "", "pdf"), blob: blobFrom(bytes, "pdf"), note: pagesLabel(n) },
      ];
    });
    const size = out.reduce((s, f) => s + f.blob.size, 0);
    return {
      message:
        out.length === 1
          ? "Planilha convertida em PDF"
          : `${out.length} planilhas convertidas em PDF`,
      files: out,
      warnings: scaled
        ? [...warnings, "A fonte foi reduzida em abas largas para caber na largura da página."]
        : warnings,
      stats: [
        ...(sheetsDone ? [{ label: "Abas", value: String(sheetsDone) }] : []),
        ...(pages ? [{ label: "Páginas", value: String(pages) }] : []),
        { label: "Tamanho", value: formatBytes(size) },
      ],
    };
  },
};

export default mod;
