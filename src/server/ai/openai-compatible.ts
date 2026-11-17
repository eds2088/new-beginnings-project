import { AiProviderError, type AiProvider, type AiRequest, type AiResponse } from "./types";

/**
 * Adaptador para APIs compatíveis com Chat Completions (Lovable AI Gateway — usado pelo
 * projeto original — e OpenAI). Saída JSON via response_format json_object + validação no servidor.
 */
export class OpenAiCompatibleProvider implements AiProvider {
  constructor(
    readonly name: string,
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async complete(req: AiRequest): Promise<AiResponse> {
    const body: Record<string, unknown> = {
      model: this.model,
      max_tokens: req.maxTokens,
      messages: [{ role: "system", content: req.system }, ...req.messages],
    };
    if (req.jsonSchema) body.response_format = { type: "json_object" };
    let res: Response;
    try {
      res = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: req.signal,
      });
    } catch (e) {
      throw new AiProviderError(`Falha de conexão com o provedor de IA: ${String(e)}`, true);
    }
    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500;
      const detail = await res.text().catch(() => "");
      throw new AiProviderError(
        `Provedor de IA respondeu ${res.status}: ${detail.slice(0, 300)}`,
        retryable,
        res.status,
      );
    }
    const data = (await res.json()) as {
      model?: string;
      choices?: {
        message?: { content?: string; refusal?: string | null };
        finish_reason?: string;
      }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const choice = data.choices?.[0];
    return {
      text: choice?.message?.content ?? "",
      model: data.model ?? this.model,
      inputTokens: data.usage?.prompt_tokens,
      outputTokens: data.usage?.completion_tokens,
      refused: Boolean(choice?.message?.refusal) || choice?.finish_reason === "content_filter",
    };
  }
}
