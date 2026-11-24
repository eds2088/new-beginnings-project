import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Bold,
  CalendarDays,
  Check,
  Circle,
  Eraser,
  Highlighter,
  ImagePlus,
  Info,
  Minus,
  MousePointer2,
  MoveUpRight,
  Pen,
  Redo2,
  RotateCcw,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { ToolModule, WorkspaceProps } from "@/tools/types";
import {
  applyOverlay,
  formatDateBR,
  objectBounds,
  textLines,
  type OverlayImage,
  type OverlayObject,
  type Pt,
  type ShapeObj,
  type TextObj,
} from "@/engine/overlay";
import {
  OverlayStage,
  PageNav,
  TEXT_FONT_FAMILY,
  measureText,
  useElementWidth,
  usePageSize,
  usePdfDoc,
} from "@/components/tool/OverlayStage";
import { ProgressPanel } from "@/components/tool/ProgressPanel";
import { Button } from "@/components/ui/button";
import { blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { toUserMessage } from "@/lib/errors";
import { loadPlaceableImage, type PlaceableImage } from "@/lib/overlay-image";
import { cn } from "@/lib/utils";

// ───────────────────────── ferramentas ─────────────────────────

type ToolId =
  | "select"
  | "text"
  | "pen"
  | "highlight"
  | "rect"
  | "ellipse"
  | "line"
  | "arrow"
  | "whiteout"
  | "image"
  | "date"
  | "check"
  | "cross";

const TOOLS: { id: ToolId; label: string; icon: ReactNode }[] = [
  { id: "select", label: "Selecionar e mover", icon: <MousePointer2 /> },
  { id: "text", label: "Texto", icon: <Type /> },
  { id: "pen", label: "Caneta", icon: <Pen /> },
  { id: "highlight", label: "Marca-texto", icon: <Highlighter /> },
  { id: "rect", label: "Retângulo", icon: <Square /> },
  { id: "ellipse", label: "Elipse", icon: <Circle /> },
  { id: "line", label: "Linha", icon: <Minus /> },
  { id: "arrow", label: "Seta", icon: <MoveUpRight /> },
  { id: "whiteout", label: "Corretivo", icon: <Eraser /> },
  { id: "image", label: "Imagem", icon: <ImagePlus /> },
  { id: "date", label: "Data", icon: <CalendarDays /> },
  { id: "check", label: "Marcar ✓", icon: <Check /> },
  { id: "cross", label: "Marcar ✗", icon: <X /> },
];

const HINTS: Record<ToolId, string> = {
  select: "Toque em um item para selecionar. Arraste para mover e use o canto para redimensionar.",
  text: "Toque na página onde quer escrever e digite.",
  pen: "Desenhe à mão livre com o dedo, mouse ou caneta.",
  highlight: "Passe por cima do trecho que quer destacar.",
  rect: "Arraste para desenhar o retângulo (ou toque para um tamanho padrão).",
  ellipse: "Arraste para desenhar a elipse (ou toque para um tamanho padrão).",
  line: "Arraste do início ao fim da linha.",
  arrow: "Arraste do início até onde a seta deve apontar.",
  whiteout:
    "Arraste sobre a área a cobrir com branco. O corretivo só cobre: o conteúdo original continua no arquivo.",
  image: "Escolha uma imagem PNG ou JPG; depois arraste e redimensione.",
  date: `Toque na página para inserir a data de hoje (${formatDateBR()}).`,
  check: "Toque na página para marcar ✓.",
  cross: "Toque na página para marcar ✗.",
};

const COLORS = [
  { value: "#111827", label: "Preto" },
  { value: "#1d4ed8", label: "Azul" },
  { value: "#dc2626", label: "Vermelho" },
  { value: "#15803d", label: "Verde" },
  { value: "#7c3aed", label: "Roxo" },
];
const HL_COLORS = [
  { value: "#facc15", label: "Amarelo" },
  { value: "#4ade80", label: "Verde-claro" },
  { value: "#f472b6", label: "Rosa" },
  { value: "#60a5fa", label: "Azul-claro" },
];
const WIDTHS = [
  { value: 1.5, label: "Fina" },
  { value: 3, label: "Média" },
  { value: 6, label: "Grossa" },
];
const HL_WIDTHS = [
  { value: 10, label: "Fina" },
  { value: 16, label: "Média" },
  { value: 24, label: "Grossa" },
];
const FONT_SIZES = [8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 64];
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
const HL_OPACITY = 0.4;

interface Style {
  color: string;
  hlColor: string;
  width: number;
  hlWidth: number;
  fontSize: number;
  bold: boolean;
  hlMode: "stroke" | "rect";
}

const DEFAULT_STYLE: Style = {
  color: "#111827",
  hlColor: "#facc15",
  width: 3,
  hlWidth: 16,
  fontSize: 14,
  bold: false,
  hlMode: "stroke",
};

// ───────────────────────── histórico (desfazer/refazer) ─────────────────────────

interface Hist {
  present: OverlayObject[];
  past: OverlayObject[][];
  future: OverlayObject[][];
  /** estado antes de uma alteração em andamento (arrastar/redimensionar) */
  base: OverlayObject[] | null;
}

type Updater = (objs: OverlayObject[]) => OverlayObject[];
type Act =
  | { t: "commit"; f: Updater }
  | { t: "preview"; f: Updater }
  | { t: "undo" }
  | { t: "redo" };

function histReducer(s: Hist, a: Act): Hist {
  switch (a.t) {
    case "commit": {
      const next = a.f(s.present);
      const before = s.base ?? s.present;
      if (next === before) return { ...s, base: null, present: next };
      return { present: next, past: [...s.past, before].slice(-200), future: [], base: null };
    }
    case "preview":
      return { ...s, base: s.base ?? s.present, present: a.f(s.present) };
    case "undo":
      if (s.base) return { ...s, present: s.base, base: null };
      if (!s.past.length) return s;
      return {
        present: s.past[s.past.length - 1],
        past: s.past.slice(0, -1),
        future: [s.present, ...s.future],
        base: null,
      };
    case "redo":
      if (!s.future.length) return s;
      return {
        present: s.future[0],
        past: [...s.past, s.present],
        future: s.future.slice(1),
        base: null,
      };
  }
}

let idSeq = 0;
const newObjId = (p = "o") => `${p}${++idSeq}-${Math.random().toString(36).slice(2, 6)}`;

// ───────────────────────── propriedades de objetos ─────────────────────────

/** Qual painel de propriedades mostrar para um objeto. */
function kindOf(o: OverlayObject): ToolId {
  switch (o.type) {
    case "text":
      return "text";
    case "stroke":
      return o.highlight ? "highlight" : "pen";
    case "rect":
      return o.whiteout ? "whiteout" : o.highlight ? "highlight" : "rect";
    case "ellipse":
      return "ellipse";
    case "line":
      return o.arrow ? "arrow" : "line";
    case "image":
      return "image";
    case "mark":
      return o.kind === "check" ? "check" : "cross";
  }
}

function withColor(o: OverlayObject, color: string): OverlayObject {
  switch (o.type) {
    case "text":
    case "stroke":
    case "line":
    case "mark":
      return { ...o, color };
    case "rect":
    case "ellipse":
      if (o.whiteout) return o;
      return o.highlight ? { ...o, fill: color } : { ...o, stroke: color };
    default:
      return o;
  }
}

function withWidth(o: OverlayObject, width: number): OverlayObject {
  switch (o.type) {
    case "stroke":
    case "line":
      return { ...o, width };
    case "rect":
    case "ellipse":
      return o.whiteout || o.highlight ? o : { ...o, strokeWidth: width };
    default:
      return o;
  }
}

function colorOf(o: OverlayObject): string | null {
  switch (o.type) {
    case "text":
    case "stroke":
    case "line":
    case "mark":
      return o.color;
    case "rect":
    case "ellipse":
      return o.highlight ? o.fill : o.stroke;
    default:
      return null;
  }
}

function widthOf(o: OverlayObject): number | null {
  if (o.type === "stroke" || o.type === "line") return o.width;
  if (o.type === "rect" || o.type === "ellipse") return o.strokeWidth;
  return null;
}

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

function rectFrom(a: Pt, b: Pt) {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y),
  };
}

// ───────────────────────── controles ─────────────────────────

function ToolButton({
  active,
  label,
  icon,
  onClick,
  testId,
  disabled,
}: {
  active?: boolean;
  label: string;
  icon: ReactNode;
  onClick: () => void;
  testId: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      title={label}
      data-testid={testId}
      className={cn(
        "flex min-h-14 w-[72px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium leading-tight transition [&_svg]:h-5 [&_svg]:w-5",
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "text-foreground hover:bg-secondary disabled:opacity-40",
      )}
    >
      {icon}
      <span className="max-w-full truncate">
        {label.replace("Selecionar e mover", "Selecionar")}
      </span>
    </button>
  );
}

function Swatches({
  colors,
  value,
  onChange,
  label,
}: {
  colors: { value: string; label: string }[];
  value: string | null;
  onChange: (c: string) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {colors.map((c) => (
        <button
          key={c.value}
          type="button"
          role="radio"
          aria-checked={value?.toLowerCase() === c.value}
          aria-label={c.label}
          title={c.label}
          data-testid={`color-${c.value.slice(1)}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(c.value)}
          className={cn(
            "flex h-11 w-11 items-center justify-center rounded-full border-2",
            value?.toLowerCase() === c.value ? "border-primary" : "border-transparent",
          )}
        >
          <span
            className="h-7 w-7 rounded-full border border-black/10"
            style={{ background: c.value }}
          />
        </button>
      ))}
      <label
        className="relative flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 border-dashed"
        title="Outra cor"
      >
        <span className="sr-only">Outra cor</span>
        <input
          type="color"
          value={value ?? "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-7 cursor-pointer rounded-full border-0 bg-transparent p-0"
        />
      </label>
    </div>
  );
}

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  testId,
}: {
  label: string;
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  testId?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1"
      data-testid={testId}
    >
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(o.value)}
          className={cn(
            "min-h-11 rounded-lg px-3 text-sm font-medium",
            value === o.value ? "bg-background shadow-sm" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ───────────────────────── workspace ─────────────────────────

interface EditingText {
  obj: TextObj;
  isNew: boolean;
}

function EditorWorkspace({ files, reset, complete }: WorkspaceProps) {
  const input = files[0];
  const { doc, error: docError } = usePdfDoc(input);
  const [pageIndex, setPageIndex] = useState(0);
  const size = usePageSize(doc, pageIndex);
  const [hist, dispatch] = useReducer(histReducer, {
    present: [],
    past: [],
    future: [],
    base: null,
  });
  const objects = hist.present;
  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const [images, setImages] = useState<Record<string, PlaceableImage>>({});
  const [tool, setTool] = useState<ToolId>("select");
  const [style, setStyle] = useState<Style>(DEFAULT_STYLE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditingState] = useState<EditingText | null>(null);
  const editingRef = useRef<EditingText | null>(null);
  const [draft, setDraftState] = useState<OverlayObject | null>(null);
  const draftRef = useRef<{ obj: OverlayObject; start: Pt } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [viewerRef, viewerWidth] = useElementWidth<HTMLDivElement>();
  const [saving, setSaving] = useState<{ f: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pendingImagePt = useRef<Pt | null>(null);

  const setEditing = (e: EditingText | null) => {
    editingRef.current = e;
    setEditingState(e);
  };
  const setDraft = (d: { obj: OverlayObject; start: Pt } | null) => {
    draftRef.current = d;
    setDraftState(d?.obj ?? null);
  };

  // libera as imagens ao sair
  const imagesRef = useRef(images);
  imagesRef.current = images;
  useEffect(
    () => () => {
      for (const im of Object.values(imagesRef.current)) URL.revokeObjectURL(im.url);
    },
    [],
  );

  const numPages = doc?.numPages ?? input.pageCount ?? 1;
  const scale = size && viewerWidth > 0 ? (Math.min(viewerWidth, 900) / size.width) * zoom : 0;
  const pageObjects = useMemo(
    () => objects.filter((o) => o.page === pageIndex),
    [objects, pageIndex],
  );
  const selected = objects.find((o) => o.id === selectedId) ?? null;
  const badges = useMemo(() => {
    const m = new Map<number, number>();
    for (const o of objects) m.set(o.page, (m.get(o.page) ?? 0) + 1);
    return m;
  }, [objects]);
  const imageRefs = useMemo(
    () => Object.fromEntries(Object.entries(images).map(([k, v]) => [k, { url: v.url }])),
    [images],
  );

  const commit = useCallback((f: Updater) => dispatch({ t: "commit", f }), []);

  // ── texto em edição ──
  const commitEditing = useCallback(() => {
    const e = editingRef.current;
    if (!e) return;
    setEditing(null);
    const text = e.obj.text.replace(/\s+$/g, "");
    if (!text.trim()) {
      if (!e.isNew) commit((objs) => objs.filter((o) => o.id !== e.obj.id));
      setSelectedId(null);
      return;
    }
    const obj = { ...e.obj, text };
    if (e.isNew) commit((objs) => [...objs, obj]);
    else commit((objs) => objs.map((o) => (o.id === obj.id ? obj : o)));
    setSelectedId(obj.id);
  }, [commit]);

  const patchEditing = (f: (o: TextObj) => TextObj) => {
    const e = editingRef.current;
    if (e) setEditing({ ...e, obj: f(e.obj) });
  };

  const chooseTool = (t: ToolId) => {
    commitEditing();
    if (t === "image") {
      pendingImagePt.current = null;
      imageInputRef.current?.click();
      return;
    }
    setTool(t);
    if (t !== "select") setSelectedId(null);
  };

  const goToPage = (i: number) => {
    commitEditing();
    setSelectedId(null);
    setPageIndex(clamp(i, 0, numPages - 1));
  };

  // ── propriedades (aplicam no item selecionado e viram padrão da ferramenta) ──
  const ctxKind: ToolId = editing
    ? "text"
    : tool === "select" && selected
      ? kindOf(selected)
      : tool;
  const target = editing ? null : tool === "select" ? selected : null;

  const applyColor = (c: string) => {
    if (ctxKind === "highlight") setStyle((s) => ({ ...s, hlColor: c }));
    else setStyle((s) => ({ ...s, color: c }));
    if (editing) patchEditing((o) => ({ ...o, color: c }));
    else if (target) commit((objs) => objs.map((o) => (o.id === target.id ? withColor(o, c) : o)));
  };
  const applyWidth = (w: number) => {
    if (ctxKind === "highlight") setStyle((s) => ({ ...s, hlWidth: w }));
    else setStyle((s) => ({ ...s, width: w }));
    if (target) commit((objs) => objs.map((o) => (o.id === target.id ? withWidth(o, w) : o)));
  };
  const applyText = (p: { size?: number; bold?: boolean }) => {
    setStyle((s) => ({ ...s, fontSize: p.size ?? s.fontSize, bold: p.bold ?? s.bold }));
    const f = (o: TextObj): TextObj => ({ ...o, size: p.size ?? o.size, bold: p.bold ?? o.bold });
    if (editing) patchEditing(f);
    else if (target?.type === "text")
      commit((objs) => objs.map((o) => (o.id === target.id && o.type === "text" ? f(o) : o)));
  };
  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    commit((objs) => objs.filter((o) => o.id !== selectedId));
    setSelectedId(null);
  }, [commit, selectedId]);

  // ── atalhos de teclado ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        dispatch({ t: e.shiftKey ? "redo" : "undo" });
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        dispatch({ t: "redo" });
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        deleteSelected();
      } else if (e.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteSelected, selectedId]);

  // ── desenho ──
  const onDrawStart = (pt: Pt) => {
    commitEditing();
    if (!size) return;
    switch (tool) {
      case "text": {
        const obj: TextObj = {
          id: newObjId("t"),
          type: "text",
          page: pageIndex,
          x: clamp(pt.x, 0, size.width - 10),
          y: clamp(pt.y - style.fontSize * 0.6, 0, size.height - style.fontSize),
          text: "",
          size: style.fontSize,
          color: style.color,
          bold: style.bold,
        };
        setEditing({ obj, isNew: true });
        return;
      }
      case "date": {
        const text = formatDateBR();
        const obj: TextObj = {
          id: newObjId("d"),
          type: "text",
          page: pageIndex,
          x: clamp(pt.x, 0, size.width - 10),
          y: clamp(pt.y - style.fontSize * 0.6, 0, size.height - style.fontSize),
          text,
          size: style.fontSize,
          color: style.color,
          bold: style.bold,
        };
        commit((objs) => [...objs, obj]);
        return;
      }
      case "check":
      case "cross": {
        const s = 18;
        commit((objs) => [
          ...objs,
          {
            id: newObjId("m"),
            type: "mark",
            kind: tool,
            page: pageIndex,
            x: clamp(pt.x - s / 2, 0, size.width - s),
            y: clamp(pt.y - s / 2, 0, size.height - s),
            size: s,
            color: style.color,
          },
        ]);
        return;
      }
      case "pen":
        setDraft({
          start: pt,
          obj: {
            id: newObjId("s"),
            type: "stroke",
            page: pageIndex,
            points: [pt],
            color: style.color,
            width: style.width,
          },
        });
        return;
      case "highlight":
        if (style.hlMode === "stroke") {
          setDraft({
            start: pt,
            obj: {
              id: newObjId("h"),
              type: "stroke",
              page: pageIndex,
              points: [pt],
              color: style.hlColor,
              width: style.hlWidth,
              opacity: HL_OPACITY,
              highlight: true,
            },
          });
          return;
        }
        setDraft({ start: pt, obj: shapeAt(pt, pt) });
        return;
      case "rect":
      case "ellipse":
      case "whiteout":
        setDraft({ start: pt, obj: shapeAt(pt, pt) });
        return;
      case "line":
      case "arrow":
        setDraft({
          start: pt,
          obj: {
            id: newObjId("l"),
            type: "line",
            page: pageIndex,
            x1: pt.x,
            y1: pt.y,
            x2: pt.x,
            y2: pt.y,
            color: style.color,
            width: style.width,
            arrow: tool === "arrow",
          },
        });
        return;
      default:
        return;
    }
  };

  function shapeAt(a: Pt, b: Pt, id = newObjId("r")): ShapeObj {
    const r = rectFrom(a, b);
    const base = { id, page: pageIndex, ...r };
    if (tool === "whiteout")
      return {
        ...base,
        type: "rect",
        stroke: null,
        strokeWidth: 0,
        fill: "#ffffff",
        fillOpacity: 1,
        whiteout: true,
      };
    if (tool === "highlight")
      return {
        ...base,
        type: "rect",
        stroke: null,
        strokeWidth: 0,
        fill: style.hlColor,
        fillOpacity: HL_OPACITY,
        highlight: true,
      };
    return {
      ...base,
      type: tool === "ellipse" ? "ellipse" : "rect",
      stroke: style.color,
      strokeWidth: style.width,
      fill: null,
    };
  }

  const onDrawMove = (pts: Pt[]) => {
    const d = draftRef.current;
    if (!d || !pts.length) return;
    const o = d.obj;
    const last = pts[pts.length - 1];
    if (o.type === "stroke") setDraft({ ...d, obj: { ...o, points: [...o.points, ...pts] } });
    else if (o.type === "line") setDraft({ ...d, obj: { ...o, x2: last.x, y2: last.y } });
    else if (o.type === "rect" || o.type === "ellipse")
      setDraft({ ...d, obj: { ...o, ...rectFrom(d.start, last) } });
  };

  const onDrawEnd = (pt: Pt) => {
    const d = draftRef.current;
    setDraft(null);
    if (!d || !size) return;
    let o = d.obj;
    if (o.type === "stroke") {
      if (o.points.length === 1)
        o = { ...o, points: [o.points[0], { x: o.points[0].x + 0.5, y: o.points[0].y }] };
    } else if (o.type === "line") {
      const end = Math.hypot(pt.x - o.x1, pt.y - o.y1) >= 4 ? pt : { x: o.x2, y: o.y2 };
      o = { ...o, x2: end.x, y2: end.y };
      if (Math.hypot(o.x2 - o.x1, o.y2 - o.y1) < 4)
        o = { ...o, x2: Math.min(size.width, o.x1 + 100), y2: o.y1 };
    } else if (o.type === "rect" || o.type === "ellipse") {
      const r = rectFrom(d.start, pt);
      if (r.w < 4 && r.h < 4) {
        const [w, h] =
          tool === "whiteout"
            ? [140, 22]
            : tool === "highlight"
              ? [140, 14]
              : tool === "ellipse"
                ? [80, 80]
                : [120, 70];
        o = {
          ...o,
          x: clamp(d.start.x - w / 2, 0, size.width - w),
          y: clamp(d.start.y - h / 2, 0, size.height - h),
          w,
          h,
        };
      } else o = { ...o, ...r };
    }
    const done = o;
    commit((objs) => [...objs, done]);
  };

  // ── imagens ──
  const onImageFile = async (file: File | undefined) => {
    if (!file || !size) return;
    setError(null);
    try {
      const img = await loadPlaceableImage(file);
      const imageId = newObjId("img");
      setImages((m) => ({ ...m, [imageId]: img }));
      const aspect = img.width / Math.max(1, img.height);
      let w = Math.min(size.width * 0.4, img.width);
      let h = w / aspect;
      if (h > size.height * 0.5) {
        h = size.height * 0.5;
        w = h * aspect;
      }
      const c = pendingImagePt.current ?? { x: size.width / 2, y: size.height / 3 };
      const obj: OverlayObject = {
        id: newObjId("i"),
        type: "image",
        page: pageIndex,
        imageId,
        x: clamp(c.x - w / 2, 0, size.width - w),
        y: clamp(c.y - h / 2, 0, size.height - h),
        w,
        h,
      };
      commit((objs) => [...objs, obj]);
      setTool("select");
      setSelectedId(obj.id);
    } catch (e) {
      setError(toUserMessage(e));
    }
  };

  // ── salvar ──
  const save = async () => {
    commitEditing();
    // o commit acima é aplicado no próximo render; espera um ciclo
    await new Promise((r) => setTimeout(r, 0));
    const list = objectsRef.current;
    if (list.length === 0) {
      setError("Adicione pelo menos um item (texto, desenho, forma, imagem…) antes de salvar.");
      return;
    }
    const ac = new AbortController();
    abortRef.current = ac;
    setError(null);
    setSaving({ f: 0.05, label: "Aplicando as edições…" });
    try {
      const used = new Set(list.flatMap((o) => (o.type === "image" ? [o.imageId] : [])));
      const imgs: Record<string, OverlayImage> = {};
      for (const id of used)
        if (images[id]) imgs[id] = { bytes: images[id].bytes, format: images[id].format };
      const r = await applyOverlay(await readBytes(input.file), list, imgs, {
        name: input.name,
        signal: ac.signal,
        onProgress: (f) => setSaving({ f: 0.1 + f * 0.8, label: "Aplicando as edições…" }),
      });
      if (ac.signal.aborted) return;
      const whiteouts = list.filter((o) => o.type === "rect" && o.whiteout).length;
      complete({
        message: "PDF editado",
        files: [
          {
            name: outputName(input.name, "editado", "pdf"),
            blob: blobFrom(r.bytes, "pdf"),
            note: `${r.objectsDrawn} ${r.objectsDrawn === 1 ? "item adicionado" : "itens adicionados"}`,
          },
        ],
        stats: [
          { label: "Itens adicionados", value: String(r.objectsDrawn), tone: "good" },
          { label: "Páginas alteradas", value: `${r.pagesChanged} de ${numPages}` },
          { label: "Tamanho", value: formatBytes(r.bytes.length) },
        ],
        warnings: whiteouts
          ? [
              "O corretivo só cobre visualmente: o texto original continua no arquivo e pode ser copiado ou encontrado na busca. Para remover dados sensíveis de verdade, use a ferramenta Ocultar dados (tarjar).",
            ]
          : undefined,
      });
    } catch (e) {
      if (ac.signal.aborted) return;
      console.error(e);
      setError(toUserMessage(e));
    } finally {
      setSaving(null);
    }
  };

  // ───────── estados especiais ─────────
  if (input.encrypted)
    return (
      <Notice
        title="PDF protegido por senha"
        text="Remova a senha com a ferramenta Desbloquear PDF (você precisa saber a senha) e depois edite."
        onReset={reset}
      />
    );
  if (docError)
    return <Notice title="Não foi possível abrir o PDF" text={docError} onReset={reset} />;
  if (saving)
    return (
      <ProgressPanel
        fraction={saving.f}
        label={saving.label}
        onCancel={() => {
          abortRef.current?.abort();
          setSaving(null);
        }}
      />
    );

  const drawing = tool !== "select";
  const colorValue = editing
    ? editing.obj.color
    : target
      ? colorOf(target)
      : ctxKind === "highlight"
        ? style.hlColor
        : style.color;
  const widthValue = target
    ? widthOf(target)
    : ctxKind === "highlight"
      ? style.hlWidth
      : style.width;
  const textTarget = editing?.obj ?? (target?.type === "text" ? target : null);
  const showColor = !["select", "whiteout", "image"].includes(ctxKind);
  const showWidth =
    ["pen", "rect", "ellipse", "line", "arrow"].includes(ctxKind) ||
    (ctxKind === "highlight" && (target ? target.type === "stroke" : style.hlMode === "stroke"));
  const showText = ctxKind === "text" || ctxKind === "date";

  return (
    <div className="space-y-3">
      <p
        className="flex gap-2 rounded-2xl border bg-secondary/60 p-3 text-sm"
        data-testid="editor-notice"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          O editor <strong>adiciona</strong> textos, desenhos, formas e imagens por cima do PDF. Ele
          não altera o texto original no lugar; o corretivo apenas cobre o que está embaixo.
        </span>
      </p>

      {/* barra de ferramentas */}
      <div className="sticky top-16 z-30 rounded-2xl border bg-background/95 px-1 py-1 backdrop-blur">
        <div
          className="flex items-center gap-1 overflow-x-auto [scrollbar-width:thin]"
          role="toolbar"
          aria-label="Ferramentas de edição"
        >
          {TOOLS.map((t) => (
            <ToolButton
              key={t.id}
              label={t.label}
              icon={t.icon}
              active={tool === t.id}
              onClick={() => chooseTool(t.id)}
              testId={`tool-${t.id}`}
            />
          ))}
          <span className="mx-1 h-10 w-px shrink-0 bg-border" aria-hidden="true" />
          <ToolButton
            label="Desfazer"
            icon={<Undo2 />}
            onClick={() => {
              commitEditing();
              dispatch({ t: "undo" });
            }}
            disabled={!hist.past.length && !editing}
            testId="undo"
          />
          <ToolButton
            label="Refazer"
            icon={<Redo2 />}
            onClick={() => dispatch({ t: "redo" })}
            disabled={!hist.future.length}
            testId="redo"
          />
        </div>
      </div>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        aria-label="Escolher imagem para inserir"
        data-testid="image-input"
        onChange={(e) => {
          void onImageFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {/* propriedades */}
      <div
        className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2"
        data-testid="properties"
      >
        {ctxKind === "highlight" && !target && (
          <Segmented
            label="Formato do marca-texto"
            value={style.hlMode}
            options={[
              { value: "stroke", label: "Traço livre" },
              { value: "rect", label: "Retângulo" },
            ]}
            onChange={(hlMode) => setStyle((s) => ({ ...s, hlMode }))}
          />
        )}
        {showColor && (
          <Swatches
            label="Cor"
            colors={ctxKind === "highlight" ? HL_COLORS : COLORS}
            value={colorValue}
            onChange={applyColor}
          />
        )}
        {showWidth && (
          <Segmented
            label="Espessura"
            value={widthValue}
            options={ctxKind === "highlight" ? HL_WIDTHS : WIDTHS}
            onChange={applyWidth}
            testId="width"
          />
        )}
        {showText && (
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm font-medium">
              Tamanho
              <select
                className="h-11 rounded-xl border bg-background px-2 text-base"
                value={Math.round(textTarget?.size ?? style.fontSize)}
                onChange={(e) => applyText({ size: Number(e.target.value) })}
                data-testid="font-size"
              >
                {[...new Set([...FONT_SIZES, Math.round(textTarget?.size ?? style.fontSize)])]
                  .sort((a, b) => a - b)
                  .map((s) => (
                    <option key={s} value={s}>
                      {s} pt
                    </option>
                  ))}
              </select>
            </label>
            <button
              type="button"
              aria-pressed={textTarget?.bold ?? style.bold}
              aria-label="Negrito"
              title="Negrito"
              data-testid="bold"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyText({ bold: !(textTarget?.bold ?? style.bold) })}
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-xl border",
                (textTarget?.bold ?? style.bold) && "border-primary bg-secondary",
              )}
            >
              <Bold className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        )}
        {tool === "select" && selected && !editing && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={deleteSelected}
            data-testid="delete-object"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Excluir item
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite" data-testid="tool-hint">
        {tool === "select" && selected?.type === "text"
          ? "Toque de novo no texto selecionado para editar. Arraste para mover."
          : HINTS[tool]}
      </p>

      {/* página */}
      <div className="flex items-center justify-end gap-1">
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center rounded-full border disabled:opacity-40"
          onClick={() => setZoom((z) => ZOOMS[Math.max(0, ZOOMS.indexOf(z) - 1)])}
          disabled={zoom <= ZOOMS[0]}
          aria-label="Diminuir zoom"
          data-testid="zoom-out"
        >
          <ZoomOut className="h-5 w-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="h-11 min-w-24 rounded-full border px-3 text-sm tabular-nums"
          onClick={() => setZoom(1)}
          aria-label="Ajustar à largura"
          title="Ajustar à largura"
          data-testid="zoom-fit"
        >
          {zoom === 1 ? "Ajustar" : `${Math.round(zoom * 100)}%`}
        </button>
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center rounded-full border disabled:opacity-40"
          onClick={() => setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + 1)])}
          disabled={zoom >= ZOOMS[ZOOMS.length - 1]}
          aria-label="Aumentar zoom"
          data-testid="zoom-in"
        >
          <ZoomIn className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div ref={viewerRef} className="w-full">
        <div
          className={cn(
            "overflow-auto rounded-2xl bg-muted/60 p-0 sm:p-3",
            zoom > 1 && "max-h-[80vh]",
          )}
        >
          {doc && size && scale > 0 ? (
            <OverlayStage
              doc={doc}
              pageIndex={pageIndex}
              size={size}
              scale={scale}
              objects={pageObjects}
              images={imageRefs}
              selectedId={tool === "select" ? selectedId : null}
              interactive={tool === "select" && !editing}
              drawing={drawing}
              draft={draft}
              hiddenId={editing?.obj.id ?? null}
              onSelect={setSelectedId}
              onActivate={(id) => {
                const o = objectsRef.current.find((x) => x.id === id);
                if (o?.type === "text") setEditing({ obj: o, isNew: false });
              }}
              onChange={(next, final) =>
                dispatch({
                  t: final ? "commit" : "preview",
                  f: (objs) => objs.map((o) => (o.id === next.id ? next : o)),
                })
              }
              onDrawStart={onDrawStart}
              onDrawMove={onDrawMove}
              onDrawEnd={onDrawEnd}
              lockAspect={(o) => o.type === "image" || o.type === "mark"}
              label={`Página ${pageIndex + 1} de ${numPages}`}
            >
              {editing && (
                <TextEditor
                  editing={editing}
                  scale={scale}
                  maxWidth={size.width}
                  onChange={(text) => patchEditing((o) => ({ ...o, text }))}
                  onDone={commitEditing}
                />
              )}
            </OverlayStage>
          ) : (
            <div
              className="mx-auto aspect-[1/1.414] w-full max-w-[900px] animate-pulse rounded bg-muted"
              aria-label="Carregando página"
            />
          )}
        </div>
      </div>
      <PageNav
        file={input}
        count={numPages}
        index={pageIndex}
        onChange={goToPage}
        badges={badges}
      />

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
          type="button"
          size="lg"
          className="h-14 w-full max-w-md rounded-full text-lg font-semibold shadow-[var(--shadow-pop)] sm:shadow-[var(--shadow-card)]"
          onClick={() => void save()}
          data-testid="run"
        >
          Salvar PDF editado
        </Button>
        <p className="text-xs text-muted-foreground" data-testid="object-count">
          {objects.length === 0
            ? "Nenhum item adicionado ainda"
            : `${objects.length} ${objects.length === 1 ? "item adicionado" : "itens adicionados"}`}
        </p>
        <Button type="button" variant="ghost" size="sm" onClick={reset}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Escolher outro PDF
        </Button>
      </div>
    </div>
  );
}

function TextEditor({
  editing,
  scale,
  maxWidth,
  onChange,
  onDone,
}: {
  editing: EditingText;
  scale: number;
  maxWidth: number;
  onChange: (text: string) => void;
  onDone: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const o = editing.obj;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, [o.id]);
  const lines = textLines(o.text || " ");
  const textW = objectBounds({ ...o, text: o.text || "M" }, measureText).w;
  const left = o.x * scale;
  const width = Math.min(
    Math.max(textW * scale + o.size * scale, 140),
    Math.max(140, (maxWidth - o.x) * scale),
  );
  return (
    <textarea
      ref={ref}
      value={o.text}
      aria-label="Texto a inserir"
      placeholder="Digite aqui"
      data-testid="text-editor"
      rows={lines.length}
      spellCheck
      onChange={(e) => onChange(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onBlur={onDone}
      onKeyDown={(e) => {
        if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
          e.preventDefault();
          onDone();
        }
      }}
      className="absolute z-10 resize-none overflow-hidden rounded-sm border border-dashed border-primary bg-white/70 p-0 outline-none"
      style={{
        left,
        top: o.y * scale,
        width,
        fontSize: o.size * scale,
        lineHeight: 1.2,
        fontFamily: TEXT_FONT_FAMILY,
        fontWeight: o.bold ? 700 : 400,
        color: o.color,
        whiteSpace: "pre",
      }}
    />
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
  actionLabel: "Salvar PDF editado",
  Workspace: EditorWorkspace,
};

export default mod;
