import { describe, expect, it } from "vitest";
import { runAiTask, parseJsonLoose, filterPages, AiTaskError } from "./run";
import { AiProviderError, type AiProvider, type AiRequest, type AiResponse } from "./types";
import { creditCost } from "@/lib/ai/contract";

/** Provedor de teste (dublê): responde com textos pré-definidos e registra as chamadas. */
class ScriptedProvider implements AiProvider {
  readonly name = "test";
  calls: AiRequest[] = [];
  constructor(private readonly replies: (string | Error | ((r: AiRequest) => string))[]) {}
  async complete(req: AiRequest): Promise<AiResponse> {
    this.calls.push(req);
    const next = this.replies.shift();
    if (next === undefined) throw new Error("sem resposta roteirizada");
    if (next instanceof Error) throw next;
    return { text: typeof next === "function" ? next(req) : next, model: "teste-1" };
  }
}

const pages = [
  { page: 1, text: "Contrato de locação entre João e Maria. Valor: R$ 2.500,00." },
  { page: 2, text: "Prazo de 30 meses. Multa de 3 aluguéis." },
];

describe("runAiTask", () => {
  it("valida o JSON e repete uma vez quando o formato vem inválido", async () => {
    const prov = new ScriptedProvider([
      "isto não é json",
      JSON.stringify({
        titulo: "Locação",
        resumo: "Contrato de locação.",
        pontos_chave: ["R$ 2.500,00"],
        palavras_chave: ["locação"],
      }),
    ]);
    const r = await runAiTask(prov, { task: "summarize", pages, options: { mode: "curto" } });
    expect(r.result.titulo).toBe("Locação");
    expect(prov.calls).toHaveLength(2);
    expect(prov.calls[0].system).toContain("Não invente");
    expect(prov.calls[0].messages[0].content).toContain('<pagina numero="2">');
    expect(prov.calls[0].jsonSchema).toBeTruthy();
  });

  it("falha com INVALID_OUTPUT após duas respostas inválidas (sem resultado inventado)", async () => {
    const prov = new ScriptedProvider(["{}", '{"x":1}']);
    await expect(runAiTask(prov, { task: "summarize", pages, options: {} })).rejects.toMatchObject({
      code: "INVALID_OUTPUT",
    });
  });

  it("remove páginas citadas que não estavam nos trechos enviados", async () => {
    const prov = new ScriptedProvider([
      JSON.stringify({
        encontrado: true,
        resposta: "A multa é de 3 aluguéis.",
        paginas: [2, 7, 2],
      }),
    ]);
    const r = await runAiTask(prov, {
      task: "chat",
      pages,
      question: "Qual a multa?",
      options: {},
    });
    expect(r.result.paginas).toEqual([2]);
  });

  it("zera páginas quando a resposta não foi encontrada", async () => {
    const prov = new ScriptedProvider([
      JSON.stringify({ encontrado: false, resposta: "Não encontrei.", paginas: [1] }),
    ]);
    const r = await runAiTask(prov, { task: "chat", pages, question: "Qual o CEP?", options: {} });
    expect(r.result.paginas).toEqual([]);
  });

  it("tenta de novo em erro transitório do provedor", async () => {
    const prov = new ScriptedProvider([
      new AiProviderError("sobrecarga", true, 529),
      JSON.stringify({ texto: "Texto corrigido.", alteracoes: ["acentuação"] }),
    ]);
    const r = await runAiTask(prov, { task: "rewrite", pages, options: { mode: "corrigir" } });
    expect(r.result.texto).toBe("Texto corrigido.");
  });

  it("não tenta de novo em erro definitivo", async () => {
    const prov = new ScriptedProvider([new AiProviderError("chave inválida", false, 401)]);
    await expect(runAiTask(prov, { task: "rewrite", pages, options: {} })).rejects.toBeInstanceOf(
      AiTaskError,
    );
    expect(prov.calls).toHaveLength(1);
  });

  it("divide documentos longos (map-reduce) no resumo", async () => {
    const big = Array.from({ length: 6 }, (_, i) => ({ page: i + 1, text: "a".repeat(30_000) }));
    const reply = JSON.stringify({
      titulo: "",
      resumo: "notas",
      pontos_chave: [],
      palavras_chave: [],
    });
    const prov = new ScriptedProvider([
      reply,
      reply,
      reply,
      JSON.stringify({ titulo: "T", resumo: "R", pontos_chave: [], palavras_chave: [] }),
    ]);
    const r = await runAiTask(prov, { task: "summarize", pages: big, options: {} });
    expect(r.result.titulo).toBe("T");
    expect(prov.calls.length).toBe(4);
  });

  it("traduz página a página e mantém a ordem", async () => {
    const prov = new ScriptedProvider([
      (req) => {
        const nums = Array.from(req.messages[0].content.matchAll(/numero="(\d+)"/g)).map((m) =>
          Number(m[1]),
        );
        return JSON.stringify({
          paginas: nums.reverse().map((n) => ({ page: n, texto: `page ${n}` })),
        });
      },
    ]);
    const r = await runAiTask(prov, { task: "translate", pages, options: { target: "en" } });
    expect(r.result.paginas.map((p) => p.page)).toEqual([1, 2]);
  });

  it("recusa documento sem texto", async () => {
    const prov = new ScriptedProvider([]);
    await expect(
      runAiTask(prov, { task: "summarize", pages: [{ page: 1, text: "   " }], options: {} }),
    ).rejects.toMatchObject({ code: "EMPTY_INPUT" });
  });
});

describe("helpers", () => {
  it("parseJsonLoose aceita cercas de código", () => {
    expect(parseJsonLoose('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonLoose('Resposta: {"a":2} fim')).toEqual({ a: 2 });
  });
  it("filterPages", () => expect(filterPages([3, 1, 3, 9], new Set([1, 3]))).toEqual([1, 3]));
  it("creditCost", () => {
    expect(creditCost("summarize", 10)).toBe(1);
    expect(creditCost("summarize", 60_000)).toBe(3);
    expect(creditCost("translate", 60_000)).toBe(6);
    expect(creditCost("chat", 1_000_000)).toBe(1);
    expect(creditCost("summarize", 10_000_000)).toBe(20);
  });
});
