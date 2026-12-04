/** Exportações de resultados de IA (CSV no padrão do Excel brasileiro, JSON, Markdown). */
import type { AiResultFor } from "./contract";

function csvCell(v: string): string {
  const s = v.replace(/\r?\n/g, " ");
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV com ";" e BOM UTF-8 — abre corretamente no Excel em português. */
export function toCsv(rows: string[][]): string {
  return "﻿" + rows.map((r) => r.map(csvCell).join(";")).join("\r\n");
}

export function extractToRows(r: AiResultFor<"extract">): {
  fields: string[][];
  tables: { name: string; rows: string[][] }[];
} {
  return {
    fields: [
      ["Campo", "Valor", "Página"],
      ...r.campos.map((c) => [c.nome, c.valor, c.pagina ? String(c.pagina) : ""]),
    ],
    tables: r.tabelas.map((t) => ({ name: t.nome, rows: [t.colunas, ...t.linhas] })),
  };
}

export function summaryToMarkdown(r: AiResultFor<"summarize">): string {
  return [
    r.titulo ? `# ${r.titulo}` : "",
    r.resumo,
    r.pontos_chave.length
      ? `\n## Pontos principais\n${r.pontos_chave.map((p) => `- ${p}`).join("\n")}`
      : "",
    r.palavras_chave.length ? `\n**Palavras-chave:** ${r.palavras_chave.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n")
    .trim();
}

export function analyzeToMarkdown(r: AiResultFor<"analyze">): string {
  return [
    ...r.itens.map(
      (it) =>
        `## ${it.titulo}\n${it.detalhe}${it.paginas.length ? `\n_(p. ${it.paginas.join(", ")})_` : ""}`,
    ),
    r.observacoes ? `---\n${r.observacoes}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Gera XLSX (campos + uma aba por tabela) — somente no navegador. */
export async function extractToXlsx(r: AiResultFor<"extract">): Promise<Uint8Array> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const { fields, tables } = extractToRows(r);
  const ws = wb.addWorksheet("Campos");
  fields.forEach((row) => ws.addRow(row));
  ws.getRow(1).font = { bold: true };
  ws.columns.forEach((c) => (c.width = 32));
  tables.forEach((t, i) => {
    const name =
      (t.name || `Tabela ${i + 1}`).replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || `Tabela ${i + 1}`;
    const sheet = wb.addWorksheet(wb.getWorksheet(name) ? `${name.slice(0, 27)} ${i + 1}` : name);
    t.rows.forEach((row) => sheet.addRow(row));
    sheet.getRow(1).font = { bold: true };
  });
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
