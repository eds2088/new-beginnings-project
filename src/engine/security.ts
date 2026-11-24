import { runQpdf } from "./qpdf";
import { looksLikePdf } from "./pdf";
import { Errors, UserError } from "@/lib/errors";

/**
 * Proteger e desbloquear PDFs (qpdf/wasm, isomórfico: navegador e Node).
 *
 * Usa a sintaxe `--user-password=` / `--owner-password=` do qpdf 11.7+ para que
 * senhas como "@arquivo", "--x" ou com espaços/acentos sejam tratadas literalmente.
 */

/** Situação de proteção de um PDF. */
export type ProtectionStatus =
  /** sem criptografia */
  | "none"
  /** exige senha para abrir */
  | "password"
  /** abre sem senha, mas tem restrições (senha só de proprietário) */
  | "restrictions";

export interface ProtectionInfo {
  status: ProtectionStatus;
  /** permissões lidas do arquivo (quando dá para abrir sem senha) */
  permissions?: PermissionReport;
}

export interface PermissionReport {
  print: boolean;
  copy: boolean;
  modify: boolean;
  annotate: boolean;
  fillForms: boolean;
  assemble: boolean;
}

function checkInput(bytes: Uint8Array, name?: string): void {
  if (bytes.length === 0) throw Errors.empty(name);
  if (!looksLikePdf(bytes)) throw Errors.notPdf(name);
}

const allowed = (report: string, label: string): boolean =>
  new RegExp(`${label}: allowed`, "i").test(report);

/** Lê as permissões a partir da saída de `qpdf --show-encryption`. */
export function parsePermissions(report: string): PermissionReport {
  return {
    print: allowed(report, "print high resolution") || allowed(report, "print low resolution"),
    copy: allowed(report, "extract for any purpose"),
    modify: allowed(report, "modify other"),
    annotate: allowed(report, "modify annotations"),
    fillForms: allowed(report, "modify forms"),
    assemble: allowed(report, "modify document assembly"),
  };
}

/** Descobre se o PDF tem senha de abertura, só restrições, ou nenhuma proteção. */
export async function protectionInfo(bytes: Uint8Array, name?: string): Promise<ProtectionInfo> {
  checkInput(bytes, name);
  const r = await runQpdf(bytes, ["--show-encryption", "@in"]);
  if (/invalid password/i.test(r.stderr)) return { status: "password" };
  if (r.code === 0 || r.code === 3) {
    if (/File is not encrypted/i.test(r.stdout)) return { status: "none" };
    if (/R = \d/.test(r.stdout))
      return { status: "restrictions", permissions: parsePermissions(r.stdout) };
  }
  throw Errors.invalidPdf(name);
}

// ───────────────────────── força da senha ─────────────────────────

export interface PasswordStrength {
  /** 0 (vazia) a 4 (forte) */
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  /** dica curta para melhorar (vazia quando já está forte) */
  tip: string;
}

const COMMON = new Set([
  "1234",
  "12345",
  "123456",
  "1234567",
  "12345678",
  "123456789",
  "1234567890",
  "senha",
  "senha123",
  "password",
  "qwerty",
  "abc123",
  "111111",
  "000000",
  "102030",
  "brasil",
  "mudar123",
]);

/**
 * Estimativa simples (comprimento + variedade de tipos de caractere).
 * Não é uma garantia: serve para orientar quem está criando a senha.
 */
export function passwordStrength(pw: string): PasswordStrength {
  if (!pw) return { score: 0, label: "", tip: "" };
  const len = [...pw].length;
  const classes = [/[a-zà-ÿ]/, /[A-ZÀ-Þ]/, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(pw)).length;
  const repeated = /^(.)\1*$/u.test(pw);
  const sequential = /^(?:0123456789|1234567890|abcdefghijklmnopqrstuvwxyz)/i.test(pw);
  let score: number;
  if (len < 6 || repeated || COMMON.has(pw.toLowerCase())) score = 1;
  else if (len < 8 || classes === 1 || sequential) score = 2;
  else if (len >= 12 && classes >= 3) score = 4;
  else if (len >= 10 || classes >= 3) score = 3;
  else score = 2;
  const labels = ["", "Fraca", "Razoável", "Boa", "Forte"];
  let tip = "";
  if (score < 4) {
    if (len < 12) tip = "Use 12 caracteres ou mais — uma frase curta é fácil de lembrar.";
    else tip = "Misture letras maiúsculas, minúsculas, números e símbolos.";
  }
  return { score: score as PasswordStrength["score"], label: labels[score], tip };
}

// ───────────────────────── proteger ─────────────────────────

export const MIN_PASSWORD_LENGTH = 4;

export interface ProtectOptions {
  /** senha para abrir o documento */
  password: string;
  /** senha de proprietário (para mudar permissões); vazia = automática */
  ownerPassword?: string;
  allowPrint: boolean;
  allowCopy: boolean;
  allowModify: boolean;
  allowAnnotate: boolean;
  allowFillForms: boolean;
}

/** Valida as senhas digitadas. Retorna mensagem amigável ou null. */
export function validateProtect(o: {
  password: string;
  confirm: string;
  ownerPassword?: string;
}): string | null {
  if (!o.password) return "Digite a senha que será pedida para abrir o PDF.";
  if ([...o.password].length < MIN_PASSWORD_LENGTH)
    return `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  if (o.password !== o.confirm)
    return "As senhas não conferem. Digite a mesma senha nos dois campos.";
  if (o.ownerPassword) {
    if ([...o.ownerPassword].length < MIN_PASSWORD_LENGTH)
      return `A senha de proprietário precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`;
    if (o.ownerPassword === o.password)
      return "A senha de proprietário deve ser diferente da senha de abertura (ou deixe em branco).";
  }
  // eslint-disable-next-line no-control-regex -- recusa caracteres de controle em senhas
  if (/[\u0000-\u001f\u007f]/.test(o.password + (o.ownerPassword ?? "")))
    return "A senha não pode conter caracteres de controle (como quebra de linha ou tabulação).";
  return null;
}

/** Algum direito foi retirado? (só então a senha de proprietário faz diferença) */
export function hasRestrictions(o: ProtectOptions): boolean {
  return !(o.allowPrint && o.allowCopy && o.allowModify && o.allowAnnotate && o.allowFillForms);
}

/** Senha aleatória forte (para o proprietário, quando o usuário não define uma). */
export function randomOwnerPassword(length = 32): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** Argumentos do qpdf para criptografia AES-256 com as permissões pedidas. */
export function encryptArgs(o: ProtectOptions, owner: string): string[] {
  // "comentar" (bit 6) inclui preencher formulários pela especificação do PDF
  const forms = o.allowFillForms || o.allowAnnotate;
  return [
    "@in",
    "--encrypt",
    `--user-password=${o.password}`,
    `--owner-password=${owner}`,
    "--bits=256",
    `--print=${o.allowPrint ? "full" : "none"}`,
    `--extract=${o.allowCopy ? "y" : "n"}`,
    `--modify-other=${o.allowModify ? "y" : "n"}`,
    `--assemble=${o.allowModify ? "y" : "n"}`,
    `--annotate=${o.allowAnnotate ? "y" : "n"}`,
    `--form=${forms ? "y" : "n"}`,
    "--",
    "@out",
  ];
}

export interface ProtectResult {
  bytes: Uint8Array;
  /** a senha de proprietário foi gerada automaticamente (restrições sem senha própria) */
  ownerGenerated: boolean;
}

/**
 * Criptografa com AES-256 (PDF 2.0 / R6). Recusa PDFs já protegidos.
 * Sem senha de proprietário e com restrições, gera uma aleatória — se a senha de
 * proprietário fosse igual à de abertura, quem abre o arquivo teria todos os direitos
 * e as restrições não teriam efeito.
 */
export async function protectPdf(
  bytes: Uint8Array,
  o: ProtectOptions,
  opts: { name?: string } = {},
): Promise<ProtectResult> {
  checkInput(bytes, opts.name);
  const err = validateProtect({
    password: o.password,
    confirm: o.password,
    ownerPassword: o.ownerPassword,
  });
  if (err) throw new UserError(err, "BAD_PASSWORD");
  const info = await protectionInfo(bytes, opts.name);
  if (info.status !== "none")
    throw new UserError(
      `${opts.name ? `"${opts.name}"` : "Este PDF"} já está protegido${info.status === "restrictions" ? " (tem restrições de uso)" : " por senha"}. Remova a proteção com “Desbloquear PDF” antes de definir uma nova senha.`,
      "ALREADY_ENCRYPTED",
    );
  const ownerGenerated = !o.ownerPassword && hasRestrictions(o);
  const owner = o.ownerPassword || (ownerGenerated ? randomOwnerPassword() : o.password);
  const r = await runQpdf(bytes, encryptArgs(o, owner));
  if ((r.code === 0 || r.code === 3) && r.output && r.output.length > 0)
    return { bytes: r.output, ownerGenerated };
  throw new UserError(
    `Não foi possível proteger ${opts.name ? `"${opts.name}"` : "o PDF"}: a estrutura do arquivo parece danificada. Tente “Reparar PDF” antes.`,
    "QPDF_FAILED",
  );
}

// ───────────────────────── desbloquear ─────────────────────────

export interface UnlockResult {
  bytes: Uint8Array;
  /** como o arquivo estava antes */
  was: ProtectionStatus;
}

/**
 * Remove a senha e as restrições. PDFs só com restrições (senha de proprietário)
 * são liberados sem senha; os que exigem senha para abrir precisam da senha correta.
 * PDFs sem proteção são devolvidos sem alteração (`was: "none"`).
 */
export async function unlockPdf(
  bytes: Uint8Array,
  password: string,
  opts: { name?: string } = {},
): Promise<UnlockResult> {
  const info = await protectionInfo(bytes, opts.name);
  if (info.status === "none") return { bytes, was: "none" };
  const label = opts.name ? `"${opts.name}"` : "Este PDF";
  if (info.status === "password" && !password)
    throw new UserError(
      `${label} exige a senha de abertura. Digite a senha para desbloquear.`,
      "PASSWORD_REQUIRED",
    );
  // com só restrições, uma senha digitada (possivelmente errada) faria o qpdf recusar
  const args =
    info.status === "password"
      ? ["@in", `--password=${password}`, "--decrypt", "@out"]
      : ["@in", "--decrypt", "@out"];
  const r = await runQpdf(bytes, args);
  if (/invalid password/i.test(r.stderr))
    throw new UserError(
      `Senha incorreta${opts.name ? ` para "${opts.name}"` : ""}. Confira maiúsculas, minúsculas, acentos e espaços.`,
      "WRONG_PASSWORD",
    );
  if ((r.code === 0 || r.code === 3) && r.output && r.output.length > 0)
    return { bytes: r.output, was: info.status };
  throw new UserError(
    `Não foi possível desbloquear ${label}: a estrutura do arquivo parece danificada.`,
    "QPDF_FAILED",
  );
}
