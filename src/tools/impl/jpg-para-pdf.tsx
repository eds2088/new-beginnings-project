import type { OutputFile, ToolModule } from "@/tools/types";
import {
  imagesToPdf,
  type EmbeddableImage,
  type ImageMargin,
  type ImageOrientation,
  type ImagePageSize,
} from "@/engine/images-pdf";
import { blobFrom, formatBytes, outputName } from "@/lib/files";
import { throwIfAborted } from "@/lib/errors";
import { prepareImage, REDUCE_MAX_SIDE } from "@/lib/image-pdf-prep";
import { OptionChoices, OptionGroup, OptionSwitch } from "@/components/tool/opts";

interface Options {
  pageSize: ImagePageSize;
  orientation: ImageOrientation;
  margin: ImageMargin;
  output: "um-pdf" | "pdf-por-imagem";
  reduce: boolean;
}

const mod: ToolModule<Options> = {
  defaultOptions: {
    pageSize: "A4",
    orientation: "auto",
    margin: "pequena",
    output: "um-pdf",
    reduce: false,
  },
  actionLabel: "Converter para PDF",
  validate: (files) => (files.length === 0 ? "Escolha pelo menos uma imagem." : null),
  Options: ({ value, onChange, files, disabled }) => {
    const set = <K extends keyof Options>(k: K, v: Options[K]) => onChange({ ...value, [k]: v });
    return (
      <div className="space-y-6">
        {files.length > 1 && (
          <p className="text-sm text-muted-foreground">
            A ordem da lista acima é a ordem das páginas. Arraste ou use as setas para reorganizar.
          </p>
        )}
        <OptionChoices
          label="Tamanho da página"
          value={value.pageSize}
          onChange={(v) => set("pageSize", v)}
          columns={3}
          choices={[
            { value: "A4", label: "A4", description: "21 × 29,7 cm" },
            { value: "Carta", label: "Carta", description: "21,6 × 27,9 cm" },
            {
              value: "ajustar",
              label: "Ajustar à imagem",
              description: "A página fica do tamanho da imagem",
            },
          ]}
        />
        {value.pageSize !== "ajustar" && (
          <OptionChoices
            label="Orientação"
            value={value.orientation}
            onChange={(v) => set("orientation", v)}
            columns={3}
            choices={[
              {
                value: "auto",
                label: "Automática",
                description: "Cada página segue a imagem: em pé ou deitada",
              },
              { value: "retrato", label: "Retrato", description: "Todas em pé" },
              { value: "paisagem", label: "Paisagem", description: "Todas deitadas" },
            ]}
          />
        )}
        <OptionChoices
          label="Margem"
          value={value.margin}
          onChange={(v) => set("margin", v)}
          columns={3}
          choices={[
            { value: "sem", label: "Sem margem" },
            { value: "pequena", label: "Pequena", description: "1 cm" },
            { value: "grande", label: "Grande", description: "2,5 cm" },
          ]}
        />
        <OptionChoices
          label="Resultado"
          value={value.output}
          onChange={(v) => set("output", v)}
          choices={[
            {
              value: "um-pdf",
              label: "Um PDF com todas as imagens",
              description: "Uma imagem por página, na ordem da lista",
            },
            {
              value: "pdf-por-imagem",
              label: "Um PDF para cada imagem",
              description: "Baixe tudo de uma vez em um arquivo .zip",
            },
          ]}
        />
        <OptionGroup>
          <OptionSwitch
            label="Reduzir tamanho de fotos de celular"
            description={`Imagens com mais de ${REDUCE_MAX_SIDE.toLocaleString("pt-BR")} px no lado maior são reduzidas para ${REDUCE_MAX_SIDE.toLocaleString("pt-BR")} px e salvas em JPEG (qualidade 85%). PNGs continuam PNG. Útil para portais com limite de tamanho.`}
            checked={value.reduce}
            onChange={(v) => set("reduce", v)}
            disabled={disabled}
          />
        </OptionGroup>
        <p className="text-xs text-muted-foreground">
          Fotos de celular aparecem na posição certa (respeitamos a rotação gravada pela câmera) e
          os dados EXIF, como a localização GPS, não são copiados para o PDF.
        </p>
      </div>
    );
  },
  run: async (files, o, ctx) => {
    const prepared: EmbeddableImage[] = [];
    let reduced = 0;
    let converted = 0;
    const n = files.length;
    for (let i = 0; i < n; i++) {
      throwIfAborted(ctx.signal);
      ctx.onProgress((i / n) * 0.5, n > 1 ? `Lendo imagem ${i + 1} de ${n}…` : "Lendo a imagem…");
      const p = await prepareImage(files[i], { reduce: o.reduce });
      if (p.reduced) reduced++;
      if (p.converted) converted++;
      prepared.push(p.image);
    }
    const layout = { pageSize: o.pageSize, orientation: o.orientation, margin: o.margin };
    const out: OutputFile[] = [];
    if (o.output === "um-pdf" || n === 1) {
      const r = await imagesToPdf(prepared, {
        ...layout,
        signal: ctx.signal,
        onProgress: (f) => ctx.onProgress(0.5 + f * 0.45, "Montando o PDF…"),
      });
      out.push({
        name: n === 1 ? outputName(files[0].name, "", "pdf") : "imagens-em-pdf.pdf",
        blob: blobFrom(r.bytes, "pdf"),
        note: `${r.pageCount} ${r.pageCount === 1 ? "página" : "páginas"}`,
      });
    } else {
      for (let i = 0; i < n; i++) {
        throwIfAborted(ctx.signal);
        ctx.onProgress(0.5 + (i / n) * 0.45, `Criando PDF ${i + 1} de ${n}…`);
        const r = await imagesToPdf([prepared[i]], { ...layout, signal: ctx.signal });
        out.push({
          name: outputName(files[i].name, "", "pdf"),
          blob: blobFrom(r.bytes, "pdf"),
          note: "1 página",
        });
      }
    }
    ctx.onProgress(1);
    const size = out.reduce((s, f) => s + f.blob.size, 0);
    const totalIn = files.reduce((s, f) => s + f.size, 0);
    const warnings: string[] = [];
    if (reduced)
      warnings.push(
        `${reduced} ${reduced === 1 ? "imagem foi reduzida" : "imagens foram reduzidas"} para no máximo ${REDUCE_MAX_SIDE.toLocaleString("pt-BR")} px.`,
      );
    if (o.reduce && reduced === 0)
      warnings.push(
        `Nenhuma imagem passava de ${REDUCE_MAX_SIDE.toLocaleString("pt-BR")} px, então todas foram mantidas como estavam.`,
      );
    if (files.some((f) => f.kind === "gif"))
      warnings.push("Em GIFs animados, só o primeiro quadro entra no PDF.");
    return {
      message:
        out.length === 1
          ? n === 1
            ? "Imagem convertida em PDF"
            : `${n} imagens em um PDF`
          : `${out.length} PDFs criados`,
      files: out,
      warnings,
      stats: [
        { label: "Imagens", value: String(n) },
        ...(converted ? [{ label: "Imagens convertidas", value: String(converted) }] : []),
        {
          label: "Tamanho",
          value: formatBytes(size),
          tone: size <= totalIn ? ("good" as const) : ("default" as const),
        },
      ],
    };
  },
};

export default mod;
