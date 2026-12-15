import { AlertTriangle } from "lucide-react";
import type { OptionsProps, OutputFile, RunStat, ToolModule } from "@/tools/types";
import {
  compressPdf,
  SKIP_LABELS,
  STEP_LABELS,
  type CompressLevel,
  type CompressResult,
  type SkipReason,
} from "@/engine/compress";
import { createBrowserCodec, createBrowserRasterizer } from "@/lib/compress-browser";
import { blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { UserError } from "@/lib/errors";
import { runEach } from "@/lib/batch";
import { ensureQpdfWasmPath } from "@/lib/qpdf-browser";
import { OptionChoices, OptionGroup, OptionSwitch } from "@/components/tool/opts";

type Mode = "nivel" | "meta";
type Target = "1" | "2" | "5" | "10" | "25";

interface Options {
  mode: Mode;
  level: CompressLevel;
  target: Target;
  /** no modo meta: permite rasterizar as páginas como último recurso */
  allowRaster: boolean;
}

/** 1 MB = 1.000.000 bytes: o critério mais rigoroso, aceito por qualquer portal. */
const MB = 1_000_000;

const TARGET_LABEL: Record<Target, string> = {
  "1": "1 MB",
  "2": "2 MB",
  "5": "5 MB",
  "10": "10 MB",
  "25": "25 MB",
};

function percent(before: number, after: number): number {
  if (before <= 0) return 0;
  return Math.max(0, Math.round((1 - after / before) * 100));
}

function skippedText(r: CompressResult): string | null {
  const relevant: SkipReason[] = [
    "transparencia",
    "cores",
    "formato",
    "grande-demais",
    "decodificacao",
  ];
  const parts = relevant
    .map((k) => [k, r.images?.skipped[k] ?? 0] as const)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} ${SKIP_LABELS[k]}`);
  if (parts.length === 0) return null;
  const total = relevant.reduce((s, k) => s + (r.images?.skipped[k] ?? 0), 0);
  return `${total === 1 ? "1 imagem foi mantida" : `${total} imagens foram mantidas`} como estava${total === 1 ? "" : "m"}: ${parts.join("; ")}.`;
}

function CompressOptions({ files, value, onChange, disabled }: OptionsProps<Options>) {
  const total = files.reduce((s, f) => s + f.size, 0);
  const target = Number(value.target) * MB;
  const below = files.filter((f) => f.size <= target);
  return (
    <div className="space-y-6">
      <OptionGroup title="Como comprimir">
        <OptionChoices<Mode>
          label="Modo de compressão"
          value={value.mode}
          onChange={(mode) => onChange({ ...value, mode })}
          choices={[
            {
              value: "nivel",
              label: "Escolher o nível",
              description: "Você decide o equilíbrio entre tamanho e qualidade.",
            },
            {
              value: "meta",
              label: "Ficar abaixo de um tamanho",
              description: "Para portais, formulários e e-mails com limite de anexo.",
            },
          ]}
        />
      </OptionGroup>

      {value.mode === "nivel" ? (
        <OptionGroup title="Nível">
          <OptionChoices<CompressLevel>
            label="Nível de compressão"
            value={value.level}
            onChange={(level) => onChange({ ...value, level })}
            choices={[
              {
                value: "leve",
                label: "Leve (sem perda)",
                description:
                  "Só reorganiza a estrutura interna. Imagens e textos ficam idênticos; a redução costuma ser pequena.",
              },
              {
                value: "recomendado",
                label: "Recomendado",
                badge: "Mais usado",
                description:
                  "Recomprime fotos e imagens grandes (até 2000 px no maior lado). Texto continua nítido e selecionável.",
              },
              {
                value: "forte",
                label: "Forte",
                description:
                  "Imagens menores (até 1400 px) e mais compressão. Bom para documentos escaneados.",
              },
              {
                value: "extremo",
                label: "Extremo",
                description:
                  "Transforma cada página em imagem (~100 DPI). O texto deixa de ser selecionável.",
              },
            ]}
          />
          {value.level === "extremo" && (
            <p
              role="note"
              className="flex items-start gap-2 rounded-2xl border border-warning/50 bg-muted p-4 text-sm"
              data-testid="extremo-warning"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              <span>
                <strong>Atenção:</strong> no nível Extremo cada página vira uma foto. O texto deixa
                de ser selecionável e pesquisável (não dá para copiar nem buscar com Ctrl+F), e
                links e campos de formulário param de funcionar. Use só quando o tamanho importar
                mais do que isso.
              </span>
            </p>
          )}
        </OptionGroup>
      ) : (
        <OptionGroup
          title="Ficar abaixo de"
          description="Tentamos do nível mais leve ao mais forte e paramos no primeiro que couber."
        >
          <OptionChoices<Target>
            label="Tamanho máximo do arquivo"
            columns={3}
            value={value.target}
            onChange={(t) => onChange({ ...value, target: t })}
            choices={[
              { value: "1", label: "1 MB" },
              { value: "2", label: "2 MB" },
              { value: "5", label: "5 MB" },
              { value: "10", label: "10 MB" },
              { value: "25", label: "25 MB", description: "Limite de anexo do Gmail" },
            ]}
          />
          <p className="text-xs text-muted-foreground">
            Consideramos 1 MB = 1.000.000 bytes, o critério mais rigoroso, para o arquivo ser aceito
            por qualquer site.
            {files.length > 0 &&
              ` ${files.length === 1 ? "Seu arquivo tem" : `Seus ${files.length} arquivos somam`} ${formatBytes(total)}.`}
            {below.length > 0 &&
              ` ${below.length === 1 && files.length === 1 ? "Ele já está" : `${below.length} já ${below.length === 1 ? "está" : "estão"}`} abaixo da meta e ${below.length === 1 ? "será mantido" : "serão mantidos"} como ${below.length === 1 ? "está" : "estão"}.`}
          </p>
          <OptionSwitch
            label="Se necessário, transformar páginas em imagem"
            description="Último recurso para atingir a meta: o texto deixa de ser selecionável e pesquisável."
            checked={value.allowRaster}
            onChange={(allowRaster) => onChange({ ...value, allowRaster })}
            disabled={disabled}
          />
        </OptionGroup>
      )}
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: { mode: "nivel", level: "recomendado", target: "2", allowRaster: false },
  actionLabel: "Comprimir PDF",
  validate: (files) => {
    const locked = files.find((f) => f.encrypted);
    if (locked)
      return `"${locked.name}" está protegido por senha. Desbloqueie antes de comprimir (ferramenta Desbloquear PDF).`;
    return null;
  },
  Options: CompressOptions,
  run: async (files, o, ctx) => {
    ensureQpdfWasmPath();
    const codec = createBrowserCodec();
    const rasterizer = createBrowserRasterizer();
    const targetBytes = o.mode === "meta" ? Number(o.target) * MB : undefined;
    const results: { name: string; r: CompressResult }[] = [];

    const outs = await runEach(files, ctx, async (f, sub): Promise<OutputFile[]> => {
      const bytes = await readBytes(f.file);
      let r: CompressResult;
      try {
        r = await compressPdf(bytes, {
          level: o.level,
          targetBytes,
          allowRaster: o.allowRaster,
          codec,
          rasterizer,
          name: f.name,
          signal: sub.signal,
          onProgress: sub.onProgress,
        });
      } catch (e) {
        if (files.length > 1 && e instanceof UserError && !e.message.includes(f.name))
          throw new UserError(`${f.name}: ${e.message}`, e.code);
        throw e;
      }
      results.push({ name: f.name, r });
      const pct = percent(r.originalSize, r.finalSize);
      return [
        {
          name: r.keptOriginal
            ? outputName(f.name, "", "pdf")
            : outputName(f.name, "comprimido", "pdf"),
          blob: blobFrom(r.bytes, "pdf"),
          note: r.keptOriginal
            ? "original mantido"
            : `−${pct}% (${formatBytes(r.originalSize)} → ${formatBytes(r.finalSize)})`,
        },
      ];
    });

    const before = results.reduce((s, x) => s + x.r.originalSize, 0);
    const after = results.reduce((s, x) => s + x.r.finalSize, 0);
    const pct = percent(before, after);
    const single = results.length === 1 ? results[0].r : null;
    const allKept = results.every((x) => x.r.keptOriginal);

    const warnings: string[] = [];
    for (const { name, r } of results) {
      const prefix = results.length > 1 ? `${name}: ` : "";
      for (const w of r.warnings) warnings.push(prefix + w);
      const skipped = skippedText(r);
      if (skipped && !r.keptOriginal) warnings.push(prefix + skipped);
    }

    const stats: RunStat[] = [];
    if (results.length > 1) stats.push({ label: "Arquivos", value: String(results.length) });
    stats.push(
      { label: "Antes", value: formatBytes(before) },
      { label: "Depois", value: formatBytes(after), tone: after < before ? "good" : "default" },
      { label: "Redução", value: `${pct}%`, tone: pct > 0 ? "good" : "warn" },
    );
    if (single && single.step && (o.mode === "meta" || single.step !== o.level))
      stats.push({ label: "Nível usado", value: STEP_LABELS[single.step] });
    if (single?.images && single.images.total > 0 && !single.keptOriginal)
      stats.push({
        label: "Imagens recomprimidas",
        value: `${single.images.recompressed} de ${single.images.total}`,
      });
    if (targetBytes !== undefined) {
      const met = results.filter((x) => x.r.targetMet).length;
      stats.push({
        label: `Meta: abaixo de ${TARGET_LABEL[o.target]}`,
        value:
          results.length === 1
            ? met
              ? "alcançada"
              : "não alcançada"
            : `${met} de ${results.length} arquivos`,
        tone: met === results.length ? "good" : "warn",
      });
    }

    let message: string;
    if (single) {
      if (targetBytes !== undefined && !single.targetMet)
        message = `Não deu para ficar abaixo de ${TARGET_LABEL[o.target]}`;
      else if (single.keptOriginal)
        message =
          targetBytes !== undefined && single.targetMet
            ? `Seu PDF já está abaixo de ${TARGET_LABEL[o.target]}`
            : "Seu PDF já estava otimizado";
      else message = `PDF comprimido: ${pct}% menor`;
    } else {
      message = allKept
        ? "Os PDFs já estavam otimizados"
        : `${results.length} PDFs processados: ${pct}% menores no total`;
    }

    return { message, files: outs, stats, warnings };
  },
};

export default mod;
