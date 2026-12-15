import { useEffect, useState } from "react";
import type { OptionsProps, RunStat, ToolModule } from "@/tools/types";
import { formatReport, inspectPdf, VERDICT_LABELS, encryptionLabel } from "@/engine/inspect";
import { blobFrom, outputName, readBytes } from "@/lib/files";
import { ensureQpdfWasmPath } from "@/lib/qpdf-browser";
import { requiresPassword } from "@/engine/qpdf";
import { BRAND } from "@/config/brand";
import { OptionGroup } from "@/components/tool/opts";
import { PasswordField } from "@/components/tool/PasswordField";
import { PdfReport } from "@/components/tool/PdfReport";

interface Options {
  password: string;
}

type Lock = "checking" | "locked" | "open";

function InspectOptions({ files, value, onChange }: OptionsProps<Options>) {
  const file = files[0]?.file;
  const [lock, setLock] = useState<Lock>("checking");
  useEffect(() => {
    let alive = true;
    setLock("checking");
    if (!file) return;
    ensureQpdfWasmPath();
    readBytes(file)
      .then((b) => requiresPassword(b))
      .then((locked) => alive && setLock(locked ? "locked" : "open"))
      .catch(() => alive && setLock("open"));
    return () => {
      alive = false;
    };
  }, [file]);

  if (lock === "locked")
    return (
      <OptionGroup
        title="Arquivo protegido por senha"
        description="Sem a senha, o relatório mostra só a proteção. Com a senha de abertura, mostra tudo. A senha não sai do seu aparelho."
      >
        <PasswordField
          label="Senha de abertura (opcional)"
          value={value.password}
          onChange={(password) => onChange({ ...value, password })}
          autoComplete="current-password"
          testId="inspect-password"
        />
      </OptionGroup>
    );
  return (
    <p className="text-sm text-muted-foreground" data-testid="inspect-intro">
      Vamos ler propriedades, páginas, fontes, segurança e a integridade da estrutura. O arquivo não
      é alterado.
    </p>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: { password: "" },
  actionLabel: "Verificar PDF",
  Options: InspectOptions,
  run: async (files, o, ctx) => {
    ensureQpdfWasmPath();
    const f = files[0];
    const bytes = await readBytes(f.file);
    const report = await inspectPdf(bytes, {
      password: o.password || undefined,
      name: f.name,
      signal: ctx.signal,
      onProgress: ctx.onProgress,
    });
    const text = formatReport(report, {
      fileName: f.name,
      generatedAt: new Date(),
      brand: BRAND.name,
    });

    const warnings: string[] = [];
    if (!report.infoReadable)
      warnings.push(
        "O arquivo exige senha para abrir: informe a senha nas opções para ver o relatório completo.",
      );
    if (report.integrity.verdict === "errors")
      warnings.push(
        "Foram encontrados erros na estrutura do arquivo. Se ele não abre direito em algum aplicativo, tente a ferramenta Reparar PDF.",
      );

    const stats: RunStat[] = [];
    if (report.structureReadable)
      stats.push({ label: "Páginas", value: String(report.pages.count) });
    stats.push(
      { label: "Versão", value: report.headerVersion ? `PDF ${report.headerVersion}` : "—" },
      {
        label: "Proteção",
        value: encryptionLabel(report.encryption),
        tone: report.encryption.status === "none" ? "default" : "warn",
      },
      {
        label: "Integridade",
        value: VERDICT_LABELS[report.integrity.verdict],
        tone:
          report.integrity.verdict === "ok"
            ? "good"
            : report.integrity.verdict === "unchecked"
              ? "default"
              : "warn",
      },
    );

    const message =
      report.integrity.verdict === "ok"
        ? "Relatório pronto: nenhum erro de estrutura"
        : report.integrity.verdict === "errors"
          ? "Relatório pronto: há erros de estrutura"
          : report.integrity.verdict === "warnings"
            ? "Relatório pronto: o arquivo tem avisos de estrutura"
            : "Relatório pronto";

    return {
      message,
      stats,
      warnings,
      files: [
        {
          name: outputName(f.name, "relatorio", "txt"),
          blob: blobFrom(text, "txt"),
          note: "relatório em texto",
        },
      ],
      extra: <PdfReport report={report} />,
    };
  },
};

export default mod;
