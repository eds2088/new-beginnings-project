import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ProgressPanel({
  fraction,
  label,
  onCancel,
}: {
  fraction: number;
  label?: string;
  onCancel?: () => void;
}) {
  const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  return (
    <div
      className="rounded-3xl border bg-card p-6 text-center shadow-[var(--shadow-card)] sm:p-10"
      role="status"
      aria-live="polite"
      data-testid="progress"
    >
      <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" aria-hidden="true" />
      <p className="mt-4 font-display text-xl font-bold">{label || "Processando…"}</p>
      <div
        className="mx-auto mt-5 h-2.5 max-w-md overflow-hidden rounded-full bg-muted"
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300"
          style={{ width: `${Math.max(4, pct)}%` }}
        />
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{pct}%</p>
      {onCancel && (
        <Button variant="ghost" className="mt-4" onClick={onCancel}>
          Cancelar
        </Button>
      )}
    </div>
  );
}
