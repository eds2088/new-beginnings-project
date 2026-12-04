import type { ToolModule } from "@/tools/types";
import {
  buildSearchablePdf,
  hasMeaningfulText,
  meanConfidence,
  ocrPagesToText,
  type SearchablePdfPage,
} from "@/engine/ocr-layer";
import { formatPageList, parsePageList } from "@/engine/ranges";
import { extractText, releaseCanvas, renderPage } from "@/lib/pdf/pdfjs";
import { maxCanvasPixels, withPdfjs } from "@/lib/pdf-extraction";
import { recognizeImage, terminateOcr, type OcrLang } from "@/lib/ocr";
import { blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { runEach, yieldToBrowser } from "@/lib/batch";
import { UserError, throwIfAborted } from "@/lib/errors";
import { OptionChoices, OptionGroup, OptionSwitch, OptionText } from "@/components/tool/opts";
import { OcrLanguagePicker } from "@/components/tool/OcrLanguagePicker";

interface Options {
  langs: OcrLang[];
  dpi: "200" | "300";
  pagesMode: "all" | "range";
  range: string;
  skipText: boolean;
}

/** Acima disto o texto não é exibido inteiro na tela (o .txt continua completo). */
const INLINE_LIMIT = 300_000;

function pagesFor(o: Options, total: number, name: string): number[] {
  if (o.pagesMode === "all") return Array.from({ length: total }, (_, i) => i + 1);
  try {
    return parsePageList(o.range, total);
  } catch (e) {
    if (e instanceof UserError) throw new UserError(`“${name}”: ${e.message}`, e.code);
    throw e;
  }
}

const mod: ToolModule<Options> = {
  defaultOptions: { langs: ["por"], dpi: "300", pagesMode: "all", range: "", skipText: true },
  actionLabel: "Reconhecer texto (OCR)",
  validate: (files, o) => {
    const locked = files.find((f) => f.encrypted);
    if (locked)
      return `"${locked.name}" está protegido por senha. Use "Desbloquear PDF" antes de fazer o OCR.`;
    if (o.langs.length === 0) return "Escolha pelo menos um idioma.";
    if (o.pagesMode === "range") {
      if (!o.range.trim()) return "Informe as páginas (ex.: 1-3, 5).";
      for (const f of files) {
        if (!f.pageCount) continue;
        try {
          parsePageList(o.range, f.pageCount);
        } catch (e) {
          return e instanceof UserError ? `“${f.name}”: ${e.message}` : "Intervalo inválido.";
        }
      }
    }
    return null;
  },
  Options: ({ value, onChange, files }) => (
    <div className="space-y-6">
      <OcrLanguagePicker value={value.langs} onChange={(langs) => onChange({ ...value, langs })} />
      <OptionGroup title="Qualidade">
        <OptionChoices<Options["dpi"]>
          label="Qualidade do reconhecimento"
          value={value.dpi}
          onChange={(dpi) => onChange({ ...value, dpi })}
          choices={[
            {
              value: "300",
              label: "Alta (300 DPI)",
              description: "Mais precisa, principalmente com letras pequenas. Recomendada.",
            },
            {
              value: "200",
              label: "Rápida (200 DPI)",
              description: "Mais leve para celulares e documentos com letra grande.",
            },
          ]}
        />
      </OptionGroup>
      <OptionGroup title="Páginas">
        <OptionChoices<Options["pagesMode"]>
          label="Páginas para reconhecer"
          value={value.pagesMode}
          onChange={(pagesMode) => onChange({ ...value, pagesMode })}
          choices={[
            { value: "all", label: "Todas as páginas" },
            { value: "range", label: "Escolher páginas" },
          ]}
        />
        {value.pagesMode === "range" && (
          <OptionText
            label="Páginas"
            value={value.range}
            onChange={(range) => onChange({ ...value, range })}
            placeholder="Ex.: 1-3, 5, 8-"
            inputMode="text"
            hint={
              files.length === 1 && files[0].pageCount
                ? `O documento tem ${files[0].pageCount} página(s).`
                : "Use vírgulas e hífens: 1-3, 5, 8-10."
            }
          />
        )}
        <OptionSwitch
          label="Pular páginas que já têm texto"
          description="Páginas com texto selecionável (não escaneadas) são mantidas como estão e o texto delas entra no .txt."
          checked={value.skipText}
          onChange={(skipText) => onChange({ ...value, skipText })}
        />
      </OptionGroup>
    </div>
  ),
  run: async (files, o, ctx) => {
    const dpi = Number(o.dpi);
    const texts: { name: string; text: string }[] = [];
    const confidences: number[] = [];
    let processed = 0;
    let skipped = 0;
    let wordsTotal = 0;
    const lowConf: string[] = [];
    const empty: string[] = [];
    try {
      const outputs = await runEach(files, ctx, async (file, sub) => {
        const bytes = await readBytes(file.file);
        sub.onProgress(0.01, "Abrindo o PDF…");
        const { ocrPages, pageTexts, selected, total, fileConfs } = await withPdfjs(
          bytes,
          file.name,
          async (doc) => {
            const total = doc.numPages;
            const selected = pagesFor(o, total, file.name);
            const existing = new Map<number, string>();
            if (o.skipText) {
              const ex = await extractText(doc, { pages: selected, signal: sub.signal });
              for (const p of ex) if (hasMeaningfulText(p.text)) existing.set(p.page, p.text);
            }
            const todo = selected.filter((p) => !existing.has(p));
            const ocrPages: SearchablePdfPage[] = [];
            const fileConfs: number[] = [];
            const pageTexts = new Map(existing);
            const maxPixels = Math.min(maxCanvasPixels(), 16_000_000);
            for (let i = 0; i < todo.length; i++) {
              throwIfAborted(sub.signal);
              const pageNo = todo[i];
              const span = 0.92 / Math.max(1, todo.length);
              const label = `Reconhecendo a página ${pageNo}${todo.length > 1 ? ` (${i + 1} de ${todo.length})` : ""}…`;
              sub.onProgress(0.03 + i * span, label);
              const widthPt = (await doc.getPage(pageNo)).getViewport({ scale: 1 }).width;
              const canvas = await renderPage(doc, pageNo, { dpi, maxPixels });
              try {
                const r = await recognizeImage(canvas, canvas.width, canvas.height, {
                  langs: o.langs,
                  // resolução efetiva (pode ser menor que a pedida em páginas enormes)
                  dpi: Math.max(70, Math.round((canvas.width * 72) / Math.max(1, widthPt))),
                  signal: sub.signal,
                  onProgress: (f, l) =>
                    sub.onProgress(
                      0.03 + (i + Math.max(0, Math.min(1, f))) * span,
                      f > 0 ? label : (l ?? label),
                    ),
                });
                ocrPages.push({ index: pageNo - 1, ocr: r });
                pageTexts.set(pageNo, r.text);
                if (r.words.length) {
                  // páginas em branco (confiança 0) não puxam a média para baixo
                  confidences.push(r.confidence);
                  fileConfs.push(r.confidence);
                }
                wordsTotal += r.words.length;
                if (r.words.length === 0) empty.push(`${file.name} p. ${pageNo}`);
              } finally {
                releaseCanvas(canvas);
              }
              await yieldToBrowser();
            }
            return { ocrPages, pageTexts, selected, total, fileConfs };
          },
        );
        processed += ocrPages.length;
        skipped += selected.length - ocrPages.length;
        sub.onProgress(0.96, "Montando o PDF pesquisável…");
        const pdf = await buildSearchablePdf(bytes, ocrPages, {
          name: file.name,
          signal: sub.signal,
        });
        const text = ocrPagesToText(
          selected.map((p) => ({ page: p, text: pageTexts.get(p) ?? "" })),
        );
        texts.push({ name: file.name, text });
        const fileConf = meanConfidence(fileConfs);
        if (fileConf !== null && fileConf < 60) lowConf.push(file.name);
        const selNote = selected.length === total ? "" : ` (páginas ${formatPageList(selected)})`;
        return [
          {
            name: outputName(file.name, "pesquisavel", "pdf"),
            blob: blobFrom(pdf.bytes, "pdf"),
            note: `${total} ${total === 1 ? "página" : "páginas"} · OCR em ${ocrPages.length}${selNote}`,
          },
          {
            name: outputName(file.name, "texto", "txt"),
            blob: blobFrom(text, "txt"),
            note: `${text.split(/\s+/).filter(Boolean).length.toLocaleString("pt-BR")} palavras`,
          },
        ];
      });

      let inline =
        texts.length === 1
          ? texts[0].text
          : texts.map((t) => `===== ${t.name} =====\n\n${t.text}`).join("\n\n");
      const warnings: string[] = [];
      if (inline.length > INLINE_LIMIT) {
        inline = `${inline.slice(0, INLINE_LIMIT)}\n…`;
        warnings.push(
          "O texto é muito longo para mostrar inteiro aqui; a prévia foi cortada. O arquivo .txt tem o texto completo.",
        );
      }
      if (processed === 0)
        warnings.push(
          "Todas as páginas escolhidas já tinham texto selecionável, então nenhuma precisou de OCR. O PDF foi mantido como estava e o texto existente está no .txt.",
        );
      if (empty.length)
        warnings.push(
          `Nenhum texto foi encontrado em: ${empty.slice(0, 8).join(", ")}${empty.length > 8 ? "…" : ""}. Podem ser páginas em branco, fotos ou texto manuscrito.`,
        );
      if (lowConf.length)
        warnings.push(
          "A confiança do reconhecimento ficou baixa. Revise o texto: digitalizações tortas, borradas ou com pouca luz geram erros. Tente a qualidade Alta (300 DPI) ou escaneie novamente.",
        );
      const conf = meanConfidence(confidences);
      return {
        message:
          processed > 0
            ? files.length === 1
              ? "PDF pesquisável pronto"
              : `${files.length} PDFs pesquisáveis prontos`
            : "Nenhuma página precisou de OCR",
        files: outputs,
        text: inline,
        stats: [
          { label: "Páginas com OCR", value: processed.toLocaleString("pt-BR") },
          ...(skipped > 0
            ? [{ label: "Já tinham texto", value: skipped.toLocaleString("pt-BR") }]
            : []),
          ...(conf !== null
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
          { label: "Palavras reconhecidas", value: wordsTotal.toLocaleString("pt-BR") },
          {
            label: "Tamanho",
            value: formatBytes(
              outputs.filter((f) => f.name.endsWith(".pdf")).reduce((s, f) => s + f.blob.size, 0),
            ),
          },
        ],
        warnings,
      };
    } finally {
      // libera a memória do motor de OCR (dezenas de MB) ao terminar
      void terminateOcr();
    }
  },
};

export default mod;
