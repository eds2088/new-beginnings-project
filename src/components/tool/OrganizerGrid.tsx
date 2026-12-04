import type { ReactNode } from "react";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check } from "lucide-react";
import { PageThumb } from "./PageThumb";
import { cn } from "@/lib/utils";

/**
 * Grade de páginas do organizador. Diferente da PageGrid genérica, cada miniatura tem
 * uma barra de ações própria (mover, girar, duplicar…) com alvos de toque de 44 px, e
 * colunas largas o bastante para essa barra caber em telas de 320–360 px.
 *
 * Arrastar: mouse (arrastar 6 px) ou toque longo (~¼ s). Sem sensor de teclado de
 * propósito — Enter/Espaço selecionam a página e os botões de mover servem ao teclado.
 */

export interface OrganizerTile {
  key: string;
  /** arquivo de origem (cache de miniaturas); null = página em branco */
  fileKey: string | null;
  blob: Blob | null;
  page: number | null;
  /** giro extra (prévia) */
  rotation: number;
  /** texto curto exibido abaixo da miniatura */
  label: string;
  /** descrição completa para leitores de tela (ex.: "página 3 de contrato.pdf") */
  description: string;
  /** letra do arquivo de origem (quando há vários) */
  badge?: string;
  badgeClass?: string;
}

interface Props {
  tiles: OrganizerTile[];
  selected: Set<string>;
  onToggle: (key: string, shift: boolean) => void;
  onMove: (from: number, to: number) => void;
  actions: (tile: OrganizerTile, index: number) => ReactNode;
  disabled?: boolean;
}

function Tile({
  tile,
  index,
  selected,
  onToggle,
  actions,
  disabled,
}: {
  tile: OrganizerTile;
  index: number;
  selected: boolean;
  onToggle: Props["onToggle"];
  actions: Props["actions"];
  disabled?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: tile.key,
    disabled,
  });
  const quarter = tile.rotation === 90 || tile.rotation === 270;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "relative list-none rounded-xl border bg-card p-2 shadow-sm transition-shadow select-none [-webkit-touch-callout:none]",
        selected && "border-primary ring-2 ring-primary/40",
        isDragging && "z-20 shadow-[var(--shadow-pop)] opacity-90",
      )}
      data-testid="org-tile"
      data-page={tile.page ?? "branco"}
      data-rotation={tile.rotation}
    >
      <button
        type="button"
        className="block w-full cursor-grab touch-manipulation rounded-md text-left active:cursor-grabbing"
        {...attributes}
        {...listeners}
        aria-pressed={selected}
        aria-label={`Posição ${index + 1}: ${tile.description}${tile.rotation ? `, girada ${tile.rotation}°` : ""}${selected ? " (selecionada)" : ""}`}
        onClick={(e) => onToggle(tile.key, e.shiftKey)}
        disabled={disabled}
      >
        {tile.page === null || !tile.blob || !tile.fileKey ? (
          <div
            className={cn(
              "flex aspect-[3/4] items-center justify-center rounded-md border border-dashed bg-white p-2 text-center text-xs text-neutral-500 transition-transform",
            )}
          >
            Página em branco
          </div>
        ) : (
          <PageThumb
            fileKey={tile.fileKey}
            blob={tile.blob}
            page={tile.page}
            rotation={tile.rotation}
            width={180}
            className={cn("border", quarter && "p-[15%]")}
            alt={tile.description}
          />
        )}
      </button>
      {selected && (
        <span
          className="pointer-events-none absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow"
          aria-hidden="true"
        >
          <Check className="h-4 w-4" />
        </span>
      )}
      <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <span className="shrink-0 font-semibold tabular-nums text-foreground" aria-hidden="true">
          {index + 1}.
        </span>
        {tile.badge && (
          <span
            className={cn(
              "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded px-1 text-[11px] font-bold",
              tile.badgeClass,
            )}
            aria-hidden="true"
          >
            {tile.badge}
          </span>
        )}
        <span className="truncate">{tile.label}</span>
      </p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1">
        {actions(tile, index)}
      </div>
    </li>
  );
}

export function OrganizerGrid({ tiles, selected, onToggle, onMove, actions, disabled }: Props) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );
  const pos = (id: UniqueIdentifier) => tiles.findIndex((t) => t.key === id) + 1;
  const desc = (id: UniqueIdentifier) => tiles.find((t) => t.key === id)?.description ?? "página";
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Movendo ${desc(active.id)}, na posição ${pos(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${desc(active.id)} sobre a posição ${pos(over.id)}.`
        : `${desc(active.id)} fora da grade.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `${desc(active.id)} solta na posição ${pos(over.id)}.`
        : `${desc(active.id)} solta fora da grade; nada mudou.`,
    onDragCancel: ({ active }) => `Movimento cancelado. ${desc(active.id)} voltou ao lugar.`,
  };
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const from = tiles.findIndex((t) => t.key === e.active.id);
    const to = tiles.findIndex((t) => t.key === e.over!.id);
    if (from >= 0 && to >= 0) onMove(from, to);
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            "Para mudar a posição, toque e segure a miniatura e arraste, ou clique e arraste com o mouse. Pelo teclado, use os botões de mover de cada página.",
        },
      }}
    >
      <SortableContext items={tiles.map((t) => t.key)} strategy={rectSortingStrategy}>
        <ul
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4"
          aria-label="Páginas do documento"
          data-testid="org-grid"
        >
          {tiles.map((t, i) => (
            <Tile
              key={t.key}
              tile={t}
              index={i}
              selected={selected.has(t.key)}
              onToggle={onToggle}
              actions={actions}
              disabled={disabled}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
