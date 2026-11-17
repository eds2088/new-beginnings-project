import { useEffect } from "react";
import type { OptionsProps, ToolModule } from "@/tools/types";
import { removePages } from "@/engine/organize";
import { formatPageList } from "@/engine/ranges";
import { blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { pagesSuffix } from "@/lib/page-names";
import { OptionGroup } from "@/components/tool/opts";
import { PagePicker } from "@/components/tool/PagePicker";

interface Options {
  /** arquivo ao qual a seleção pertence (a seleção é descartada se o arquivo mudar) */
  fileId: string | null;
  /** páginas marcadas para remover (1-based) */
  pages: number[];
}

function RemoveOptions({ files, value, onChange, disabled }: OptionsProps<Options>) {
  const file = files[0];
  useEffect(() => {
    if (file && value.fileId !== file.id) onChange({ fileId: file.id, pages: [] });
  }, [file, value, onChange]);
  if (!file) return null;
  const pages = value.fileId === file.id ? value.pages : [];
  const total = file.pageCount;
  const removingAll = total !== undefined && pages.length >= total;
  return (
    <OptionGroup title="Páginas para remover">
      <PagePicker
        file={file}
        value={pages}
        onChange={(next) => onChange({ fileId: file.id, pages: next })}
        tone="remove"
        textLabel="Páginas que serão removidas"
        quick={["odd", "even", "invert", "clear"]}
        disabled={disabled}
        summary={(n, t) =>
          n === 0
            ? "Nenhuma página marcada"
            : `${n} para remover · ${Math.max(0, t - n)} ${t - n === 1 ? "fica" : "ficam"}`
        }
      />
      {removingAll && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm"
        >
          Todas as páginas estão marcadas. O PDF precisa ficar com pelo menos uma página —
          desmarque alguma.
        </p>
      )}
    </OptionGroup>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: { fileId: null, pages: [] },
  actionLabel: "Remover páginas",
  validate: (files, o) => {
    const f = files[0];
    if (f.encrypted) return `"${f.name}" está protegido por senha. Desbloqueie antes de remover páginas.`;
    if (o.fileId !== f.id || o.pages.length === 0)
      return "Marque pelo menos uma página para remover.";
    if (f.pageCount !== undefined && new Set(o.pages).size >= f.pageCount)
      return "Não é possível remover todas as páginas: o PDF precisa ficar com pelo menos uma.";
    return null;
  },
  Options: RemoveOptions,
  run: async (files, o, ctx) => {
    const f = files[0];
    ctx.onProgress(0.05, "Lendo o arquivo…");
    const bytes = await readBytes(f.file);
    ctx.onProgress(0.2, "Removendo páginas…");
    const r = await removePages(bytes, o.pages, {
      name: f.name,
      signal: ctx.signal,
      onProgress: (x) => ctx.onProgress(0.2 + x * 0.75),
    });
    const removedText = formatPageList(r.removed);
    return {
      message:
        r.removed.length === 1
          ? "1 página removida"
          : `${r.removed.length} páginas removidas`,
      files: [
        {
          name: outputName(f.name, `sem-${pagesSuffix(r.removed, "paginas-removidas")}`, "pdf"),
          blob: blobFrom(r.bytes, "pdf"),
          note: `${r.kept.length} ${r.kept.length === 1 ? "página" : "páginas"}`,
        },
      ],
      stats: [
        { label: "Removidas", value: String(r.removed.length) },
        { label: "Restantes", value: String(r.kept.length), tone: "good" },
        { label: "Páginas removidas", value: removedText },
        {
          label: "Tamanho",
          value: formatBytes(r.bytes.length),
          tone: r.bytes.length < f.size ? "good" : "default",
        },
      ],
    };
  },
};

export default mod;
