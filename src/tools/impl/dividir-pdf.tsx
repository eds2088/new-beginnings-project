import type { OptionsProps, OutputFile, ToolModule } from "@/tools/types";
import { planGroups, splitPdf, type SplitPlan } from "@/engine/organize";
import { formatPageList } from "@/engine/ranges";
import { blobFrom, outputName, readBytes } from "@/lib/files";
import { toUserMessage } from "@/lib/errors";
import { groupSuffix } from "@/lib/page-names";
import { OptionChoices, OptionGroup, OptionText } from "@/components/tool/opts";
import { EncryptedNotice, isLocked, usePageCount } from "@/components/tool/PagePicker";

type Mode = "ranges" | "every" | "single" | "half";

interface Options {
  mode: Mode;
  /** intervalos no modo "ranges" (ex.: "1-3, 4-8, 9-") */
  ranges: string;
  /** N no modo "every" (texto da caixa numérica) */
  every: string;
}

function toPlan(o: Options): SplitPlan {
  switch (o.mode) {
    case "ranges":
      return { mode: "ranges", ranges: o.ranges };
    case "every":
      return { mode: "every", n: Number(o.every.trim()) };
    case "single":
      return { mode: "single" };
    case "half":
      return { mode: "half" };
  }
}

function groupText(g: number[]): string {
  return g.length === 1 ? `${g[0]}` : `${g[0]}–${g[g.length - 1]}`;
}

/** Prévia: "Serão criados 3 arquivos (páginas 1–3, 4–8, 9–12)." (ou a mensagem de erro). */
function previewOf(o: Options, total: number): { ok: boolean; text: string } {
  if (o.mode === "ranges" && !o.ranges.trim())
    return { ok: false, text: "Digite os intervalos para ver quantos arquivos serão criados." };
  if (o.mode === "every" && !o.every.trim())
    return { ok: false, text: "Digite de quantas em quantas páginas dividir." };
  try {
    const groups = planGroups(toPlan(o), total);
    const shown = groups.slice(0, 8).map(groupText).join(", ");
    const more = groups.length > 8 ? ` e mais ${groups.length - 8}` : "";
    return {
      ok: true,
      text:
        groups.length === 1
          ? `Será criado 1 arquivo com as páginas ${shown}.`
          : `Serão criados ${groups.length} arquivos (páginas ${shown}${more}).`,
    };
  } catch (e) {
    return { ok: false, text: toUserMessage(e) };
  }
}

function SplitOptions({ files, value, onChange }: OptionsProps<Options>) {
  const file = files[0];
  const { count: total, failed, locked } = usePageCount(file);
  if (!file) return null;
  if (locked) return <EncryptedNotice name={file.name} />;
  const preview = total ? previewOf(value, total) : null;
  return (
    <div className="space-y-5">
      <p className="text-sm font-semibold" data-testid="page-count">
        {total
          ? `O PDF tem ${total} ${total === 1 ? "página" : "páginas"}`
          : failed
            ? "Não foi possível ler as páginas deste PDF — ele pode estar corrompido."
            : "Lendo páginas…"}
      </p>
      <OptionGroup title="Como dividir">
        <OptionChoices<Mode>
          label="Modo de divisão"
          value={value.mode}
          onChange={(mode) => onChange({ ...value, mode })}
          choices={[
            {
              value: "ranges",
              label: "Por intervalos",
              description: "Um arquivo para cada intervalo, ex.: 1-3, 4-8, 9-",
            },
            {
              value: "every",
              label: "A cada N páginas",
              description: "Blocos do mesmo tamanho (o último pode ser menor).",
            },
            {
              value: "single",
              label: "Cada página em um arquivo",
              description: "Um PDF por página.",
            },
            {
              value: "half",
              label: "Ao meio",
              description: "Dois arquivos; com nº ímpar, o primeiro fica com uma página a mais.",
            },
          ]}
        />
      </OptionGroup>
      {value.mode === "ranges" && (
        <OptionText
          label="Intervalos (um arquivo por intervalo)"
          value={value.ranges}
          onChange={(ranges) => onChange({ ...value, ranges })}
          placeholder="Ex.: 1-3, 4-8, 9-"
          hint="Separe os arquivos por vírgula. “9-” vai até a última página; “5” gera um arquivo só com a página 5."
        />
      )}
      {value.mode === "every" && (
        <OptionText
          label="Quantas páginas em cada arquivo"
          value={value.every}
          onChange={(every) => onChange({ ...value, every: every.replace(/[^\d]/g, "") })}
          placeholder="Ex.: 2"
          inputMode="numeric"
        />
      )}
      {preview && (
        <p
          className={
            preview.ok
              ? "rounded-xl bg-secondary p-3 text-sm"
              : "rounded-xl border border-warning/50 bg-muted p-3 text-sm"
          }
          aria-live="polite"
          data-testid="split-preview"
        >
          {preview.text}
        </p>
      )}
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: { mode: "ranges", ranges: "", every: "2" },
  actionLabel: "Dividir PDF",
  validate: (files, o) => {
    const f = files[0];
    if (isLocked(f)) return `"${f.name}" está protegido por senha. Desbloqueie antes de dividir.`;
    if (o.mode === "ranges" && !o.ranges.trim())
      return "Informe os intervalos (ex.: 1-3, 4-8, 9-).";
    if (o.mode === "every" && !/^\d+$/.test(o.every.trim()))
      return "Informe de quantas em quantas páginas dividir.";
    if (f.pageCount) {
      try {
        planGroups(toPlan(o), f.pageCount);
      } catch (e) {
        return toUserMessage(e);
      }
    }
    return null;
  },
  Options: SplitOptions,
  run: async (files, o, ctx) => {
    const f = files[0];
    ctx.onProgress(0.05, "Lendo o arquivo…");
    const bytes = await readBytes(f.file);
    const { parts, total } = await splitPdf(bytes, toPlan(o), {
      name: f.name,
      signal: ctx.signal,
      onProgress: (x) => ctx.onProgress(0.1 + x * 0.85, "Dividindo…"),
    });
    const outs: OutputFile[] = parts.map((p) => ({
      name: outputName(f.name, groupSuffix(p.pages), "pdf"),
      blob: blobFrom(p.bytes, "pdf"),
      note: `${p.pages.length} ${p.pages.length === 1 ? "página" : "páginas"}`,
    }));
    const pagesOut = parts.reduce((s, p) => s + p.pages.length, 0);
    const used = new Set(parts.flatMap((p) => p.pages));
    const missing: number[] = [];
    for (let p = 1; p <= total; p++) if (!used.has(p)) missing.push(p);
    const warnings: string[] = [];
    if (pagesOut > used.size)
      warnings.push(
        "Alguns intervalos se sobrepõem: as mesmas páginas aparecem em mais de um arquivo.",
      );
    if (missing.length)
      warnings.push(
        `${missing.length === 1 ? "A página" : "As páginas"} ${formatPageList(missing)} não ${missing.length === 1 ? "entrou" : "entraram"} em nenhum arquivo, porque não ${missing.length === 1 ? "estava" : "estavam"} nos intervalos.`,
      );
    return {
      message:
        outs.length === 1
          ? "Intervalo salvo em um novo PDF"
          : `PDF dividido em ${outs.length} arquivos`,
      files: outs,
      stats: [
        { label: "Arquivos", value: String(outs.length) },
        { label: "Páginas no original", value: String(total) },
        { label: "Páginas nos arquivos", value: String(pagesOut) },
      ],
      warnings: warnings.length ? warnings : undefined,
    };
  },
};

export default mod;
