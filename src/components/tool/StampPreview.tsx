/**
 * Prévias das ferramentas de carimbo (numerar páginas e marca d'água).
 * A marca d'água usa as mesmas funções de posicionamento do motor (stamp.ts),
 * então a prévia mostra a posição real numa página A4 em pé.
 */
import { useId } from "react";
import {
  placeAligned,
  placeCentered,
  tileCenters,
  type HAlign,
  type LocalBox,
  type NumberPosition,
  type PageGeometry,
  type Placement,
  type VAlign,
  type WatermarkPlacement,
} from "@/engine/stamp";
import { cn } from "@/lib/utils";

const A4: PageGeometry = { x: 0, y: 0, width: 595, height: 842, rotation: 0, vw: 595, vh: 842 };

/** Linhas cinzas que simulam o conteúdo da página. */
function FakeContent() {
  return (
    <div
      className="pointer-events-none absolute inset-x-[14%] top-[16%] space-y-[6%]"
      aria-hidden="true"
    >
      {[92, 100, 85, 97, 70, 100, 88, 60].map((w, i) => (
        <div key={i} className="h-1 rounded bg-muted-foreground/15" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

const POSITION_LABELS: Record<NumberPosition, string> = {
  "topo-esquerda": "Topo, à esquerda",
  "topo-centro": "Topo, ao centro",
  "topo-direita": "Topo, à direita",
  "rodape-esquerda": "Rodapé, à esquerda",
  "rodape-centro": "Rodapé, ao centro",
  "rodape-direita": "Rodapé, à direita",
};

export const NUMBER_POSITIONS = Object.keys(POSITION_LABELS) as NumberPosition[];

export function positionLabel(p: NumberPosition): string {
  return POSITION_LABELS[p];
}

/**
 * Página em miniatura que serve para escolher a posição do número (6 alvos de toque)
 * e mostra uma prévia do texto na posição escolhida.
 */
export function PositionPad({
  value,
  onChange,
  sample,
  color,
  fontSize,
  disabled,
}: {
  value: NumberPosition;
  onChange: (p: NumberPosition) => void;
  sample: string;
  color: string;
  fontSize: number;
  disabled?: boolean;
}) {
  const name = useId();
  const [v, h] = value.split("-") as ["topo" | "rodape", "esquerda" | "centro" | "direita"];
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold" id={`${name}-label`}>
        Posição
      </p>
      <div
        role="radiogroup"
        aria-labelledby={`${name}-label`}
        className="relative mx-auto aspect-[210/297] w-48 rounded-md border bg-white shadow-sm"
        data-testid="position-pad"
      >
        <FakeContent />
        {NUMBER_POSITIONS.map((p) => {
          const [pv, ph] = p.split("-");
          const checked = p === value;
          return (
            <label
              key={p}
              className={cn(
                "absolute flex h-11 w-11 cursor-pointer items-center justify-center rounded-full",
                "focus-within:ring-2 focus-within:ring-primary",
                pv === "topo" ? "top-0" : "bottom-0",
                ph === "esquerda"
                  ? "left-0"
                  : ph === "direita"
                    ? "right-0"
                    : "left-1/2 -translate-x-1/2",
              )}
              title={POSITION_LABELS[p]}
            >
              <input
                type="radio"
                name={name}
                value={p}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(p)}
                aria-label={POSITION_LABELS[p]}
                className="absolute inset-0 m-0 h-full w-full cursor-pointer appearance-none rounded-full opacity-0"
              />
              <span
                className={cn(
                  "pointer-events-none block h-3 w-3 rounded-full border-2 transition",
                  checked ? "border-primary bg-primary" : "border-muted-foreground/40 bg-white",
                )}
                aria-hidden="true"
              />
            </label>
          );
        })}
        <span
          className={cn(
            "pointer-events-none absolute max-w-[88%] truncate whitespace-nowrap leading-none",
            v === "topo" ? "top-[11%]" : "bottom-[11%]",
            h === "esquerda"
              ? "left-[7%]"
              : h === "direita"
                ? "right-[7%]"
                : "left-1/2 -translate-x-1/2",
          )}
          style={{ color, fontSize: `${Math.max(8, Math.min(16, fontSize * 0.75))}px` }}
          data-testid="number-preview"
          aria-live="polite"
        >
          {sample}
        </span>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {POSITION_LABELS[value]} · prévia aproximada
      </p>
    </div>
  );
}

// ───────────────────────── marca d'água ─────────────────────────

export interface WatermarkPreviewProps {
  placement: WatermarkPlacement;
  /** Graus anti-horários, como no motor. */
  rotation: number;
  opacity: number;
  margin: number;
  text?: { value: string; fontSize: number; color: string; bold: boolean };
  image?: { url: string; aspect: number; scale: number };
}

function svgTransform(p: Placement): string {
  // PDF (y para cima) → SVG (y para baixo): gira em volta da origem do desenho
  return `rotate(${-p.rotate} ${p.x} ${842 - p.y})`;
}

/** Prévia em escala de uma página A4 com a marca d'água. */
export function WatermarkPreview({
  placement,
  rotation,
  opacity,
  margin,
  text,
  image,
}: WatermarkPreviewProps) {
  let box: LocalBox;
  if (image) {
    let w = 595 * image.scale;
    let hgt = w / image.aspect;
    const maxH = 842 - 2 * margin;
    if (hgt > maxH) {
      w *= maxH / hgt;
      hgt = maxH;
    }
    box = { x0: 0, y0: 0, x1: w, y1: hgt };
  } else {
    const fs = text?.fontSize ?? 60;
    // largura média aproximada da Helvetica (o PDF final usa a medida exata)
    const avg = text?.bold ? 0.6 : 0.55;
    box = {
      x0: 0,
      y0: -0.21 * fs,
      x1: Math.max(1, (text?.value.length ?? 0) * fs * avg),
      y1: 0.72 * fs,
    };
  }

  let places: Placement[];
  if (placement === "mosaico") {
    const bw = box.x1 - box.x0;
    const bh = box.y1 - box.y0;
    places = tileCenters(595, 842, bw, bh, rotation, 120).map(([cx, cy]) =>
      placeCentered(A4, box, rotation, cx, cy),
    );
  } else {
    const [h, v]: [HAlign, VAlign] =
      placement === "centro"
        ? ["center", "middle"]
        : [
            placement.endsWith("esquerdo") ? "left" : "right",
            placement.startsWith("superior") ? "top" : "bottom",
          ];
    places = [placeAligned(A4, box, rotation, h, v, margin)];
  }

  return (
    <svg
      viewBox="0 0 595 842"
      className="mx-auto block aspect-[595/842] w-48 rounded-md border bg-white shadow-sm"
      role="img"
      aria-label="Prévia da marca d'água em uma página A4"
      data-testid="watermark-preview"
    >
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
        <rect
          key={i}
          x={80}
          y={120 + i * 55}
          width={i % 3 === 2 ? 300 : 435}
          height={12}
          rx={6}
          className="fill-muted-foreground/15"
        />
      ))}
      <g opacity={opacity}>
        {places.map((p, i) =>
          image ? (
            <image
              key={i}
              href={image.url}
              x={p.x}
              y={842 - p.y - (box.y1 - box.y0)}
              width={box.x1 - box.x0}
              height={box.y1 - box.y0}
              preserveAspectRatio="none"
              transform={svgTransform(p)}
            />
          ) : (
            <text
              key={i}
              x={p.x}
              y={842 - p.y}
              fontSize={text?.fontSize ?? 60}
              fontFamily="Helvetica, Arial, sans-serif"
              fontWeight={text?.bold ? 700 : 400}
              fill={text?.color ?? "#808080"}
              transform={svgTransform(p)}
            >
              {text?.value}
            </text>
          ),
        )}
      </g>
    </svg>
  );
}
