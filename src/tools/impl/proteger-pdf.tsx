import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { OptionsProps, ToolModule } from "@/tools/types";
import { protectPdf, validateProtect } from "@/engine/security";
import { blobFrom, outputName, readBytes } from "@/lib/files";
import { runEach } from "@/lib/batch";
import { OptionGroup, OptionSwitch } from "@/components/tool/opts";
import { PasswordField } from "@/components/tool/PasswordField";
import { EncryptedNotice, isLocked, useLockedFiles } from "@/components/tool/PagePicker";
import { cn } from "@/lib/utils";
import { ensureQpdfWasmPath } from "@/lib/qpdf-browser";

// o build do qpdf-wasm busca o binário relativo à página; corrige o caminho no navegador
ensureQpdfWasmPath();

interface Options {
  password: string;
  confirm: string;
  ownerPassword: string;
  allowPrint: boolean;
  allowCopy: boolean;
  allowModify: boolean;
  allowAnnotate: boolean;
  allowFillForms: boolean;
}

const PERMISSION_LABELS: [keyof Options, string][] = [
  ["allowPrint", "imprimir"],
  ["allowCopy", "copiar texto"],
  ["allowModify", "editar"],
  ["allowAnnotate", "comentar"],
  ["allowFillForms", "preencher formulários"],
];

function blocked(o: Options): string[] {
  return PERMISSION_LABELS.filter(([k]) => {
    if (k === "allowFillForms") return !o.allowFillForms && !o.allowAnnotate;
    return !o[k];
  }).map(([, l]) => l);
}

function ProtectOptions({ files, value, onChange, disabled }: OptionsProps<Options>) {
  const locked = useLockedFiles(files);
  const [advanced, setAdvanced] = useState(false);
  const set = <K extends keyof Options>(k: K, v: Options[K]) => onChange({ ...value, [k]: v });
  const mismatch =
    value.confirm.length > 0 && value.password !== value.confirm
      ? "As senhas não conferem."
      : null;
  const ownerError =
    value.ownerPassword && value.ownerPassword === value.password
      ? "Use uma senha diferente da senha de abertura (ou deixe em branco)."
      : null;
  const restricted = blocked(value);

  return (
    <div className="space-y-6">
      {locked.map((f) => (
        <p key={f.id} className="rounded-2xl border border-warning/50 bg-muted p-4 text-sm">
          “{f.name}” já está protegido. Para trocar a senha, desbloqueie-o primeiro com a ferramenta
          Desbloquear PDF.
        </p>
      ))}
      <OptionGroup
        title="Senha para abrir o PDF"
        description="Quem receber o arquivo vai precisar desta senha para ver o conteúdo."
      >
        <PasswordField
          label="Senha"
          value={value.password}
          onChange={(v) => set("password", v)}
          showStrength
          hint="Mínimo de 4 caracteres. Acentos e espaços são aceitos."
          disabled={disabled}
          testId="password"
        />
        <PasswordField
          label="Confirme a senha"
          value={value.confirm}
          onChange={(v) => set("confirm", v)}
          error={mismatch}
          disabled={disabled}
          testId="password-confirm"
        />
        <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">
          Anote a senha em um lugar seguro: sem ela não é possível abrir o arquivo, e nós não temos
          como recuperá-la — o processamento acontece só no seu aparelho.
        </p>
      </OptionGroup>

      <OptionGroup
        title="O que quem abrir o PDF pode fazer"
        description="Restrições são respeitadas por leitores como Adobe Reader, navegadores e apps de celular."
      >
        <OptionSwitch
          label="Permitir imprimir"
          checked={value.allowPrint}
          onChange={(v) => set("allowPrint", v)}
          disabled={disabled}
        />
        <OptionSwitch
          label="Permitir copiar texto e imagens"
          checked={value.allowCopy}
          onChange={(v) => set("allowCopy", v)}
          disabled={disabled}
        />
        <OptionSwitch
          label="Permitir editar"
          description="Alterar o conteúdo e inserir, girar ou remover páginas."
          checked={value.allowModify}
          onChange={(v) => set("allowModify", v)}
          disabled={disabled}
        />
        <OptionSwitch
          label="Permitir comentar"
          description="Adicionar comentários, destaques e anotações."
          checked={value.allowAnnotate}
          onChange={(v) => set("allowAnnotate", v)}
          disabled={disabled}
        />
        <OptionSwitch
          label="Permitir preencher formulários"
          description={
            value.allowAnnotate
              ? "Incluído em “comentar” pela regra do formato PDF — desligue “comentar” para bloquear."
              : "Digitar nos campos de formulário e assinar campos de assinatura."
          }
          checked={value.allowFillForms || value.allowAnnotate}
          onChange={(v) => set("allowFillForms", v)}
          disabled={disabled || value.allowAnnotate}
        />
      </OptionGroup>

      <div className="rounded-2xl border">
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm font-semibold"
          aria-expanded={advanced}
          aria-controls="protect-advanced"
          onClick={() => setAdvanced((a) => !a)}
        >
          Avançado: senha de proprietário
          <ChevronDown
            className={cn("h-4 w-4 shrink-0 transition-transform", advanced && "rotate-180")}
            aria-hidden="true"
          />
        </button>
        {advanced && (
          <div id="protect-advanced" className="space-y-3 border-t p-4">
            <p className="text-sm text-muted-foreground">
              A senha de proprietário libera todas as permissões acima. Se você deixar em branco
              {restricted.length > 0
                ? ", criamos uma senha aleatória (que não fica guardada) para as restrições valerem."
                : " e não restringir nada, ela será igual à senha de abertura."}
            </p>
            <PasswordField
              label="Senha de proprietário (opcional)"
              value={value.ownerPassword}
              onChange={(v) => set("ownerPassword", v)}
              error={ownerError}
              disabled={disabled}
              testId="owner-password"
            />
          </div>
        )}
      </div>
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: {
    password: "",
    confirm: "",
    ownerPassword: "",
    allowPrint: true,
    allowCopy: true,
    allowModify: true,
    allowAnnotate: true,
    allowFillForms: true,
  },
  actionLabel: "Proteger PDF",
  Options: ProtectOptions,
  validate: (files, o) => {
    const locked = files.find(isLocked);
    if (locked)
      return `"${locked.name}" já está protegido. Desbloqueie-o antes de definir uma nova senha.`;
    return validateProtect({
      password: o.password,
      confirm: o.confirm,
      ownerPassword: o.ownerPassword || undefined,
    });
  },
  run: async (files, o, ctx) => {
    let ownerGenerated = false;
    const out = await runEach(files, ctx, async (f, sub) => {
      sub.onProgress(0.1, "Lendo arquivo…");
      const bytes = await readBytes(f.file);
      sub.onProgress(0.3, "Criptografando com AES-256…");
      const r = await protectPdf(
        bytes,
        {
          password: o.password,
          ownerPassword: o.ownerPassword || undefined,
          allowPrint: o.allowPrint,
          allowCopy: o.allowCopy,
          allowModify: o.allowModify,
          allowAnnotate: o.allowAnnotate,
          allowFillForms: o.allowFillForms,
        },
        { name: f.name },
      );
      ownerGenerated ||= r.ownerGenerated;
      sub.onProgress(1);
      return [
        {
          name: outputName(f.name, "protegido", "pdf"),
          blob: blobFrom(r.bytes, "pdf"),
          note: "AES-256",
        },
      ];
    });
    const restricted = blocked(o);
    const warnings = [
      "Guarde a senha: sem ela o arquivo não abre e não há como recuperá-la.",
    ];
    if (ownerGenerated)
      warnings.push(
        "Como você restringiu permissões sem definir uma senha de proprietário, criamos uma aleatória que não fica guardada. Para mudar as permissões depois, use Desbloquear PDF com a senha de abertura e proteja de novo.",
      );
    if (restricted.length > 0)
      warnings.push(
        "As restrições são respeitadas pelos leitores de PDF comuns, mas alguns programas conseguem ignorá-las. A proteção forte é a senha de abertura.",
      );
    return {
      message:
        files.length === 1 ? "PDF protegido com senha" : `${files.length} PDFs protegidos com senha`,
      files: out,
      stats: [
        { label: "Criptografia", value: "AES-256", tone: "good" },
        {
          label: "Bloqueado",
          value: restricted.length ? restricted.join(", ") : "Nada (só a senha de abertura)",
        },
      ],
      warnings,
    };
  },
};

export default mod;
