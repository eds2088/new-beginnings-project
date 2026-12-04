import { serverEnv } from "../env";
import { OpenAiCompatibleProvider } from "./openai-compatible";
import type { AiProvider } from "./types";

/**
 * Escolhe o provedor de IA pelas variáveis de ambiente do servidor (nunca no navegador).
 * AI_PROVIDER = lovable | anthropic | openai (padrão: o primeiro com chave configurada).
 * O adaptador Anthropic é carregado sob demanda (ver comentário abaixo).
 */
export async function getAiProvider(): Promise<AiProvider | null> {
  const explicit = serverEnv("AI_PROVIDER");
  const pick =
    explicit ??
    (serverEnv("LOVABLE_API_KEY")
      ? "lovable"
      : serverEnv("ANTHROPIC_API_KEY")
        ? "anthropic"
        : serverEnv("OPENAI_API_KEY")
          ? "openai"
          : undefined);
  if (pick === "lovable") {
    const key = serverEnv("LOVABLE_API_KEY");
    if (!key) return null;
    return new OpenAiCompatibleProvider(
      "lovable",
      serverEnv("LOVABLE_AI_URL") ?? "https://ai.gateway.lovable.dev/v1",
      key,
      serverEnv("AI_MODEL") ?? "google/gemini-2.5-flash",
    );
  }
  if (pick === "anthropic") {
    const key = serverEnv("ANTHROPIC_API_KEY");
    if (!key) return null;
    const effort = serverEnv("ANTHROPIC_EFFORT") as
      | "low"
      | "medium"
      | "high"
      | "xhigh"
      | "max"
      | undefined;
    // import dinâmico: o SDK traz auxiliares só-Node que não podem ser avaliados nas demais rotas do Worker
    const { AnthropicProvider } = await import("./anthropic");
    return new AnthropicProvider(
      key,
      serverEnv("ANTHROPIC_MODEL") ?? "claude-opus-5-5",
      effort ?? "medium",
    );
  }
  if (pick === "openai") {
    const key = serverEnv("OPENAI_API_KEY");
    const model = serverEnv("OPENAI_MODEL");
    if (!key || !model) return null;
    return new OpenAiCompatibleProvider(
      "openai",
      serverEnv("OPENAI_BASE_URL") ?? "https://api.openai.com/v1",
      key,
      model,
    );
  }
  return null;
}
