import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, FileWarning, X } from "lucide-react";
import { FileDropzone } from "@/components/tool/FileDropzone";
import { ToolIcon } from "@/components/tool/ToolIcon";
import { Button } from "@/components/ui/button";
import { detectKind, formatBytes } from "@/lib/files";
import { handoffFiles } from "@/lib/handoff";
import { TOOLS } from "@/tools/registry";
import type { FileKind, ToolDef } from "@/tools/types";
import { KIND_LABELS } from "@/tools/types";

const ALL_KINDS: FileKind[] = [
  "pdf",
  "jpg",
  "png",
  "webp",
  "gif",
  "bmp",
  "docx",
  "xlsx",
  "pptx",
  "doc",
  "xls",
  "ppt",
  "odt",
  "ods",
  "odp",
  "html",
  "txt",
];

/** Ordem de sugestão por tipo de arquivo (o que as pessoas mais fazem). */
const PRIORITY: Record<string, string[]> = {
  pdf: [
    "comprimir-pdf",
    "juntar-pdf",
    "pdf-para-word",
    "dividir-pdf",
    "assinar-pdf",
    "editar-pdf",
    "pdf-para-jpg",
    "organizar-pdf",
    "proteger-pdf",
    "ocr-pdf",
    "resumir-pdf",
  ],
  jpg: ["jpg-para-pdf", "ocr-imagem"],
};

/**
 * Upload na página inicial: o arquivo solto aqui é aproveitado — mostramos as operações
 * compatíveis e o arquivo segue direto para a ferramenta escolhida (sem novo upload).
 */
export function SmartDrop() {
  const [files, setFiles] = useState<{ file: File; kind: FileKind }[]>([]);
  const navigate = useNavigate();

  const kinds = Array.from(new Set(files.map((f) => f.kind)));
  const imageKinds: FileKind[] = ["jpg", "png", "webp", "gif", "bmp"];
  const normalized = kinds.every((k) => imageKinds.includes(k)) && kinds.length ? ["jpg"] : kinds;
  let compatible: ToolDef[] = [];
  if (files.length && !kinds.includes("unknown")) {
    compatible = TOOLS.filter(
      (t) =>
        kinds.every((k) => t.accepts.includes(k)) &&
        files.length <= t.maxFiles &&
        (files.length >= t.minFiles || t.minFiles <= 1),
    );
    const prio = PRIORITY[normalized[0] ?? ""] ?? [];
    compatible.sort((a, b) => {
      const ia = prio.indexOf(a.id);
      const ib = prio.indexOf(b.id);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || Number(!!b.popular) - Number(!!a.popular);
    });
    // juntar exige 2+ arquivos
    if (files.length < 2) compatible = compatible.filter((t) => t.minFiles <= 1);
  }

  const go = (t: ToolDef) => {
    handoffFiles(
      t.id,
      files.map((f) => f.file),
      "inicio",
    );
    void navigate({ to: "/$toolId", params: { toolId: t.id } });
  };

  if (!files.length) {
    return (
      <FileDropzone
        accepts={ALL_KINDS}
        multiple
        onFiles={async (fs) =>
          setFiles(
            await Promise.all(fs.map(async (file) => ({ file, kind: await detectKind(file) }))),
          )
        }
        label="Escolher arquivos"
        hint="PDF, fotos, Word, Excel, PowerPoint ou texto — a gente sugere o que fazer"
      />
    );
  }

  return (
    <div
      className="rounded-3xl border-2 border-primary/40 bg-card p-5 text-left shadow-[var(--shadow-card)] sm:p-6"
      data-testid="smart-drop"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">
            {files.length === 1 ? files[0].file.name : `${files.length} arquivos`}{" "}
            <span className="font-normal text-muted-foreground">
              ({kinds.map((k) => KIND_LABELS[k].split(" ")[0]).join(", ")} ·{" "}
              {formatBytes(files.reduce((s, f) => s + f.file.size, 0))})
            </span>
          </p>
          <p className="text-sm text-muted-foreground">O que você quer fazer?</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Escolher outros arquivos"
          onClick={() => setFiles([])}
        >
          <X className="h-5 w-5" />
        </Button>
      </div>
      {compatible.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-muted p-3 text-sm">
          <FileWarning className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          {kinds.includes("unknown")
            ? "Não reconhecemos o formato de algum arquivo."
            : "Nenhuma ferramenta aceita essa combinação de arquivos de uma vez. Tente enviar arquivos do mesmo tipo."}
        </p>
      ) : (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {compatible.slice(0, 9).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => go(t)}
              className="group flex min-h-14 items-center gap-3 rounded-2xl border p-3 text-left transition hover:border-primary/50 hover:bg-muted"
              data-testid={`smart-${t.id}`}
            >
              <ToolIcon name={t.icon} category={t.category} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{t.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {t.description}
                </span>
              </span>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary"
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
