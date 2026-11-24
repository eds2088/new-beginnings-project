import { useEffect, useRef, useState } from "react";
import { PUBLIC_ENV } from "@/lib/env";
import { getConsent } from "@/lib/prefs";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * Espaço de anúncio (Google AdSense) preparado para ativação futura.
 * Só renderiza com VITE_ADSENSE_CLIENT configurado, consentimento de anúncios e
 * nunca dentro da área de trabalho das ferramentas (posicionado após o conteúdo).
 * Assinantes pagos não devem ver anúncios (passe hidden={isPaid}).
 */
export function AdSlot({
  slot,
  hidden,
  label = "Publicidade",
}: {
  slot: string;
  hidden?: boolean;
  label?: string;
}) {
  const ref = useRef<HTMLModElement>(null);
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    setAllowed(Boolean(PUBLIC_ENV.adsenseClient && slot && getConsent()?.ads && !hidden));
  }, [slot, hidden]);
  useEffect(() => {
    if (!allowed) return;
    if (!document.querySelector("script[data-adsense]")) {
      const s = document.createElement("script");
      s.async = true;
      s.dataset.adsense = "1";
      s.crossOrigin = "anonymous";
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(PUBLIC_ENV.adsenseClient)}`;
      document.head.appendChild(s);
    }
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // bloqueadores de anúncio: ignora
    }
  }, [allowed]);
  if (!allowed) return null;
  return (
    <aside aria-label={label} className="my-10">
      <p className="mb-1 text-center text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      {/* altura mínima reservada evita mudança de layout (CLS) */}
      <ins
        ref={ref}
        className="adsbygoogle block min-h-[100px]"
        data-ad-client={PUBLIC_ENV.adsenseClient}
        data-ad-slot={slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
