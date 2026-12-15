import type { OutputFile, ToolModule } from "@/tools/types";
import {
  buildSearchablePdfFromImages,
  meanConfidence,
  type ImagePageInput,
} from "@/engine/ocr-layer";
import { recognizeImage, terminateOcr, type OcrLang } from "@/lib/ocr";
import { canvasBytes, decodeImage, drawToCanvas } from "@/lib/image";
import { releaseCanvas } from "@/lib/pdf/pdfjs";
import { baseName, blobFrom, formatBytes, outputName } from "@/lib/files";
import { yieldToBrowser } from "@/lib/batch";
import { throwIfAborted } from "@/lib/errors";
import { OptionGroup, OptionSwitch } from "@/components/tool/opts";
import { OcrLanguagePicker } from "@/components/tool/OcrLanguagePicker";

interface Options {
  langs: OcrLang[];
  makePdf: boolean;
}

/**
 * Lado maior da imagem enviada ao OCR. Fotos de celular (12+ MP) são reduzidas:
 * acima disso o ganho de precisão é pequeno e o consumo de memória explode no celular.
 */
const OCR_MAX_SIDE = 3500;

const mod: ToolModule<Options> = {
  defaultOptions: { langs: ["por"], makePdf: false },
  actionLabel: "Reconhecer texto (OCR)",
  validate: (_files, o) => (o.langs.length === 0 ? "Escolha pelo menos um idioma." : null),
  Options: ({ value, onChange, files }) => (
    <div className="space-y-6">
      <OcrLanguagePicker value={value.langs} onChange={(langs) => onChange({ ...value, langs })} />
      <OptionGroup title="Saída">
        <OptionSwitch
          label="Gerar também PDF pesquisável"
          description={
            files.length > 1
              ? "Um PDF com uma página por imagem, na ordem da lista, com o texto reconhecido invisível por cima (dá para pesquisar e copiar)."
              : "Um PDF com a imagem e o texto reconhecido invisível por cima (dá para pesquisar e copiar)."
          }
          checked={value.makePdf}
          onChange={(makePdf) => onChange({ ...value, makePdf })}
        />
      </OptionGroup>
    </div>
  ),
  run: async (files, o, ctx) => {
    const sections: { name: string; text: string }[] = [];
    const confidences: number[] = [];
    const pdfPages: ImagePageInput[] = [];
    const empty: string[] = [];
    let words = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        throwIfAborted(ctx.signal);
        const f = files[i];
        const span = (o.makePdf ? 0.9 : 0.98) / files.length;
        const base = i * span;
        const label =
          files.length > 1
            ? `Reconhecendo ${f.name} (${i + 1} de ${files.length})…`
            : "Reconhecendo o texto…";
        ctx.onProgress(base, label);
        // a orientação EXIF (fotos de celular "deitadas") é aplicada na decodificação
        const decoded = await decodeImage(f.file, f.name);
        const canvas = drawToCanvas(decoded.bitmap, {
          maxSide: OCR_MAX_SIDE,
          background: "#ffffff",
        });
        decoded.bitmap.close();
        try {
          const r = await recognizeImage(canvas, canvas.width, canvas.height, {
            langs: o.langs,
            signal: ctx.signal,
            onProgress: (p, l) =>
              ctx.onProgress(
                base + Math.max(0, Math.min(1, p)) * span,
                p > 0 ? label : (l ?? label),
              ),
          });
          sections.push({ name: f.name, text: r.text });
          if (r.words.length) confidences.push(r.confidence);
          words += r.words.length;
          if (!r.words.length) empty.push(f.name);
          if (o.makePdf) {
            const png = f.kind === "png" || f.kind === "gif" || f.kind === "bmp";
            pdfPages.push({
              bytes: await canvasBytes(canvas, png ? "image/png" : "image/jpeg", 0.92),
              format: png ? "png" : "jpg",
              width: canvas.width,
              height: canvas.height,
              ocr: r,
            });
          }
        } finally {
          releaseCanvas(canvas);
        }
        await yieldToBrowser();
      }

      const text =
        sections.length === 1
          ? sections[0].text
          : sections.map((s) => `===== ${s.name} =====\n\n${s.text}`).join("\n\n");
      const single = files.length === 1;
      const outputs: OutputFile[] = [
        {
          name: single ? outputName(files[0].name, "texto", "txt") : "texto-reconhecido.txt",
          blob: blobFrom(text, "txt"),
          note: `${words.toLocaleString("pt-BR")} palavras`,
        },
      ];
      if (o.makePdf) {
        ctx.onProgress(0.94, "Montando o PDF pesquisável…");
        const pdf = await buildSearchablePdfFromImages(pdfPages, {
          signal: ctx.signal,
          title: single ? baseName(files[0].name) : undefined,
        });
        outputs.push({
          name: single
            ? outputName(files[0].name, "pesquisavel", "pdf")
            : "imagens-pesquisaveis.pdf",
          blob: blobFrom(pdf.bytes, "pdf"),
          note: `${pdf.pageCount} ${pdf.pageCount === 1 ? "página" : "páginas"} · ${formatBytes(pdf.bytes.length)}`,
        });
      }
      ctx.onProgress(1);

      const conf = meanConfidence(confidences);
      const warnings: string[] = [];
      if (empty.length)
        warnings.push(
          empty.length === files.length
            ? "Nenhum texto foi encontrado. Confira se a imagem tem texto nítido, bem iluminado e no idioma escolhido. Texto manuscrito geralmente não é reconhecido."
            : `Nenhum texto foi encontrado em: ${empty.join(", ")}.`,
        );
      if (conf !== null && conf < 60 && words > 0)
        warnings.push(
          "A confiança do reconhecimento ficou baixa. Revise o texto: fotos tortas, borradas, com sombra ou letras muito pequenas geram erros.",
        );
      return {
        message: words > 0 ? "Texto reconhecido" : "Nenhum texto encontrado",
        files: outputs,
        text,
        stats: [
          { label: "Imagens", value: String(files.length) },
          {
            label: "Palavras",
            value: words.toLocaleString("pt-BR"),
            tone: words > 0 ? "good" : "warn",
          },
          ...(conf !== null && words > 0
            ? [
                {
                  label: "Confiança média",
                  value: `${Math.round(conf)}%`,
                  tone: (conf >= 80 ? "good" : conf < 60 ? "warn" : "default") as
                    | "good"
                    | "warn"
                    | "default",
                },
              ]
            : []),
        ],
        warnings,
      };
    } finally {
      void terminateOcr();
    }
  },
};

export default mod;
