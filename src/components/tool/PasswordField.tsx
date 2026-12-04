/**
 * Campo de senha com botão mostrar/ocultar e (opcional) indicador simples de força.
 * Alvos de toque ≥ 44 px; o botão tem rótulo acessível e aria-pressed.
 */
import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { passwordStrength } from "@/engine/security";
import { cn } from "@/lib/utils";

const BAR_COLORS = ["bg-muted", "bg-destructive", "bg-warning", "bg-primary/70", "bg-primary"];

export function PasswordField({
  label,
  value,
  onChange,
  autoComplete = "new-password",
  hint,
  error,
  showStrength,
  disabled,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete?: "new-password" | "current-password" | "off";
  hint?: string;
  /** mensagem de erro exibida abaixo do campo (ex.: senhas não conferem) */
  error?: string | null;
  showStrength?: boolean;
  disabled?: boolean;
  testId?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const [visible, setVisible] = useState(false);
  const strength = showStrength ? passwordStrength(value) : null;
  const describedBy = [hint || strength?.label ? hintId : null, error ? `${id}-err` : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          data-testid={testId}
          className={cn(
            "h-11 w-full rounded-xl border bg-background pl-3 pr-12 text-base outline-none focus:border-primary",
            error && "border-destructive",
          )}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? `Ocultar ${label.toLowerCase()}` : `Mostrar ${label.toLowerCase()}`}
          aria-pressed={visible}
          disabled={disabled}
          className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
        >
          {visible ? (
            <EyeOff className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Eye className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>
      {strength && strength.score > 0 && (
        <div id={hintId} className="space-y-1" aria-live="polite">
          <div className="flex gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 flex-1 rounded-full",
                  i <= strength.score ? BAR_COLORS[strength.score] : "bg-muted",
                )}
              />
            ))}
          </div>
          <p className="text-xs text-muted-foreground" data-testid="password-strength">
            Força: <span className="font-semibold text-foreground">{strength.label}</span>
            {strength.tip ? ` — ${strength.tip}` : ""}
          </p>
        </div>
      )}
      {hint && !(strength && strength.score > 0) && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-err`} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
