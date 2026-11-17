import { useEffect, useState } from "react";
import { RotateCcw, Undo2 } from "lucide-react";
import type { InputFile, OptionsProps, ToolModule } from "@/tools/types";
import {
  pageInfos,
  rotatePages,
  rotationDeltas,
  type PageInfo,
  type RotateAngle,
  type RotateSpec,
} from "@/engine/organize";
import { pageCount } from "@/engine/pdf";
import { parsePageList } from "@/engine/ranges";
import { blobFrom, outputName, readBytes } from "@/lib/files";
import { UserError, toUserMessage } from "@/lib/errors";
import { runEach } from "@/lib/batch";
import { Button } from "@/components/ui/button";
import { OptionChoices, OptionGroup, OptionText } from "@/components/tool/opts";
import { PageThumb } from "@/components/tool/PageThumb";
import { EncryptedNotice, isLocked, useLockedFiles } from "@/components/tool/PagePicker";
import { cn } from "@/lib/utils";

type AngleChoice = "90" | "180" | "270";
type Scope = "all" | "portrait" | "landscape" | "pages";

interface Options {
  angle: AngleChoice;
  scope: Scope;
  /** páginas no escopo "pages" (ex.: "1, 3-5") */
  pages: string;
  /** ajustes por página (só com 1 arquivo): página → graus horários extras */
  manual: { fileId: string; rot: Record<number, number> } | null;
}

export function angleText(delta: number): string {
  return delta === 90
    ? "90° horário"
    : delta === 180
      ? "180°"
      : delta === 270
        ? "90° anti-horário"
        : "sem giro";
}

function manualFor(o: Options, files: InputFile[]): Record<number, number> | undefined {
  if (files.length !== 1 || !o.manual || o.manual.fileId !== files[0].id) return undefined;
  const entries = Object.entries(o.manual.rot).filter(([, v]) => v % 360 !== 0);
  return entries.length ? Object.fromEntries(entries.map(([k, v]) => [Number(k), v])) : undefined;
}

/** Monta a especificação de giro para um arquivo com `total` páginas. */
function specFor(o: Options, total: number, perPage?: Record<number, number>): RotateSpec {
  const spec: RotateSpec = { angle: Number(o.angle) as RotateAngle, perPage };
  if (o.scope === "portrait") spec.only = "portrait";
  if (o.scope === "landscape") spec.only = "landscape";
  if (o.scope === "pages") spec.pages = o.pages.trim() ? parsePageList(o.pages, total) : [];
  return spec;
}

function usePageInfos(file: InputFile | undefined, enabled: boolean) {
  const [state, setState] = useState<{ id: string; infos: PageInfo[] | null } | null>(null);
  useEffect(() => {
    if (!file || !enabled || file.encrypted) return;
    let alive = true;
    readBytes(file.file)
      .then((b) => pageInfos(b, { name: file.name }))
      .then((infos) => alive && setState({ id: file.id, infos }))
      .catch(() => alive && setState({ id: file.id, infos: null }));
    return () => {
      alive = false;
    };
  }, [file, enabled]);
  return file && state?.id === file.id ? state.infos : undefined;
}

function RotateOptions({ files, value, onChange, disabled }: OptionsProps<Options>) {
  const lockedFiles = useLockedFiles(files);
  const single = files.length === 1 && lockedFiles.length === 0 ? files[0] : undefined;
  const infos = usePageInfos(single, Boolean(single));
  const manual = single ? (manualFor(value, files) ?? {}) : {};

  let rangeError: string | null = null;
  let preview: number[] = [];
  if (single && infos) {
    let spec: RotateSpec;
    try {
      spec = specFor(value, infos.length, manual);
    } catch (e) {
      rangeError = toUserMessage(e);
      spec = { angle: Number(value.angle) as RotateAngle, pages: [], perPage: manual };
    }
    preview = rotationDeltas(infos, spec);
  } else if (value.scope === "pages" && value.pages.trim()) {
    const min = Math.min(...files.map((f) => f.pageCount ?? Infinity));
    if (Number.isFinite(min)) {
      try {
        parsePageList(value.pages, min);
      } catch (e) {
        rangeError = toUserMessage(e);
      }
    }
  }

  const bump = (page: number, delta: number) => {
    if (!single || disabled) return;
    const rot = { ...manual, [page]: ((((manual[page] ?? 0) + delta) % 360) + 360) % 360 };
    onChange({ ...value, manual: { fileId: single.id, rot } });
  };
  const rotatedCount = preview.filter((d) => d !== 0).length;
  const hasManual = Object.keys(manual).length > 0;

  return (
    <div className="space-y-6">
      {lockedFiles.map((f) => (
        <EncryptedNotice key={f.id} name={f.name} />
      ))}
      <OptionGroup title="Ângulo">
        <OptionChoices<AngleChoice>
          label="Ângulo do giro"
          columns={3}
          value={value.angle}
          onChange={(angle) => onChange({ ...value, angle })}
          choices={[
            { value: "90", label: "90° horário", description: "Vira para a direita ↻" },
            { value: "180", label: "180°", description: "Desvira página de cabeça para baixo" },
            { value: "270", label: "90° anti-horário", description: "Vira para a esquerda ↺" },
          ]}
        />
      </OptionGroup>
      <OptionGroup title="Quais páginas">
        <OptionChoices<Scope>
          label="Páginas que serão giradas"
          value={value.scope}
          onChange={(scope) => onChange({ ...value, scope })}
          choices={[
            { value: "all", label: "Todas as páginas" },
            {
              value: "portrait",
              label: "Só as em pé (retrato)",
              description: "Páginas mais altas que largas, como aparecem hoje.",
            },
            {
              value: "landscape",
              label: "Só as deitadas (paisagem)",
              description: "Páginas mais largas que altas, como aparecem hoje.",
            },
            { value: "pages", label: "Páginas específicas", description: "Ex.: 1, 3-5, 8-" },
          ]}
        />
        {value.scope === "pages" && (
          <div>
            <OptionText
              label="Páginas para girar"
              value={value.pages}
              onChange={(pages) => onChange({ ...value, pages })}
              placeholder="Ex.: 1, 3-5, 8-"
              hint={
                files.length > 1
                  ? "Vale para todos os arquivos enviados."
                  : "Use vírgulas e hífens. “8-” vai até a última página."
              }
            />
            {rangeError && (
              <p className="mt-1 text-sm text-destructive" role="alert" data-testid="range-error">
                {rangeError}
              </p>
            )}
          </div>
        )}
      </OptionGroup>

      {single && infos && (
        <OptionGroup
          title="Prévia e ajuste página por página"
          description="Toque numa miniatura para girá-la mais 90° no sentido horário; use ↺ para girar no sentido contrário."
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-muted-foreground" aria-live="polite" data-testid="rotate-summary">
              {rotatedCount === 0
                ? "Nenhuma página será girada com estas opções."
                : `${rotatedCount} de ${infos.length} ${infos.length === 1 ? "página será girada" : "páginas serão giradas"}`}
            </p>
            {hasManual && (
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-full"
                onClick={() => onChange({ ...value, manual: null })}
                disabled={disabled}
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" /> Desfazer ajustes por página
              </Button>
            )}
          </div>
          <ul
            className="grid grid-cols-2 gap-3 min-[420px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5"
            aria-label="Prévia das páginas"
          >
            {infos.map((_, i) => {
              const p = i + 1;
              const delta = preview[i] ?? 0;
              return (
                <li
                  key={p}
                  className={cn(
                    "list-none rounded-xl border bg-card p-2 shadow-sm",
                    delta !== 0 && "border-primary/60",
                  )}
                  data-testid="page-tile"
                >
                  <button
                    type="button"
                    className="block w-full rounded-md"
                    aria-label={`Página ${p}: ${angleText(delta)}. Girar mais 90° no sentido horário`}
                    onClick={() => bump(p, 90)}
                    disabled={disabled}
                  >
                    <PageThumb
                      fileKey={single.id}
                      blob={single.file}
                      page={p}
                      rotation={delta}
                      width={150}
                      // girada 90°/270° a miniatura em pé fica deitada: a margem evita cortes
                      className={cn("border", (delta === 90 || delta === 270) && "p-[15%]")}
                    />
                  </button>
                  <div className="mt-1.5 flex items-center justify-between gap-1">
                    <span className="min-w-0 text-xs leading-tight">
                      <span className="block font-medium">Página {p}</span>
                      <span className="block truncate text-muted-foreground">
                        {angleText(delta)}
                      </span>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 shrink-0"
                      aria-label={`Girar página ${p} 90° no sentido anti-horário`}
                      onClick={() => bump(p, 270)}
                      disabled={disabled}
                    >
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </OptionGroup>
      )}
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: { angle: "90", scope: "all", pages: "", manual: null },
  actionLabel: "Girar PDF",
  validate: (files, o) => {
    const locked = files.find(isLocked);
    if (locked) return `"${locked.name}" está protegido por senha. Desbloqueie antes de girar.`;
    if (o.scope === "pages" && !o.pages.trim() && !manualFor(o, files))
      return "Informe as páginas que deseja girar (ex.: 1, 3-5).";
    if (o.scope === "pages" && o.pages.trim()) {
      for (const f of files) {
        if (!f.pageCount) continue;
        try {
          parsePageList(o.pages, f.pageCount);
        } catch (e) {
          return files.length > 1 ? `${f.name}: ${toUserMessage(e)}` : toUserMessage(e);
        }
      }
    }
    return null;
  },
  Options: RotateOptions,
  run: async (files, o, ctx) => {
    let rotatedTotal = 0;
    let pagesTotal = 0;
    const untouched: string[] = [];
    const outs = await runEach(files, ctx, async (f, sub) => {
      const bytes = await readBytes(f.file);
      sub.onProgress(0.2, "Girando páginas…");
      try {
        const total =
          o.scope === "pages" && o.pages.trim()
            ? (f.pageCount ?? (await pageCount(bytes, f.name)))
            : 0;
        const r = await rotatePages(bytes, specFor(o, total, manualFor(o, files)), {
          name: f.name,
          signal: sub.signal,
          onProgress: (x) => sub.onProgress(0.2 + x * 0.8),
        });
        rotatedTotal += r.rotated.length;
        pagesTotal += r.total;
        if (r.rotated.length === 0) untouched.push(f.name);
        return [
          {
            name: outputName(f.name, "girado", "pdf"),
            blob: blobFrom(r.bytes, "pdf"),
            note:
              r.rotated.length === 0
                ? "sem alterações"
                : `${r.rotated.length} de ${r.total} ${r.total === 1 ? "página girada" : "páginas giradas"}`,
          },
        ];
      } catch (e) {
        if (files.length > 1 && e instanceof UserError && !e.message.includes(f.name))
          throw new UserError(`${f.name}: ${e.message}`, e.code);
        throw e;
      }
    });
    if (rotatedTotal === 0) {
      const why =
        o.scope === "portrait"
          ? "Nenhuma página em pé (retrato) foi encontrada."
          : o.scope === "landscape"
            ? "Nenhuma página deitada (paisagem) foi encontrada."
            : "Nenhuma página foi escolhida para girar.";
      throw new UserError(`${why} Escolha outra opção em “Quais páginas”.`, "NOTHING_TO_ROTATE");
    }
    const warnings = untouched.length
      ? [
          `${untouched.length === 1 ? "Este arquivo ficou" : "Estes arquivos ficaram"} sem alterações, pois nenhuma página correspondia à escolha: ${untouched.join(", ")}.`,
        ]
      : undefined;
    return {
      message: files.length === 1 ? "PDF girado" : `${files.length} PDFs girados`,
      files: outs,
      stats: [
        ...(files.length > 1 ? [{ label: "Arquivos", value: String(files.length) }] : []),
        { label: "Páginas giradas", value: `${rotatedTotal} de ${pagesTotal}`, tone: "good" },
        ...(manualFor(o, files)
          ? [{ label: "Ângulo", value: "por página" }]
          : [{ label: "Ângulo", value: angleText(Number(o.angle)) }]),
      ],
      warnings,
    };
  },
};

export default mod;
