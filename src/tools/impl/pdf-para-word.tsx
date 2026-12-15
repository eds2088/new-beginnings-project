import type { OutputFile, RunStat, ToolModule } from "@/tools/types";
import { OptionGroup, OptionSwitch } from "@/components/tool/opts";
import { OfficeEngineChoice, type OfficeEngine } from "@/components/tool/OfficeEngineChoice";
import { runEach } from "@/lib/batch";
import { baseName, blobFrom, outputName, readBytes } from "@/lib/files";
import { UserError } from "@/lib/errors";
import { countChars, looksScanned, scannedError, scannedMessage } from "@/engine/pdf-layout";
import { layoutToDocx } from "@/engine/pdf2docx";
import { SERVER_FALLBACK_WARNING, convertOnServerIfActive, readLayout } from "@/lib/pdf-office";

interface Options {
  engine: OfficeEngine;
  pageBreaks: boolean;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

const mod: ToolModule<Options> = {
  defaultOptions: { engine: "local", pageBreaks: true },
  actionLabel: "Converter para Word",
  validate: (files) => {
    const locked = files.find((f) => f.encrypted);
    if (locked)
      return `"${locked.name}" está protegido por senha. Desbloqueie antes de converter (ferramenta Desbloquear PDF).`;
    return null;
  },
  Options: ({ value, onChange, disabled }) => (
    <OptionGroup title="Opções">
      <OfficeEngineChoice
        value={value.engine}
        onChange={(engine) => onChange({ ...value, engine })}
        localDescription="Reconstrói parágrafos, títulos, negrito, itálico e listas sem enviar o arquivo."
      />
      {value.engine === "local" && (
        <OptionSwitch
          label="Começar cada página do PDF numa nova página do Word"
          description="Desligue para ter um texto corrido, mais fácil de editar."
          checked={value.pageBreaks}
          onChange={(pageBreaks) => onChange({ ...value, pageBreaks })}
          disabled={disabled}
        />
      )}
    </OptionGroup>
  ),
  run: async (files, o, ctx) => {
    const warnings: string[] = [];
    const totals = { pages: 0, paragraphs: 0, headings: 0, bullets: 0 };
    const multi = files.length > 1;
    const outs = await runEach(files, ctx, async (f, sub): Promise<OutputFile[]> => {
      const prefix = multi ? `${f.name}: ` : "";
      if (o.engine === "servidor") {
        sub.onProgress(0.1, "Enviando para o conversor…");
        const blob = await convertOnServerIfActive(f.file, "docx", sub.signal);
        if (blob) return [{ name: outputName(f.name, "", "docx"), blob, note: "alta fidelidade" }];
        warnings.push(prefix + SERVER_FALLBACK_WARNING);
      }
      sub.onProgress(0.02, "Lendo o texto do PDF…");
      const bytes = await readBytes(f.file);
      let pages;
      try {
        pages = await readLayout(bytes, {
          name: f.name,
          signal: sub.signal,
          onProgress: (x) => sub.onProgress(0.05 + x * 0.75, "Lendo o texto do PDF…"),
        });
      } catch (e) {
        if (multi && e instanceof UserError && !e.message.includes(f.name))
          throw new UserError(`${f.name}: ${e.message}`, e.code);
        throw e;
      }
      if (countChars(pages) === 0) throw scannedError(f.name);
      if (looksScanned(pages)) warnings.push(scannedMessage(f.name));
      const rotated = pages.reduce((s, p) => s + p.rotated, 0);
      if (rotated > 0)
        warnings.push(
          `${prefix}${plural(rotated, "trecho de texto girado (vertical) foi ignorado", "trechos de texto girados (verticais) foram ignorados")}.`,
        );
      sub.onProgress(0.85, "Montando o documento Word…");
      const r = await layoutToDocx(pages, {
        title: baseName(f.name),
        pageBreaks: o.pageBreaks,
        signal: sub.signal,
      });
      totals.pages += r.model.stats.pages;
      totals.paragraphs += r.model.stats.paragraphs;
      totals.headings += r.model.stats.headings;
      totals.bullets += r.model.stats.bullets;
      sub.onProgress(1);
      return [
        {
          name: outputName(f.name, "", "docx"),
          blob: blobFrom(r.bytes, "docx"),
          note: plural(r.model.stats.pages, "página", "páginas"),
        },
      ];
    });
    const stats: RunStat[] = [];
    if (multi) stats.push({ label: "Arquivos", value: String(files.length) });
    if (totals.pages > 0)
      stats.push(
        { label: "Páginas", value: String(totals.pages) },
        { label: "Parágrafos", value: String(totals.paragraphs) },
        { label: "Títulos", value: String(totals.headings) },
        { label: "Itens de lista", value: String(totals.bullets) },
      );
    if (totals.pages > 0)
      warnings.push(
        "Imagens, tabelas, cabeçalhos/rodapés e colunas do PDF não são recriados: o documento traz o texto com a formatação básica. Revise antes de enviar.",
      );
    return {
      message: multi ? `${files.length} documentos Word prontos` : "Documento Word pronto",
      files: outs,
      stats,
      warnings,
    };
  },
};

export default mod;
