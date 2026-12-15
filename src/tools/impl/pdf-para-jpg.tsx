import type { OptionsProps, OutputFile, ToolModule } from "@/tools/types";
import { canvasToBlob, releaseCanvas, renderPage } from "@/lib/pdf/pdfjs";
import { maxCanvasPixels, withPdfjs } from "@/lib/pdf-extraction";
import { pageImageName, setJpegDpi, setPngDpi } from "@/engine/raster";
import { parsePageList } from "@/engine/ranges";
import { baseName, blobFrom, formatBytes, readBytes } from "@/lib/files";
import { Errors, throwIfAborted, toUserMessage } from "@/lib/errors";
import { runEach, yieldToBrowser } from "@/lib/batch";
import { OptionChoices, OptionGroup, OptionSlider, OptionText } from "@/components/tool/opts";

type Format = "jpg" | "png";
type Dpi = "72" | "150" | "300";
type PageMode = "todas" | "intervalo";

interface Options {
  format: Format;
  dpi: Dpi;
  /** qualidade do JPG, 50–100 */
  quality: number;
  pages: PageMode;
  range: string;
}

function initialFormat(): Format {
  if (typeof window === "undefined") return "jpg";
  const f = new URLSearchParams(window.location.search).get("formato")?.toLowerCase();
  return f === "png" ? "png" : "jpg";
}

const DPI_LABEL: Record<Dpi, string> = {
  "72": "72 DPI (tela)",
  "150": "150 DPI (padrão)",
  "300": "300 DPI (impressão)",
};

function PdfToImageOptions({ files, value, onChange }: OptionsProps<Options>) {
  const single = files.length === 1 ? files[0] : undefined;
  let rangeError: string | null = null;
  if (value.pages === "intervalo" && value.range.trim() && single?.pageCount) {
    try {
      parsePageList(value.range, single.pageCount);
    } catch (e) {
      rangeError = toUserMessage(e);
    }
  }
  return (
    <div className="space-y-6">
      <OptionGroup title="Formato da imagem">
        <OptionChoices<Format>
          label="Formato da imagem"
          value={value.format}
          onChange={(format) => onChange({ ...value, format })}
          choices={[
            {
              value: "jpg",
              label: "JPG",
              description: "Arquivo menor. Ideal para WhatsApp, redes sociais e e-mail.",
            },
            {
              value: "png",
              label: "PNG",
              description: "Sem perda de qualidade. Melhor para textos, tabelas e gráficos.",
            },
          ]}
        />
      </OptionGroup>

      <OptionGroup title="Resolução">
        <OptionChoices<Dpi>
          label="Resolução"
          columns={3}
          value={value.dpi}
          onChange={(dpi) => onChange({ ...value, dpi })}
          choices={[
            { value: "72", label: DPI_LABEL["72"], description: "Leve, para ver na tela." },
            {
              value: "150",
              label: DPI_LABEL["150"],
              description: "Boa leitura em qualquer tela.",
              badge: "Recomendado",
            },
            {
              value: "300",
              label: DPI_LABEL["300"],
              description: "Para imprimir. Arquivos bem maiores.",
            },
          ]}
        />
        {value.format === "jpg" && (
          <OptionSlider
            label="Qualidade do JPG"
            value={value.quality}
            min={50}
            max={100}
            step={5}
            onChange={(quality) => onChange({ ...value, quality })}
            format={(v) => `${v}%`}
          />
        )}
      </OptionGroup>

      <OptionGroup title="Páginas">
        <OptionChoices<PageMode>
          label="Páginas a converter"
          value={value.pages}
          onChange={(pages) => onChange({ ...value, pages })}
          choices={[
            {
              value: "todas",
              label: "Todas as páginas",
              description: single?.pageCount
                ? `${single.pageCount} ${single.pageCount === 1 ? "imagem" : "imagens"}`
                : "Uma imagem por página.",
            },
            { value: "intervalo", label: "Escolher páginas", description: "Ex.: 1-3, 5, 8-" },
          ]}
        />
        {value.pages === "intervalo" && (
          <>
            <OptionText
              label="Páginas (ex.: 1-3, 5, 8-)"
              value={value.range}
              onChange={(range) => onChange({ ...value, range })}
              placeholder="1-3, 5, 8-"
              hint={
                files.length > 1
                  ? "O mesmo intervalo vale para todos os arquivos."
                  : "Use vírgulas e hífens. “8-” vai até a última página."
              }
            />
            {rangeError && (
              <p className="text-sm text-destructive" role="alert" data-testid="range-error">
                {rangeError}
              </p>
            )}
          </>
        )}
      </OptionGroup>
    </div>
  );
}

const mod: ToolModule<Options> = {
  // getter: lê ?formato=png a cada vez que a ferramenta é (re)iniciada
  get defaultOptions(): Options {
    return { format: initialFormat(), dpi: "150", quality: 90, pages: "todas", range: "" };
  },
  actionLabel: "Converter em imagens",
  Options: PdfToImageOptions,
  validate: (files, o) => {
    if (o.pages === "intervalo") {
      if (!o.range.trim()) return "Informe as páginas que deseja converter (ex.: 1-3, 5).";
      for (const f of files) {
        if (!f.pageCount) continue;
        try {
          parsePageList(o.range, f.pageCount);
        } catch (e) {
          return files.length > 1 ? `"${f.name}": ${toUserMessage(e)}` : toUserMessage(e);
        }
      }
    }
    return null;
  },
  run: async (files, o, ctx) => {
    const dpi = Number(o.dpi);
    const type = o.format === "png" ? "image/png" : "image/jpeg";
    const maxPixels = maxCanvasPixels();
    const reduced: string[] = [];
    const outputs = await runEach(files, ctx, async (file, sub) => {
      const bytes = await readBytes(file.file);
      return withPdfjs(bytes, file.name, async (doc) => {
        const total = doc.numPages;
        const pages =
          o.pages === "intervalo"
            ? parsePageList(o.range, total)
            : Array.from({ length: total }, (_, i) => i + 1);
        if (pages.length === 0) throw Errors.noPages();
        const base = baseName(file.name);
        const out: OutputFile[] = [];
        for (let i = 0; i < pages.length; i++) {
          throwIfAborted(sub.signal);
          sub.onProgress(i / pages.length, `Página ${pages[i]} de ${total}…`);
          const canvas = await renderPage(doc, pages[i], { dpi, maxPixels });
          let blob: Blob;
          let width: number;
          let height: number;
          try {
            width = canvas.width;
            height = canvas.height;
            const page = await doc.getPage(pages[i]);
            const vp = page.getViewport({ scale: 1 });
            const realDpi = Math.round((width / vp.width) * 72);
            if (realDpi < dpi - 1)
              reduced.push(
                `${files.length > 1 ? `${file.name}, ` : ""}página ${pages[i]} (${realDpi} DPI)`,
              );
            const encoded = await canvasToBlob(canvas, type, o.quality / 100);
            const raw = await readBytes(encoded);
            const withDpi = o.format === "png" ? setPngDpi(raw, realDpi) : setJpegDpi(raw, realDpi);
            blob = blobFrom(withDpi, o.format);
          } finally {
            releaseCanvas(canvas);
          }
          out.push({
            name: pageImageName(base, pages[i], total, o.format),
            blob,
            note: `${width} × ${height} px`,
          });
          if (i % 4 === 3) await yieldToBrowser();
        }
        sub.onProgress(1);
        return out;
      });
    });
    const totalBytes = outputs.reduce((s, f) => s + f.blob.size, 0);
    const warnings: string[] = [];
    if (reduced.length)
      warnings.push(
        `Página grande demais para a memória do navegador nesta resolução; foi gerada com resolução menor: ${reduced.slice(0, 5).join("; ")}${reduced.length > 5 ? "…" : ""}.`,
      );
    return {
      message:
        outputs.length === 1
          ? "Página convertida em imagem"
          : `${outputs.length} páginas convertidas em imagens`,
      files: outputs,
      stats: [
        { label: "Imagens", value: String(outputs.length) },
        { label: "Formato", value: o.format.toUpperCase() },
        { label: "Resolução", value: `${dpi} DPI` },
        { label: "Tamanho total", value: formatBytes(totalBytes) },
      ],
      warnings,
    };
  },
};

export default mod;
