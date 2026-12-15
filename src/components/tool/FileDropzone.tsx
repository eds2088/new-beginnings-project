import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, FolderOpen, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { acceptAttribute } from "@/lib/files";
import type { FileKind } from "@/tools/types";
import { KIND_LABELS } from "@/tools/types";
import { cn } from "@/lib/utils";

interface Props {
  accepts: FileKind[];
  multiple: boolean;
  onFiles: (files: File[]) => void;
  compact?: boolean;
  disabled?: boolean;
  /** Texto do botão principal. */
  label?: string;
  hint?: string;
}

const IMAGE_KINDS: FileKind[] = ["jpg", "png", "webp", "gif", "bmp"];

/** Área de envio: arrastar e soltar, clique, câmera (celular) e colar (Ctrl+V). */
export function FileDropzone({
  accepts,
  multiple,
  onFiles,
  compact,
  disabled,
  label,
  hint,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const acceptsImages = accepts.some((k) => IMAGE_KINDS.includes(k));
  const accept = acceptAttribute(accepts);
  const kindsLabel = Array.from(new Set(accepts.map((k) => KIND_LABELS[k].split(" ")[0]))).join(
    ", ",
  );

  const emit = useCallback(
    (list: FileList | File[] | null | undefined) => {
      if (!list || disabled) return;
      const files = Array.from(list);
      if (files.length) onFiles(multiple ? files : files.slice(0, 1));
    },
    [onFiles, multiple, disabled],
  );

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) {
        e.preventDefault();
        emit(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [emit]);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        emit(e.dataTransfer.files);
      }}
      className={cn(
        "relative rounded-3xl border-2 border-dashed bg-card text-center transition-colors",
        compact ? "p-5" : "px-5 py-10 sm:py-14",
        over ? "border-primary bg-secondary" : "border-border hover:border-primary/50",
        disabled && "pointer-events-none opacity-60",
      )}
      data-testid="dropzone"
    >
      {!compact && (
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-secondary text-primary">
          <Upload className="h-8 w-8" aria-hidden="true" />
        </div>
      )}
      <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Button
          type="button"
          size="lg"
          className="h-12 min-w-56 rounded-full px-7 text-base font-semibold shadow-[var(--shadow-card)]"
          onClick={() => inputRef.current?.click()}
        >
          <FolderOpen className="h-5 w-5" aria-hidden="true" />
          {label ?? (multiple ? "Escolher arquivos" : "Escolher arquivo")}
        </Button>
        {acceptsImages && (
          <Button
            type="button"
            size="lg"
            variant="outline"
            className="h-12 rounded-full px-6 text-base sm:hidden"
            onClick={() => cameraRef.current?.click()}
          >
            <Camera className="h-5 w-5" aria-hidden="true" /> Tirar foto
          </Button>
        )}
      </div>
      {!compact && (
        <p className="mt-4 text-sm text-muted-foreground">
          <span className="hidden sm:inline">ou arraste e solte aqui · </span>
          {hint ?? `${kindsLabel}${multiple ? " · vários arquivos" : ""}`}
        </p>
      )}
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        aria-label={label ?? "Escolher arquivos"}
        data-testid="file-input"
        onChange={(e) => {
          emit(e.target.files);
          e.target.value = "";
        }}
        tabIndex={-1}
      />
      {acceptsImages && (
        <input
          ref={cameraRef}
          type="file"
          className="sr-only"
          accept="image/*"
          capture="environment"
          aria-label="Tirar foto com a câmera"
          tabIndex={-1}
          onChange={(e) => {
            emit(e.target.files);
            e.target.value = "";
          }}
        />
      )}
    </div>
  );
}
