import type { OutputFile, RunStat, ToolModule } from "@/tools/types";
import { OptionChoices, OptionGroup, OptionSwitch } from "@/components/tool/opts";
import { OfficeEngineChoice, type OfficeEngine } from "@/components/tool/OfficeEngineChoice";
import { runEach } from "@/lib/batch";
import { baseName, blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { UserError } from "@/lib/errors";
import { slidesToPptx } from "@/engine/pdf2pptx";
import { SERVER_FALLBACK_WARNING, convertOnServerIfActive, renderSlides } from "@/lib/pdf-office";

type Quality = "padrao" | "alta";

interface Options {
  engine: OfficeEngine;
  quality: Quality;
  notes: boolean;
}

const DPI: Record<Quality, number> = { padrao: 150, alta: 200 };

const mod: ToolModule<Options> = {
  defaultOptions: { engine: "local", quality: "padrao", notes: true },
  actionLabel: "Converter para PowerPoint",
  validate: (files) => {
    const locked = files.find((f) => f.encrypted);
    if (locked)
      return `"${locked.name}" está protegido por senha. Desbloqueie antes de converter (ferramenta Desbloquear PDF).`;
    return null;
  },
  Options: ({ value, onChange, disabled }) => (
    <OptionGroup
      title="Opções"
      description={
        value.engine === "local"
          ? "Cada página vira um slide com a página inteira como imagem: o visual fica idêntico, mas o texto dos slides não é editável."
          : undefined
      }
    >
      <OfficeEngineChoice
        value={value.engine}
        onChange={(engine) => onChange({ ...value, engine })}
        localDescription="Cada página vira um slide-imagem, sem enviar o arquivo."
      />
      {value.engine === "local" && (
        <>
          <OptionChoices<Quality>
            label="Qualidade das imagens"
            value={value.quality}
            onChange={(quality) => onChange({ ...value, quality })}
            choices={[
              {
                value: "padrao",
                label: "Padrão (150 DPI)",
                description: "Boa nitidez na tela e no projetor, arquivo menor.",
              },
              {
                value: "alta",
                label: "Alta (200 DPI)",
                description: "Texto pequeno mais nítido; arquivo maior.",
              },
            ]}
          />
          <OptionSwitch
            label="Colocar o texto de cada página nas anotações do slide"
            description="Permite buscar e copiar o texto pelo painel de anotações do PowerPoint."
            checked={value.notes}
            onChange={(notes) => onChange({ ...value, notes })}
            disabled={disabled}
          />
        </>
      )}
    </OptionGroup>
  ),
  run: async (files, o, ctx) => {
    const warnings: string[] = [];
    let totalSlides = 0;
    let totalBytes = 0;
    let noText = 0;
    let localCount = 0;
    const multi = files.length > 1;
    const outs = await runEach(files, ctx, async (f, sub): Promise<OutputFile[]> => {
      const prefix = multi ? `${f.name}: ` : "";
      if (o.engine === "servidor") {
        sub.onProgress(0.1, "Enviando para o conversor…");
        const blob = await convertOnServerIfActive(f.file, "pptx", sub.signal);
        if (blob) return [{ name: outputName(f.name, "", "pptx"), blob, note: "alta fidelidade" }];
        warnings.push(prefix + SERVER_FALLBACK_WARNING);
      }
      const bytes = await readBytes(f.file);
      let slides;
      try {
        slides = await renderSlides(bytes, {
          name: f.name,
          dpi: DPI[o.quality],
          notes: o.notes,
          signal: sub.signal,
          onProgress: (x, label) => sub.onProgress(x * 0.85, label),
        });
      } catch (e) {
        if (multi && e instanceof UserError && !e.message.includes(f.name))
          throw new UserError(`${f.name}: ${e.message}`, e.code);
        throw e;
      }
      sub.onProgress(0.9, "Montando a apresentação…");
      const r = await slidesToPptx(slides, { title: baseName(f.name), signal: sub.signal });
      localCount++;
      totalSlides += r.slides;
      totalBytes += r.bytes.length;
      if (o.notes) noText += r.slides - r.withNotes;
      sub.onProgress(1);
      return [
        {
          name: outputName(f.name, "", "pptx"),
          blob: blobFrom(r.bytes, "pptx"),
          note: `${r.slides} ${r.slides === 1 ? "slide" : "slides"}`,
        },
      ];
    });
    const stats: RunStat[] = [];
    if (multi) stats.push({ label: "Arquivos", value: String(files.length) });
    if (localCount > 0) {
      stats.push(
        { label: "Slides", value: String(totalSlides) },
        { label: "Tamanho", value: formatBytes(totalBytes) },
      );
      warnings.push(
        "Os slides mostram cada página como imagem: para mudar textos, edite no PDF antes ou use a ferramenta PDF para Word.",
      );
      if (o.notes && noText > 0)
        warnings.push(
          noText === totalSlides
            ? "O PDF não tem texto selecionável (parece digitalizado), então as anotações ficaram vazias. Use antes a ferramenta “OCR em PDF” se precisar do texto."
            : `${noText} ${noText === 1 ? "slide ficou" : "slides ficaram"} sem anotações porque a página não tem texto selecionável.`,
        );
    }
    return {
      message: multi ? `${files.length} apresentações prontas` : "Apresentação PowerPoint pronta",
      files: outs,
      stats,
      warnings,
    };
  },
};

export default mod;
