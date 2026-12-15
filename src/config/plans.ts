/**
 * Planos e preços. OS PREÇOS SÃO HIPÓTESES de lançamento (ver MONETIZACAO.md) —
 * confirme antes de cobrar. Limites de créditos espelham public.plan_limits (migração SQL).
 */
export type PlanId = "free" | "pro" | "empresas";
export type Period = "mensal" | "anual";
export type PassId = "passe-dia" | "passe-semana";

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
    dailyCredits: 3,
    maxChars: 80_000,
    features: [
      "Todas as ferramentas que rodam no navegador, sem limite de uso",
      "Juntar, dividir, comprimir, converter, assinar, proteger, OCR",
      "Seus arquivos não saem do aparelho",
      "Com conta gratuita: 3 créditos de IA por dia",
    ],
  },
  {
    id: "pro",
    name: "Pro",
    tagline: "Para quem usa IA e conversões todos os dias.",
    priceCents: { mensal: 1490, anual: 11900 },
    dailyCredits: 60,
    maxChars: 600_000,
    highlight: true,
    features: [
      "Tudo do Grátis",
      "60 créditos de IA por dia (resumos, chat, extração, tradução)",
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
    priceCents: { mensal: 3990, anual: 39900 },
    dailyCredits: 250,
    maxChars: 1_500_000,
    features: [
      "Tudo do Pro",
      "250 créditos de IA por dia",
      "Documentos de até ~1,5 milhão de caracteres na IA",
      "Nota fiscal e suporte por e-mail",
      "Prioridade em novos recursos (API e equipes no roadmap)",
    ],
  },
];

/** Passes avulsos: liberam o Pro por um período, pagos uma vez (Pix ou cartão), sem renovação automática. */
export interface Pass {
  id: PassId;
  name: string;
  days: number;
  priceCents: number;
  plan: PlanId;
}

export const PASSES: Pass[] = [
  { id: "passe-dia", name: "Passe de 1 dia", days: 1, priceCents: 490, plan: "pro" },
  { id: "passe-semana", name: "Passe de 7 dias", days: 7, priceCents: 1290, plan: "pro" },
];

export const PASS_BY_ID: Record<PassId, Pass> = Object.fromEntries(
  PASSES.map((p) => [p.id, p]),
) as Record<PassId, Pass>;

export const PLAN_BY_ID: Record<PlanId, Plan> = Object.fromEntries(
  PLANS.map((p) => [p.id, p]),
) as Record<PlanId, Plan>;

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
