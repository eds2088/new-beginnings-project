import Anthropic from "@anthropic-ai/sdk";
import { AiProviderError, type AiProvider, type AiRequest, type AiResponse } from "./types";

type Effort = "low" | "medium" | "high" | "xhigh" | "max";

/**
 * Adaptador Claude (Anthropic) com o SDK oficial.
 * - Modelo configurável (ANTHROPIC_MODEL); padrão claude-opus-5-5.
 * - Esforço explícito (ANTHROPIC_EFFORT, padrão "medium").
 * - Saída estruturada (output_config.format json_schema) quando a tarefa pede JSON.
 * - Fallback do servidor em recusas (fallbacks: "default", beta server-side-fallback-2026-07-01).
 */
export class AnthropicProvider implements AiProvider {
  readonly name = "anthropic";
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly model: string,
    private readonly effort: Effort = "medium",
    client?: Anthropic,
  ) {
    this.client = client ?? new Anthropic({ apiKey, maxRetries: 2 });
  }

  async complete(req: AiRequest): Promise<AiResponse> {
    try {
      const response = await this.client.beta.messages.create(
        {
          model: this.model,
          max_tokens: req.maxTokens,
          system: req.system,
          messages: req.messages,
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          output_config: {
            effort: this.effort,
            ...(req.jsonSchema ? { format: { type: "json_schema", schema: req.jsonSchema } } : {}),
          },
        },
        { signal: req.signal },
      );
      if (response.stop_reason === "refusal") {
        return { text: "", model: response.model, refused: true };
      }
      const text = response.content
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
        .map((b) => b.text)
        .join("");
      return {
        text,
        model: response.model,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      };
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError)
        throw new AiProviderError("Limite de uso do provedor de IA atingido.", true, 429);
      if (e instanceof Anthropic.AuthenticationError)
        throw new AiProviderError("Chave do provedor de IA inválida.", false, 401);
      if (e instanceof Anthropic.BadRequestError)
        throw new AiProviderError(`Requisição inválida para a IA: ${e.message}`, false, 400);
      if (e instanceof Anthropic.APIConnectionError)
        throw new AiProviderError("Falha de conexão com o provedor de IA.", true);
      if (e instanceof Anthropic.APIError) {
        const status = typeof e.status === "number" ? e.status : undefined;
        throw new AiProviderError(
          `Erro do provedor de IA (${status ?? "?"}).`,
          status === undefined || status >= 500,
          status,
        );
      }
      throw e;
    }
  }
}
