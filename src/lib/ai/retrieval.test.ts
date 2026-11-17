import { describe, expect, it } from "vitest";
import { buildIndex, chunkDocument, retrieve, tokenize } from "./retrieval";

const pages = [
  {
    page: 1,
    text: "CONTRATO DE LOCAÇÃO RESIDENCIAL\n\nLocador: João da Silva. Locatária: Maria Souza.",
  },
  {
    page: 2,
    text: "Cláusula 3. O aluguel mensal é de R$ 2.500,00, com vencimento todo dia 5.\n\nCláusula 4. Reajuste anual pelo IPCA.",
  },
  {
    page: 3,
    text: "Cláusula 9. Em caso de rescisão antecipada, a multa será de três aluguéis, proporcional ao tempo restante.",
  },
  { page: 4, text: "Foro da comarca de Belo Horizonte para dirimir dúvidas." },
];

describe("retrieval", () => {
  it("normaliza acentos e plurais", () => {
    expect(tokenize("Rescisões ANTECIPADAS da locação")).toEqual([
      "rescis",
      "antecipada",
      "locacao",
    ]);
  });
  it("encontra a página certa para a pergunta", () => {
    const idx = buildIndex(chunkDocument(pages));
    expect(retrieve(idx, "Qual é a multa por rescisão?", { topK: 1 })[0].page).toBe(3);
    expect(retrieve(idx, "valor do aluguel e vencimento", { topK: 1 })[0].page).toBe(2);
    expect(retrieve(idx, "qual o foro?", { topK: 1 })[0].page).toBe(4);
  });
  it("respeita o limite de caracteres e cai para o início quando não há termos", () => {
    const idx = buildIndex(chunkDocument(pages));
    const r = retrieve(idx, "???", { topK: 2 });
    expect(r.map((c) => c.page)).toEqual([1, 2]);
    expect(
      retrieve(idx, "cláusula", { maxChars: 120 }).reduce((s, c) => s + c.text.length, 0),
    ).toBeLessThanOrEqual(120);
  });
  it("divide páginas longas em trechos", () => {
    const long = [{ page: 7, text: "x".repeat(5000) }];
    const chunks = chunkDocument(long, 1200);
    expect(chunks.length).toBe(5);
    expect(chunks.every((c) => c.page === 7)).toBe(true);
  });
});
