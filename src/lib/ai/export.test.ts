import { describe, expect, it } from "vitest";
import { toCsv, summaryToMarkdown, extractToRows } from "./export";

describe("exportações de IA", () => {
  it("CSV com ponto e vírgula, aspas e BOM", () => {
    const csv = toCsv([
      ["Nome", "Valor"],
      ["Café; pão", 'R$ 1.234,56 "à vista"'],
    ]);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"Café; pão";"R$ 1.234,56 ""à vista"""');
  });
  it("Markdown do resumo", () => {
    const md = summaryToMarkdown({
      titulo: "Contrato",
      resumo: "Resumo.",
      pontos_chave: ["A", "B"],
      palavras_chave: ["x"],
    });
    expect(md).toContain("# Contrato");
    expect(md).toContain("- A\n- B");
  });
  it("linhas da extração", () => {
    const r = extractToRows({
      tipo_documento: "nfe",
      campos: [{ nome: "CNPJ", valor: "00.000.000/0001-00", pagina: 1 }],
      tabelas: [{ nome: "Itens", colunas: ["Desc"], linhas: [["Caneta"]] }],
      observacoes: "",
    });
    expect(r.fields[1]).toEqual(["CNPJ", "00.000.000/0001-00", "1"]);
    expect(r.tables[0].rows).toEqual([["Desc"], ["Caneta"]]);
  });
});
