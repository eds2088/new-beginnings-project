import type { InputFile, OptionsProps, ToolModule } from "@/tools/types";
import {
  addPageNumbers,
  planPageNumbers,
  type NumberFormat,
  type NumberPosition,
} from "@/engine/stamp";
import { parsePageList } from "@/engine/ranges";
import { blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { toUserMessage } from "@/lib/errors";
import { runEach } from "@/lib/batch";
import {
  OptionChoices,
  OptionGroup,
  OptionSlider,
  OptionSwitch,
  OptionText,
} from "@/components/tool/opts";
import { PositionPad } from "@/components/tool/StampPreview";
import { isLocked, useLockedFiles } from "@/components/tool/PagePicker";
import { LockedNotice } from "@/components/tool/LockedNotice";

interface Options {
  position: NumberPosition;
  format: NumberFormat;
  /** modelo do formato "personalizado" */
  template: string;
  /** número da primeira página numerada (texto do campo) */
  startAt: string;
  skipFirst: boolean;
  /** páginas a numerar (vazio = todas) */
  pages: string;
  fontSize: number;
  /** distância da borda, em centímetros */
  marginCm: number;
  color: string;
}

const CM = 72 / 2.54;

const FORMAT_CHOICES: { value: NumberFormat; label: string }[] = [
  { value: "n", label: "1" },
  { value: "n-de-total", label: "1 de 12" },
  { value: "n-barra-total", label: "1/12" },
  { value: "pagina-n", label: "Página 1" },
  { value: "pagina-n-de-total", label: "Página 1 de 12" },
  { value: "personalizado", label: "Personalizado" },
];

function parseStart(s: string): number | null {
  const t = s.trim();
  if (!t) return 1;
  if (!/^-?\d{1,6}$/.test(t)) return null;
  return parseInt(t, 10);
}

function hasN(template: string): boolean {
  return /\{\s*n\s*\}/i.test(template);
}

function rangeError(files: InputFile[], pages: string): string | null {
  const text = pages.trim();
  if (!text) return null;
  for (const f of files) {
    if (!f.pageCount) continue;
    try {
      parsePageList(text, f.pageCount);
    } catch (e) {
      return files.length > 1 ? `${f.name}: ${toUserMessage(e)}` : toUserMessage(e);
    }
  }
  return null;
}

function NumberOptions({ files, value, onChange, disabled }: OptionsProps<Options>) {
  const set = <K extends keyof Options>(k: K, v: Options[K]) => onChange({ ...value, [k]: v });
  const total = files[0]?.pageCount ?? 12;
  const start = parseStart(value.startAt);
  let sample = "1";
  let planError: string | null = null;
  try {
    const plan = planPageNumbers(total, {
      pages: value.pages,
      skipFirst: value.skipFirst,
      startAt: start ?? 1,
      format: value.format,
      template: value.template,
    });
    sample = plan[0]?.label ?? "";
    if (!plan.length) planError = "Nenhuma página seria numerada com essas opções.";
  } catch (e) {
    planError = toUserMessage(e);
  }
  const rErr = rangeError(files, value.pages);
  const locked = useLockedFiles(files);

  return (
    <div className="space-y-6">
      <LockedNotice names={locked.map((f) => f.name)} />
      <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-start">
        <PositionPad
          value={value.position}
          onChange={(p) => set("position", p)}
          sample={sample}
          color={value.color}
          fontSize={value.fontSize}
          disabled={disabled}
        />
        <div className="space-y-4">
          <OptionChoices
            label="Formato"
            value={value.format}
            onChange={(v) => set("format", v)}
            choices={FORMAT_CHOICES}
            columns={2}
          />
          {value.format === "personalizado" && (
            <>
              <OptionText
                label="Modelo do texto"
                value={value.template}
                onChange={(v) => set("template", v)}
                placeholder="Processo 123 — fl. {n}"
                hint="Use {n} para o número da página e {total} para o último número."
              />
              {!hasN(value.template) && (
                <p role="alert" className="text-sm text-destructive">
                  O modelo precisa ter {"{n}"} (o número da página).
                </p>
              )}
            </>
          )}
          <p className="text-sm text-muted-foreground" data-testid="number-sample">
            Prévia da primeira página numerada:{" "}
            <strong className="text-foreground">{sample || "—"}</strong>
          </p>
        </div>
      </div>

      <OptionGroup title="Quais páginas">
        <OptionSwitch
          label="Não numerar a primeira página (capa)"
          description="A capa fica sem número e a contagem começa na página seguinte."
          checked={value.skipFirst}
          onChange={(v) => set("skipFirst", v)}
          disabled={disabled}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <OptionText
            label="Páginas a numerar"
            value={value.pages}
            onChange={(v) => set("pages", v)}
            placeholder="Todas (ou ex.: 3-20)"
            hint="Deixe vazio para numerar todas. Ex.: 5- numera da 5ª até a última."
          />
          <OptionText
            label="Começar a contagem em"
            value={value.startAt}
            onChange={(v) => set("startAt", v)}
            type="number"
            inputMode="numeric"
            hint="Número mostrado na primeira página numerada. No padrão ABNT, numere a partir da introdução e use aqui o número real dessa página."
          />
        </div>
        {start === null && (
          <p role="alert" className="text-sm text-destructive">
            Informe um número inteiro para começar a contagem.
          </p>
        )}
        {(rErr || planError) && (
          <p role="alert" className="text-sm text-destructive">
            {rErr ?? planError}
          </p>
        )}
      </OptionGroup>

      <OptionGroup title="Aparência">
        <OptionSlider
          label="Tamanho da fonte"
          value={value.fontSize}
          onChange={(v) => set("fontSize", v)}
          min={6}
          max={36}
          format={(v) => `${v} pt`}
        />
        <OptionSlider
          label="Distância da borda"
          value={value.marginCm}
          onChange={(v) => set("marginCm", v)}
          min={0.3}
          max={4}
          step={0.1}
          format={(v) =>
            `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} cm`
          }
        />
        <OptionText
          label="Cor"
          type="color"
          value={value.color}
          onChange={(v) => set("color", v)}
        />
      </OptionGroup>
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: {
    position: "rodape-centro",
    format: "n",
    template: "Página {n} de {total}",
    startAt: "1",
    skipFirst: false,
    pages: "",
    fontSize: 11,
    marginCm: 1,
    color: "#000000",
  },
  actionLabel: "Numerar páginas",
  validate: (files, o) => {
    const locked = files.find(isLocked);
    if (locked) return `"${locked.name}" está protegido por senha. Desbloqueie antes de numerar.`;
    if (o.format === "personalizado" && !hasN(o.template))
      return "O modelo personalizado precisa ter {n} (o número da página).";
    if (parseStart(o.startAt) === null) return "Informe um número inteiro para começar a contagem.";
    return rangeError(files, o.pages);
  },
  Options: NumberOptions,
  run: async (files, o, ctx) => {
    const warnings: string[] = [];
    let stamped = 0;
    let pages = 0;
    const out = await runEach(files, ctx, async (f, sub) => {
      sub.onProgress(0.05, "Lendo o PDF…");
      const r = await addPageNumbers(await readBytes(f.file), {
        name: f.name,
        position: o.position,
        format: o.format,
        template: o.template,
        startAt: parseStart(o.startAt) ?? 1,
        skipFirst: o.skipFirst,
        pages: o.pages,
        fontSize: o.fontSize,
        margin: o.marginCm * CM,
        color: o.color,
        signal: sub.signal,
        onProgress: (x) => sub.onProgress(0.1 + x * 0.9, "Numerando páginas…"),
      });
      stamped += r.stamped;
      pages += r.pageCount;
      for (const w of r.warnings) warnings.push(files.length > 1 ? `${f.name}: ${w}` : w);
      return [
        {
          name: outputName(f.name, "numerado", "pdf"),
          blob: blobFrom(r.bytes, "pdf"),
          note: `${r.stamped} de ${r.pageCount} páginas numeradas`,
        },
      ];
    });
    const size = out.reduce((s, f) => s + f.blob.size, 0);
    return {
      message: files.length === 1 ? "Páginas numeradas" : `${files.length} PDFs numerados`,
      files: out,
      warnings,
      stats: [
        { label: "Páginas numeradas", value: `${stamped} de ${pages}` },
        { label: "Tamanho", value: formatBytes(size) },
      ],
    };
  },
};

export default mod;
