import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  Eraser,
  Lock,
  MousePointer2,
  ScanSearch,
  ShieldCheck,
  SquareDashed,
  Trash2,
} from "lucide-react";
import type { ToolModule, WorkspaceProps } from "@/tools/types";
import {
  DEFAULT_DETECT,
  KIND_LABEL,
  applyRedaction,
  clampBox,
  findMatches,
  parseTerms,
  rectToView,
  verifyRedaction,
  type DetectOptions,
  type RedactionMatch,
  type SensitiveKind,
  type ViewBox,
} from "@/engine/redact";
import {
  pageTextsOf,
  rasterizeRedacted,
  readRedactPages,
  type RedactPageInfo,
} from "@/lib/redact-browser";
import { blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { UserError, toUserMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { OptionChoices, OptionGroup, OptionSwitch, OptionText } from "@/components/tool/opts";
import { ProgressPanel } from "@/components/tool/ProgressPanel";
import { PageNav, useElementWidth, usePdfDoc } from "@/components/tool/OverlayStage";
import { useLockedFiles } from "@/components/tool/PagePicker";
import { cn } from "@/lib/utils";

type Dpi = "150" | "200" | "300";

interface ManualBox {
  id: string;
  box: ViewBox;
}

interface ViewMatch extends RedactionMatch {
  boxes: ViewBox[];
}

const KIND_ORDER: SensitiveKind[] = [
  "cpf",
  "cnpj",
  "email",
  "phone",
  "cep",
  "rg",
  "card",
  "custom",
];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

let boxSeq = 0;
const newBoxId = () => `b${++boxSeq}`;

// ───────────────────────── página renderizada ─────────────────────────

function PageImage({ doc, index, scale }: { doc: PDFDocumentProxy; index: number; scale: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || scale <= 0) return;
    let task: RenderTask | null = null;
    let alive = true;
    setReady(false);
    const timer = setTimeout(async () => {
      try {
        const page = await doc.getPage(index + 1);
        if (!alive) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: scale * dpr });
        const off = document.createElement("canvas");
        off.width = Math.max(1, Math.floor(viewport.width));
        off.height = Math.max(1, Math.floor(viewport.height));
        const ctx = off.getContext("2d", { alpha: false });
        if (!ctx) return;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, off.width, off.height);
        task = page.render({ canvas: off, canvasContext: ctx, viewport });
        await task.promise;
        if (!alive) {
          off.width = off.height = 0;
          return;
        }
        canvas.width = off.width;
        canvas.height = off.height;
        canvas.getContext("2d")?.drawImage(off, 0, 0);
        off.width = off.height = 0;
        setReady(true);
      } catch {
        /* render cancelado ao trocar de página/zoom */
      }
    }, 50);
    return () => {
      alive = false;
      clearTimeout(timer);
      task?.cancel();
    };
  }, [doc, index, scale]);
  useEffect(
    () => () => {
      const c = ref.current;
      if (c) c.width = c.height = 0;
    },
    [],
  );
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={cn("absolute inset-0 h-full w-full bg-white", !ready && "animate-pulse bg-muted")}
    />
  );
}

// ───────────────────────── visualizador com desenho ─────────────────────────

function RedactViewer({
  doc,
  page,
  index,
  matches,
  excluded,
  manual,
  onAdd,
  onRemove,
  onToggleMatch,
  drawMode,
}: {
  doc: PDFDocumentProxy;
  page: RedactPageInfo;
  index: number;
  matches: ViewMatch[];
  excluded: Set<string>;
  manual: ManualBox[];
  onAdd: (b: ViewBox) => void;
  onRemove: (id: string) => void;
  onToggleMatch: (id: string) => void;
  drawMode: boolean;
}) {
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const [draft, setDraft] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(
    null,
  );
  const [selected, setSelected] = useState<string | null>(null);
  const scale = width > 0 ? width / page.width : 0;

  const toPoint = (e: ReactPointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * page.width,
      y: ((e.clientY - r.top) / r.height) * page.height,
    };
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    if (e.pointerType !== "mouse" && !drawMode) return;
    const target = e.target as Element;
    if (target.closest("[data-box]")) return; // clique numa tarja: seleção
    e.preventDefault();
    setSelected(null);
    const p = toPoint(e);
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* ponteiro sem captura (ex.: evento sintético): o arraste segue pelo próprio SVG */
    }
    setDraft({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
  };
  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!draft) return;
    const p = toPoint(e);
    setDraft({ ...draft, x1: p.x, y1: p.y });
  };
  const finish = () => {
    if (!draft) return;
    const b = clampBox(
      { x: draft.x0, y: draft.y0, w: draft.x1 - draft.x0, h: draft.y1 - draft.y0 },
      page.width,
      page.height,
      3,
    );
    setDraft(null);
    if (b) onAdd(b);
  };

  const draftBox =
    draft &&
    clampBox(
      { x: draft.x0, y: draft.y0, w: draft.x1 - draft.x0, h: draft.y1 - draft.y0 },
      page.width,
      page.height,
      0.1,
    );
  const height = scale > 0 ? page.height * scale : undefined;
  const sw = 1.5 / Math.max(scale, 0.1);

  return (
    <div ref={wrapRef} className="w-full">
      <div
        className="relative mx-auto overflow-hidden rounded-lg border bg-white shadow-sm"
        style={{ width: width || undefined, height }}
        data-testid="redact-page"
      >
        {scale > 0 && <PageImage doc={doc} index={index} scale={scale} />}
        <svg
          ref={svgRef}
          viewBox={`0 0 ${page.width} ${page.height}`}
          className={cn("absolute inset-0 h-full w-full", drawMode ? "cursor-crosshair" : "")}
          style={{ touchAction: drawMode || draft ? "none" : "pan-y pinch-zoom" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={() => setDraft(null)}
          role="img"
          aria-label={`Página ${index + 1}: ${plural(
            manual.length + matches.filter((m) => !excluded.has(m.id)).length,
            "tarja",
            "tarjas",
          )}`}
          data-testid="redact-canvas"
        >
          {matches.map((m) => {
            const off = excluded.has(m.id);
            return m.boxes.map((b, k) => (
              <rect
                key={`${m.id}-${k}`}
                data-box={m.id}
                x={b.x}
                y={b.y}
                width={b.w}
                height={b.h}
                fill={off ? "transparent" : "#000"}
                fillOpacity={off ? 0 : 0.78}
                stroke={off ? "#64748b" : "#dc2626"}
                strokeWidth={sw}
                strokeDasharray={off ? `${sw * 3} ${sw * 2}` : undefined}
                className="cursor-pointer"
                onClick={() => onToggleMatch(m.id)}
              >
                <title>
                  {KIND_LABEL[m.kind]}: {m.value}
                  {off ? " (mantido)" : ""}
                </title>
              </rect>
            ));
          })}
          {manual.map((m) => (
            <rect
              key={m.id}
              data-box={m.id}
              data-testid="manual-box"
              x={m.box.x}
              y={m.box.y}
              width={m.box.w}
              height={m.box.h}
              fill="#000"
              fillOpacity={0.85}
              stroke={selected === m.id ? "#2563eb" : "#000"}
              strokeWidth={selected === m.id ? sw * 2 : sw}
              className="cursor-pointer"
              onClick={() => setSelected(selected === m.id ? null : m.id)}
            />
          ))}
          {draftBox && (
            <rect
              x={draftBox.x}
              y={draftBox.y}
              width={draftBox.w}
              height={draftBox.h}
              fill="#000"
              fillOpacity={0.5}
              stroke="#2563eb"
              strokeWidth={sw}
              strokeDasharray={`${sw * 3} ${sw * 2}`}
            />
          )}
        </svg>
      </div>
      {selected && manual.some((m) => m.id === selected) && (
        <div className="mt-2 flex justify-center">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => {
              onRemove(selected);
              setSelected(null);
            }}
          >
            <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" /> Remover tarja selecionada
          </Button>
        </div>
      )}
    </div>
  );
}

// ───────────────────────── painel de detecção ─────────────────────────

const DETECT_SWITCHES: {
  key: keyof Omit<DetectOptions, "terms" | "cpfOnlyValid">;
  label: string;
  description?: string;
}[] = [
  { key: "cpf", label: "CPF", description: "Com ou sem pontuação." },
  {
    key: "cnpj",
    label: "CNPJ",
    description: "Inclui o novo formato alfanumérico; só com dígitos verificadores corretos.",
  },
  { key: "email", label: "E-mail" },
  { key: "phone", label: "Telefone", description: "Fixo e celular, com ou sem DDD e +55." },
  { key: "cep", label: "CEP" },
  {
    key: "rg",
    label: "RG",
    description: "Formatos comuns (ex.: 12.345.678-9 ou após “RG”). Confira o resultado.",
  },
  {
    key: "card",
    label: "Cartão de crédito",
    description: "Só números que passam na verificação de Luhn.",
  },
];

function DetectPanel({
  value,
  onChange,
  termsInput,
  onTermsInput,
  matches,
  excluded,
  onToggle,
  onSetMany,
  onGoTo,
  noText,
}: {
  value: DetectOptions;
  onChange: (v: DetectOptions) => void;
  termsInput: string;
  onTermsInput: (v: string) => void;
  matches: ViewMatch[];
  excluded: Set<string>;
  onToggle: (id: string) => void;
  onSetMany: (ids: string[], include: boolean) => void;
  onGoTo: (pageIndex: number) => void;
  noText: boolean;
}) {
  const groups = KIND_ORDER.map((k) => ({
    kind: k,
    items: matches.filter((m) => m.kind === k),
  })).filter((g) => g.items.length > 0);
  const included = matches.filter((m) => !excluded.has(m.id)).length;
  return (
    <div className="space-y-5">
      <OptionGroup
        title="Detecção automática"
        description="Procuramos no texto do PDF. Marque o que deve ser tarjado."
      >
        {noText && (
          <p className="flex items-start gap-2 rounded-xl border border-warning/50 bg-muted p-3 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            Este PDF não tem texto selecionável (parece escaneado ou é uma imagem). A detecção
            automática não funciona nele: desenhe as tarjas manualmente sobre a página.
          </p>
        )}
        {DETECT_SWITCHES.map((s) => (
          <div key={s.key}>
            <OptionSwitch
              label={s.label}
              description={s.description}
              checked={value[s.key]}
              onChange={(v) => onChange({ ...value, [s.key]: v })}
            />
            {s.key === "cpf" && value.cpf && (
              <div className="ml-4 border-l pl-4">
                <OptionSwitch
                  label="Apenas CPFs válidos"
                  description="Ignora números no formato de CPF cujos dígitos verificadores não conferem."
                  checked={value.cpfOnlyValid}
                  onChange={(v) => onChange({ ...value, cpfOnlyValid: v })}
                />
              </div>
            )}
          </div>
        ))}
        <OptionText
          label="Outros termos (separados por vírgula)"
          value={termsInput}
          onChange={onTermsInput}
          placeholder="Ex.: Maria Souza, Rua das Flores"
          hint="Nomes, endereços, números de processo… Não diferencia maiúsculas nem acentos."
        />
      </OptionGroup>

      <section aria-labelledby="matches-title" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="matches-title" className="text-sm font-semibold">
            Encontrados: <span data-testid="match-count">{matches.length}</span>
            {matches.length > 0 && (
              <span className="font-normal text-muted-foreground">
                {" "}
                ({included} serão tarjados)
              </span>
            )}
          </h3>
          {matches.length > 0 && (
            <div className="flex gap-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11"
                onClick={() =>
                  onSetMany(
                    matches.map((m) => m.id),
                    true,
                  )
                }
              >
                Marcar todos
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11"
                onClick={() =>
                  onSetMany(
                    matches.map((m) => m.id),
                    false,
                  )
                }
              >
                Desmarcar
              </Button>
            </div>
          )}
        </div>
        {matches.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {noText
              ? "Nada encontrado no texto."
              : "Nenhum dado encontrado com as opções marcadas. Você ainda pode desenhar tarjas na página."}
          </p>
        ) : (
          <div className="max-h-[28rem] space-y-4 overflow-y-auto pr-1">
            {groups.map((g) => (
              <div key={g.kind}>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {KIND_LABEL[g.kind]} ({g.items.length})
                </p>
                <ul className="space-y-1">
                  {g.items.map((m) => {
                    const on = !excluded.has(m.id);
                    return (
                      <li
                        key={m.id}
                        className="flex min-w-0 items-center gap-1 rounded-xl border px-2"
                        data-testid="match-row"
                        data-kind={m.kind}
                      >
                        <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => onToggle(m.id)}
                            className="h-5 w-5 shrink-0 accent-[var(--color-primary)]"
                          />
                          <span
                            className={cn(
                              "min-w-0 break-all text-sm",
                              !on && "text-muted-foreground line-through",
                            )}
                          >
                            {m.value}
                            {m.valid === false && (
                              <span className="ml-1 text-xs text-muted-foreground">
                                (dígitos não conferem)
                              </span>
                            )}
                          </span>
                        </label>
                        <button
                          type="button"
                          className="min-h-11 shrink-0 rounded-lg px-2 text-xs text-primary hover:underline"
                          onClick={() => onGoTo(m.page - 1)}
                          aria-label={`Ver ${m.value} na página ${m.page}`}
                        >
                          pág. {m.page}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ───────────────────────── área de trabalho ─────────────────────────

function RedactWorkspace({ files, reset, complete }: WorkspaceProps) {
  const file = files[0];
  const { doc, error: docError } = usePdfDoc(file);
  // AES-256 com object streams escapa da inspeção inicial (pdf-lib); o pdf.js detecta
  const locked = useLockedFiles(files).length > 0;
  const [pages, setPages] = useState<RedactPageInfo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [detect, setDetect] = useState<DetectOptions>(DEFAULT_DETECT);
  const [termsInput, setTermsInput] = useState("");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [manual, setManual] = useState<Record<number, ManualBox[]>>({});
  const [pageIndex, setPageIndex] = useState(0);
  const [drawMode, setDrawMode] = useState(true);
  const [dpi, setDpi] = useState<Dpi>("200");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ f: number; label?: string }>({ f: 0 });
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const viewerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!doc) return;
    let alive = true;
    setPages(null);
    readRedactPages(doc)
      .then((p) => alive && setPages(p))
      .catch((e) => alive && setLoadError(toUserMessage(e)));
    return () => {
      alive = false;
    };
  }, [doc]);

  const terms = useMemo(() => parseTerms(termsInput), [termsInput]);
  const matches: ViewMatch[] = useMemo(() => {
    if (!pages) return [];
    return findMatches(pages, { ...detect, terms }).map((m) => {
      const p = pages[m.page - 1];
      const boxes = m.rects
        .map((r) => clampBox(rectToView(r, p.view), p.width, p.height, 0.5))
        .filter((b): b is ViewBox => b !== null);
      return { ...m, boxes };
    });
  }, [pages, detect, terms]);

  const noText = useMemo(
    () => !!pages && pages.every((p) => p.items.every((it) => !it.str.trim())),
    [pages],
  );

  const toggle = (id: string) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const setMany = (ids: string[], include: boolean) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (include) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  const goTo = (i: number) => {
    setPageIndex(i);
    viewerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const included = matches.filter((m) => !excluded.has(m.id) && m.boxes.length > 0);
  const boxesByPage = useMemo(() => {
    const map = new Map<number, ViewBox[]>();
    const push = (i: number, b: ViewBox) => {
      const list = map.get(i) ?? [];
      list.push(b);
      map.set(i, list);
    };
    for (const m of included) for (const b of m.boxes) push(m.page - 1, b);
    for (const [i, list] of Object.entries(manual)) for (const b of list) push(Number(i), b.box);
    return map;
  }, [included, manual]);
  const manualCount = Object.values(manual).reduce((n, l) => n + l.length, 0);
  const badges = useMemo(() => {
    const m = new Map<number, number>();
    for (const m2 of included) m.set(m2.page - 1, (m.get(m2.page - 1) ?? 0) + 1);
    for (const [i, l] of Object.entries(manual))
      m.set(Number(i), (m.get(Number(i)) ?? 0) + l.length);
    return m;
  }, [included, manual]);

  const apply = async () => {
    if (!doc || !pages) return;
    if (boxesByPage.size === 0) {
      setError("Marque pelo menos um dado encontrado ou desenhe uma tarja na página.");
      return;
    }
    const ac = new AbortController();
    abortRef.current = ac;
    setRunning(true);
    setError(null);
    setProgress({ f: 0, label: "Preparando…" });
    try {
      const bytes = await readBytes(file.file);
      const total = boxesByPage.size;
      const raster = await rasterizeRedacted(
        doc,
        boxesByPage,
        pages.map((p) => ({ width: p.width, height: p.height })),
        Number(dpi),
        {
          signal: ac.signal,
          onProgress: (d, t) =>
            setProgress({ f: 0.05 + 0.65 * (d / t), label: `Tarjando página ${d} de ${t}…` }),
        },
      );
      setProgress({ f: 0.72, label: "Montando o PDF e removendo metadados…" });
      const rep = await applyRedaction(bytes, raster, { name: file.name, signal: ac.signal });
      setProgress({ f: 0.85, label: "Verificando o resultado…" });
      const texts = await pageTextsOf(rep.bytes, ac.signal);
      const kept = matches.filter((m) => excluded.has(m.id));
      const report = verifyRedaction({
        pageTexts: texts,
        redactedPages: rep.redactedPages,
        redacted: included,
        kept,
      });
      if (ac.signal.aborted) return;
      if (!report.ok) {
        const left = report.leftovers.map(
          (l) => `${KIND_LABEL[l.kind]} “${l.value}” (pág. ${l.pages.join(", ")})`,
        );
        throw new UserError(
          `A verificação falhou e o arquivo NÃO foi gerado: ${
            left.length
              ? `ainda aparece no texto: ${left.slice(0, 5).join("; ")}${left.length > 5 ? "…" : ""}.`
              : `as páginas ${report.pagesWithText.join(", ")} ainda têm texto.`
          } Marque também essas ocorrências (ou desenhe tarjas nas páginas indicadas) e tente de novo.`,
          "REDACTION_NOT_VERIFIED",
        );
      }
      const removedBits = [
        rep.removed.metadata ? "metadados" : null,
        rep.removed.attachments ? plural(rep.removed.attachments, "anexo", "anexos") : null,
        rep.removed.javascript ? "JavaScript" : null,
        rep.removed.formFields ? "formulário" : null,
        rep.removed.outline ? "marcadores" : null,
        rep.removed.annotations
          ? plural(
              rep.removed.annotations,
              "anotação das páginas tarjadas",
              "anotações das páginas tarjadas",
            )
          : null,
      ].filter(Boolean) as string[];
      const pagesLabel = rep.redactedPages.join(", ");
      complete({
        message: "PDF tarjado e verificado",
        files: [
          {
            name: outputName(file.name, "tarjado", "pdf"),
            blob: blobFrom(rep.bytes, "pdf"),
            note: `${plural(rep.redactedPages.length, "página tarjada", "páginas tarjadas")} · ${formatBytes(rep.bytes.length)}`,
          },
        ],
        stats: [
          { label: "Dados tarjados", value: String(included.length), tone: "good" },
          ...(manualCount ? [{ label: "Tarjas manuais", value: String(manualCount) }] : []),
          {
            label: rep.redactedPages.length === 1 ? "Página tarjada" : "Páginas tarjadas",
            value: pagesLabel,
          },
          { label: "Resolução", value: `${dpi} DPI` },
        ],
        warnings: [
          `As páginas tarjadas (${pagesLabel}) viraram imagem: o texto delas não pode mais ser selecionado, copiado ou pesquisado. As outras páginas mantêm o conteúdo original.`,
          ...(kept.length
            ? [
                `${plural(kept.length, "ocorrência desmarcada foi mantida", "ocorrências desmarcadas foram mantidas")} no arquivo, como você escolheu.`,
              ]
            : []),
          "Confira o arquivo antes de enviar: a detecção automática não lê texto dentro de imagens (como documentos escaneados ou fotos).",
        ],
        extra: (
          <p
            className="flex items-start gap-2 rounded-2xl border border-primary/40 bg-secondary p-4 text-sm"
            data-testid="redact-verified"
          >
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Verificado: lemos o texto do PDF final{" "}
              {report.checked === 0
                ? "e as páginas tarjadas não têm mais texto."
                : report.checked === 1
                  ? "e o dado tarjado não aparece mais; as páginas tarjadas não têm mais texto."
                  : `e nenhum dos ${report.checked} dados tarjados aparece mais; as páginas tarjadas não têm mais texto.`}
              {removedBits.length > 0 && ` Também removemos: ${removedBits.join(", ")}.`}
            </span>
          </p>
        ),
      });
    } catch (e) {
      if (ac.signal.aborted) {
        setRunning(false);
        return;
      }
      console.error(e);
      setError(toUserMessage(e));
      setRunning(false);
    }
  };

  if (file.encrypted || locked)
    return (
      <div className="space-y-4 rounded-3xl border bg-card p-6 text-center">
        <Lock className="mx-auto h-8 w-8 text-warning" aria-hidden="true" />
        <p className="font-medium">“{file.name}” está protegido por senha ou tem restrições.</p>
        <p className="text-sm text-muted-foreground">
          Remova a proteção com a ferramenta{" "}
          <Link
            to="/$toolId"
            params={{ toolId: "desbloquear-pdf" }}
            className="text-primary underline"
          >
            Desbloquear PDF
          </Link>{" "}
          e depois volte aqui para tarjar.
        </p>
        <Button type="button" variant="outline" className="min-h-11" onClick={reset}>
          Escolher outro arquivo
        </Button>
      </div>
    );

  if (running)
    return (
      <ProgressPanel
        fraction={progress.f}
        label={progress.label}
        onCancel={() => abortRef.current?.abort()}
      />
    );

  const failed = docError || loadError;
  if (failed)
    return (
      <div
        className="space-y-4 rounded-3xl border bg-card p-6 text-center"
        role="alert"
        data-testid="error"
      >
        <p>{failed}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={reset}>
          Escolher outro arquivo
        </Button>
      </div>
    );

  if (!doc || !pages)
    return (
      <div
        className="flex h-64 items-center justify-center rounded-3xl border bg-card text-sm text-muted-foreground"
        aria-live="polite"
      >
        <ScanSearch className="mr-2 h-5 w-5 animate-pulse" aria-hidden="true" /> Lendo o texto do
        PDF…
      </div>
    );

  const page = pages[pageIndex];
  const pageManual = manual[pageIndex] ?? [];
  const pageMatches = matches.filter((m) => m.page === pageIndex + 1);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div ref={viewerRef} className="min-w-0 space-y-3 rounded-3xl border bg-card p-3 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 truncate text-sm font-medium" title={file.name}>
              {file.name}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={drawMode ? "default" : "outline"}
                className="min-h-11"
                aria-pressed={drawMode}
                onClick={() => setDrawMode((d) => !d)}
                data-testid="draw-mode"
              >
                {drawMode ? (
                  <SquareDashed className="mr-2 h-4 w-4" aria-hidden="true" />
                ) : (
                  <MousePointer2 className="mr-2 h-4 w-4" aria-hidden="true" />
                )}
                {drawMode ? "Desenhando tarjas" : "Desenhar tarja"}
              </Button>
              {pageManual.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setManual((m) => ({ ...m, [pageIndex]: [] }))}
                >
                  <Eraser className="mr-2 h-4 w-4" aria-hidden="true" /> Limpar desta página
                </Button>
              )}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {drawMode
              ? "Arraste sobre a página para cobrir uma área. Toque numa tarja desenhada para selecioná-la e removê-la; toque num dado detectado para mantê-lo ou tarjá-lo."
              : "Com o mouse você pode desenhar sempre. No celular, ative “Desenhar tarja” para arrastar sobre a página sem rolar a tela."}
          </p>
          <RedactViewer
            key={pageIndex}
            doc={doc}
            page={page}
            index={pageIndex}
            matches={pageMatches}
            excluded={excluded}
            manual={pageManual}
            drawMode={drawMode}
            onAdd={(b) =>
              setManual((m) => ({
                ...m,
                [pageIndex]: [...(m[pageIndex] ?? []), { id: newBoxId(), box: b }],
              }))
            }
            onRemove={(id) =>
              setManual((m) => ({
                ...m,
                [pageIndex]: (m[pageIndex] ?? []).filter((x) => x.id !== id),
              }))
            }
            onToggleMatch={toggle}
          />
          {pageManual.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Tarjas desenhadas nesta página">
              {pageManual.map((m, i) => (
                <li key={m.id}>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    onClick={() =>
                      setManual((s) => ({
                        ...s,
                        [pageIndex]: (s[pageIndex] ?? []).filter((x) => x.id !== m.id),
                      }))
                    }
                    aria-label={`Remover tarja desenhada ${i + 1}`}
                    data-testid="remove-box"
                  >
                    <Trash2 className="mr-1 h-4 w-4" aria-hidden="true" /> Tarja {i + 1}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <PageNav
            file={file}
            count={pages.length}
            index={pageIndex}
            onChange={setPageIndex}
            badges={badges}
          />
        </div>

        <aside className="min-w-0 rounded-3xl border bg-card p-5" data-testid="options">
          <DetectPanel
            value={detect}
            onChange={setDetect}
            termsInput={termsInput}
            onTermsInput={setTermsInput}
            matches={matches}
            excluded={excluded}
            onToggle={toggle}
            onSetMany={setMany}
            onGoTo={goTo}
            noText={noText}
          />
        </aside>
      </div>

      <div className="space-y-4 rounded-3xl border bg-card p-5">
        <OptionChoices<Dpi>
          label="Resolução das páginas tarjadas"
          value={dpi}
          onChange={setDpi}
          columns={3}
          choices={[
            { value: "150", label: "150 DPI", description: "Arquivo menor; bom para ler na tela." },
            {
              value: "200",
              label: "200 DPI",
              description: "Equilíbrio entre nitidez e tamanho.",
              badge: "recomendado",
            },
            { value: "300", label: "300 DPI", description: "Melhor para imprimir; arquivo maior." },
          ]}
        />
        <p className="text-sm text-muted-foreground">
          Cada página com tarja vira uma imagem do mesmo tamanho, com as áreas pintadas de preto: o
          conteúdo por baixo deixa de existir no arquivo (não é só coberto). O texto dessa página
          deixa de ser selecionável. Páginas sem tarja mantêm o conteúdo original. Metadados,
          anexos, JavaScript, marcadores e o formulário interativo do documento também são
          removidos.
        </p>
        {error && (
          <p
            role="alert"
            className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm"
            data-testid="error"
          >
            {error}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            size="lg"
            className="min-h-12 w-full sm:w-auto"
            onClick={() => void apply()}
            disabled={boxesByPage.size === 0}
            data-testid="run"
          >
            <ShieldCheck className="mr-2 h-5 w-5" aria-hidden="true" />
            Tarjar {boxesByPage.size > 0 ? plural(boxesByPage.size, "página", "páginas") : "PDF"}
          </Button>
          <Button type="button" variant="ghost" className="min-h-11" onClick={reset}>
            Escolher outro arquivo
          </Button>
          <p
            className="text-sm text-muted-foreground sm:ml-auto"
            aria-live="polite"
            data-testid="redact-summary"
          >
            {plural(included.length, "dado marcado", "dados marcados")}
            {manualCount ? ` + ${plural(manualCount, "tarja desenhada", "tarjas desenhadas")}` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}

const mod: ToolModule<Record<string, never>> = {
  defaultOptions: {},
  actionLabel: "Tarjar PDF",
  Workspace: RedactWorkspace,
};

export default mod;
