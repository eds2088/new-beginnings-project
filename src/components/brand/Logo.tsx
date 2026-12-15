import { BRAND } from "@/config/brand";
import { cn } from "@/lib/utils";

/**
 * Símbolo: uma folha de documento com canto dobrado (amarelo-ipê) e uma seta
 * para a frente — "bora!", o PDF resolvido sem enrolação.
 * Desenhado para funcionar em 16 px (favicon) e em tamanhos grandes.
 */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={cn("h-8 w-8 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <rect x="2" y="2" width="60" height="60" rx="17" fill={BRAND.colors.primary} />
      <path
        d="M21 12h16.5L48 22.5V48a4 4 0 0 1-4 4H21a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z"
        fill="#FFFFFF"
      />
      <path d="M37.5 12v6.5a4 4 0 0 0 4 4H48z" fill={BRAND.colors.accent} />
      <g
        fill="none"
        stroke={BRAND.colors.ink}
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M24 36h16" />
        <path d="M34 29.5l6.5 6.5-6.5 6.5" />
      </g>
    </svg>
  );
}

export function Logo({
  className,
  compact = false,
  srLabel,
}: {
  className?: string;
  compact?: boolean;
  srLabel?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      {!compact && (
        <span
          aria-hidden="true"
          className="font-display text-[1.35rem] font-extrabold leading-none tracking-tight"
        >
          <span className="text-foreground">{BRAND.wordmark.lead}</span>
          <span className="text-primary">{BRAND.wordmark.tail}</span>
        </span>
      )}
      {/* nome acessível começa pelo texto visível do logotipo (WCAG 2.5.3) */}
      <span className="sr-only">{srLabel ?? BRAND.name}</span>
    </span>
  );
}
