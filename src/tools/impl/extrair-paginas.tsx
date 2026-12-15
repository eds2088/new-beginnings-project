import { useEffect } from "react";
import type { OptionsProps, OutputFile, ToolModule } from "@/tools/types";
import { extractPages, splitByGroups } from "@/engine/organize";
import { formatPageList } from "@/engine/ranges";
import { blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { pagesSuffix } from "@/lib/page-names";
import { OptionGroup, OptionSwitch } from "@/components/tool/opts";
import { PagePicker, isLocked, usePageCount } from "@/components/tool/PagePicker";

interface Options {
  /** arquivo ao qual a seleção pertence (a seleção é descartada se o arquivo mudar) */
  fileId: string | null;
  pages: number[];
  separate: boolean;
}

function ExtractOptions({ files, value, onChange, disabled }: OptionsProps<Options>) {
  const file = files[0];
  const { locked } = usePageCount(file);
  useEffect(() => {
    if (file && value.fileId !== file.id) onChange({ ...value, fileId: file.id, pages: [] });
  }, [file, value, onChange]);
  if (!file) return null;
  const pages = value.fileId === file.id ? value.pages : [];
  return (
    <div className="space-y-6">
      <OptionGroup title="Páginas para extrair">
        <PagePicker
          file={file}
          value={pages}
          onChange={(next) => onChange({ ...value, fileId: file.id, pages: next })}
          textLabel="Páginas selecionadas"
          quick={["all", "odd", "even", "clear"]}
          disabled={disabled}
        />
      </OptionGroup>
      {!locked && (
        <OptionGroup title="Como salvar">
          <OptionSwitch
            label="Salvar cada página selecionada em um arquivo separado"
            description="Você recebe um PDF por página e pode baixar todos de uma vez em .zip."
            checked={value.separate}
            onChange={(separate) => onChange({ ...value, separate })}
            disabled={disabled}
          />
        </OptionGroup>
      )}
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: { fileId: null, pages: [], separate: false },
  actionLabel: "Extrair páginas",
  validate: (files, o) => {
    const f = files[0];
    if (isLocked(f)) return `"${f.name}" está protegido por senha. Desbloqueie antes de extrair.`;
    if (o.fileId !== f.id || o.pages.length === 0)
      return "Selecione pelo menos uma página para extrair.";
    return null;
  },
  Options: ExtractOptions,
  run: async (files, o, ctx) => {
    const f = files[0];
    ctx.onProgress(0.05, "Lendo o arquivo…");
    const bytes = await readBytes(f.file);
    const pages = Array.from(new Set(o.pages)).sort((a, b) => a - b);
    const list = formatPageList(pages);

    if (!o.separate || pages.length === 1) {
      ctx.onProgress(0.2, "Copiando páginas…");
      const out = await extractPages(bytes, pages, {
        name: f.name,
        signal: ctx.signal,
        onProgress: (x) => ctx.onProgress(0.2 + x * 0.75),
      });
      return {
        message:
          pages.length === 1 ? "Página extraída" : `${pages.length} páginas extraídas em um PDF`,
        files: [
          {
            name: outputName(f.name, pagesSuffix(pages), "pdf"),
            blob: blobFrom(out, "pdf"),
            note: `${pages.length} ${pages.length === 1 ? "página" : "páginas"}`,
          },
        ],
        stats: [
          { label: "Páginas extraídas", value: list },
          { label: "Total", value: String(pages.length) },
          { label: "Tamanho", value: formatBytes(out.length) },
        ],
      };
    }

    ctx.onProgress(0.1, "Separando páginas…");
    const parts = await splitByGroups(
      bytes,
      pages.map((p) => [p]),
      {
        name: f.name,
        signal: ctx.signal,
        onProgress: (x) => ctx.onProgress(0.1 + x * 0.85, "Separando páginas…"),
      },
    );
    const outs: OutputFile[] = parts.map((b, i) => ({
      name: outputName(f.name, `pagina-${pages[i]}`, "pdf"),
      blob: blobFrom(b, "pdf"),
      note: "1 página",
    }));
    return {
      message: `${pages.length} páginas salvas em arquivos separados`,
      files: outs,
      stats: [
        { label: "Páginas extraídas", value: list },
        { label: "Arquivos", value: String(outs.length) },
      ],
    };
  },
};

export default mod;
