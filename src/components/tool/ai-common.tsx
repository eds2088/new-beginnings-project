import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { runAi } from "@/lib/ai/client";
import type { AiResultFor, AiRunRequest, AiTask } from "@/lib/ai/contract";
import { UserError, toUserMessage } from "@/lib/errors";

/** Execução de uma tarefa de IA com estado de carregamento, cancelamento e erros amigáveis. */
export function useAiRun<T extends AiTask>(task: T) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const acRef = useRef<AbortController | null>(null);
  const run = async (
    req: Omit<AiRunRequest, "task" | "requestId">,
  ): Promise<{
    result: AiResultFor<T>;
    credits: { used: number; remaining: number; limit: number };
  } | null> => {
    setBusy(true);
    setError(null);
    const ac = new AbortController();
    acRef.current = ac;
    try {
      const r = await runAi(
        { ...req, task, requestId: crypto.randomUUID() } as AiRunRequest & { task: T },
        ac.signal,
      );
      toast.success(
        `Pronto! ${r.credits.used} crédito${r.credits.used === 1 ? "" : "s"} usado${r.credits.used === 1 ? "" : "s"} · restam ${Math.max(0, r.credits.remaining)} hoje.`,
      );
      return r;
    } catch (e) {
      if (ac.signal.aborted) return null;
      setError({ message: toUserMessage(e), code: e instanceof UserError ? e.code : undefined });
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, error, cancel: () => acRef.current?.abort() };
}

export function AiRunButton({
  busy,
  onClick,
  label,
  cost,
}: {
  busy: boolean;
  onClick: () => void;
  label: string;
  cost: number;
}) {
  return (
    <Button
      size="lg"
      className="h-13 w-full max-w-md rounded-full text-base font-semibold"
      onClick={onClick}
      disabled={busy}
      data-testid="ai-run"
    >
      {busy ? (
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
      ) : (
        <Sparkles className="h-5 w-5" aria-hidden="true" />
      )}
      {busy ? "A IA está trabalhando…" : `${label} (${cost} crédito${cost === 1 ? "" : "s"})`}
    </Button>
  );
}

export function AiError({ error }: { error: { message: string; code?: string } | null }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm"
    >
      {error.message}
      {(error.code === "NO_CREDITS" ||
        error.code === "PLAN_REQUIRED" ||
        error.code === "PLAN_LIMIT") && (
        <>
          {" "}
          <Link to="/precos" className="font-semibold text-primary underline">
            Ver planos
          </Link>
        </>
      )}
    </div>
  );
}

export function PageRefs({ pages }: { pages: number[] }) {
  if (!pages.length) return null;
  return (
    <span className="ml-1 inline-flex flex-wrap gap-1 align-middle">
      {pages.map((p) => (
        <span
          key={p}
          className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground"
        >
          p. {p}
        </span>
      ))}
    </span>
  );
}

export const AI_DISCLAIMER =
  "Respostas de IA podem conter erros. Confira as informações importantes no documento original, especialmente valores, datas e cláusulas.";
