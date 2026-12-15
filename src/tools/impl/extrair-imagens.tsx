import { useEffect, useMemo, useState } from "react";
import type { OutputFile, RunResult, ToolModule } from "@/tools/types";
import { extractImages, extractedImageName, DEFAULT_MIN_SIZE } from "@/engine/pdf-images";
import { decodePendingWithPdfjs, withPdfjs } from "@/lib/pdf-extraction";
import { baseName, blobFrom, formatBytes, readBytes } from "@/lib/files";
import { throwIfAborted } from "@/lib/errors";
import { OptionGroup, OptionSwitch } from "@/components/tool/opts";

interface Options {
  /** ignora ícones, linhas e imagens minúsculas */
  skipSmall: boolean;
}

interface Collected {
  file: string;
  page: number;
  width: number;
  height: number;
  ext: "jpg" | "png";
  bytes: Uint8Array;
  source: "original" | "convertida";
}

/** Galeria de prévia (no máximo 24 miniaturas, para não pesar no celular). */
function Gallery({ files, note }: { files: OutputFile[]; note: string }) {
  const shown = useMemo(() => files.slice(0, 24), [files]);
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const u = shown.map((f) => URL.createObjectURL(f.blob));
    setUrls(u);
    return () => u.forEach((x) => URL.revokeObjectURL(x));
  }, [shown]);
  if (files.length === 0) return null;
  return (
    <div>
      <h3 className="font-semibold">Imagens encontradas</h3>
      <p className="mb-3 text-sm text-muted-foreground" data-testid="quality-note">
        {note}
      </p>
      <ul
        className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"
        data-testid="image-gallery"
        aria-label="Prévia das imagens extraídas"
      >
        {shown.map((f, i) => (
          <li key={f.name} className="overflow-hidden rounded-xl border bg-muted/40">
            {urls[i] && (
              <img
                src={urls[i]}
                alt={`Imagem ${i + 1}: ${f.note ?? f.name}`}
                className="h-32 w-full bg-[repeating-conic-gradient(#e5e5e5_0%_25%,#fff_0%_50%)] bg-[length:16px_16px] object-contain"
                loading="lazy"
              />
            )}
            <p className="truncate px-2 py-1.5 text-xs text-muted-foreground" title={f.name}>
              {f.note}
            </p>
          </li>
        ))}
      </ul>
      {files.length > shown.length && (
        <p className="mt-2 text-sm text-muted-foreground">
          Mostrando {shown.length} de {files.length}. Todas estão no ZIP.
        </p>
      )}
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: { skipSmall: true },
  actionLabel: "Extrair imagens",
  Options: ({ value, onChange }) => (
    <OptionGroup title="Opções">
      <OptionSwitch
        label={`Ignorar imagens pequenas (menos de ${DEFAULT_MIN_SIZE} px)`}
        description="Deixa de fora ícones, marcadores, linhas e pixels de rastreamento."
        checked={value.skipSmall}
        onChange={(skipSmall) => onChange({ ...value, skipSmall })}
      />
    </OptionGroup>
  ),
  run: async (files, o, ctx): Promise<RunResult> => {
    const collected: Collected[] = [];
    const seen = new Set<string>();
    let duplicates = 0;
    let tiny = 0;
    let failed = 0;
    let pages = 0;
    for (let fi = 0; fi < files.length; fi++) {
      throwIfAborted(ctx.signal);
      const file = files[fi];
      const span = 1 / files.length;
      const base = fi * span;
      const prefix = files.length > 1 ? `(${fi + 1}/${files.length}) ` : "";
      ctx.onProgress(base, `${prefix}Lendo ${file.name}…`);
      const bytes = await readBytes(file.file);
      const r = await extractImages(bytes, {
        name: file.name,
        minSize: o.skipSmall ? DEFAULT_MIN_SIZE : 1,
        signal: ctx.signal,
        onProgress: (f) => ctx.onProgress(base + f * span * 0.8, `${prefix}Procurando imagens…`),
      });
      pages += r.pageCount;
      tiny += r.tiny;
      failed += r.failed;
      for (const img of r.images) {
        // duplicatas também entre arquivos diferentes
        if (seen.has(img.hash)) {
          duplicates++;
          continue;
        }
        seen.add(img.hash);
        collected.push({ file: file.name, ...img });
      }
      duplicates += r.duplicates;
      if (r.pending.length) {
        ctx.onProgress(base + span * 0.8, `${prefix}Decodificando imagens especiais…`);
        const dec = await withPdfjs(bytes, file.name, (doc) =>
          decodePendingWithPdfjs(doc, r.pending, {
            signal: ctx.signal,
            onProgress: (f) => ctx.onProgress(base + span * (0.8 + f * 0.2)),
          }),
        );
        failed += dec.failed;
        for (const img of dec.images) {
          if (seen.has(img.hash)) {
            duplicates++;
            continue;
          }
          seen.add(img.hash);
          collected.push({
            file: file.name,
            page: img.page,
            width: img.width,
            height: img.height,
            ext: "png",
            bytes: img.png,
            source: "convertida",
          });
        }
      }
    }
    ctx.onProgress(1, "Pronto");

    // ordem natural: arquivo, depois página
    const order = new Map(files.map((f, i) => [f.name, i]));
    collected.sort((a, b) => order.get(a.file)! - order.get(b.file)! || a.page - b.page);
    const perFile = new Map<string, number>();
    for (const c of collected) perFile.set(c.file, (perFile.get(c.file) ?? 0) + 1);
    const counters = new Map<string, number>();
    const out: OutputFile[] = collected.map((c) => {
      const n = (counters.get(c.file) ?? 0) + 1;
      counters.set(c.file, n);
      return {
        name: extractedImageName(baseName(c.file), n, perFile.get(c.file)!, c.ext),
        blob: blobFrom(c.bytes, c.ext),
        note: `${c.width} × ${c.height} px · página ${c.page}${c.source === "original" ? " · original" : ""}`,
      };
    });

    const originals = collected.filter((c) => c.source === "original").length;
    const stats = [
      {
        label: "Imagens",
        value: String(out.length),
        tone: out.length ? ("good" as const) : ("warn" as const),
      },
      { label: "Páginas analisadas", value: String(pages) },
    ];
    if (out.length)
      stats.push({
        label: "Tamanho total",
        value: formatBytes(out.reduce((s, f) => s + f.blob.size, 0)),
        tone: "good",
      });
    const warnings: string[] = [];
    if (duplicates)
      warnings.push(
        `${duplicates === 1 ? "1 imagem repetida foi ignorada" : `${duplicates} imagens repetidas foram ignoradas`} (a mesma imagem aparece mais de uma vez no PDF).`,
      );
    if (tiny)
      warnings.push(
        `${tiny === 1 ? "1 imagem pequena foi deixada de fora" : `${tiny} imagens pequenas foram deixadas de fora`} (ícones, linhas ou detalhes com menos de ${DEFAULT_MIN_SIZE} px). Desative a opção “Ignorar imagens pequenas” para incluí-las.`,
      );
    if (failed)
      warnings.push(
        `${failed === 1 ? "1 imagem não pôde ser lida" : `${failed} imagens não puderam ser lidas`} (formato incomum ou dados danificados).`,
      );

    if (out.length === 0) {
      return {
        message: "Nenhuma imagem encontrada",
        files: [],
        stats,
        warnings: [
          "Este PDF não tem imagens incorporadas que possam ser extraídas. Se as páginas forem desenhos vetoriais, textos ou gráficos, use a ferramenta PDF para JPG para transformar a página inteira em imagem.",
          ...warnings,
        ],
      };
    }
    const converted = out.length - originals;
    const qualityNote =
      originals === 0
        ? "As imagens foram salvas em PNG, sem perdas."
        : converted === 0
          ? "As imagens em JPG foram copiadas exatamente como estavam no PDF, sem recompressão."
          : `${originals} ${originals === 1 ? "imagem em JPG foi copiada" : "imagens em JPG foram copiadas"} exatamente como estava${originals === 1 ? "" : "m"} no PDF; ${converted === 1 ? "a outra foi salva" : `as outras ${converted} foram salvas`} em PNG, sem perdas.`;
    return {
      message: out.length === 1 ? "1 imagem extraída" : `${out.length} imagens extraídas`,
      files: out,
      stats,
      warnings,
      extra: <Gallery files={out} note={qualityNote} />,
    };
  },
};

export default mod;
