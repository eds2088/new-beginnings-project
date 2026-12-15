/** Contrato comum dos provedores de IA (adaptadores substituíveis). */
export interface AiMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AiRequest {
  system: string;
  messages: AiMessage[];
  maxTokens: number;
  /** JSON Schema da resposta esperada (o adaptador usa saída estruturada quando suportada). */
  jsonSchema?: Record<string, unknown>;
  /** Nome do esquema (alguns provedores exigem). */
  schemaName?: string;
  signal?: AbortSignal;
}

export interface AiResponse {
  text: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  /** O modelo/classificador recusou a solicitação. */
  refused?: boolean;
}

export interface AiProvider {
  readonly name: string;
  complete(req: AiRequest): Promise<AiResponse>;
}

/** Erro do provedor com indicação se vale tentar de novo. */
export class AiProviderError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
    readonly status?: number,
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}
