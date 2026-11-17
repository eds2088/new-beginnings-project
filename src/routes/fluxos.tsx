import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowDown, Plus, Trash2, Workflow } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FileDropzone } from "@/components/tool/FileDropzone";
import { FileList } from "@/components/tool/FileList";
import { ProgressPanel } from "@/components/tool/ProgressPanel";
import { ResultPanel } from "@/components/tool/ResultPanel";
import { ToolIcon } from "@/components/tool/ToolIcon";
import { loadToolModule } from "@/tools/loader";
import { getTool } from "@/tools/registry";
import type { InputFile, RunResult, ToolDef, ToolModule } from "@/tools/types";
import { extensionOf, formatBytes, toInputFile } from "@/lib/files";
import { toUserMessage } from "@/lib/errors";
import { seo } from "@/lib/seo";

/** Ferramentas que podem ser etapas de um fluxo (entrada e saída PDF, sem interação visual obrigatória). */
const STEP_IDS = [
  "juntar-pdf",
  "girar-pdf",
  "numerar-paginas",
  "marca-dagua",
  "comprimir-pdf",
  "remover-metadados",
  "proteger-pdf",
];

const PRESETS: { name: string; steps: string[] }[] = [
  { name: "Juntar e comprimir", steps: ["juntar-pdf", "comprimir-pdf"] },
  {
    name: "Juntar, numerar e comprimir",
    steps: ["juntar-pdf", "numerar-paginas", "comprimir-pdf"],
  },
  { name: "Limpar metadados e proteger com senha", steps: ["remover-metadados", "proteger-pdf"] },
  { name: "Marca d'água + proteção", steps: ["marca-dagua", "proteger-pdf"] },
];

export const Route = createFileRoute("/fluxos")({
  head: () =>
    seo({
      title: "Fluxos de PDF: várias etapas de uma vez",
      description:
        "Encadeie ferramentas — juntar, numerar, comprimir, proteger — e processe tudo de uma vez, no seu navegador, sem baixar e enviar de novo a cada etapa.",
      path: "/fluxos",
    }),
  component: () => (
    <div className="container-page max-w-4xl py-10">
      <header className="text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-primary">
          <Workflow className="h-7 w-7" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-display text-3xl font-extrabold sm:text-5xl">Fluxos</h1>
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground sm:text-lg">
          Monte uma sequência de etapas e processe seus PDFs de uma vez — tudo no seu aparelho.
        </p>
      </header>
      <ClientOnly fallback={<div className="mt-8 h-72 animate-pulse rounded-3xl bg-muted" />}>
        <FlowBuilder />
      </ClientOnly>
    </div>
  ),
});

interface Step {
  key: number;
  def: ToolDef;
  mod: ToolModule | null;
  options: unknown;
}

let keySeq = 0;

function FlowBuilder() {
  const [steps, setSteps] = useState<Step[]>([]);
  const [files, setFiles] = useState<InputFile[]>([]);
  const [phase, setPhase] = useState<"idle" | "running" | "done">("idle");
  const [progress, setProgress] = useState({ f: 0, label: "" });
  const [result, setResult] = useState<RunResult | null>(null);

  const addStep = async (id: string) => {
    const def = getTool(id);
    if (!def) return;
    const mod = await loadToolModule(id);
    setSteps((s) => [
      ...s,
      { key: ++keySeq, def, mod, options: mod ? structuredClone(mod.defaultOptions) : null },
    ]);
  };

  useEffect(() => {
    if (steps.length === 0)
      void PRESETS[0].steps.reduce((p, id) => p.then(() => addStep(id)), Promise.resolve());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyPreset = async (ids: string[]) => {
    setSteps([]);
    for (const id of ids) await addStep(id);
  };

  const run = async () => {
    if (!files.length) return toast.error("Escolha os arquivos primeiro.");
    if (!steps.length) return toast.error("Adicione pelo menos uma etapa.");
    const missing = steps.find((s) => !s.mod?.run);
    if (missing) return toast.error(`A etapa “${missing.def.name}” ainda não está disponível.`);
    if (steps.some((s, i) => s.def.id === "juntar-pdf" && i > 0))
      return toast.error("“Juntar PDF” precisa ser a primeira etapa.");
    setPhase("running");
    const ac = new AbortController();
    let current = files;
    const log: string[] = [];
    try {
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        const span = 1 / steps.length;
        const invalid = s.mod!.validate?.(current, s.options);
        if (invalid) throw new Error(`${s.def.name}: ${invalid}`);
        const r = await s.mod!.run!(current, s.options, {
          signal: ac.signal,
          onProgress: (f, label) =>
            setProgress({
              f: i * span + f * span,
              label: `Etapa ${i + 1}/${steps.length} · ${s.def.name}${label ? ` — ${label}` : ""}`,
            }),
        });
        const pdfs = r.files.filter((f) => extensionOf(f.name) === "pdf");
        if (!pdfs.length) throw new Error(`${s.def.name} não gerou PDF para a próxima etapa.`);
        current = await Promise.all(
          pdfs.map((f) => toInputFile(new File([f.blob], f.name, { type: "application/pdf" }))),
        );
        log.push(`${i + 1}. ${s.def.name}${r.message ? ` — ${r.message}` : ""}`);
      }
      const totalIn = files.reduce((a, f) => a + f.size, 0);
      const totalOut = current.reduce((a, f) => a + f.size, 0);
      setResult({
        message: "Fluxo concluído",
        files: current.map((f) => ({ name: f.name, blob: f.file })),
        stats: [
          { label: "Etapas", value: String(steps.length) },
          { label: "Tamanho inicial", value: formatBytes(totalIn) },
          {
            label: "Tamanho final",
            value: formatBytes(totalOut),
            tone: totalOut < totalIn ? "good" : "default",
          },
        ],
        text: log.join("\n"),
      });
      setPhase("done");
    } catch (e) {
      toast.error(e instanceof Error && !(e.name === "UserError") ? e.message : toUserMessage(e));
      setPhase("idle");
    }
  };

  if (phase === "running")
    return (
      <div className="mt-8">
        <ProgressPanel fraction={progress.f} label={progress.label} />
      </div>
    );
  if (phase === "done" && result)
    return (
      <div className="mt-8">
        <ResultPanel
          def={getTool("comprimir-pdf")!}
          result={result}
          onRestart={() => {
            setPhase("idle");
            setResult(null);
            setFiles([]);
          }}
        />
      </div>
    );

  return (
    <div className="mt-8 space-y-6">
      <div className="flex flex-wrap justify-center gap-2" aria-label="Fluxos prontos">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => void applyPreset(p.steps)}
            className="rounded-full border bg-card px-4 py-2 text-sm font-medium hover:border-primary/50"
          >
            {p.name}
          </button>
        ))}
      </div>

      <section className="space-y-3" aria-label="Arquivos">
        <h2 className="font-display text-lg font-bold">1. Arquivos</h2>
        {files.length > 0 && <FileList files={files} onChange={setFiles} sortable />}
        <FileDropzone
          compact={files.length > 0}
          accepts={["pdf"]}
          multiple
          onFiles={async (fs) =>
            setFiles([
              ...files,
              ...(await Promise.all(fs.map(toInputFile))).filter((f) => f.kind === "pdf"),
            ])
          }
        />
      </section>

      <section className="space-y-3" aria-label="Etapas">
        <h2 className="font-display text-lg font-bold">2. Etapas</h2>
        {steps.map((s, i) => (
          <div key={s.key}>
            {i > 0 && (
              <ArrowDown
                className="mx-auto mb-3 h-5 w-5 text-muted-foreground"
                aria-hidden="true"
              />
            )}
            <div className="rounded-3xl border bg-card p-5">
              <div className="flex items-center gap-3">
                <ToolIcon name={s.def.icon} category={s.def.category} size="sm" />
                <p className="flex-1 font-semibold">
                  {i + 1}. {s.def.name}
                </p>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remover etapa ${s.def.name}`}
                  onClick={() => setSteps((all) => all.filter((x) => x.key !== s.key))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              {s.mod?.Options ? (
                <div className="mt-4 border-t pt-4">
                  <s.mod.Options
                    files={files}
                    value={s.options}
                    onChange={(o) =>
                      setSteps((all) =>
                        all.map((x) => (x.key === s.key ? { ...x, options: o } : x)),
                      )
                    }
                  />
                </div>
              ) : !s.mod ? (
                <p className="mt-3 text-sm text-muted-foreground">
                  Esta etapa ainda não está disponível.
                </p>
              ) : null}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2 rounded-3xl border border-dashed p-4">
          <Plus className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <span className="text-sm text-muted-foreground">Adicionar etapa:</span>
          {STEP_IDS.map((id) => {
            const t = getTool(id)!;
            return (
              <button
                key={id}
                type="button"
                onClick={() => void addStep(id)}
                className="rounded-full border px-3 py-1.5 text-sm hover:bg-muted"
              >
                {t.name}
              </button>
            );
          })}
        </div>
      </section>

      <div className="sticky bottom-3 flex justify-center">
        <Button
          size="lg"
          className="h-14 w-full max-w-md rounded-full text-lg font-semibold shadow-[var(--shadow-pop)]"
          onClick={() => void run()}
          disabled={!files.length || !steps.length}
          data-testid="run-flow"
        >
          Executar fluxo
        </Button>
      </div>
    </div>
  );
}
