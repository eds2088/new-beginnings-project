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
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowDown,
  ArrowUp,
  FileText,
  GripVertical,
  Image as ImageIcon,
  Lock,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/files";
import type { InputFile } from "@/tools/types";
import { KIND_LABELS } from "@/tools/types";
import { PageThumb } from "./PageThumb";
import { cn } from "@/lib/utils";

function Row({
  f,
  index,
  total,
  sortable,
  onRemove,
  onMove,
}: {
  f: InputFile;
  index: number;
  total: number;
  sortable: boolean;
  onRemove: (id: string) => void;
  onMove: (from: number, to: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: f.id,
    disabled: !sortable,
  });
  const isImage = ["jpg", "png", "webp", "gif", "bmp"].includes(f.kind);
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-3 rounded-2xl border bg-card p-2.5 pr-2 shadow-sm",
        isDragging && "z-10 shadow-[var(--shadow-pop)]",
      )}
      data-testid="file-row"
    >
      {sortable && (
        <button
          type="button"
          className="flex h-10 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground active:cursor-grabbing"
          aria-label={`Arrastar ${f.name} para reordenar`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="h-5 w-5" />
        </button>
      )}
      <div className="h-14 w-11 shrink-0 overflow-hidden rounded-md border bg-white">
        {f.kind === "pdf" && !f.encrypted ? (
          <PageThumb
            fileKey={f.id}
            blob={f.file}
            page={1}
            width={60}
            className="h-full w-full aspect-auto"
          />
        ) : isImage ? (
          <ImageIcon className="m-auto mt-4 h-5 w-5 text-muted-foreground" aria-hidden="true" />
        ) : (
          <FileText className="m-auto mt-4 h-5 w-5 text-muted-foreground" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={f.name}>
          {f.name}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <span>{KIND_LABELS[f.kind]}</span>
          <span>{formatBytes(f.size)}</span>
          {f.pageCount ? <span>{f.pageCount} pág.</span> : null}
          {f.encrypted && (
            <span className="inline-flex items-center gap-1 text-warning">
              <Lock className="h-3 w-3" aria-hidden="true" /> protegido
            </span>
          )}
        </p>
      </div>
      {sortable && (
        <div className="flex flex-col sm:flex-row">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={index === 0}
            aria-label={`Mover ${f.name} para cima`}
            onClick={() => onMove(index, index - 1)}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            disabled={index === total - 1}
            aria-label={`Mover ${f.name} para baixo`}
            onClick={() => onMove(index, index + 1)}
          >
            <ArrowDown className="h-4 w-4" />
          </Button>
        </div>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`Remover ${f.name}`}
        onClick={() => onRemove(f.id)}
      >
        <X className="h-5 w-5" />
      </Button>
    </li>
  );
}

export function FileList({
  files,
  onChange,
  sortable,
}: {
  files: InputFile[];
  onChange: (files: InputFile[]) => void;
  sortable: boolean;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const move = (from: number, to: number) => onChange(arrayMove(files, from, to));
  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    move(
      files.findIndex((f) => f.id === e.active.id),
      files.findIndex((f) => f.id === e.over!.id),
    );
  };
  const list = (
    <ul className="space-y-2" aria-label="Arquivos selecionados">
      {files.map((f, i) => (
        <Row
          key={f.id}
          f={f}
          index={i}
          total={files.length}
          sortable={sortable}
          onMove={move}
          onRemove={(id) => onChange(files.filter((x) => x.id !== id))}
        />
      ))}
    </ul>
  );
  if (!sortable) return list;
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={files.map((f) => f.id)} strategy={verticalListSortingStrategy}>
        {list}
      </SortableContext>
    </DndContext>
  );
}
