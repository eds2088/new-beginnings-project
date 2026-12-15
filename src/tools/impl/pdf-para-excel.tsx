import type { OutputFile, RunStat, ToolModule } from "@/tools/types";
import { OptionGroup, OptionSwitch } from "@/components/tool/opts";
import { OfficeEngineChoice, type OfficeEngine } from "@/components/tool/OfficeEngineChoice";
import { runEach } from "@/lib/batch";
import { baseName, blobFrom, outputName, readBytes } from "@/lib/files";
import { UserError } from "@/lib/errors";
import { countChars, looksScanned, scannedError, scannedMessage } from "@/engine/pdf-layout";
import { layoutToXlsx } from "@/engine/pdf2xlsx";
import { SERVER_FALLBACK_WARNING, convertOnServerIfActive, readLayout } from "@/lib/pdf-office";

interface Options {
  engine: OfficeEngine;
  convertNumbers: boolean;
  convertDates: boolean;
  singleSheet: boolean;
}

const mod: ToolModule<Options> = {
  defaultOptions: { engine: "local", convertNumbers: true, convertDates: true, singleSheet: false },
  actionLabel: "Converter para Excel",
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
        localDescription="Detecta linhas e colunas pelo alinhamento do texto, sem enviar o arquivo."
      />
      {value.engine === "local" && (
        <>
          <OptionSwitch
            label="Converter números"
            description="“1.234,56”, “R$ 10,00” e “-3,5%” viram números de verdade, prontos para somar."
            checked={value.convertNumbers}
            onChange={(convertNumbers) => onChange({ ...value, convertNumbers })}
            disabled={disabled}
          />
          <OptionSwitch
            label="Converter datas"
            description="Datas como 31/10/2026 viram datas do Excel (dá para ordenar e filtrar)."
            checked={value.convertDates}
            onChange={(convertDates) => onChange({ ...value, convertDates })}
            disabled={disabled}
          />
          <OptionSwitch
            label="Todas as páginas em uma só planilha"
            description="Ideal para extratos com várias folhas. Desligado, cada página vira uma aba."
            checked={value.singleSheet}
            onChange={(singleSheet) => onChange({ ...value, singleSheet })}
            disabled={disabled}
          />
        </>
      )}
    </OptionGroup>
  ),
  run: async (files, o, ctx) => {
    const warnings: string[] = [];
    const totals = { sheets: 0, rows: 0, numbers: 0, dates: 0 };
    let converted = 0;
    const multi = files.length > 1;
    const outs = await runEach(files, ctx, async (f, sub): Promise<OutputFile[]> => {
      const prefix = multi ? `${f.name}: ` : "";
      if (o.engine === "servidor") {
        sub.onProgress(0.1, "Enviando para o conversor…");
        const blob = await convertOnServerIfActive(f.file, "xlsx", sub.signal);
        if (blob) return [{ name: outputName(f.name, "", "xlsx"), blob, note: "alta fidelidade" }];
        warnings.push(prefix + SERVER_FALLBACK_WARNING);
      }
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
      sub.onProgress(0.85, "Montando a planilha…");
      const r = await layoutToXlsx(pages, {
        convertNumbers: o.convertNumbers,
        convertDates: o.convertDates,
        singleSheet: o.singleSheet,
        title: baseName(f.name),
        signal: sub.signal,
      });
      if (r.stats.maxColumns <= 1)
        warnings.push(
          `${prefix}não encontramos colunas alinhadas (tabela) neste PDF; o texto foi colocado linha a linha na coluna A.`,
        );
      totals.sheets += r.stats.sheets;
      totals.rows += r.stats.rows;
      totals.numbers += r.stats.numbers;
      totals.dates += r.stats.dates;
      converted++;
      sub.onProgress(1);
      return [
        {
          name: outputName(f.name, "", "xlsx"),
          blob: blobFrom(r.bytes, "xlsx"),
          note: `${r.stats.sheets} ${r.stats.sheets === 1 ? "aba" : "abas"}, ${r.stats.rows} linhas`,
        },
      ];
    });
    const stats: RunStat[] = [];
    if (multi) stats.push({ label: "Arquivos", value: String(files.length) });
    if (converted > 0) {
      stats.push(
        { label: "Abas", value: String(totals.sheets) },
        { label: "Linhas", value: String(totals.rows) },
      );
      if (o.convertNumbers) stats.push({ label: "Números", value: String(totals.numbers) });
      if (o.convertDates) stats.push({ label: "Datas", value: String(totals.dates) });
      warnings.push(
        "Confira os totais: células mescladas, tabelas sem alinhamento claro e textos em várias linhas podem precisar de ajuste manual.",
      );
    }
    return {
      message: multi ? `${files.length} planilhas prontas` : "Planilha Excel pronta",
      files: outs,
      stats,
      warnings,
    };
  },
};

export default mod;
