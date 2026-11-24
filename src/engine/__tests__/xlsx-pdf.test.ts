import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { UserError } from "@/lib/errors";
import {
  MAX_CELLS,
  SHEET_MARGINS,
  assertCellLimit,
  colLetter,
  excelSerialToDate,
  formatCellValue,
  formatDate,
  formatGeneral,
  formatNumber,
  isDateFormat,
  parseRange,
  planSheet,
  readWorkbook,
  sheetsDocDefinition,
  type SheetData,
  type SheetLayoutOptions,
} from "@/engine/xlsx-pdf";
import { renderPdf } from "@/engine/pdfmake-doc";
import { encryptPdf } from "@/engine/qpdf";
import { makeXlsx } from "./office-docs-fixtures";
import { nodePdfMake, pdfPages } from "./office-pdf-helpers";
import { makePdf } from "../../../tests/unit/helpers";

const LAYOUT: SheetLayoutOptions = {
  pageSize: "A4",
  orientation: "auto",
  margins: SHEET_MARGINS.normais,
  fontSize: 9,
  fitWidth: true,
  headerRow: true,
  gridLines: true,
  sheetTitles: true,
};

async function toPdf(sheets: SheetData[], o: Partial<SheetLayoutOptions> = {}) {
  const r = sheetsDocDefinition(sheets, { ...LAYOUT, ...o });
  const bytes = await renderPdf(nodePdfMake(), r.docDefinition);
  return { ...r, pages: await pdfPages(bytes) };
}

async function wbBytes(build: (wb: ExcelJS.Workbook) => void): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  build(wb);
  return new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}

async function rejects(p: Promise<unknown>, code: string) {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(UserError);
  expect((e as UserError).code).toBe(code);
}

describe("formatação de valores no padrão brasileiro", () => {
  it.each([
    [1234.56, '"R$" #,##0.00;-"R$" #,##0.00', "R$ 1.234,56"],
    [-19.9, '"R$" #,##0.00;-"R$" #,##0.00', "-R$ 19,90"],
    [-19.9, '"R$" #,##0.00;[Red]-"R$" #,##0.00', "-R$ 19,90"],
    [1234567.891, "[$R$-416] #,##0.00", "R$ 1.234.567,89"],
    [-5, "[$R$-416] #,##0.00", "-R$ 5,00"],
    [1234.5, '"$"#,##0.00_);("$"#,##0.00)', "$1.234,50"],
    [-1234.5, '"$"#,##0.00_);("$"#,##0.00)', "($1.234,50)"],
    [0.125, "0.0%", "12,5%"],
    [0.5, "0%", "50%"],
    [1234567, "#,##0", "1.234.567"],
    [3.14159, "0.00", "3,14"],
    [42, "000000", "000042"],
    [1234567, "#,##0,", "1.235"],
    [12345.678, "0.00E+00", "1,23E+04"],
    [0, '#,##0.00;-#,##0.00;"-"', "-"],
    [1.5, "General", "1,5"],
    [1234567, undefined, "1234567"],
    [0.1 + 0.2, undefined, "0,3"],
    [12, '0 "dias"', "12 dias"],
  ])("%s com %s → %s", (n, fmt, expected) => {
    expect(formatNumber(n, fmt)).toBe(expected);
  });

  it("datas e horas", () => {
    const d = new Date(Date.UTC(2026, 2, 5, 14, 7, 9));
    expect(formatDate(d, "dd/mm/yyyy")).toBe("05/03/2026");
    expect(formatDate(d, "m/d/yy")).toBe("05/03/2026");
    expect(formatDate(d, "dd/mm/yyyy hh:mm")).toBe("05/03/2026 14:07");
    expect(formatDate(d, "h:mm:ss")).toBe("14:07:09");
    expect(formatDate(d, "mmmm/yyyy")).toBe("março de 2026");
    expect(formatDate(d, "d \\de mmmm \\de yyyy")).toBe("5 de março de 2026");
    expect(formatDate(d, "dd/mm")).toBe("05/03");
    expect(formatDate(d)).toBe("05/03/2026");
    expect(isDateFormat("dd/mm/yyyy")).toBe(true);
    expect(isDateFormat("[$-416]d/m/yyyy")).toBe(true);
    expect(isDateFormat("#,##0.00")).toBe(false);
    expect(isDateFormat('"R$" #,##0.00')).toBe(false);
    expect(isDateFormat("General")).toBe(false);
    // número de série com formato de data (planilha que não marcou a célula como data)
    expect(formatNumber(46086, "dd/mm/yyyy")).toBe("05/03/2026");
    expect(excelSerialToDate(1, true).toISOString().slice(0, 10)).toBe("1904-01-02");
  });

  it("tipos especiais de célula", () => {
    expect(formatCellValue(true)).toMatchObject({ text: "VERDADEIRO", boolean: true });
    expect(formatCellValue(false).text).toBe("FALSO");
    expect(formatCellValue({ error: "#DIV/0!" }).text).toBe("#DIV/0!");
    expect(formatCellValue({ formula: "A1*2", result: 0.25 }, "0%")).toMatchObject({
      text: "25%",
      numeric: true,
    });
    expect(formatCellValue({ sharedFormula: "A1", result: "texto" }).text).toBe("texto");
    expect(formatCellValue({ formula: "A1" }).text).toBe("");
    expect(formatCellValue({ text: "site", hyperlink: "https://exemplo.com.br" })).toMatchObject({
      text: "site",
      link: "https://exemplo.com.br",
    });
    expect(formatCellValue({ text: "local", hyperlink: "#Plan2!A1" }).link).toBeUndefined();
    const rich = formatCellValue({
      richText: [{ text: "Ação " }, { text: "forte", font: { bold: true } }],
    });
    expect(rich.text).toBe("Ação forte");
    expect(rich.rich?.[1]).toMatchObject({ text: "forte", bold: true });
    expect(formatCellValue(null).text).toBe("");
    expect(formatGeneral(123456789012345)).toBe("1,23457E+14");
  });

  it("utilitários de endereço", () => {
    expect(colLetter(1)).toBe("A");
    expect(colLetter(27)).toBe("AA");
    expect(colLetter(703)).toBe("AAA");
    expect(parseRange("'Plan 1'!$B$2:$D$10")).toEqual({ top: 2, left: 2, bottom: 10, right: 4 });
    expect(parseRange("A1")).toEqual({ top: 1, left: 1, bottom: 1, right: 1 });
    expect(parseRange("lixo")).toBeNull();
  });
});

describe("leitura da planilha", () => {
  it("abas, ocultos, mesclas, cortes de bordas e formatação", async () => {
    const { sheets } = await readWorkbook(await makeXlsx());
    expect(sheets.map((s) => [s.name, s.hidden, s.rows.length])).toEqual([
      ["Vendas", false, 6],
      ["Larga", false, 2],
      ["Vazia", false, 0],
      ["Segredo", true, 1],
    ]);
    const v = sheets[0];
    expect(v.range).toBe("A1:D7");
    expect(v.colLetters).toEqual(["A", "B", "C", "D"]); // coluna E oculta
    expect(v.rows[0].map((c) => c.text)).toEqual(["Produto", "Preço", "Desconto", "Data"]);
    expect(v.rows[1].map((c) => c.text)).toEqual([
      "Café torrado",
      "R$ 1.234,56",
      "12,5%",
      "05/03/2026",
    ]);
    expect(v.rows[1][1]).toMatchObject({ numeric: true, align: "right" });
    expect(v.rows[4]).toMatchObject([
      { text: "Total", bold: true },
      { text: "R$ 1.222,16" },
      {},
      {},
    ]);
    // linha oculta (6) pulada: a linha 7 da planilha é a 6ª do PDF
    const merged = v.rows[5];
    expect(merged[0]).toMatchObject({
      text: "Observação mesclada em três colunas",
      colSpan: 3,
      align: "center",
    });
    expect(merged[1].covered && merged[2].covered).toBe(true);
    expect(merged[3].covered).toBeUndefined();
    expect(v.rows.flat().some((c) => c.text.includes("Linha oculta"))).toBe(false);
  });

  it("respeita a área de impressão e cores/estilos das células", async () => {
    const bytes = await wbBytes((wb) => {
      const ws = wb.addWorksheet("Relatório");
      ws.getCell("A1").value = "fora";
      ws.getCell("B2").value = "Título";
      ws.getCell("B2").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B7A55" } };
      ws.getCell("B2").font = { color: { argb: "FFFFFFFF" }, italic: true };
      ws.getCell("C3").value = 10;
      ws.getCell("C3").alignment = { horizontal: "center" };
      ws.getCell("D4").value = "fora também";
      ws.pageSetup.printArea = "B2:C3";
    });
    const { sheets } = await readWorkbook(bytes);
    const s = sheets[0];
    expect(s.usedPrintArea).toBe(true);
    expect(s.range).toBe("B2:C3");
    expect(s.rows.flat().map((c) => c.text)).toEqual(["Título", "", "", "10"]);
    expect(s.rows[0][0]).toMatchObject({ fill: "#0B7A55", color: "#FFFFFF", italics: true });
    expect(s.rows[1][1].align).toBe("center");
    const all = await readWorkbook(bytes, { ignorePrintArea: true });
    expect(all.sheets[0].range).toBe("A1:D4");
  });

  it("mescla vertical com linha oculta no meio vira rowSpan menor", async () => {
    const bytes = await wbBytes((wb) => {
      const ws = wb.addWorksheet("M");
      ws.mergeCells("A1:A3");
      ws.getCell("A1").value = "Grupo";
      ws.getCell("B1").value = "x";
      ws.getCell("B3").value = "z";
      ws.getRow(2).hidden = true;
    });
    const { sheets } = await readWorkbook(bytes);
    expect(sheets[0].rows.length).toBe(2);
    expect(sheets[0].rows[0][0]).toMatchObject({ text: "Grupo", rowSpan: 2 });
    expect(sheets[0].rows[1][0].covered).toBe(true);
  });

  it("arquivos inválidos, protegidos e vazios", async () => {
    await rejects(readWorkbook(new Uint8Array()), "EMPTY_FILE");
    await rejects(readWorkbook(new TextEncoder().encode("a;b;c")), "NOT_XLSX");
    const ole = new Uint8Array(512);
    ole.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    await rejects(readWorkbook(ole), "ENCRYPTED_OR_XLS");
    const { zipSync } = await import("fflate");
    await rejects(readWorkbook(zipSync({ "x.txt": new Uint8Array([1]) })), "INVALID_XLSX");
    await rejects(
      readWorkbook(await encryptPdf(await makePdf(1), { userPassword: "1" })),
      "NOT_XLSX",
    );
    const empty = await readWorkbook(await wbBytes((wb) => wb.addWorksheet("Vazia")));
    expect(() => sheetsDocDefinition(empty.sheets, LAYOUT)).toThrow(/vazias/);
  });

  it("limite de células", () => {
    const big: SheetData = {
      name: "Grande",
      hidden: false,
      rows: Array.from({ length: MAX_CELLS / 10 + 1 }, () =>
        Array.from({ length: 10 }, () => ({ text: "1" })),
      ),
      colWidths: Array(10).fill(8),
      colLetters: [],
      range: "",
      usedPrintArea: false,
      hasImages: false,
    };
    expect(() => assertCellLimit([big])).toThrow(/limite/);
    expect(assertCellLimit([{ ...big, rows: big.rows.slice(0, 10) }])).toBe(100);
  });
});

describe("PDF das planilhas", () => {
  it("gera uma seção por aba com valores formatados e paisagem só na aba larga", async () => {
    const { sheets } = await readWorkbook(await makeXlsx());
    const r = await toPdf(sheets.filter((s) => !s.hidden));
    expect(r.pages).toHaveLength(2);
    expect(r.pages[0].text).toContain("Vendas");
    expect(r.pages[0].text).toContain("Açúcar mascavo -R$ 19,90 50,0% 31/12/2026");
    expect(r.pages[0].width).toBeLessThan(r.pages[0].height);
    expect(r.pages[1].width).toBeGreaterThan(r.pages[1].height);
    expect(r.pages[1].text).toContain("Coluna 18");
    expect(r.pages[1].text).toContain("1 de 2".replace("1", "2"));
    // a fonte foi reduzida para a aba larga caber
    expect(r.plans[1].fontSize).toBeLessThan(9);
    expect(r.plans[1].blocks).toEqual([[0, 18]]);
    // cabeçalho em negrito (Roboto Medium)
    const header = r.pages[0].items.find((i) => i.str === "Produto")!;
    const body = r.pages[0].items.find((i) => i.str === "Café torrado")!;
    expect(header.fontName).not.toBe(body.fontName);
  });

  it("sem ajuste: colunas divididas em blocos, com continuação", async () => {
    const { sheets } = await readWorkbook(await makeXlsx({ wideCols: 30 }));
    const larga = sheets.find((s) => s.name === "Larga")!;
    const plan = planSheet(larga, { ...LAYOUT, orientation: "retrato", fitWidth: false });
    expect(plan.fontSize).toBe(9);
    expect(plan.blocks.length).toBeGreaterThan(2);
    expect(plan.blocks.at(-1)![1]).toBe(30);
    const r = await toPdf([larga], { orientation: "retrato", fitWidth: false });
    expect(r.pages.length).toBe(plan.blocks.length);
    expect(r.pages[0].text).toMatch(/^Larga — colunas A–[A-Z]/);
    expect(r.pages[1].text).toContain("(continuação)");
    expect(r.pages.at(-1)!.text).toContain("Coluna 30");
    expect(r.pages.at(-1)!.text).toContain("30.000");
  });

  it("muitas linhas: várias páginas com o cabeçalho repetido", async () => {
    const { sheets } = await readWorkbook(await makeXlsx({ rows: 600 }));
    const r = await toPdf([sheets[0]]);
    expect(r.pages.length).toBeGreaterThan(5);
    for (const p of r.pages) expect(p.text).toContain("Produto Preço Desconto Data");
    expect(r.pages.at(-1)!.text).toContain("Observação mesclada em três colunas");
    expect(r.pages.map((p) => p.text).join(" ")).toContain("Pão de queijo 600");
  }, 60_000);

  it("sem título, sem cabeçalho e sem grade", async () => {
    const { sheets } = await readWorkbook(await makeXlsx());
    const r = sheetsDocDefinition([sheets[0]], {
      ...LAYOUT,
      sheetTitles: false,
      headerRow: false,
      gridLines: false,
    });
    const table = r.docDefinition.content[1].table;
    expect(table.headerRows).toBe(0);
    expect(table.body[0][0].bold).toBeUndefined();
    expect(r.docDefinition.content[1].layout.hLineWidth()).toBe(0);
    const pages = await pdfPages(await renderPdf(nodePdfMake(), r.docDefinition));
    expect(pages[0].text.startsWith("Produto")).toBe(true);
  });
});
