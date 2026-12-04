import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, FileWarning, Lock, PenLine, RotateCcw } from "lucide-react";
import type { ToolModule, WorkspaceProps } from "@/tools/types";
import {
  fillForm,
  readFormFields,
  type FieldValue,
  type FormFieldInfo,
  type FormSummary,
} from "@/engine/forms";
import { blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { toUserMessage } from "@/lib/errors";
import { handoffFiles } from "@/lib/handoff";
import { Button } from "@/components/ui/button";
import { OptionSwitch } from "@/components/tool/opts";
import { ProgressPanel } from "@/components/tool/ProgressPanel";
import { cn } from "@/lib/utils";

type Values = Record<string, FieldValue>;

function initialValues(fields: FormFieldInfo[]): Values {
  const v: Values = {};
  for (const f of fields) {
    if (f.type === "text") v[f.name] = f.value ?? "";
    else if (f.type === "checkbox") v[f.name] = !!f.checked;
    else if (f.type === "radio") v[f.name] = f.selected?.[0] ?? "";
    else v[f.name] = f.selected ?? [];
  }
  return v;
}

function same(a: FieldValue | undefined, b: FieldValue | undefined): boolean {
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((x, i) => x === b[i]);
  return a === b;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function FieldShell({
  id,
  field,
  children,
  hint,
  asGroup,
}: {
  id: string;
  field: FormFieldInfo;
  children: ReactNode;
  hint?: ReactNode;
  asGroup?: boolean;
}) {
  const label = (
    <>
      {field.label}
      {field.required && (
        <span className="ml-1 text-destructive" aria-hidden="true">
          *
        </span>
      )}
      {field.readOnly && (
        <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          <Lock className="h-3 w-3" aria-hidden="true" /> somente leitura
        </span>
      )}
    </>
  );
  if (asGroup)
    return (
      <fieldset className="space-y-2" data-testid="form-field" data-field={field.name}>
        <legend className="text-sm font-medium">{label}</legend>
        {children}
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </fieldset>
    );
  return (
    <div className="space-y-1.5" data-testid="form-field" data-field={field.name}>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children}
      {hint && (
        <p className="text-xs text-muted-foreground" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  );
}

function FieldInput({
  field,
  value,
  onChange,
}: {
  field: FormFieldInfo;
  value: FieldValue;
  onChange: (v: FieldValue) => void;
}) {
  const id = useId();
  const input =
    "w-full rounded-xl border bg-background px-3 text-base outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-60";
  const disabled = field.readOnly;
  switch (field.type) {
    case "text": {
      const text = typeof value === "string" ? value : "";
      const max = field.maxLength;
      const over = max !== undefined && text.length > max;
      const hint =
        max !== undefined ? (
          <span className={cn(over && "font-semibold text-destructive")}>
            {text.length}/{max} caracteres
          </span>
        ) : undefined;
      return (
        <FieldShell id={id} field={field} hint={hint}>
          {field.multiline ? (
            <textarea
              id={id}
              rows={4}
              value={text}
              disabled={disabled}
              maxLength={max}
              aria-describedby={hint ? `${id}-hint` : undefined}
              aria-invalid={over || undefined}
              required={field.required}
              onChange={(e) => onChange(e.target.value)}
              className={cn(input, "py-2 leading-relaxed")}
            />
          ) : (
            <input
              id={id}
              type="text"
              value={text}
              disabled={disabled}
              maxLength={max}
              aria-describedby={hint ? `${id}-hint` : undefined}
              aria-invalid={over || undefined}
              required={field.required}
              onChange={(e) => onChange(e.target.value)}
              className={cn(input, "h-11")}
            />
          )}
        </FieldShell>
      );
    }
    case "checkbox":
      return (
        <div data-testid="form-field" data-field={field.name}>
          <label
            htmlFor={id}
            className={cn(
              "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2",
              disabled && "cursor-not-allowed opacity-60",
            )}
          >
            <input
              id={id}
              type="checkbox"
              checked={value === true}
              disabled={disabled}
              onChange={(e) => onChange(e.target.checked)}
              className="h-5 w-5 shrink-0 accent-[var(--color-primary)]"
            />
            <span className="text-sm font-medium">
              {field.label}
              {field.required && <span className="ml-1 text-destructive">*</span>}
            </span>
          </label>
        </div>
      );
    case "radio": {
      const sel = typeof value === "string" ? value : "";
      return (
        <FieldShell id={id} field={field} asGroup>
          <div className="grid gap-2 sm:grid-cols-2">
            {(field.options ?? []).map((opt) => (
              <label
                key={opt}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm",
                  sel === opt && "border-primary bg-secondary",
                  disabled && "cursor-not-allowed opacity-60",
                )}
              >
                <input
                  type="radio"
                  name={id}
                  value={opt}
                  checked={sel === opt}
                  disabled={disabled}
                  onChange={() => onChange(opt)}
                  className="h-5 w-5 shrink-0 accent-[var(--color-primary)]"
                />
                {opt}
              </label>
            ))}
          </div>
          {sel && !disabled && (
            <button
              type="button"
              className="min-h-11 text-sm text-primary underline-offset-2 hover:underline"
              onClick={() => onChange("")}
            >
              Limpar escolha
            </button>
          )}
        </FieldShell>
      );
    }
    case "dropdown":
    case "optionlist": {
      const sel = Array.isArray(value) ? value : [];
      const options = field.options ?? [];
      if (field.multiSelect)
        return (
          <FieldShell id={id} field={field} asGroup hint="Você pode marcar mais de uma opção.">
            <div className="grid gap-2 sm:grid-cols-2">
              {options.map((opt) => (
                <label
                  key={opt}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm",
                    sel.includes(opt) && "border-primary bg-secondary",
                    disabled && "cursor-not-allowed opacity-60",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={sel.includes(opt)}
                    disabled={disabled}
                    onChange={(e) =>
                      onChange(
                        e.target.checked
                          ? options.filter((o) => o === opt || sel.includes(o))
                          : sel.filter((o) => o !== opt),
                      )
                    }
                    className="h-5 w-5 shrink-0 accent-[var(--color-primary)]"
                  />
                  {opt}
                </label>
              ))}
            </div>
          </FieldShell>
        );
      if (field.editable) {
        const listId = `${id}-opcoes`;
        return (
          <FieldShell id={id} field={field} hint="Escolha uma opção ou digite outro valor.">
            <input
              id={id}
              type="text"
              list={listId}
              value={sel[0] ?? ""}
              disabled={disabled}
              onChange={(e) => onChange(e.target.value ? [e.target.value] : [])}
              className={cn(input, "h-11")}
            />
            <datalist id={listId}>
              {options.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          </FieldShell>
        );
      }
      return (
        <FieldShell id={id} field={field}>
          <select
            id={id}
            value={sel[0] ?? ""}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value ? [e.target.value] : [])}
            className={cn(input, "h-11")}
          >
            <option value="">— Sem resposta —</option>
            {options.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
            {sel[0] && !options.includes(sel[0]) && <option value={sel[0]}>{sel[0]}</option>}
          </select>
        </FieldShell>
      );
    }
  }
}

function NoFields({ file, summary }: { file: File; summary: FormSummary }) {
  return (
    <div
      className="rounded-3xl border border-dashed bg-card p-6 text-center sm:p-10"
      data-testid="no-form-fields"
    >
      <FileWarning className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
      <h2 className="mt-4 font-display text-xl font-bold">Este PDF não tem campos preenchíveis</h2>
      <p className="mx-auto mt-2 max-w-lg text-muted-foreground">
        {summary.hasXfa
          ? "Ele usa um formulário XFA (formato antigo da Adobe), que só abre corretamente no Adobe Reader. "
          : "Os espaços em branco deste documento são só desenho na página, não campos de formulário. "}
        Com a ferramenta Editar PDF você pode escrever textos, marcar ✓ e inserir a data por cima de
        qualquer página.
      </p>
      <Link
        to="/$toolId"
        params={{ toolId: "editar-pdf" }}
        onClick={() => handoffFiles("editar-pdf", [file], "preencher-formulario")}
        className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-foreground"
        data-testid="open-editor"
      >
        <PenLine className="h-4 w-4" aria-hidden="true" /> Abrir no Editar PDF
      </Link>
    </div>
  );
}

function FormWorkspace({ files, reset, complete }: WorkspaceProps) {
  const input = files[0];
  const [summary, setSummary] = useState<FormSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [values, setValues] = useState<Values>({});
  const [flatten, setFlatten] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let alive = true;
    setSummary(null);
    setLoadError(null);
    readBytes(input.file)
      .then((b) => readFormFields(b, { name: input.name }))
      .then((s) => {
        if (!alive) return;
        setSummary(s);
        setValues(initialValues(s.fields));
      })
      .catch((e) => alive && setLoadError(toUserMessage(e)));
    return () => {
      alive = false;
    };
  }, [input]);

  const initial = useMemo(() => (summary ? initialValues(summary.fields) : {}), [summary]);
  const editable = summary?.fields.filter((f) => !f.readOnly) ?? [];
  const changedNames = editable
    .filter((f) => !same(values[f.name], initial[f.name]))
    .map((f) => f.name);
  const tooLong = editable.filter(
    (f) =>
      f.type === "text" &&
      f.maxLength !== undefined &&
      typeof values[f.name] === "string" &&
      (values[f.name] as string).length > f.maxLength,
  );
  const missingRequired = editable.filter((f) => {
    if (!f.required) return false;
    const v = values[f.name];
    return v === "" || v === false || (Array.isArray(v) && v.length === 0);
  });
  const pages = new Set(summary?.fields.map((f) => f.page)).size;

  const save = async () => {
    if (!summary) return;
    if (tooLong.length) {
      setError(
        `O campo "${tooLong[0].label}" passou do limite de ${tooLong[0].maxLength} caracteres.`,
      );
      return;
    }
    const ac = new AbortController();
    abortRef.current = ac;
    setSaving(true);
    setError(null);
    try {
      const payload: Values = {};
      for (const f of editable) payload[f.name] = values[f.name];
      const r = await fillForm(await readBytes(input.file), payload, {
        name: input.name,
        flatten,
        signal: ac.signal,
      });
      if (ac.signal.aborted) return;
      complete({
        message: flatten ? "Formulário preenchido e travado" : "Formulário preenchido",
        files: [
          {
            name: outputName(input.name, flatten ? "preenchido-travado" : "preenchido", "pdf"),
            blob: blobFrom(r.bytes, "pdf"),
            note: plural(changedNames.length, "campo alterado", "campos alterados"),
          },
        ],
        stats: [
          { label: "Campos alterados", value: String(changedNames.length), tone: "good" },
          { label: "Campos no formulário", value: String(summary.fields.length) },
          { label: "Respostas", value: flatten ? "Travadas" : "Editáveis" },
          { label: "Tamanho", value: formatBytes(r.bytes.length) },
        ],
        warnings: [
          ...(changedNames.length === 0 && !flatten
            ? ["Nenhuma resposta foi alterada: o PDF salvo tem os mesmos valores do original."]
            : []),
          ...(missingRequired.length
            ? [
                `${plural(missingRequired.length, "campo obrigatório ficou", "campos obrigatórios ficaram")} em branco: ${missingRequired
                  .slice(0, 5)
                  .map((f) => f.label)
                  .join(", ")}${missingRequired.length > 5 ? "…" : ""}.`,
              ]
            : []),
          ...(summary.skipped.signature
            ? [
                "Campos de assinatura digital não são preenchidos aqui. Para assinar visualmente, use a ferramenta Assinar PDF.",
              ]
            : []),
        ],
      });
    } catch (e) {
      if (ac.signal.aborted) return;
      console.error(e);
      setError(toUserMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (input.encrypted)
    return (
      <Notice
        title="PDF protegido por senha"
        text="Remova a senha com a ferramenta Desbloquear PDF (você precisa saber a senha) e depois preencha o formulário."
        onReset={reset}
      />
    );
  if (loadError)
    return <Notice title="Não foi possível abrir o PDF" text={loadError} onReset={reset} />;
  if (!summary)
    return (
      <div
        className="h-64 animate-pulse rounded-3xl bg-muted"
        aria-label="Lendo campos do formulário"
      />
    );
  if (summary.fields.length === 0) return <NoFields file={input.file} summary={summary} />;
  if (saving)
    return (
      <ProgressPanel
        fraction={0.5}
        label="Salvando respostas…"
        onCancel={() => {
          abortRef.current?.abort();
          setSaving(false);
        }}
      />
    );

  const grouped = new Map<number, FormFieldInfo[]>();
  for (const f of summary.fields) grouped.set(f.page, [...(grouped.get(f.page) ?? []), f]);

  return (
    <form
      className="space-y-5 sm:rounded-3xl sm:border sm:bg-card sm:p-6 sm:shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      noValidate
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold" data-testid="form-count">
          {plural(summary.fields.length, "campo", "campos")}
          {pages > 1 ? ` em ${pages} páginas` : ""}
        </h2>
        <p className="min-w-0 truncate text-sm text-muted-foreground" title={input.name}>
          {input.name}
        </p>
      </div>
      {summary.hasXfa && (
        <p className="flex gap-2 rounded-2xl border border-warning/40 bg-warning/10 p-3 text-sm">
          <AlertTriangle className="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
          Este PDF também contém um formulário XFA. Preenchemos os campos padrão (AcroForm), que
          aparecem na maioria dos leitores; no Adobe Reader a versão XFA pode ter prioridade.
        </p>
      )}
      {[...grouped.entries()].map(([page, list]) => (
        <section
          key={page}
          className="space-y-4"
          aria-label={page >= 0 ? `Página ${page + 1}` : "Outros campos"}
        >
          {grouped.size > 1 && (
            <h3 className="border-b pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {page >= 0 ? `Página ${page + 1}` : "Outros campos"}
            </h3>
          )}
          {list.map((f) => (
            <FieldInput
              key={f.name}
              field={f}
              value={values[f.name]}
              onChange={(v) => setValues((s) => ({ ...s, [f.name]: v }))}
            />
          ))}
        </section>
      ))}
      <div className="rounded-2xl border p-4">
        <OptionSwitch
          label="Travar respostas (achatar formulário)"
          description="As respostas viram parte da página e não podem mais ser alteradas em um leitor de PDF. Útil para enviar a versão final."
          checked={flatten}
          onChange={setFlatten}
        />
      </div>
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
          type="submit"
          size="lg"
          className="h-14 w-full max-w-md rounded-full text-lg font-semibold shadow-[var(--shadow-pop)] sm:shadow-[var(--shadow-card)]"
          data-testid="run"
        >
          Salvar PDF preenchido
        </Button>
        <p className="text-xs text-muted-foreground">
          {changedNames.length
            ? plural(changedNames.length, "campo alterado", "campos alterados")
            : "Nenhuma alteração ainda"}
        </p>
        <Button type="button" variant="ghost" size="sm" onClick={reset}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Escolher outro PDF
        </Button>
      </div>
    </form>
  );
}

function Notice({ title, text, onReset }: { title: string; text: string; onReset: () => void }) {
  return (
    <div
      className="rounded-3xl border border-dashed bg-card p-6 text-center sm:p-10"
      data-testid="error"
    >
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <p className="mx-auto mt-2 max-w-lg text-muted-foreground">{text}</p>
      <Button className="mt-5" variant="outline" onClick={onReset}>
        Escolher outro PDF
      </Button>
    </div>
  );
}

const mod: ToolModule<Record<string, never>> = {
  defaultOptions: {},
  actionLabel: "Salvar PDF preenchido",
  Workspace: FormWorkspace,
};

export default mod;
