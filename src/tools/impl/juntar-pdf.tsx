import type { ToolModule } from "@/tools/types";
import { mergePdfs } from "@/engine/merge";
import { blobFrom, formatBytes, readBytes } from "@/lib/files";
import { OptionGroup, OptionSwitch } from "@/components/tool/opts";

interface Options {
  bookmarks: boolean;
  padOddForDuplex: boolean;
}

const mod: ToolModule<Options> = {
  defaultOptions: { bookmarks: true, padOddForDuplex: false },
  actionLabel: "Juntar PDFs",
  validate: (files) => {
    if (files.length < 2) return "Escolha pelo menos 2 PDFs para juntar.";
    const locked = files.find((f) => f.encrypted);
    if (locked) return `"${locked.name}" está protegido por senha. Desbloqueie antes de juntar.`;
    return null;
  },
  Options: ({ value, onChange, files }) => (
    <OptionGroup
      title="Opções"
      description={files.length > 1 ? "Arraste os arquivos acima para mudar a ordem." : undefined}
    >
      <OptionSwitch
        label="Criar marcadores com o nome de cada arquivo"
        description="O leitor de PDF mostra um sumário para pular direto para cada documento."
        checked={value.bookmarks}
        onChange={(bookmarks) => onChange({ ...value, bookmarks })}
      />
      <OptionSwitch
        label="Preparar para impressão frente e verso"
        description="Insere uma página em branco depois de arquivos com número ímpar de páginas, para cada documento começar numa folha nova."
        checked={value.padOddForDuplex}
        onChange={(padOddForDuplex) => onChange({ ...value, padOddForDuplex })}
      />
    </OptionGroup>
  ),
  run: async (files, options, ctx) => {
    ctx.onProgress(0.05, "Lendo arquivos…");
    const inputs = await Promise.all(
      files.map(async (f) => ({ bytes: await readBytes(f.file), name: f.name })),
    );
    const r = await mergePdfs(inputs, {
      ...options,
      signal: ctx.signal,
      onProgress: (f) => ctx.onProgress(0.1 + f * 0.85, "Juntando páginas…"),
    });
    const totalIn = files.reduce((s, f) => s + f.size, 0);
    return {
      message: `${files.length} PDFs juntados em um só`,
      files: [
        {
          name: "pdfs-juntados.pdf",
          blob: blobFrom(r.bytes, "pdf"),
          note: `${r.pageCount} páginas`,
        },
      ],
      stats: [
        { label: "Arquivos", value: String(files.length) },
        { label: "Páginas", value: String(r.pageCount) },
        {
          label: "Tamanho",
          value: `${formatBytes(r.bytes.length)}`,
          tone: r.bytes.length <= totalIn ? "good" : "default",
        },
      ],
    };
  },
};

export default mod;
