/**
 * Contrato compartilhado (cliente ↔ servidor) das tarefas de IA.
 * O texto é extraído NO NAVEGADOR (pdf.js/mammoth) e só o texto é enviado — nunca o arquivo.
 */
import { z } from "zod/v4";

export const AI_TASKS = [
  "summarize",
  "chat",
  "extract",
  "translate",
  "rewrite",
  "analyze",
] as const;
export type AiTask = (typeof AI_TASKS)[number];

export const PageTextSchema = z.object({
  page: z.number().int().min(1).max(100_000),
  text: z.string().max(200_000),
});
export type PageText = z.infer<typeof PageTextSchema>;

export const SummarizeOptions = z.object({
  mode: z.enum(["curto", "executivo", "detalhado", "topicos", "secoes"]).default("executivo"),
  language: z.enum(["pt", "en", "es"]).default("pt"),
});
export const ChatOptions = z.object({});
export const ExtractOptions = z.object({
  docType: z
    .enum(["nfe", "contrato", "extrato", "curriculo", "boleto", "personalizado"])
    .default("nfe"),
  fields: z.string().max(1000).default(""),
});
export const TranslateOptions = z.object({
  target: z.enum(["pt", "en", "es"]).default("pt"),
});
export const RewriteOptions = z.object({
  mode: z
    .enum(["melhorar", "corrigir", "simplificar", "formalizar", "informal", "resumir", "email"])
    .default("melhorar"),
});
export const AnalyzeOptions = z.object({
  mode: z.enum(["clausulas", "faltantes", "topicos", "perguntas"]).default("clausulas"),
});

export const AiRunRequestSchema = z.object({
  requestId: z.uuid(),
  task: z.enum(AI_TASKS),
  pages: z.array(PageTextSchema).max(5000).default([]),
  question: z.string().max(2000).optional(),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) }))
    .max(20)
    .default([]),
  options: z.record(z.string(), z.unknown()).default({}),
  fileName: z.string().max(200).optional(),
});
export type AiRunRequest = z.input<typeof AiRunRequestSchema>;

// ───── Resultados (validados no servidor antes de devolver) ─────

export const SummaryResult = z.object({
  titulo: z.string(),
  resumo: z.string(),
  pontos_chave: z.array(z.string()),
  palavras_chave: z.array(z.string()),
});
export const ChatResult = z.object({
  encontrado: z.boolean(),
  resposta: z.string(),
  paginas: z.array(z.number().int()),
});
export const ExtractResult = z.object({
  tipo_documento: z.string(),
  campos: z.array(
    z.object({ nome: z.string(), valor: z.string(), pagina: z.number().int().nullable() }),
  ),
  tabelas: z.array(
    z.object({
      nome: z.string(),
      colunas: z.array(z.string()),
      linhas: z.array(z.array(z.string())),
    }),
  ),
  observacoes: z.string(),
});
export const TranslateResult = z.object({
  paginas: z.array(z.object({ page: z.number().int(), texto: z.string() })),
});
export const RewriteResult = z.object({
  texto: z.string(),
  alteracoes: z.array(z.string()),
});
export const AnalyzeResult = z.object({
  itens: z.array(
    z.object({ titulo: z.string(), detalhe: z.string(), paginas: z.array(z.number().int()) }),
  ),
  observacoes: z.string(),
});

export const RESULT_SCHEMAS = {
  summarize: SummaryResult,
  chat: ChatResult,
  extract: ExtractResult,
  translate: TranslateResult,
  rewrite: RewriteResult,
  analyze: AnalyzeResult,
} as const;

export type AiResultFor<T extends AiTask> = z.infer<(typeof RESULT_SCHEMAS)[T]>;

export interface AiRunResponse<T extends AiTask = AiTask> {
  task: T;
  result: AiResultFor<T>;
  credits: { used: number; remaining: number; limit: number };
  model: string;
}

// ───── Custos e limites (compartilhados para mostrar a estimativa antes de enviar) ─────

export const CHARS_PER_CREDIT = 25_000;
export const MAX_CREDITS_PER_REQUEST = 20;

export function totalChars(pages: { text: string }[], extra = ""): number {
  return pages.reduce((s, p) => s + p.text.length, 0) + extra.length;
}

/** Créditos cobrados por uma solicitação (1 crédito a cada 25 mil caracteres, mínimo 1). */
export function creditCost(task: AiTask, chars: number): number {
  if (task === "chat") return 1; // perguntas enviam só trechos relevantes
  const base = Math.max(1, Math.ceil(chars / CHARS_PER_CREDIT));
  const factor = task === "translate" ? 2 : 1; // tradução gera saída do tamanho da entrada
  return Math.min(MAX_CREDITS_PER_REQUEST, base * factor);
}

/** Limite de caracteres por solicitação, por plano. */
export const PLAN_MAX_CHARS: Record<string, number> = {
  free: 80_000,
  pro: 600_000,
  empresas: 1_500_000,
};
