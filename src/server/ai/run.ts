import { z } from "zod/v4";
import {
  AnalyzeOptions,
  ExtractOptions,
  RESULT_SCHEMAS,
  RewriteOptions,
  SummarizeOptions,
  TranslateOptions,
  type AiResultFor,
  type AiTask,
  type PageText,
} from "@/lib/ai/contract";
import {
  analyzePrompt,
  chatPrompt,
  documentBlock,
  extractPrompt,
  rewritePrompt,
  summarizeChunkPrompt,
  summarizePrompt,
  translatePrompt,
} from "./prompts";
import { AiProviderError, type AiMessage, type AiProvider } from "./types";

export interface TaskInput {
  task: AiTask;
  pages: PageText[];
  question?: string;
  history?: AiMessage[];
  options: Record<string, unknown>;
}

export class AiTaskError extends Error {
  constructor(
    message: string,
    readonly code: "REFUSED" | "INVALID_OUTPUT" | "PROVIDER" | "EMPTY_INPUT",
  ) {
    super(message);
    this.name = "AiTaskError";
  }
}

const SINGLE_PASS_CHARS = 120_000;
const CHUNK_CHARS = 60_000;

function jsonSchemaOf(schema: z.ZodType): Record<string, unknown> {
  const js = z.toJSONSchema(schema) as Record<string, unknown>;
  delete js.$schema;
  return js;
}

/** Extrai o primeiro objeto JSON de um texto (tolera cercas ```json). */
export function parseJsonLoose(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error("JSON inválido");
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Chamada com nova tentativa para erros transitórios e para JSON inválido (uma vez). */
async function callJson<S extends z.ZodType>(
  provider: AiProvider,
  schema: S,
  system: string,
  messages: AiMessage[],
  maxTokens: number,
  signal?: AbortSignal,
): Promise<{ value: z.infer<S>; model: string }> {
  const jsonSchema = jsonSchemaOf(schema);
  let convo = messages;
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    try {
      res = await provider.complete({
        system,
        messages: convo,
        maxTokens,
        jsonSchema,
        schemaName: "resultado",
        signal,
      });
    } catch (e) {
      if (e instanceof AiProviderError && e.retryable && attempt < 2) {
        await sleep(600 * (attempt + 1) ** 2);
        continue;
      }
      throw new AiTaskError(e instanceof Error ? e.message : "Falha no provedor de IA", "PROVIDER");
    }
    if (res.refused)
      throw new AiTaskError("O provedor de IA recusou processar este conteúdo.", "REFUSED");
    try {
      const parsed = schema.parse(parseJsonLoose(res.text));
      return { value: parsed, model: res.model };
    } catch (err) {
      if (attempt >= 1) break;
      // reenvia pedindo correção do formato (uma vez)
      convo = [
        ...messages,
        { role: "assistant", content: res.text.slice(0, 4000) },
        {
          role: "user",
          content: `Sua resposta não seguiu o formato JSON exigido (${err instanceof Error ? err.message.slice(0, 300) : "erro"}). Responda novamente apenas com o JSON no formato pedido.`,
        },
      ];
    }
  }
  throw new AiTaskError(
    "A IA devolveu uma resposta em formato inválido. Nenhum crédito foi cobrado; tente novamente.",
    "INVALID_OUTPUT",
  );
}

function chunkPages(pages: PageText[], maxChars: number): PageText[][] {
  const chunks: PageText[][] = [];
  let cur: PageText[] = [];
  let size = 0;
  for (const p of pages) {
    if (size + p.text.length > maxChars && cur.length) {
      chunks.push(cur);
      cur = [];
      size = 0;
    }
    // página gigante: divide em pedaços mantendo o número da página
    if (p.text.length > maxChars) {
      for (let i = 0; i < p.text.length; i += maxChars)
        chunks.push([{ page: p.page, text: p.text.slice(i, i + maxChars) }]);
      continue;
    }
    cur.push(p);
    size += p.text.length;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

/** Mantém somente páginas que realmente foram enviadas (evita referências inventadas). */
export function filterPages(pages: number[], allowed: Set<number>): number[] {
  return Array.from(new Set(pages.filter((p) => allowed.has(p)))).sort((a, b) => a - b);
}

export async function runAiTask<T extends AiTask>(
  provider: AiProvider,
  input: TaskInput & { task: T },
  signal?: AbortSignal,
): Promise<{ result: AiResultFor<T>; model: string }> {
  const pages = input.pages.filter((p) => p.text.trim().length > 0);
  const allowed = new Set(pages.map((p) => p.page));
  if (pages.length === 0 && input.task !== "chat") {
    throw new AiTaskError(
      "O documento não tem texto. Se for escaneado, use primeiro o OCR.",
      "EMPTY_INPUT",
    );
  }
  const total = pages.reduce((s, p) => s + p.text.length, 0);

  switch (input.task) {
    case "summarize": {
      const o = SummarizeOptions.parse(input.options);
      const p = summarizePrompt(o.mode, o.language);
      let docPages = pages;
      let model = "";
      if (total > SINGLE_PASS_CHARS) {
        // map → reduce
        const notes: PageText[] = [];
        const cp = summarizeChunkPrompt();
        for (const chunk of chunkPages(pages, CHUNK_CHARS)) {
          const r = await callJson(
            provider,
            RESULT_SCHEMAS.summarize,
            cp.system,
            [{ role: "user", content: `${documentBlock(chunk)}\n\n${cp.instruction}` }],
            4000,
            signal,
          );
          notes.push({
            page: chunk[0].page,
            text: `${r.value.resumo}\n${r.value.pontos_chave.join("\n")}`,
          });
          model = r.model;
        }
        docPages = notes;
      }
      const r = await callJson(
        provider,
        RESULT_SCHEMAS.summarize,
        p.system,
        [{ role: "user", content: `${documentBlock(docPages)}\n\n${p.instruction}` }],
        8000,
        signal,
      );
      return { result: r.value as AiResultFor<T>, model: r.model || model };
    }
    case "chat": {
      const question = (input.question ?? "").trim();
      if (!question) throw new AiTaskError("Escreva uma pergunta.", "EMPTY_INPUT");
      const p = chatPrompt();
      const messages: AiMessage[] = [
        ...(input.history ?? []).slice(-8),
        {
          role: "user",
          content: `Trechos do documento:\n${documentBlock(pages)}\n\nPergunta: ${question}`,
        },
      ];
      const r = await callJson(provider, RESULT_SCHEMAS.chat, p.system, messages, 4000, signal);
      const value = { ...r.value, paginas: filterPages(r.value.paginas, allowed) };
      if (!value.encontrado) value.paginas = [];
      return { result: value as AiResultFor<T>, model: r.model };
    }
    case "extract": {
      const o = ExtractOptions.parse(input.options);
      const p = extractPrompt(o.docType, o.fields);
      const r = await callJson(
        provider,
        RESULT_SCHEMAS.extract,
        p.system,
        [{ role: "user", content: `${documentBlock(pages)}\n\n${p.instruction}` }],
        12000,
        signal,
      );
      const value = {
        ...r.value,
        campos: r.value.campos.map((c) => ({
          ...c,
          pagina: c.pagina !== null && allowed.has(c.pagina) ? c.pagina : null,
        })),
      };
      return { result: value as AiResultFor<T>, model: r.model };
    }
    case "translate": {
      const o = TranslateOptions.parse(input.options);
      const p = translatePrompt(o.target);
      const out: { page: number; texto: string }[] = [];
      let model = "";
      for (const chunk of chunkPages(pages, 20_000)) {
        const r = await callJson(
          provider,
          RESULT_SCHEMAS.translate,
          p.system,
          [{ role: "user", content: `${documentBlock(chunk)}\n\n${p.instruction}` }],
          16000,
          signal,
        );
        model = r.model;
        const chunkPagesSet = new Set(chunk.map((c) => c.page));
        for (const tp of r.value.paginas) if (chunkPagesSet.has(tp.page)) out.push(tp);
      }
      // garante ordem e mescla partes de páginas divididas
      const merged = new Map<number, string>();
      for (const tp of out)
        merged.set(tp.page, merged.has(tp.page) ? `${merged.get(tp.page)}\n${tp.texto}` : tp.texto);
      const paginas = Array.from(merged.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([page, texto]) => ({ page, texto }));
      return { result: { paginas } as AiResultFor<T>, model };
    }
    case "rewrite": {
      const o = RewriteOptions.parse(input.options);
      const p = rewritePrompt(o.mode);
      const r = await callJson(
        provider,
        RESULT_SCHEMAS.rewrite,
        p.system,
        [{ role: "user", content: `${documentBlock(pages)}\n\n${p.instruction}` }],
        16000,
        signal,
      );
      return { result: r.value as AiResultFor<T>, model: r.model };
    }
    case "analyze": {
      const o = AnalyzeOptions.parse(input.options);
      const p = analyzePrompt(o.mode);
      const r = await callJson(
        provider,
        RESULT_SCHEMAS.analyze,
        p.system,
        [{ role: "user", content: `${documentBlock(pages)}\n\n${p.instruction}` }],
        12000,
        signal,
      );
      const value = {
        ...r.value,
        itens: r.value.itens.map((it) => ({ ...it, paginas: filterPages(it.paginas, allowed) })),
      };
      return { result: value as AiResultFor<T>, model: r.model };
    }
  }
  throw new AiTaskError("Tarefa desconhecida.", "EMPTY_INPUT");
}
