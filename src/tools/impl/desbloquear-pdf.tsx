import { useEffect, useState } from "react";
import { Lock, LockOpen, ShieldAlert, ShieldQuestion } from "lucide-react";
import type { InputFile, OptionsProps, ToolModule } from "@/tools/types";
import { protectionInfo, unlockPdf, type ProtectionStatus } from "@/engine/security";
import { blobFrom, outputName, readBytes } from "@/lib/files";
import { runEach } from "@/lib/batch";
import { OptionGroup } from "@/components/tool/opts";
import { PasswordField } from "@/components/tool/PasswordField";
import { ensureQpdfWasmPath } from "@/lib/qpdf-browser";

// o build do qpdf-wasm busca o binário relativo à página; corrige o caminho no navegador
ensureQpdfWasmPath();

interface Options {
  password: string;
}

type Probe = ProtectionStatus | "error";

/** Situação de cada arquivo (por id), calculada uma vez com o qpdf. */
const probes = new Map<string, Promise<Probe>>();

function probeFile(f: InputFile): Promise<Probe> {
  let p = probes.get(f.id);
  if (!p) {
    p = readBytes(f.file)
      .then((b) => protectionInfo(b, f.name))
      .then((i) => i.status as Probe)
      .catch(() => "error" as const);
    probes.set(f.id, p);
  }
  return p;
}

function useProbes(files: InputFile[]): Record<string, Probe> {
  const [state, setState] = useState<Record<string, Probe>>({});
  useEffect(() => {
    let alive = true;
    for (const f of files)
      void probeFile(f).then((s) => alive && setState((prev) => ({ ...prev, [f.id]: s })));
    return () => {
      alive = false;
    };
  }, [files]);
  return state;
}

const STATUS_TEXT: Record<Probe, string> = {
  password: "Precisa da senha de abertura",
  restrictions: "Só tem restrições — desbloqueia sem senha",
  none: "Não tem senha nem restrições",
  error: "Não foi possível ler este arquivo",
};

function StatusIcon({ s }: { s: Probe | undefined }) {
  const cls = "h-4 w-4 shrink-0";
  if (s === "password") return <Lock className={`${cls} text-warning`} aria-hidden="true" />;
  if (s === "restrictions" || s === "none")
    return <LockOpen className={`${cls} text-primary`} aria-hidden="true" />;
  if (s === "error")
    return <ShieldAlert className={`${cls} text-destructive`} aria-hidden="true" />;
  return <ShieldQuestion className={`${cls} text-muted-foreground`} aria-hidden="true" />;
}

function UnlockOptions({ files, value, onChange, disabled }: OptionsProps<Options>) {
  const status = useProbes(files);
  const known = files.map((f) => status[f.id]).filter(Boolean);
  const needsPassword = known.some((s) => s === "password");
  const allKnown = known.length === files.length;
  return (
    <div className="space-y-6">
      <p className="flex items-start gap-2 rounded-2xl border bg-muted p-4 text-sm">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <span>
          Use apenas em documentos seus ou que você tem autorização para abrir. Para PDFs que pedem
          senha, é preciso saber a senha — esta ferramenta não quebra nem adivinha senhas.
        </span>
      </p>
      <OptionGroup title="Situação dos arquivos">
        <ul className="space-y-1.5 text-sm" aria-live="polite" data-testid="unlock-status">
          {files.map((f) => (
            <li key={f.id} className="flex min-w-0 items-start gap-2">
              <StatusIcon s={status[f.id]} />
              <span className="min-w-0">
                <span className="block truncate font-medium">{f.name}</span>
                <span className="block text-muted-foreground">
                  {status[f.id] ? STATUS_TEXT[status[f.id]] : "Verificando…"}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </OptionGroup>
      <OptionGroup
        title="Senha"
        description={
          files.length > 1
            ? "A mesma senha é usada para todos os arquivos que pedirem senha."
            : undefined
        }
      >
        <PasswordField
          label="Senha do PDF"
          value={value.password}
          onChange={(password) => onChange({ ...value, password })}
          autoComplete="current-password"
          hint={
            allKnown && !needsPassword
              ? "Não é necessária para estes arquivos — pode deixar em branco."
              : "Faturas e extratos costumam usar parte do CPF ou a data de nascimento: confira as instruções do banco ou da empresa."
          }
          disabled={disabled}
          testId="password"
        />
      </OptionGroup>
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: { password: "" },
  actionLabel: "Desbloquear PDF",
  Options: UnlockOptions,
  run: async (files, o, ctx) => {
    const was: ProtectionStatus[] = [];
    const out = await runEach(files, ctx, async (f, sub) => {
      sub.onProgress(0.1, "Lendo arquivo…");
      const bytes = await readBytes(f.file);
      sub.onProgress(0.3, "Removendo a proteção…");
      const r = await unlockPdf(bytes, o.password, { name: f.name });
      was.push(r.was);
      sub.onProgress(1);
      return [
        {
          name: outputName(f.name, "desbloqueado", "pdf"),
          blob: blobFrom(r.bytes, "pdf"),
          note:
            r.was === "password"
              ? "senha removida"
              : r.was === "restrictions"
                ? "restrições removidas"
                : "já estava sem proteção",
        },
      ];
    });
    const pw = was.filter((w) => w === "password").length;
    const rs = was.filter((w) => w === "restrictions").length;
    const none = was.filter((w) => w === "none").length;
    const warnings: string[] = [];
    if (none > 0)
      warnings.push(
        none === files.length
          ? files.length === 1
            ? "Este PDF não tinha senha nem restrições: o arquivo foi devolvido sem alterações."
            : "Nenhum destes PDFs tinha senha ou restrições: os arquivos foram devolvidos sem alterações."
          : `${none} ${none === 1 ? "arquivo não tinha" : "arquivos não tinham"} proteção e ${none === 1 ? "foi devolvido" : "foram devolvidos"} sem alterações.`,
      );
    if (pw + rs > 0)
      warnings.push(
        "O arquivo desbloqueado abre sem senha: guarde-o com cuidado e, se for compartilhar, considere protegê-lo de novo.",
      );
    return {
      message:
        pw + rs === 0
          ? "Nada para desbloquear"
          : files.length === 1
            ? "PDF desbloqueado"
            : `${pw + rs} PDFs desbloqueados`,
      files: out,
      stats: [
        ...(pw ? [{ label: "Senha removida", value: String(pw), tone: "good" as const }] : []),
        ...(rs
          ? [{ label: "Restrições removidas", value: String(rs), tone: "good" as const }]
          : []),
        ...(none ? [{ label: "Sem proteção", value: String(none) }] : []),
      ],
      warnings,
    };
  },
};

export default mod;
