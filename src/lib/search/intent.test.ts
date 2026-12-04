import { describe, expect, it } from "vitest";
import { searchTools } from "./intent";

const top = (q: string) => searchTools(q)[0]?.tool.id;

describe("busca por intenção", () => {
  it.each([
    ["Meu PDF está muito grande para mandar no WhatsApp.", "comprimir-pdf"],
    ["Quero juntar três documentos", "juntar-pdf"],
    ["pdf para word", "pdf-para-word"],
    ["word para pdf", "word-para-pdf"],
    ["foto para pdf", "jpg-para-pdf"],
    ["tirar senha do pdf", "desbloquear-pdf"],
    ["colocar senha", "proteger-pdf"],
    ["esconder cpf", "ocultar-dados"],
    ["documento escaneado não deixa copiar", "ocr-pdf"],
    ["compr", "comprimir-pdf"],
    ["assinar contrato", "assinar-pdf"],
    ["página de cabeça para baixo", "girar-pdf"],
    ["fazer resumo", "resumir-pdf"],
    ["o que mudou entre as versões", "comparar-pdf"],
    ["planilha", "pdf-para-excel"],
  ])("%s → %s", (q, expected) => {
    expect(top(q)).toBe(expected);
  });
  it("returns nothing for empty query", () => {
    expect(searchTools("   ")).toEqual([]);
  });
});
