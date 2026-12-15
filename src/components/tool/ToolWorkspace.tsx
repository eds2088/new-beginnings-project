import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, ServerCog, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FileDropzone } from "./FileDropzone";
import { FileList } from "./FileList";
import { ProgressPanel } from "./ProgressPanel";
import { ResultPanel } from "./ResultPanel";
import { releasePreview } from "./pdf-preview";
import { loadToolModule } from "@/tools/loader";
import type { InputFile, RunResult, ToolDef, ToolModule } from "@/tools/types";
import { KIND_LABELS } from "@/tools/types";
import { formatBytes, readBytes, toInputFile } from "@/lib/files";
import { LOCAL_LIMITS } from "@/config/site";
import { toUserMessage } from "@/lib/errors";
import { takeHandoff } from "@/lib/handoff";
import { addRecent } from "@/lib/prefs";
import { trackEvent } from "@/lib/analytics";
import { useCapabilities } from "@/lib/capabilities";

type Phase = "idle" | "running" | "done" | "error";

async function inspectPdf(f: InputFile): Promise<InputFile> {
  if (f.kind !== "pdf" || f.size > 120 * 1024 * 1024) return f;
  const bytes = await readBytes(f.file);
  try {
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    return { ...f, pageCount: doc.getPageCount(), encrypted: doc.isEncrypted };
  } catch {
    // alguns PDFs AES-256 nem chegam a abrir no pdf-lib: procura /Encrypt no trailer
    const tail = new TextDecoder("latin1").decode(bytes.subarray(Math.max(0, bytes.length - 4096)));
    return /\/Encrypt\s/.test(tail) ? { ...f, encrypted: true } : f;
  }
}

/** Fluxo unificado: enviar → configurar → processar → resultado → continuar. */
export function ToolWorkspace({ def }: { def: ToolDef }) {
  const [mod, setMod] = useState<ToolModule | null>(null);
  const [modError, setModError] = useState(false);
  const [files, setFiles] = useState<InputFile[]>([]);
  const [options, setOptions] = useState<unknown>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState<{ f: number; label?: string }>({ f: 0 });
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const { caps, loading: capsLoading } = useCapabilities();

  useEffect(() => {
    let alive = true;
    loadToolModule(def.id)
      .then((m) => {
        if (!alive) return;
        if (!m) setModError(true);
        else {
          setMod(m);
          setOptions(structuredClone(m.defaultOptions));
        }
      })
      .catch(() => alive && setModError(true));
    return () => {
      alive = false;
    };
  }, [def.id]);

  const addFiles = useCallback(
    async (raw: File[]) => {
      const identified = await Promise.all(raw.map(toInputFile));
      const rejected: string[] = [];
      const accepted: InputFile[] = [];
      for (const f of identified) {
        if (f.size === 0) rejected.push(`"${f.name}" está vazio.`);
        else if (!def.accepts.includes(f.kind))
          rejected.push(
            `"${f.name}" não é ${def.accepts.map((k) => KIND_LABELS[k]).join(" / ")}${f.kind !== "unknown" ? ` (é ${KIND_LABELS[f.kind]})` : ""}.`,
          );
        else if (f.size > LOCAL_LIMITS.maxBytes && def.mode !== "server")
          rejected.push(`"${f.name}" passa do limite de ${formatBytes(LOCAL_LIMITS.maxBytes)}.`);
        else accepted.push(f);
      }
      if (rejected.length)
        toast.error(rejected.length === 1 ? rejected[0] : `${rejected.length} arquivos ignorados`, {
          description: rejected.length > 1 ? rejected.join("\n") : undefined,
        });
      if (accepted.some((f) => f.size > LOCAL_LIMITS.warnBytes))
        toast.message("Arquivo grande", {
          description: "Pode demorar e usar bastante memória, principalmente no celular.",
        });
      const inspected = await Promise.all(accepted.map(inspectPdf));
      setFiles((prev) => {
        const merged = def.maxFiles === 1 ? inspected.slice(0, 1) : [...prev, ...inspected];
        if (merged.length > def.maxFiles) {
          toast.error(`Esta ferramenta aceita até ${def.maxFiles} arquivos de uma vez.`);
          return merged.slice(0, def.maxFiles);
        }
        return merged;
      });
      setPhase("idle");
      setResult(null);
      setError(null);
    },
    [def],
  );

  // arquivos vindos de outra ferramenta ("Continuar com…") ou da página inicial
  useEffect(() => {
    const h = takeHandoff(def.id);
    if (h?.files.length) void addFiles(h.files);
  }, [def.id, addFiles]);

  const setFilesAndRelease = (next: InputFile[]) => {
    for (const f of files) if (!next.some((n) => n.id === f.id)) releasePreview(f.id);
    setFiles(next);
  };

  const reset = () => {
    abortRef.current?.abort();
    files.forEach((f) => releasePreview(f.id));
    setFiles([]);
    setResult(null);
    setError(null);
    setPhase("idle");
    if (mod) setOptions(structuredClone(mod.defaultOptions));
  };

  const complete = useCallback(
    (r: RunResult) => {
      setResult(r);
      setPhase("done");
      addRecent(def.id);
      trackEvent("tool_complete", { tool: def.id, files: files.length });
      if (typeof window !== "undefined")
        window.scrollTo({
          top: Math.max(0, (document.getElementById("ferramenta")?.offsetTop ?? 0) - 80),
          behavior: "smooth",
        });
    },
    [def.id, files.length],
  );

  const run = async () => {
    if (!mod?.run) return;
    if (files.length < def.minFiles) {
      toast.error(
        def.minFiles === 1
          ? "Escolha um arquivo primeiro."
          : `Escolha pelo menos ${def.minFiles} arquivos.`,
      );
      return;
    }
    const invalid = mod.validate?.(files, options);
    if (invalid) {
      toast.error(invalid);
      return;
    }
    const ac = new AbortController();
    abortRef.current = ac;
    setPhase("running");
    setError(null);
    setProgress({ f: 0, label: "Preparando…" });
    trackEvent("tool_start", { tool: def.id, files: files.length });
    try {
      const r = await mod.run(files, options, {
        signal: ac.signal,
        onProgress: (f, label) => setProgress((p) => ({ f, label: label ?? p.label })),
      });
      if (ac.signal.aborted) return;
      complete(r);
    } catch (e) {
      if (ac.signal.aborted) {
        setPhase("idle");
        return;
      }
      console.error(e);
      setError(toUserMessage(e));
      setPhase("error");
      trackEvent("tool_error", { tool: def.id });
    }
  };

  const needsServer = def.mode === "ai" || def.mode === "server";
  const capOk =
    !def.capability ||
    (def.capability === "ai" ? caps.ai : def.capability === "office" ? caps.office : caps.htmlUrl);
  const Options = mod?.Options;
  const sortable = !def.batch && def.maxFiles > 1;
  const showDropzone = files.length === 0 && def.minFiles > 0;
  const canRun = files.length >= def.minFiles;

  const privacyNote = useMemo(
    () =>
      def.mode === "local" || def.mode === "hybrid" ? (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Processado no seu aparelho — o arquivo não é enviado para nenhum servidor.
        </p>
      ) : (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <ServerCog className="h-3.5 w-3.5" aria-hidden="true" />
          Esta ferramenta envia o conteúdo para processamento em servidor. Nada é guardado após o
          resultado.
        </p>
      ),
    [def.mode],
  );

  // recurso externo não ativado: aviso honesto (vale mesmo antes de o módulo carregar)
  if (needsServer && !capsLoading && !capOk) {
    return <ActivationNotice def={def} />;
  }

  if (modError) {
    return (
      <p className="rounded-2xl border p-6 text-center text-muted-foreground">
        Não foi possível carregar esta ferramenta. Recarregue a página.
      </p>
    );
  }

  if (phase === "done" && result)
    return <ResultPanel def={def} result={result} onRestart={reset} />;
  if (phase === "running")
    return (
      <ProgressPanel
        fraction={progress.f}
        label={progress.label}
        onCancel={() => abortRef.current?.abort()}
      />
    );

  if (!mod) {
    return (
      <div className="h-64 animate-pulse rounded-3xl bg-muted" aria-label="Carregando ferramenta" />
    );
  }

  if (mod.Workspace && (files.length > 0 || def.minFiles === 0)) {
    const W = mod.Workspace;
    return (
      <div data-testid="custom-workspace">
        <W
          def={def}
          files={files}
          setFiles={setFilesAndRelease}
          reset={reset}
          complete={complete}
        />
        {privacyNote}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {showDropzone ? (
        <>
          <FileDropzone
            accepts={def.accepts}
            multiple={def.maxFiles > 1}
            onFiles={(f) => void addFiles(f)}
          />
          {privacyNote}
        </>
      ) : (
        <>
          {files.length > 0 && (
            <FileList files={files} onChange={setFilesAndRelease} sortable={sortable} />
          )}
          {def.maxFiles > 1 && files.length < def.maxFiles && (
            <FileDropzone
              compact
              accepts={def.accepts}
              multiple
              onFiles={(f) => void addFiles(f)}
              label="Adicionar mais arquivos"
            />
          )}
          {def.minFiles === 0 && files.length === 0 && def.accepts.length > 0 && (
            <FileDropzone
              compact
              accepts={def.accepts}
              multiple={def.maxFiles > 1}
              onFiles={(f) => void addFiles(f)}
              label="Enviar arquivo (opcional)"
            />
          )}
          {Options && options !== null && (
            <div className="rounded-3xl border bg-card p-5 shadow-sm sm:p-6" data-testid="options">
              <Options files={files} value={options} onChange={setOptions} />
            </div>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm"
              data-testid="error"
            >
              {error}
            </p>
          )}
          <div className="sticky bottom-3 z-20 flex flex-col items-center gap-2 sm:static">
            <Button
              size="lg"
              className="h-14 w-full max-w-md rounded-full text-lg font-semibold shadow-[var(--shadow-pop)] sm:shadow-[var(--shadow-card)]"
              onClick={() => void run()}
              disabled={!canRun}
              data-testid="run"
            >
              {mod.actionLabel ?? def.name}
            </Button>
            {def.maxFiles > 1 && files.length > 0 && (
              <Button variant="ghost" size="sm" onClick={reset}>
                <Plus className="h-4 w-4 rotate-45" aria-hidden="true" /> Limpar e recomeçar
              </Button>
            )}
          </div>
          {privacyNote}
        </>
      )}
    </div>
  );
}

function ActivationNotice({ def }: { def: ToolDef }) {
  return (
    <div
      className="rounded-3xl border border-dashed bg-card p-6 text-center sm:p-10"
      data-testid="activation-notice"
    >
      <ServerCog className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
      <h2 className="mt-4 font-display text-xl font-bold">Esta ferramenta ainda não está ativa</h2>
      <p className="mx-auto mt-2 max-w-lg text-muted-foreground">
        {def.mode === "ai"
          ? "Os recursos de inteligência artificial dependem de um provedor de IA que ainda não foi configurado neste site. Nenhuma resposta é simulada: assim que o serviço for ativado, a ferramenta funciona aqui mesmo."
          : "Esta conversão exige um serviço de conversão em servidor que ainda não foi configurado. Não oferecemos uma versão improvisada que entregue outro formato."}
      </p>
      {def.related.length > 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          Enquanto isso, veja as ferramentas relacionadas abaixo.
        </p>
      )}
    </div>
  );
}
