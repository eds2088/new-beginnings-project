import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { getConsent, setConsent } from "@/lib/prefs";
import { initAnalytics } from "@/lib/analytics";
import { PUBLIC_ENV } from "@/lib/env";

/**
 * Aviso de cookies (LGPD). Só aparece se houver algum serviço opcional configurado
 * (analytics ou anúncios). Sem consentimento, nada opcional é carregado.
 */
export function CookieBanner() {
  const [open, setOpen] = useState(false);
  const hasOptional = Boolean(
    PUBLIC_ENV.ga4Id || PUBLIC_ENV.plausibleDomain || PUBLIC_ENV.adsenseClient,
  );
  useEffect(() => {
    if (hasOptional && !getConsent()) setOpen(true);
  }, [hasOptional]);
  if (!open) return null;
  const decide = (all: boolean) => {
    setConsent({ analytics: all, ads: all && Boolean(PUBLIC_ENV.adsenseClient) });
    setOpen(false);
    if (all) initAnalytics();
  };
  return (
    <div
      role="dialog"
      aria-label="Preferências de cookies"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-2xl border bg-card p-4 shadow-[var(--shadow-pop)] sm:p-5"
    >
      <p className="text-sm leading-relaxed">
        Usamos apenas o armazenamento essencial para o site funcionar. Com sua permissão, também
        usamos medição de audiência
        {PUBLIC_ENV.adsenseClient ? " e anúncios" : ""} — nunca o conteúdo dos seus arquivos.{" "}
        <Link to="/cookies" className="text-primary underline">
          Saiba mais
        </Link>
        .
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => decide(false)}>
          Só o essencial
        </Button>
        <Button onClick={() => decide(true)}>Aceitar todos</Button>
      </div>
    </div>
  );
}
