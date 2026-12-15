/**
 * Kit de controles para os painéis de opções das ferramentas (visual consistente,
 * alvos de toque ≥ 44 px, rótulos acessíveis). Use estes componentes em src/tools/impl/*.
 */
import type { ReactNode } from "react";
import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

export function OptionGroup({
  title,
  children,
  description,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="space-y-3">
      {title && <legend className="mb-1 text-sm font-semibold">{title}</legend>}
      {description && <p className="-mt-1 text-sm text-muted-foreground">{description}</p>}
      {children}
    </fieldset>
  );
}

export function OptionSwitch({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-start justify-between gap-4">
      <label htmlFor={id} className="cursor-pointer">
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="block text-sm text-muted-foreground">{description}</span>}
      </label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        className="mt-0.5"
      />
    </div>
  );
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  description?: string;
  badge?: string;
}

/** Escolha única em cartões (melhor que <select> no celular). */
export function OptionChoices<T extends string>({
  label,
  value,
  onChange,
  choices,
  columns = 2,
}: {
  label?: string;
  value: T;
  onChange: (v: T) => void;
  choices: Choice<T>[];
  columns?: 1 | 2 | 3 | 4;
}) {
  const name = useId();
  const cols = { 1: "", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "grid-cols-2 sm:grid-cols-4" }[
    columns
  ];
  return (
    <div role="radiogroup" aria-label={label} className="space-y-2">
      {label && <p className="text-sm font-semibold">{label}</p>}
      <div className={cn("grid gap-2", cols)}>
        {choices.map((c) => (
          <label
            key={c.value}
            className={cn(
              "flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 transition",
              value === c.value
                ? "border-primary bg-secondary ring-1 ring-primary"
                : "hover:border-primary/40",
            )}
          >
            <input
              type="radio"
              name={name}
              value={c.value}
              checked={value === c.value}
              onChange={() => onChange(c.value)}
              className="mt-1 accent-[var(--color-primary)]"
            />
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                {c.label}
                {c.badge && (
                  <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-foreground">
                    {c.badge}
                  </span>
                )}
              </span>
              {c.description && (
                <span className="mt-0.5 block text-xs text-muted-foreground">{c.description}</span>
              )}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

export function OptionSlider({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  format = (v) => String(v),
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-muted-foreground">{format(value)}</span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={(v) => onChange(v[0])}
        aria-label={label}
      />
    </div>
  );
}

export function OptionText({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  hint,
  autoComplete,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: "text" | "password" | "number" | "color";
  hint?: string;
  autoComplete?: string;
  inputMode?: "text" | "numeric" | "decimal";
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-11 w-full rounded-xl border bg-background px-3 text-base outline-none focus:border-primary",
          type === "color" && "w-20 p-1",
        )}
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function OptionTextarea({
  label,
  value,
  onChange,
  placeholder,
  rows = 8,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border bg-background p-3 text-base leading-relaxed outline-none focus:border-primary"
      />
    </div>
  );
}
