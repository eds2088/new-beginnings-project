import type { ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Check } from "lucide-react";
import { PageThumb } from "./PageThumb";
import { cn } from "@/lib/utils";

export interface PageItem {
  /** chave única e estável do item */
  key: string;
  /** arquivo de origem (para miniatura) */
  fileKey: string;
  blob: Blob;
  /** página na origem (1-based); null = página em branco inserida */
  page: number | null;
  rotation: number;
  label: string;
}

interface GridProps {
  items: PageItem[];
  selected?: Set<string>;
  onToggle?: (key: string, shift: boolean) => void;
  onReorder?: (items: PageItem[]) => void;
  actions?: (item: PageItem, index: number) => ReactNode;
  /** marca visualmente itens selecionados como "serão removidos" */
  selectionTone?: "keep" | "remove";
  thumbWidth?: number;
}

function Tile({
  item,
  index,
  selected,
  onToggle,
  actions,
  tone,
  sortable,
  thumbWidth,
}: {
  item: PageItem;
  index: number;
  selected: boolean;
  onToggle?: (key: string, shift: boolean) => void;
  actions?: GridProps["actions"];
  tone: "keep" | "remove";
  sortable: boolean;
  thumbWidth: number;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.key,
    disabled: !sortable,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };
  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(
        "group relative list-none rounded-xl border bg-card p-2 shadow-sm transition",
        selected && tone === "keep" && "border-primary ring-2 ring-primary/40",
        selected && tone === "remove" && "border-destructive ring-2 ring-destructive/40 opacity-60",
        isDragging && "z-10 shadow-[var(--shadow-pop)]",
      )}
      data-testid="page-tile"
    >
      <button
        type="button"
        className={cn(
          "block w-full rounded-md text-left",
          sortable && "cursor-grab touch-none active:cursor-grabbing",
        )}
        {...(sortable ? attributes : {})}
        {...(sortable ? listeners : {})}
        aria-pressed={onToggle ? selected : undefined}
        aria-label={`${item.label}${selected ? (tone === "remove" ? " (marcada para remover)" : " (selecionada)") : ""}`}
        onClick={(e) => onToggle?.(item.key, e.shiftKey)}
      >
        {item.page === null ? (
          <div className="flex aspect-[3/4] items-center justify-center rounded-md border border-dashed bg-white text-xs text-muted-foreground">
            Em branco
          </div>
        ) : (
          <PageThumb
            fileKey={item.fileKey}
            blob={item.blob}
            page={item.page}
            rotation={item.rotation}
            width={thumbWidth}
          />
        )}
      </button>
      <div className="mt-1.5 flex items-center justify-between gap-1">
        <span className="truncate text-xs font-medium text-muted-foreground">
          {index + 1}. {item.label}
        </span>
        {actions?.(item, index)}
      </div>
      {selected && (
        <span
          className={cn(
            "absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full text-white shadow",
            tone === "remove" ? "bg-destructive" : "bg-primary",
          )}
          aria-hidden="true"
        >
          <Check className="h-4 w-4" />
        </span>
      )}
    </li>
  );
}

/** Grade de miniaturas com seleção e reordenação por arrastar (mouse, toque e teclado). */
export function PageGrid({
  items,
  selected,
  onToggle,
  onReorder,
  actions,
  selectionTone = "keep",
  thumbWidth = 160,
}: GridProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const sortable = Boolean(onReorder);
  const onDragEnd = (e: DragEndEvent) => {
    if (!onReorder || !e.over || e.active.id === e.over.id) return;
    const from = items.findIndex((i) => i.key === e.active.id);
    const to = items.findIndex((i) => i.key === e.over!.id);
    if (from >= 0 && to >= 0) onReorder(arrayMove(items, from, to));
  };
  const grid = (
    <ul
      className="grid grid-cols-2 gap-3 min-[420px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6"
      aria-label="Páginas"
    >
      {items.map((item, i) => (
        <Tile
          key={item.key}
          item={item}
          index={i}
          selected={selected?.has(item.key) ?? false}
          onToggle={onToggle}
          actions={actions}
          tone={selectionTone}
          sortable={sortable}
          thumbWidth={thumbWidth}
        />
      ))}
    </ul>
  );
  if (!sortable) return grid;
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={items.map((i) => i.key)} strategy={rectSortingStrategy}>
        {grid}
      </SortableContext>
    </DndContext>
  );
}

/** Seleção com Shift (intervalo) — utilitário para ferramentas. */
export function toggleWithRange(
  current: Set<string>,
  order: string[],
  key: string,
  shift: boolean,
  lastRef: { current: string | null },
): Set<string> {
  const next = new Set(current);
  if (shift && lastRef.current) {
    const a = order.indexOf(lastRef.current);
    const b = order.indexOf(key);
    if (a >= 0 && b >= 0) {
      const [s, e] = a < b ? [a, b] : [b, a];
      for (let i = s; i <= e; i++) next.add(order[i]);
      lastRef.current = key;
      return next;
    }
  }
  if (next.has(key)) next.delete(key);
  else next.add(key);
  lastRef.current = key;
  return next;
}
