import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckSquare,
  Copy,
  FilePlus2,
  Lock,
  MoreVertical,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { InputFile, RunStat, ToolModule, WorkspaceProps } from "@/tools/types";
import { buildDocument } from "@/engine/organize";
import {
  duplicateKey,
  duplicateKeys,
  insertBlankAfter,
  isUnchanged,
  itemsForFile,
  moveBy,
  moveTo,
  pruneSelection,
  removeFile,
  removeKeys,
  rotateKeys,
  summarize,
  toBuildPlan,
  type OrgItem,
} from "@/engine/organize-ops";
import { blobFrom, formatBytes, outputName, readBytes, toInputFile } from "@/lib/files";
import { UserError, toUserMessage } from "@/lib/errors";
import { LOCAL_LIMITS } from "@/config/site";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { OrganizerGrid, type OrganizerTile } from "@/components/tool/OrganizerGrid";
import { ProgressPanel } from "@/components/tool/ProgressPanel";
import { toggleWithRange } from "@/components/tool/PageGrid";
import { getPreviewDoc } from "@/components/tool/pdf-preview";
import { cn } from "@/lib/utils";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const BADGES = [
  "bg-sky-100 text-sky-900",
  "bg-amber-100 text-amber-900",
  "bg-emerald-100 text-emerald-900",
  "bg-rose-100 text-rose-900",
  "bg-violet-100 text-violet-900",
  "bg-lime-100 text-lime-900",
  "bg-orange-100 text-orange-900",
  "bg-cyan-100 text-cyan-900",
  "bg-fuchsia-100 text-fuchsia-900",
  "bg-stone-200 text-stone-900",
];
const HISTORY_LIMIT = 50;

interface DocState {
  items: OrgItem[];
  /** estados anteriores (para Desfazer) */
  past: OrgItem[][];
}

type FileStatus = { state: "ok"; count: number } | { state: "encrypted" } | { state: "failed" };

/** Conta páginas com pdf-lib (como o fluxo padrão) — detecta senha. */
async function inspect(f: InputFile): Promise<InputFile> {
  try {
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(await readBytes(f.file), {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    return { ...f, pageCount: doc.getPageCount(), encrypted: doc.isEncrypted };
  } catch {
    return f;
  }
}

async function countPages(f: InputFile): Promise<FileStatus> {
  if (f.encrypted) return { state: "encrypted" };
  if (f.pageCount) return { state: "ok", count: f.pageCount };
  try {
    const d = await getPreviewDoc(f.id, f.file);
    return { state: "ok", count: d.numPages };
  } catch (e) {
    return e instanceof UserError && e.code === "ENCRYPTED_PDF"
      ? { state: "encrypted" }
      : { state: "failed" };
  }
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function isTypingTarget(t: EventTarget | null): boolean {
  return (
    t instanceof HTMLElement &&
    (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))
  );
}

function OrganizerWorkspace({ def, files, setFiles, reset, complete }: WorkspaceProps) {
  const [doc, setDoc] = useState<DocState>({ items: [], past: [] });
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [status, setStatus] = useState<Record<string, FileStatus>>({});
  const [announce, setAnnounce] = useState("");
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const keySeq = useRef(0);
  const makeKey = useCallback(() => `pg${++keySeq.current}`, []);
  const ingested = useRef(new Set<string>());
  const lastToggled = useRef<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fileIndex = useMemo(
    () => new Map(files.map((f, i) => [f.id, { file: f, index: i }])),
    [files],
  );
  const multi = files.length > 1;

  // inclui as páginas de cada arquivo novo (na ordem dos arquivos)
  useEffect(() => {
    const fresh = files.filter((f) => !ingested.current.has(f.id));
    if (fresh.length === 0) return;
    for (const f of fresh) ingested.current.add(f.id);
    void Promise.all(fresh.map(countPages)).then((results) => {
      setStatus((s) => {
        const next = { ...s };
        fresh.forEach((f, i) => (next[f.id] = results[i]));
        return next;
      });
      const added = fresh.flatMap((f, i) => {
        const r = results[i];
        return r.state === "ok" ? itemsForFile(f.id, r.count, makeKey) : [];
      });
      if (added.length === 0) return;
      setDoc((prev) => ({
        items: [...prev.items, ...added],
        // a primeira carga não entra no histórico; adicionar outro PDF pode ser desfeito
        past: prev.items.length ? [...prev.past, prev.items].slice(-HISTORY_LIMIT) : prev.past,
      }));
      const n = fresh.filter((_, i) => results[i].state === "ok").length;
      if (ingested.current.size > fresh.length)
        setAnnounce(
          `${plural(added.length, "página adicionada", "páginas adicionadas")} de ${plural(n, "arquivo", "arquivos")}.`,
        );
    });
  }, [files, makeKey]);

  // seleção só com itens que ainda existem
  useEffect(() => {
    setSelected((s) => pruneSelection(doc.items, s));
  }, [doc.items]);

  const apply = useCallback((fn: (items: OrgItem[]) => OrgItem[], message?: string) => {
    setDoc((prev) => {
      const next = fn(prev.items);
      if (next === prev.items) return prev;
      return { items: next, past: [...prev.past, prev.items].slice(-HISTORY_LIMIT) };
    });
    setError(null);
    if (message) setAnnounce(message);
  }, []);

  const undo = useCallback(() => {
    setDoc((prev) =>
      prev.past.length
        ? { items: prev.past[prev.past.length - 1], past: prev.past.slice(0, -1) }
        : prev,
    );
    setAnnounce("Última ação desfeita.");
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        if (isTypingTarget(e.target)) return;
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo]);

  const tiles: OrganizerTile[] = useMemo(
    () =>
      doc.items.map((it) => {
        const src = it.fileId ? fileIndex.get(it.fileId) : undefined;
        if (!src || it.page === null)
          return {
            key: it.key,
            fileKey: null,
            blob: null,
            page: null,
            rotation: it.rotation,
            label: "Em branco",
            description: "página em branco",
          };
        return {
          key: it.key,
          fileKey: src.file.id,
          blob: src.file.file,
          page: it.page,
          rotation: it.rotation,
          label: multi ? `pág. ${it.page}` : `Página ${it.page}`,
          description: `página ${it.page} de ${src.file.name}`,
          badge: multi ? LETTERS[src.index % LETTERS.length] : undefined,
          badgeClass: BADGES[src.index % BADGES.length],
        };
      }),
    [doc.items, fileIndex, multi],
  );
  const order = useMemo(() => doc.items.map((i) => i.key), [doc.items]);

  const onToggle = (key: string, shift: boolean) =>
    setSelected((s) => toggleWithRange(s, order, key, shift, lastToggled));

  const describe = (key: string) => {
    const i = doc.items.findIndex((it) => it.key === key);
    return i >= 0 ? `${tiles[i].description}` : "página";
  };

  // ───────── adicionar outro PDF ─────────
  const room = def.maxFiles - files.length;
  const onAddFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const raw = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (raw.length === 0) return;
    if (room <= 0) {
      toast.error(`Você pode organizar até ${def.maxFiles} PDFs de uma vez.`);
      return;
    }
    const identified = await Promise.all(raw.map(toInputFile));
    const rejected: string[] = [];
    const ok: InputFile[] = [];
    for (const f of identified) {
      if (f.size === 0) rejected.push(`"${f.name}" está vazio.`);
      else if (f.kind !== "pdf") rejected.push(`"${f.name}" não é um PDF.`);
      else if (f.size > LOCAL_LIMITS.maxBytes)
        rejected.push(`"${f.name}" passa do limite de ${formatBytes(LOCAL_LIMITS.maxBytes)}.`);
      else ok.push(f);
    }
    if (rejected.length)
      toast.error(rejected.length === 1 ? rejected[0] : `${rejected.length} arquivos ignorados`, {
        description: rejected.length > 1 ? rejected.join("\n") : undefined,
      });
    if (ok.length > room)
      toast.error(
        `Só cabem mais ${plural(room, "arquivo", "arquivos")} (limite de ${def.maxFiles} PDFs).`,
      );
    const accepted = await Promise.all(ok.slice(0, room).map(inspect));
    if (accepted.length) setFiles([...files, ...accepted]);
  };

  // ───────── salvar ─────────
  const save = async () => {
    if (doc.items.length === 0) return;
    const ac = new AbortController();
    abortRef.current = ac;
    setSaving(0);
    setError(null);
    try {
      const { sources, plan } = toBuildPlan(doc.items);
      const srcFiles = sources.map((id) => fileIndex.get(id)!.file);
      const bytes = await Promise.all(srcFiles.map((f) => readBytes(f.file)));
      const r = await buildDocument(bytes, plan, {
        names: srcFiles.map((f) => f.name),
        signal: ac.signal,
        onProgress: (x) => setSaving(0.1 + x * 0.9),
      });
      if (ac.signal.aborted) return;
      const s = summarize(doc.items);
      const original = Object.values(status).reduce(
        (sum, st) => sum + (st.state === "ok" ? st.count : 0),
        0,
      );
      const distinct = new Set(
        doc.items.filter((i) => i.fileId).map((i) => `${i.fileId}#${i.page}`),
      ).size;
      const removed = Math.max(0, original - distinct);
      const duplicated = doc.items.length - s.blanks - distinct;
      const stats: RunStat[] = [{ label: "Páginas", value: String(r.pageCount), tone: "good" }];
      if (multi) stats.push({ label: "Arquivos de origem", value: String(s.files) });
      if (s.rotated) stats.push({ label: "Giradas", value: String(s.rotated) });
      if (removed) stats.push({ label: "Excluídas", value: String(removed) });
      if (duplicated) stats.push({ label: "Duplicadas", value: String(duplicated) });
      if (s.blanks) stats.push({ label: "Em branco inseridas", value: String(s.blanks) });
      const first = srcFiles[0] ?? files[0];
      const unchanged =
        files.length === 1 &&
        status[files[0].id]?.state === "ok" &&
        isUnchanged(doc.items, files[0].id, (status[files[0].id] as { count: number }).count);
      complete({
        message: `PDF organizado com ${plural(r.pageCount, "página", "páginas")}`,
        files: [
          {
            name: outputName(first.name, "organizado", "pdf"),
            blob: blobFrom(r.bytes, "pdf"),
            note: plural(r.pageCount, "página", "páginas"),
          },
        ],
        stats,
        warnings: unchanged
          ? ["Nenhuma alteração foi feita: o PDF salvo tem as mesmas páginas, na mesma ordem."]
          : undefined,
      });
    } catch (e) {
      if (ac.signal.aborted) {
        setSaving(null);
        return;
      }
      console.error(e);
      setError(toUserMessage(e));
      setSaving(null);
    }
  };

  if (saving !== null)
    return (
      <ProgressPanel
        fraction={saving}
        label="Montando o PDF…"
        onCancel={() => {
          abortRef.current?.abort();
          setSaving(null);
        }}
      />
    );

  const pending = files.some((f) => !status[f.id]);
  const locked = files.filter((f) => status[f.id]?.state === "encrypted");
  const failed = files.filter((f) => status[f.id]?.state === "failed");
  const sel = [...selected];
  const allSelected = doc.items.length > 0 && selected.size === doc.items.length;
  const count = doc.items.length;
  const pagesPerFile = new Map<string, number>();
  for (const it of doc.items)
    if (it.fileId) pagesPerFile.set(it.fileId, (pagesPerFile.get(it.fileId) ?? 0) + 1);

  return (
    <div className="space-y-4 sm:rounded-3xl sm:border sm:bg-card sm:p-6 sm:shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold" data-testid="org-count">
          {pending && count === 0
            ? "Lendo páginas…"
            : `${plural(count, "página", "páginas")}${multi ? ` de ${plural(files.length, "arquivo", "arquivos")}` : ""}`}
        </h2>
        <p className="text-sm text-muted-foreground">
          Toque ou clique para selecionar · segure e arraste para mudar a ordem
        </p>
      </div>

      {multi && (
        <ul className="flex flex-wrap gap-2" aria-label="Arquivos de origem">
          {files.map((f, i) => {
            const st = status[f.id];
            const n = pagesPerFile.get(f.id) ?? 0;
            return (
              <li
                key={f.id}
                className="flex min-h-11 max-w-full items-center gap-2 rounded-full border py-1 pl-1.5 pr-1 text-sm"
              >
                <span
                  className={cn(
                    "inline-flex h-6 min-w-6 items-center justify-center rounded px-1 text-xs font-bold",
                    BADGES[i % BADGES.length],
                  )}
                  aria-hidden="true"
                >
                  {LETTERS[i % LETTERS.length]}
                </span>
                <span className="min-w-0 truncate" title={f.name}>
                  {f.name}
                </span>
                <span className="shrink-0 text-muted-foreground">
                  {st?.state === "encrypted"
                    ? "protegido"
                    : st?.state === "failed"
                      ? "ilegível"
                      : `${n} pág.`}
                </span>
                {n > 0 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 shrink-0 rounded-full"
                    aria-label={`Tirar todas as páginas de ${f.name}`}
                    title="Tirar as páginas deste arquivo"
                    onClick={() =>
                      apply(
                        (items) => removeFile(items, f.id),
                        `Páginas de ${f.name} retiradas do documento.`,
                      )
                    }
                  >
                    <X className="h-4 w-4" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {locked.map((f) => (
        <p
          key={f.id}
          className="flex items-start gap-2 rounded-2xl border border-warning/50 bg-muted p-3 text-sm"
          data-testid="org-locked"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <span>
            “{f.name}” está protegido por senha e ficou de fora. Use a ferramenta Desbloquear PDF
            (com a senha correta) e adicione o arquivo de novo.
          </span>
        </p>
      ))}
      {failed.map((f) => (
        <p key={f.id} className="rounded-2xl border border-warning/50 bg-muted p-3 text-sm">
          Não foi possível ler as páginas de “{f.name}”. O arquivo pode estar corrompido — tente a
          ferramenta Reparar PDF.
        </p>
      ))}

      <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Ações do documento">
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-full"
          onClick={() => inputRef.current?.click()}
          disabled={room <= 0}
          title={room <= 0 ? `Limite de ${def.maxFiles} PDFs` : undefined}
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Adicionar outro PDF
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => void onAddFiles(e)}
          data-testid="file-input"
        />
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-full"
          onClick={undo}
          disabled={doc.past.length === 0}
          data-testid="org-undo"
        >
          <Undo2 className="h-4 w-4" aria-hidden="true" /> Desfazer
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-full"
          onClick={() => setSelected(allSelected ? new Set() : new Set(order))}
          disabled={count === 0}
        >
          <CheckSquare className="h-4 w-4" aria-hidden="true" />
          {allSelected ? "Limpar seleção" : "Selecionar todas"}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 rounded-full"
          onClick={() =>
            apply(
              (items) => insertBlankAfter(items, null, makeKey),
              "Página em branco inserida no início.",
            )
          }
          disabled={count === 0}
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" /> Branco no início
        </Button>
      </div>

      <p className="sr-only" aria-live="polite" role="status">
        {announce}
      </p>

      {count === 0 && !pending ? (
        <div className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {doc.past.length
            ? "Todas as páginas foram excluídas. Use “Desfazer” para recuperá-las ou adicione outro PDF."
            : "Nenhuma página disponível. Adicione um PDF sem senha para começar."}
        </div>
      ) : count === 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4" aria-hidden="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="aspect-[3/4] animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : (
        <OrganizerGrid
          tiles={tiles}
          selected={selected}
          onToggle={onToggle}
          onMove={(from, to) =>
            apply(
              (items) => moveTo(items, from, to),
              `${tiles[from]?.description ?? "Página"} movida para a posição ${to + 1}.`,
            )
          }
          actions={(t, i) => (
            <>
              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11"
                  aria-label={`Mover para a esquerda: ${t.description}`}
                  title="Mover para trás"
                  disabled={i === 0}
                  onClick={() =>
                    apply((items) => moveBy(items, t.key, -1), `Movida para a posição ${i}.`)
                  }
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11"
                  aria-label={`Mover para a direita: ${t.description}`}
                  title="Mover para frente"
                  disabled={i === count - 1}
                  onClick={() =>
                    apply((items) => moveBy(items, t.key, 1), `Movida para a posição ${i + 2}.`)
                  }
                >
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11"
                    aria-label={`Mais ações: ${t.description}`}
                    title="Mais ações"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-56">
                  <DropdownMenuItem
                    className="min-h-11"
                    onSelect={() =>
                      apply(
                        (items) => rotateKeys(items, [t.key], -90),
                        "Girada 90° para a esquerda.",
                      )
                    }
                  >
                    <RotateCcw aria-hidden="true" /> Girar para a esquerda
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="min-h-11"
                    onSelect={() =>
                      apply((items) => rotateKeys(items, [t.key], 90), "Girada 90° para a direita.")
                    }
                  >
                    <RotateCw aria-hidden="true" /> Girar para a direita
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="min-h-11"
                    onSelect={() =>
                      apply(
                        (items) => duplicateKey(items, t.key, makeKey),
                        `${describe(t.key)} duplicada.`,
                      )
                    }
                  >
                    <Copy aria-hidden="true" /> Duplicar
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="min-h-11"
                    onSelect={() =>
                      apply(
                        (items) => insertBlankAfter(items, t.key, makeKey),
                        `Página em branco inserida na posição ${i + 2}.`,
                      )
                    }
                  >
                    <FilePlus2 aria-hidden="true" /> Inserir página em branco depois
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="min-h-11 text-destructive focus:text-destructive"
                    onSelect={() =>
                      apply((items) => removeKeys(items, [t.key]), `${describe(t.key)} excluída.`)
                    }
                  >
                    <Trash2 aria-hidden="true" /> Excluir
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        />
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

      <div className="sticky bottom-3 z-30 space-y-2">
        {selected.size > 0 && (
          <div
            role="toolbar"
            aria-label="Ações para as páginas selecionadas"
            className="flex flex-wrap items-center gap-1 rounded-2xl border bg-card/95 p-1.5 pl-3 shadow-[var(--shadow-pop)] backdrop-blur"
            data-testid="org-bulk"
          >
            <span className="mr-auto text-sm font-semibold" aria-live="polite">
              {selected.size}
              {/* em telas estreitas só o número, para a barra caber numa linha */}
              <span className="max-[379px]:sr-only">
                {selected.size === 1 ? " selecionada" : " selecionadas"}
              </span>
            </span>
            <Button
              type="button"
              variant="ghost"
              className="h-11 min-w-11 px-2.5"
              aria-label="Girar selecionadas para a esquerda"
              onClick={() =>
                apply(
                  (items) => rotateKeys(items, sel, -90),
                  `${plural(sel.length, "página girada", "páginas giradas")} para a esquerda.`,
                )
              }
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Girar</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 min-w-11 px-2.5"
              aria-label="Girar selecionadas para a direita"
              onClick={() =>
                apply(
                  (items) => rotateKeys(items, sel, 90),
                  `${plural(sel.length, "página girada", "páginas giradas")} para a direita.`,
                )
              }
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Girar</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 min-w-11 px-2.5"
              aria-label="Duplicar selecionadas"
              onClick={() =>
                apply(
                  (items) => duplicateKeys(items, sel, makeKey),
                  `${plural(sel.length, "página duplicada", "páginas duplicadas")}.`,
                )
              }
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Duplicar</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 min-w-11 px-2.5 text-destructive hover:text-destructive"
              aria-label="Excluir selecionadas"
              onClick={() =>
                apply(
                  (items) => removeKeys(items, sel),
                  `${plural(sel.length, "página excluída", "páginas excluídas")}.`,
                )
              }
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Excluir</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-11 w-11 p-0"
              aria-label="Limpar seleção"
              onClick={() => setSelected(new Set())}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        )}
        <div className="mx-auto flex w-full max-w-md items-center gap-2">
          {/* Desfazer sempre à mão no celular, onde a barra de cima sai da tela ao rolar */}
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-14 w-14 shrink-0 rounded-full bg-card shadow-[var(--shadow-pop)] sm:hidden"
            onClick={undo}
            disabled={doc.past.length === 0}
            aria-label="Desfazer a última ação"
            data-testid="org-undo-sticky"
          >
            <Undo2 className="h-5 w-5" aria-hidden="true" />
          </Button>
          <Button
            size="lg"
            className="h-14 min-w-0 flex-1 rounded-full text-lg font-semibold shadow-[var(--shadow-pop)] sm:shadow-[var(--shadow-card)]"
            onClick={() => void save()}
            disabled={count === 0 || pending}
            data-testid="run"
          >
            Salvar PDF
          </Button>
        </div>
      </div>
      <div className="flex justify-center">
        <Button variant="ghost" size="sm" className="h-11" onClick={reset}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Começar de novo com outros arquivos
        </Button>
      </div>
    </div>
  );
}

const mod: ToolModule<Record<string, never>> = {
  defaultOptions: {},
  actionLabel: "Salvar PDF",
  Workspace: OrganizerWorkspace,
};

export default mod;
