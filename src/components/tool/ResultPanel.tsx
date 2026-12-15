import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileArchive,
  Pencil,
  RotateCcw,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  downloadBlob,
  extensionOf,
  formatBytes,
  sanitizeFilename,
  uniqueNames,
  blobFrom,
} from "@/lib/files";
import { makeZip } from "@/engine/zip";
import { handoffFiles } from "@/lib/handoff";
import { TOOLS, getTool } from "@/tools/registry";
import type { FileKind, RunResult, ToolDef } from "@/tools/types";
import { ToolIcon } from "./ToolIcon";
import { PageThumb } from "./PageThumb";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";

const EXT_TO_KIND: Record<string, FileKind> = {
  pdf: "pdf",
  jpg: "jpg",
  jpeg: "jpg",
  png: "png",
  docx: "docx",
  xlsx: "xlsx",
  pptx: "pptx",
  txt: "txt",
  html: "html",
};

/** Ferramentas sugeridas para continuar com o resultado. */
export function nextSteps(def: ToolDef, kinds: FileKind[]): ToolDef[] {
  if (kinds.length === 0) return [];
  const compatible = TOOLS.filter(
    (t) => t.id !== def.id && kinds.every((k) => t.accepts.includes(k)) && t.mode !== "server",
  );
  const related = def.related
    .map((id) => getTool(id))
    .filter((t): t is ToolDef => !!t && compatible.includes(t));
  const rest = compatible.filter((t) => !related.includes(t) && t.popular);
  return [...related, ...rest].slice(0, 6);
}

export function ResultPanel({
  def,
  result,
  onRestart,
}: {
  def: ToolDef;
  result: RunResult;
  onRestart: () => void;
}) {
  const navigate = useNavigate();
  const [names, setNames] = useState(() => result.files.map((f) => f.name));
  const [editing, setEditing] = useState<number | null>(null);
  const [zipping, setZipping] = useState(false);
  const [copied, setCopied] = useState(false);
  const files = result.files;
  const total = files.reduce((s, f) => s + f.blob.size, 0);
  const kinds = useMemo(
    () =>
      Array.from(
        new Set(files.map((f) => EXT_TO_KIND[extensionOf(f.name)]).filter(Boolean)),
      ) as FileKind[],
    [files],
  );
  const suggestions = nextSteps(def, kinds);
  const firstPdf = files.find((f) => extensionOf(f.name) === "pdf");
  const firstImg = files.find((f) => /^(jpe?g|png|webp)$/.test(extensionOf(f.name)));
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!firstImg) return;
    const u = URL.createObjectURL(firstImg.blob);
    setImgUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [firstImg]);

  const finalNames = uniqueNames(names.map((n, i) => sanitizeFilename(n || files[i].name)));

  // Compartilhamento nativo (celular): envia o arquivo direto para WhatsApp, e-mail etc.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    try {
      const probe = files.map((f, i) => new File([f.blob], finalNames[i], { type: f.blob.type }));
      setCanShare(
        typeof navigator !== "undefined" &&
          !!navigator.canShare &&
          files.length > 0 &&
          files.length <= 10 &&
          navigator.canShare({ files: probe }),
      );
    } catch {
      setCanShare(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files]);
  const share = async () => {
    try {
      await navigator.share({
        files: files.map((f, i) => new File([f.blob], finalNames[i], { type: f.blob.type })),
      });
      trackEvent("share", { tool: def.id });
    } catch (e) {
      if ((e as Error)?.name !== "AbortError")
        toast.error("Não foi possível compartilhar. Baixe o arquivo e envie pelo app.");
    }
  };

  const downloadOne = (i: number) => {
    downloadBlob(files[i].blob, finalNames[i]);
    trackEvent("download", { tool: def.id, count: 1 });
  };
  const downloadAll = async () => {
    setZipping(true);
    try {
      const entries = await Promise.all(
        files.map(async (f, i) => ({
          name: finalNames[i],
          data: new Uint8Array(await f.blob.arrayBuffer()),
        })),
      );
      const zip = await makeZip(entries);
      downloadBlob(blobFrom(zip, "zip"), `${def.id}-${files.length}-arquivos.zip`);
      trackEvent("download", { tool: def.id, count: files.length, zip: true });
    } finally {
      setZipping(false);
    }
  };

  const continueWith = (target: ToolDef) => {
    const asFiles = files.map((f, i) => new File([f.blob], finalNames[i], { type: f.blob.type }));
    handoffFiles(target.id, asFiles, def.id);
    trackEvent("chain", { from: def.id, to: target.id });
    void navigate({ to: "/$toolId", params: { toolId: target.id } });
  };

  return (
    <section
      className="rounded-3xl border bg-card p-5 shadow-[var(--shadow-card)] sm:p-8"
      aria-labelledby="resultado-titulo"
      data-testid="result"
    >
      <div className="flex flex-col gap-6 md:flex-row">
        {(firstPdf || imgUrl) && (
          <div className="mx-auto w-40 shrink-0 md:mx-0">
            {firstPdf ? (
              <PageThumb
                fileKey={`out:${firstPdf.name}:${firstPdf.blob.size}`}
                blob={firstPdf.blob}
                page={1}
                width={200}
                className="border shadow-sm"
                alt="Prévia do resultado"
              />
            ) : (
              <img
                src={imgUrl!}
                alt="Prévia do resultado"
                className="max-h-56 w-full rounded-md border object-contain"
              />
            )}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-primary">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary">
              <Check className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 id="resultado-titulo" className="font-display text-2xl font-bold text-foreground">
              {result.message ?? "Pronto!"}
            </h2>
          </div>
          {result.stats && result.stats.length > 0 && (
            <dl className="mt-4 flex flex-wrap gap-2" data-testid="result-stats">
              {result.stats.map((s) => (
                <div
                  key={s.label}
                  className={cn(
                    "rounded-xl border px-3 py-2",
                    s.tone === "good" && "border-primary/40 bg-secondary",
                    s.tone === "warn" && "border-warning/50",
                  )}
                >
                  <dt className="text-xs text-muted-foreground">{s.label}</dt>
                  <dd className="font-semibold">{s.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {result.warnings?.map((w) => (
            <p key={w} className="mt-3 flex items-start gap-2 rounded-xl bg-muted p-3 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />{" "}
              {w}
            </p>
          ))}

          {files.length > 0 && (
            <>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                {files.length === 1 ? (
                  <Button
                    size="lg"
                    className="h-12 rounded-full px-8 text-base font-semibold"
                    onClick={() => downloadOne(0)}
                    data-testid="download"
                  >
                    <Download className="h-5 w-5" aria-hidden="true" /> Baixar{" "}
                    {extensionOf(finalNames[0]).toUpperCase()}
                    <span className="font-normal opacity-80">
                      ({formatBytes(files[0].blob.size)})
                    </span>
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    className="h-12 rounded-full px-8 text-base font-semibold"
                    onClick={downloadAll}
                    disabled={zipping}
                    data-testid="download-zip"
                  >
                    <FileArchive className="h-5 w-5" aria-hidden="true" />{" "}
                    {zipping ? "Gerando ZIP…" : `Baixar tudo (.zip, ${formatBytes(total)})`}
                  </Button>
                )}
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 rounded-full"
                  onClick={onRestart}
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" /> Processar outro
                </Button>
              </div>
              <ul className="mt-5 divide-y rounded-2xl border" aria-label="Arquivos gerados">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center gap-2 p-2.5 pl-4 text-sm">
                    {editing === i ? (
                      <Input
                        autoFocus
                        value={names[i]}
                        aria-label="Novo nome do arquivo"
                        onChange={(e) =>
                          setNames((n) => n.map((x, j) => (j === i ? e.target.value : x)))
                        }
                        onBlur={() => setEditing(null)}
                        onKeyDown={(e) => e.key === "Enter" && setEditing(null)}
                        className="h-9"
                      />
                    ) : (
                      <span className="min-w-0 flex-1 truncate" title={finalNames[i]}>
                        {finalNames[i]}
                        <span className="ml-2 text-muted-foreground">
                          {formatBytes(f.blob.size)}
                          {f.note ? ` · ${f.note}` : ""}
                        </span>
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Renomear ${finalNames[i]}`}
                      onClick={() => setEditing(i)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Baixar ${finalNames[i]}`}
                      onClick={() => downloadOne(i)}
                      data-testid={`download-${i}`}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {files.length === 0 && (
            <Button
              size="lg"
              variant="outline"
              className="mt-6 h-12 rounded-full"
              onClick={onRestart}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" /> Começar de novo
            </Button>
          )}
        </div>
      </div>

      {result.text !== undefined && (
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-semibold">Texto</h3>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(result.text ?? "");
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                } catch {
                  toast.error("Não foi possível copiar. Selecione o texto manualmente.");
                }
              }}
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{" "}
              {copied ? "Copiado" : "Copiar"}
            </Button>
          </div>
          <textarea
            readOnly
            value={result.text}
            className="h-72 w-full resize-y rounded-2xl border bg-background p-4 font-mono text-sm leading-relaxed"
            aria-label="Texto gerado"
            data-testid="result-text"
          />
        </div>
      )}

      {result.extra && <div className="mt-6">{result.extra}</div>}

      {suggestions.length > 0 && (
        <div className="mt-8 border-t pt-6">
          <h3 className="font-semibold">Continuar com este resultado</h3>
          <p className="text-sm text-muted-foreground">
            O arquivo segue para a próxima ferramenta sem precisar baixar e enviar de novo.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {suggestions.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => continueWith(t)}
                className="flex items-center gap-3 rounded-2xl border p-3 text-left text-sm transition hover:border-primary/50 hover:bg-muted"
                data-testid={`chain-${t.id}`}
              >
                <ToolIcon name={t.icon} category={t.category} size="sm" />
                <span className="font-medium">{t.name}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Precisa de várias etapas sempre? Monte um{" "}
            <Link to="/fluxos" className="text-primary underline">
              fluxo
            </Link>
            .
          </p>
        </div>
      )}
    </section>
  );
}
