/**
 * Aviso exibido nas opções quando algum PDF da lista está protegido por senha
 * (detectado por useLockedFiles, de PagePicker.tsx).
 */
export function LockedNotice({ names }: { names: string[] }) {
  if (names.length === 0) return null;
  return (
    <p
      role="alert"
      className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm"
      data-testid="locked-notice"
    >
      {names.length === 1
        ? `“${names[0]}” está protegido por senha.`
        : `Estes PDFs estão protegidos por senha: ${names.map((n) => `“${n}”`).join(", ")}.`}{" "}
      Use a ferramenta Desbloquear PDF (com a senha correta) antes ou remova{" "}
      {names.length === 1 ? "o arquivo" : "esses arquivos"} da lista.
    </p>
  );
}
