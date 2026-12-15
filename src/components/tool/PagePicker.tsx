import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OptionText } from "./opts";
import { PageGrid, toggleWithRange, type PageItem } from "./PageGrid";
import { getPreviewDoc } from "./pdf-preview";
import { formatPageList, parsePageList } from "@/engine/ranges";
import { UserError, toUserMessage } from "@/lib/errors";
import type { InputFile } from "@/tools/types";

/**
 * PDFs protegidos que a inspeção inicial (pdf-lib) não reconheceu — por exemplo,
 * AES-256 com object streams, que o pdf-lib nem consegue abrir. O pdf.js identifica a
 * senha com segurança; guardamos o resultado por id de arquivo para o `validate`.
 */
const lockedIds = new Set<string>();

/** Verdadeiro se o PDF é protegido por senha (inspeção inicial ou detecção pelo pdf.js). */
export function isLocked(file: InputFile): boolean {
  return Boolean(file.encrypted) || lockedIds.has(file.id);
}

interface Probe {
  id: string;
  count: number | null;
  locked: boolean;
}

function probe(file: InputFile): Promise<Probe> {
  return getPreviewDoc(file.id, file.file)
    .then((d) => ({ id: file.id, count: d.numPages, locked: false }))
    .catch((e) => {
      const locked = e instanceof UserError && e.code === "ENCRYPTED_PDF";
      if (locked) lockedIds.add(file.id);
      return { id: file.id, count: null, locked };
    });
}

/**
 * Número de páginas de um PDF de entrada: usa o valor já inspecionado (pdf-lib) e,
 * se não houver (arquivo muito grande, estrutura incomum ou senha), pergunta ao pdf.js.
 */
export function usePageCount(file: InputFile | undefined): {
  count: number | null;
  failed: boolean;
  locked: boolean;
} {
  const [fallback, setFallback] = useState<Probe | null>(null);
  const known = file?.pageCount ?? null;
  useEffect(() => {
    if (!file || known || file.encrypted) return;
    let alive = true;
    void probe(file).then((r) => alive && setFallback(r));
    return () => {
      alive = false;
    };
  }, [file, known]);
  if (!file) return { count: null, failed: false, locked: false };
  if (file.encrypted) return { count: null, failed: false, locked: true };
  if (known) return { count: known, failed: false, locked: false };
  if (fallback?.id === file.id)
    return {
      count: fallback.count,
      failed: fallback.count === null && !fallback.locked,
      locked: fallback.locked,
    };
  return { count: null, failed: false, locked: false };
}

/** Arquivos protegidos por senha numa lista (detecta os que a inspeção inicial não viu). */
export function useLockedFiles(files: InputFile[]): InputFile[] {
  const [probes, setProbes] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let alive = true;
    const unknown = files.filter((f) => !f.pageCount && !f.encrypted && !(f.id in probes));
    if (unknown.length === 0) return;
    void Promise.all(unknown.map(probe)).then((rs) => {
      if (!alive) return;
      setProbes((p) => {
        const next = { ...p };
        for (const r of rs) next[r.id] = r.locked;
        return next;
      });
    });
    return () => {
      alive = false;
    };
  }, [files, probes]);
  return files.filter((f) => f.encrypted || probes[f.id]);
}

export type QuickSelect = "all" | "odd" | "even" | "invert" | "clear";

const QUICK_LABELS: Record<QuickSelect, string> = {
  all: "Selecionar todas",
  odd: "Ímpares",
  even: "Pares",
  invert: "Inverter seleção",
  clear: "Limpar",
};

function quickPages(kind: QuickSelect, total: number, current: number[]): number[] {
  const all = Array.from({ length: total }, (_, i) => i + 1);
  switch (kind) {
    case "all":
      return all;
    case "odd":
      return all.filter((p) => p % 2 === 1);
    case "even":
      return all.filter((p) => p % 2 === 0);
    case "invert": {
      const cur = new Set(current);
      return all.filter((p) => !cur.has(p));
    }
    case "clear":
      return [];
  }
}

export function pageItems(
  file: InputFile,
  total: number,
  rotationOf?: (page: number) => number,
  labelOf?: (page: number) => string,
): PageItem[] {
  return Array.from({ length: total }, (_, i) => {
    const page = i + 1;
    return {
      key: `p${page}`,
      fileKey: file.id,
      blob: file.file,
      page,
      rotation: rotationOf?.(page) ?? 0,
      label: labelOf?.(page) ?? `Página ${page}`,
    };
  });
}

export function EncryptedNotice({ name }: { name: string }) {
  return (
    <p className="flex items-start gap-2 rounded-2xl border border-warning/50 bg-muted p-4 text-sm">
      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
      <span>
        “{name}” está protegido por senha. Use a ferramenta Desbloquear PDF (com a senha correta)
        antes de continuar.
      </span>
    </p>
  );
}

/**
 * Seleção de páginas por miniaturas + caixa de intervalos sincronizada.
 * Toque/clique alterna a página; Shift+clique seleciona um intervalo.
 */
export function PagePicker({
  file,
  value,
  onChange,
  tone = "keep",
  textLabel,
  quick,
  summary,
  disabled,
}: {
  file: InputFile;
  value: number[];
  onChange: (pages: number[]) => void;
  tone?: "keep" | "remove";
  textLabel: string;
  quick: QuickSelect[];
  summary?: (selected: number, total: number) => ReactNode;
  disabled?: boolean;
}) {
  const { count: total, failed, locked } = usePageCount(file);
  const [text, setText] = useState(() => formatPageList(value));
  const [textError, setTextError] = useState<string | null>(null);
  const fromText = useRef(false);
  const lastKey = useRef<string | null>(null);

  // mantém a caixa de texto em sincronia quando a seleção muda pelas miniaturas/botões
  useEffect(() => {
    if (fromText.current) {
      fromText.current = false;
      return;
    }
    setText(formatPageList(value));
    setTextError(null);
  }, [value]);

  const items = useMemo(() => (total ? pageItems(file, total) : []), [file, total]);
  const selected = useMemo(() => new Set(value.map((p) => `p${p}`)), [value]);
  const order = useMemo(() => items.map((i) => i.key), [items]);

  if (locked) return <EncryptedNotice name={file.name} />;

  const emit = (pages: number[]) => onChange(Array.from(new Set(pages)).sort((a, b) => a - b));

  const onText = (t: string) => {
    setText(t);
    if (!t.trim()) {
      setTextError(null);
      fromText.current = true;
      emit([]);
      return;
    }
    if (!total) {
      setTextError(null);
      return;
    }
    try {
      const pages = parsePageList(t, total);
      setTextError(null);
      fromText.current = true;
      emit(pages);
    } catch (e) {
      setTextError(toUserMessage(e));
    }
  };

  const onToggle = (key: string, shift: boolean) => {
    if (disabled) return;
    const next = toggleWithRange(selected, order, key, shift, lastKey);
    emit(Array.from(next, (k) => Number(k.slice(1))));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <p className="font-semibold">
          {total
            ? `${total} ${total === 1 ? "página" : "páginas"} no PDF`
            : failed
              ? "Não foi possível ler as páginas deste PDF"
              : "Lendo páginas…"}
        </p>
        {total ? (
          <p className="text-muted-foreground" aria-live="polite" data-testid="selection-summary">
            {summary
              ? summary(value.length, total)
              : `${value.length} ${value.length === 1 ? "selecionada" : "selecionadas"}`}
          </p>
        ) : null}
      </div>

      <div>
        <OptionText
          label={textLabel}
          value={text}
          onChange={onText}
          placeholder="Ex.: 1-3, 5, 8-10"
          inputMode="text"
          hint="Use vírgulas e hífens. “8-” vai até a última página."
        />
        {textError && (
          <p className="mt-1 text-sm text-destructive" role="alert" data-testid="range-error">
            {textError}
          </p>
        )}
      </div>

      {total ? (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Seleção rápida">
            {quick.map((q) => (
              <Button
                key={q}
                type="button"
                variant="outline"
                className="h-11 rounded-full px-4"
                disabled={disabled}
                onClick={() => emit(quickPages(q, total, value))}
              >
                {QUICK_LABELS[q]}
              </Button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Toque nas miniaturas para {tone === "remove" ? "marcar ou desmarcar" : "selecionar"} as
            páginas. No computador, Shift + clique seleciona um intervalo.
          </p>
          <PageGrid
            items={items}
            selected={selected}
            onToggle={onToggle}
            selectionTone={tone}
            thumbWidth={150}
          />
        </>
      ) : null}
    </div>
  );
}
