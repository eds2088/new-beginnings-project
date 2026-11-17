/**
 * Planos e preços. OS PREÇOS SÃO HIPÓTESES de lançamento (ver MONETIZACAO.md) —
 * confirme antes de cobrar. Limites de créditos espelham public.plan_limits (migração SQL).
 */
export type PlanId = "free" | "pro" | "empresas";
export type Period = "mensal" | "anual";

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  /** preço em centavos de real */
  priceCents: Record<Period, number>;
  dailyCredits: number;
  maxChars: number;
  features: string[];
  highlight?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: "free",
    name: "Grátis",
    tagline: "Para o dia a dia, sem cadastro.",
    priceCents: { mensal: 0, anual: 0 },
    dailyCredits: 5,
    maxChars: 80_000,
    features: [
      "Todas as ferramentas que rodam no navegador, sem limite de uso",
      "Juntar, dividir, comprimir, converter, assinar, proteger, OCR",
      "Seus arquivos não saem do aparelho",
      "Com conta gratuita: 5 créditos de IA por dia",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    tagline: "Para quem usa IA e conversões todos os dias.",
    priceCents: { mensal: 1990, anual: 17900 },
    dailyCredits: 200,
    maxChars: 600_000,
    highlight: true,
    features: [
      "Tudo do Grátis",
      "200 créditos de IA por dia (resumos, chat, extração, tradução)",
      "Documentos maiores na IA (até ~600 mil caracteres)",
      "Conversão Office de alta fidelidade (quando ativada)",
      "Extrair dados e analisar documentos com IA",
      "Sem anúncios",
    ],
  },
  {
    id: "empresas",
    name: "Empresas",
    tagline: "Para escritórios e equipes com grande volume.",
    priceCents: { mensal: 7990, anual: 71900 },
    dailyCredits: 1000,
    maxChars: 1_500_000,
    features: [
      "Tudo do Pro",
      "1.000 créditos de IA por dia",
      "Documentos de até ~1,5 milhão de caracteres na IA",
      "Nota fiscal e suporte por e-mail",
      "Prioridade em novos recursos (API e equipes no roadmap)",
    ],
  },
];

export const PLAN_BY_ID: Record<PlanId, Plan> = Object.fromEntries(
  PLANS.map((p) => [p.id, p]),
) as Record<PlanId, Plan>;

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
