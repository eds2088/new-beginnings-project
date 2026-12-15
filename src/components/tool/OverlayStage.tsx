/**
 * Visualizador de página + camada de objetos (editor e assinatura).
 *
 * - A página é renderizada com pdf.js num canvas (nitidez pela densidade de pixels da tela).
 * - Os objetos são desenhados num SVG com viewBox em pontos PDF "visuais" (origem no topo,
 *   já considerando /Rotate e CropBox — o mesmo sistema de src/engine/overlay.ts), então
 *   o que se vê na tela é exatamente o que vai para o PDF.
 * - Selecionar, mover e redimensionar com eventos de ponteiro (mouse, toque e caneta).
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  TEXT_ASCENT,
  TEXT_LINE_HEIGHT,
  arrowGeometry,
  markPath,
  markStrokeWidth,
  objectBounds,
  resizeObject,
  smoothPath,
  textLines,
  translateObject,
  type Box,
  type MeasureText,
  type OverlayObject,
  type Pt,
} from "@/engine/overlay";
import type { InputFile } from "@/tools/types";
import { getPreviewDoc } from "./pdf-preview";
import { PageThumb } from "./PageThumb";
import { toUserMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

export interface PageSize {
  width: number;
  height: number;
}

// ───────────────────────── documento e tamanhos ─────────────────────────

export function usePdfDoc(file: InputFile): {
  doc: PDFDocumentProxy | null;
  error: string | null;
} {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setDoc(null);
    setError(null);
    if (file.encrypted) return;
    getPreviewDoc(file.id, file.file)
      .then((d) => alive && setDoc(d))
      .catch((e) => alive && setError(toUserMessage(e)));
    return () => {
      alive = false;
    };
  }, [file]);
  return { doc, error };
}

/** Tamanho visual (pontos, já girado) de uma página (0-based). */
export function usePageSize(doc: PDFDocumentProxy | null, index: number): PageSize | null {
  const [size, setSize] = useState<{ i: number; s: PageSize } | null>(null);
  useEffect(() => {
    if (!doc) return;
    let alive = true;
    void doc.getPage(index + 1).then((p) => {
      const v = p.getViewport({ scale: 1 });
      if (alive) setSize({ i: index, s: { width: v.width, height: v.height } });
    });
    return () => {
      alive = false;
    };
  }, [doc, index]);
  return size && size.i === index ? size.s : null;
}

/** Largura disponível do elemento (atualiza ao girar o celular / redimensionar). */
export function useElementWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

// ───────────────────────── medição de texto ─────────────────────────

let measureCtx: CanvasRenderingContext2D | null = null;
export const TEXT_FONT_FAMILY = "Helvetica, Arial, 'Liberation Sans', sans-serif";

/** Mede com a fonte da tela (Helvetica/Arial têm as mesmas larguras). */
export const measureText: MeasureText = (line, size, bold) => {
  if (typeof document === "undefined") return line.length * size * 0.55;
  if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
  if (!measureCtx) return line.length * size * 0.55;
  measureCtx.font = `${bold ? "bold " : ""}100px ${TEXT_FONT_FAMILY}`;
  return (measureCtx.measureText(line).width / 100) * size;
};

// ───────────────────────── página renderizada ─────────────────────────

function PageCanvas({
  doc,
  index,
  scale,
  size,
}: {
  doc: PDFDocumentProxy;
  index: number;
  scale: number;
  size: PageSize;
}) {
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
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        let s = scale * dpr;
        const maxPx = 12_000_000;
        if (size.width * s * size.height * s > maxPx)
          s *= Math.sqrt(maxPx / (size.width * s * size.height * s));
        const viewport = page.getViewport({ scale: s });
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
    }, 60);
    return () => {
      alive = false;
      clearTimeout(timer);
      task?.cancel();
    };
  }, [doc, index, scale, size.width, size.height]);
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

// ───────────────────────── objetos em SVG ─────────────────────────

export interface ImageRef {
  url: string;
}

export function ObjectShape({
  o,
  images,
  editorHints = false,
}: {
  o: OverlayObject;
  images: Record<string, ImageRef | undefined>;
  editorHints?: boolean;
}) {
  switch (o.type) {
    case "text": {
      const lines = textLines(o.text);
      return (
        <text
          fill={o.color}
          fontSize={o.size}
          fontWeight={o.bold ? 700 : 400}
          fontFamily={TEXT_FONT_FAMILY}
          textAnchor={o.align === "center" ? "middle" : "start"}
          style={{ whiteSpace: "pre" }}
        >
          {lines.map((l, i) => (
            <tspan key={i} x={o.x} y={o.y + o.size * (TEXT_ASCENT + i * TEXT_LINE_HEIGHT)}>
              {l || " "}
            </tspan>
          ))}
        </text>
      );
    }
    case "stroke":
      return (
        <path
          d={smoothPath(o.points)}
          fill="none"
          stroke={o.color}
          strokeWidth={o.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity={o.opacity ?? 1}
          style={o.highlight ? { mixBlendMode: "multiply" } : undefined}
        />
      );
    case "rect":
    case "ellipse": {
      const common = {
        fill: o.fill ?? "none",
        fillOpacity: o.fill ? (o.fillOpacity ?? 1) : undefined,
        stroke: o.strokeWidth > 0 && o.stroke ? o.stroke : "none",
        strokeWidth: o.strokeWidth,
        style: o.highlight ? { mixBlendMode: "multiply" as const } : undefined,
      };
      return (
        <g>
          {o.type === "rect" ? (
            <rect x={o.x} y={o.y} width={o.w} height={o.h} {...common} />
          ) : (
            <ellipse cx={o.x + o.w / 2} cy={o.y + o.h / 2} rx={o.w / 2} ry={o.h / 2} {...common} />
          )}
          {editorHints && o.whiteout && (
            <rect
              x={o.x}
              y={o.y}
              width={o.w}
              height={o.h}
              fill="none"
              stroke="#94a3b8"
              strokeWidth={0.6}
              strokeDasharray="3 2"
            />
          )}
        </g>
      );
    }
    case "line": {
      const arrow = o.arrow ? arrowGeometry(o) : null;
      const [a, b] = arrow
        ? arrow.shaft
        : [
            { x: o.x1, y: o.y1 },
            { x: o.x2, y: o.y2 },
          ];
      return (
        <g>
          <line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={o.color}
            strokeWidth={o.width}
            strokeLinecap="round"
          />
          {arrow && (
            <polygon points={arrow.head.map((p) => `${p.x},${p.y}`).join(" ")} fill={o.color} />
          )}
        </g>
      );
    }
    case "mark":
      return (
        <path
          d={markPath(o.kind, o.x, o.y, o.size)}
          fill="none"
          stroke={o.color}
          strokeWidth={markStrokeWidth(o.size)}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case "image": {
      const img = images[o.imageId];
      if (!img) return null;
      return (
        <image href={img.url} x={o.x} y={o.y} width={o.w} height={o.h} preserveAspectRatio="none" />
      );
    }
  }
}

// ───────────────────────── palco interativo ─────────────────────────

type Drag =
  | { kind: "move"; id: string; start: Pt; orig: OverlayObject; moved: boolean; pointerId: number }
  | {
      kind: "resize";
      id: string;
      start: Pt;
      orig: OverlayObject;
      box: Box;
      pointerId: number;
    }
  | { kind: "draw"; pointerId: number };

export interface OverlayStageProps {
  doc: PDFDocumentProxy;
  pageIndex: number;
  size: PageSize;
  /** pixels CSS por ponto PDF */
  scale: number;
  objects: OverlayObject[];
  images: Record<string, ImageRef | undefined>;
  selectedId: string | null;
  /** modo selecionar/mover */
  interactive: boolean;
  /** ferramenta de desenho ativa (toque não rola a página) */
  drawing: boolean;
  /** objeto em construção (traço, retângulo…) */
  draft?: OverlayObject | null;
  hiddenId?: string | null;
  onSelect?: (id: string | null) => void;
  /** segundo toque num objeto já selecionado (ex.: editar texto) */
  onActivate?: (id: string) => void;
  onChange?: (next: OverlayObject, final: boolean) => void;
  onDrawStart?: (pt: Pt) => void;
  onDrawMove?: (pts: Pt[]) => void;
  onDrawEnd?: (pt: Pt) => void;
  /** toque no fundo no modo selecionar */
  onBackgroundTap?: (pt: Pt) => void;
  lockAspect?: (o: OverlayObject) => boolean;
  label?: string;
  children?: ReactNode;
}

export function OverlayStage({
  doc,
  pageIndex,
  size,
  scale,
  objects,
  images,
  selectedId,
  interactive,
  drawing,
  draft,
  hiddenId,
  onSelect,
  onActivate,
  onChange,
  onDrawStart,
  onDrawMove,
  onDrawEnd,
  onBackgroundTap,
  lockAspect,
  label,
  children,
}: OverlayStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const last = useRef<OverlayObject | null>(null);
  const W = size.width * scale;
  const H = size.height * scale;

  const toPt = useCallback(
    (e: { clientX: number; clientY: number }): Pt => {
      const r = stageRef.current!.getBoundingClientRect();
      return {
        x: Math.min(size.width, Math.max(0, (e.clientX - r.left) / scale)),
        y: Math.min(size.height, Math.max(0, (e.clientY - r.top) / scale)),
      };
    },
    [scale, size.width, size.height],
  );

  const capture = (e: React.PointerEvent) => {
    try {
      stageRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* ponteiro já liberado */
    }
  };

  const onStagePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (drag.current) return;
    if (drawing && onDrawStart) {
      e.preventDefault();
      capture(e);
      drag.current = { kind: "draw", pointerId: e.pointerId };
      onDrawStart(toPt(e));
      return;
    }
    if (interactive) {
      onSelect?.(null);
      onBackgroundTap?.(toPt(e));
    }
  };

  const startObjectDrag = (e: React.PointerEvent, o: OverlayObject, resize: boolean) => {
    if (!interactive || drawing) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();
    e.preventDefault();
    capture(e);
    const start = toPt(e);
    last.current = null;
    if (resize) {
      drag.current = {
        kind: "resize",
        id: o.id,
        start,
        orig: o,
        box: objectBounds(o, measureText),
        pointerId: e.pointerId,
      };
    } else {
      const wasSelected = selectedId === o.id;
      drag.current = {
        kind: "move",
        id: o.id,
        start,
        orig: o,
        moved: false,
        pointerId: e.pointerId,
      };
      if (!wasSelected) onSelect?.(o.id);
      else (drag.current as { reactivate?: boolean }).reactivate = true;
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (d.kind === "draw") {
      const native = e.nativeEvent as PointerEvent;
      const evs =
        typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [];
      onDrawMove?.((evs.length ? evs : [native]).map(toPt));
      return;
    }
    const p = toPt(e);
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    if (d.kind === "move") {
      if (!d.moved && Math.hypot(dx, dy) * scale < 3) return;
      d.moved = true;
      const b = objectBounds(d.orig, measureText);
      // mantém o objeto dentro da página
      const cdx = Math.min(size.width - b.x - Math.min(b.w, 8), Math.max(-b.x - b.w + 8, dx));
      const cdy = Math.min(size.height - b.y - Math.min(b.h, 8), Math.max(-b.y - b.h + 8, dy));
      last.current = translateObject(d.orig, cdx, cdy);
      onChange?.(last.current, false);
    } else {
      const b = d.box;
      let w = Math.max(6, b.w + dx);
      let h = Math.max(6, b.h + dy);
      if (lockAspect?.(d.orig) && b.w > 0 && b.h > 0) {
        const k = Math.max(w / b.w, h / b.h);
        w = Math.max(6, b.w * k);
        h = Math.max(6, b.h * k);
      }
      last.current = resizeObject(d.orig, b, { x: b.x, y: b.y, w, h });
      onChange?.(last.current, false);
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    if (d.kind === "draw") {
      onDrawEnd?.(toPt(e));
      return;
    }
    if (last.current) onChange?.(last.current, true);
    else if (d.kind === "move" && (d as { reactivate?: boolean }).reactivate) onActivate?.(d.id);
    last.current = null;
  };

  const onPointerCancel = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    if (d.kind === "draw") {
      drag.current = null;
      onDrawEnd?.(toPt(e));
      return;
    }
    onPointerUp(e);
  };

  const selected = objects.find((o) => o.id === selectedId) ?? null;
  const selBox = selected ? objectBounds(selected, measureText) : null;
  const handle = 22 / scale;
  const minHit = 30 / scale;

  return (
    <div
      ref={stageRef}
      className="relative mx-auto select-none bg-white shadow-[var(--shadow-card)]"
      style={{ width: W, height: H, touchAction: drawing ? "none" : "auto" }}
      onPointerDown={onStagePointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      role="group"
      aria-label={label ?? `Página ${pageIndex + 1}`}
      data-testid="overlay-stage"
      data-page={pageIndex}
      data-scale={scale}
    >
      <PageCanvas doc={doc} index={pageIndex} scale={scale} size={size} />
      <svg
        className="absolute inset-0 h-full w-full overflow-visible"
        viewBox={`0 0 ${size.width} ${size.height}`}
        width={W}
        height={H}
        aria-hidden="true"
      >
        {objects.map((o) =>
          o.id === hiddenId ? null : (
            <g key={o.id} data-object={o.type}>
              <ObjectShape o={o} images={images} editorHints />
            </g>
          ),
        )}
        {draft && <ObjectShape o={draft} images={images} editorHints />}
        {interactive &&
          !drawing &&
          objects.map((o) => {
            if (o.id === hiddenId) return null;
            const b = objectBounds(o, measureText);
            const w = Math.max(b.w, minHit);
            const h = Math.max(b.h, minHit);
            return (
              <rect
                key={`hit-${o.id}`}
                x={b.x - (w - b.w) / 2}
                y={b.y - (h - b.h) / 2}
                width={w}
                height={h}
                fill="transparent"
                style={{ cursor: "move", touchAction: "none", pointerEvents: "all" }}
                onPointerDown={(e) => startObjectDrag(e, o, false)}
                data-testid="overlay-hit"
                data-id={o.id}
              />
            );
          })}
        {interactive && !drawing && selected && selBox && (
          <g>
            <rect
              x={selBox.x - 2 / scale}
              y={selBox.y - 2 / scale}
              width={selBox.w + 4 / scale}
              height={selBox.h + 4 / scale}
              fill="none"
              stroke="#0B7A55"
              strokeWidth={1.5 / scale}
              strokeDasharray={`${5 / scale} ${3 / scale}`}
              pointerEvents="none"
            />
            <circle
              cx={selBox.x + selBox.w}
              cy={selBox.y + selBox.h}
              r={7 / scale}
              fill="#ffffff"
              stroke="#0B7A55"
              strokeWidth={2 / scale}
              pointerEvents="none"
            />
            <rect
              x={selBox.x + selBox.w - handle}
              y={selBox.y + selBox.h - handle}
              width={handle * 2}
              height={handle * 2}
              fill="transparent"
              style={{ cursor: "nwse-resize", touchAction: "none", pointerEvents: "all" }}
              onPointerDown={(e) => startObjectDrag(e, selected, true)}
              data-testid="resize-handle"
            />
          </g>
        )}
      </svg>
      {children}
    </div>
  );
}

// ───────────────────────── navegação de páginas ─────────────────────────

export function PageNav({
  file,
  count,
  index,
  onChange,
  badges,
}: {
  file: InputFile;
  count: number;
  index: number;
  onChange: (i: number) => void;
  /** número de itens por página (mostra um selo na miniatura) */
  badges?: Map<number, number>;
}) {
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>(`[data-thumb="${index}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [index]);
  if (count <= 1) return null;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border bg-background disabled:opacity-40"
          onClick={() => onChange(index - 1)}
          disabled={index <= 0}
          aria-label="Página anterior"
          data-testid="page-prev"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <span
          className="min-w-28 text-center text-sm tabular-nums"
          aria-live="polite"
          data-testid="page-indicator"
        >
          Página {index + 1} de {count}
        </span>
        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border bg-background disabled:opacity-40"
          onClick={() => onChange(index + 1)}
          disabled={index >= count - 1}
          aria-label="Próxima página"
          data-testid="page-next"
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div
        ref={stripRef}
        className="flex gap-2 overflow-x-auto pb-2 [scrollbar-width:thin]"
        role="list"
        aria-label="Miniaturas das páginas"
      >
        {Array.from({ length: count }, (_, i) => (
          <div role="listitem" key={i} className="shrink-0">
            <button
              type="button"
              data-thumb={i}
              onClick={() => onChange(i)}
              aria-label={`Ir para a página ${i + 1}`}
              aria-current={i === index ? "page" : undefined}
              className={cn(
                "relative block w-16 rounded-lg border-2 p-0.5 transition",
                i === index ? "border-primary" : "border-transparent hover:border-primary/40",
              )}
            >
              <PageThumb fileKey={file.id} blob={file.file} page={i + 1} width={64} />
              <span className="mt-0.5 block text-center text-[11px] tabular-nums">{i + 1}</span>
              {!!badges?.get(i) && (
                <span className="absolute right-0 top-0 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                  {badges.get(i)}
                </span>
              )}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
