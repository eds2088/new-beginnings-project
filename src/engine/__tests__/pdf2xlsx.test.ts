import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { buildGrids, layoutToXlsx, parseBrDate, parseBrNumber, sheetName } from "@/engine/pdf2xlsx";
import { looksScanned } from "@/engine/pdf-layout";
import { encryptPdf } from "@/engine/qpdf";
import { STATEMENT_ROWS, layoutOf, makeScannedLikePdf, makeStatementPdf } from "./office-fixtures";

async function readXlsx(bytes: Uint8Array) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
  return wb;
}

/** Valores de uma planilha como matriz (linhas × colunas), 1-based removido. */
function sheetValues(ws: ExcelJS.Worksheet): unknown[][] {
  const out: unknown[][] = [];
  ws.eachRow({ includeEmpty: true }, (row, r) => {
    const vals = (row.values as unknown[]).slice(1);
    out[r - 1] = vals;
  });
  return out;
}

describe("números e datas no formato brasileiro", () => {
  it("converte valores comuns de extratos e notas", () => {
    expect(parseBrNumber("1.234,56")).toMatchObject({ value: 1234.56, kind: "number" });
    expect(parseBrNumber("R$ 10,00")).toMatchObject({ value: 10, kind: "currency" });
    expect(parseBrNumber("R$ 10,00")?.numFmt).toBe('"R$" #,##0.00;-"R$" #,##0.00');
    expect(parseBrNumber("-R$ 19,90")?.value).toBe(-19.9);
    expect(parseBrNumber("R$ -19,90")?.value).toBe(-19.9);
    expect(parseBrNumber("1.200,00-")?.value).toBe(-1200);
    expect(parseBrNumber("(1.200,00)")?.value).toBe(-1200);
    expect(parseBrNumber("-3,5%")).toMatchObject({
      value: -0.035,
      kind: "percent",
      numFmt: "0.0%",
    });
    expect(parseBrNumber("12%")?.value).toBe(0.12);
    expect(parseBrNumber("1.234.567")?.value).toBe(1234567);
    expect(parseBrNumber("42")).toMatchObject({ value: 42, numFmt: "0" });
    expect(parseBrNumber("0,5")?.value).toBe(0.5);
    expect(parseBrNumber("US$ 1.000,00")?.value).toBe(1000);
  });

  it("não transforma em número o que não é número", () => {
    for (const s of [
      "123.456.789-00", // CPF
      "01310-100", // CEP
      "(11) 98765-4321", // telefone
      "0012", // código com zero à esquerda
      "1.5", // ambíguo
      "12,34,56",
      "R$",
      "abc",
      "",
      "34191790010104351004791020150008291070026000", // linha digitável
      "1.23",
    ])
      expect(parseBrNumber(s), s).toBeNull();
  });

  it("converte datas dd/mm/aaaa válidas e recusa datas impossíveis", () => {
    expect(parseBrDate("31/10/2026")?.toISOString()).toBe("2026-10-31T00:00:00.000Z");
    expect(parseBrDate("05/03/26")?.toISOString()).toBe("2026-03-05T00:00:00.000Z");
    expect(parseBrDate("1.2.2024")?.toISOString()).toBe("2024-02-01T00:00:00.000Z");
    expect(parseBrDate("31/02/2026")).toBeNull();
    expect(parseBrDate("10/13/2026")).toBeNull();
    expect(parseBrDate("03/10")).toBeNull();
    expect(parseBrDate("2026-10-31")).toBeNull();
  });

  it("gera nomes de planilha válidos e únicos", () => {
    const used = new Set<string>();
    expect(sheetName("Extrato: outubro/2026 [conta]", used)).toBe("Extrato  outubro 2026  conta");
    expect(sheetName("Página 1", used)).toBe("Página 1");
    expect(sheetName("página 1", used)).toBe("página 1 (2)");
    expect(sheetName("x".repeat(40), used)).toHaveLength(31);
  });
});

describe("layoutToXlsx", () => {
  it("reconstrói a tabela de um extrato com tipos certos (número, moeda, %, data)", async () => {
    const pages = await layoutOf(await makeStatementPdf());
    const r = await layoutToXlsx(pages, {});
    expect(r.stats.sheets).toBe(1);
    expect(r.stats.maxColumns).toBe(3);
    const wb = await readXlsx(r.bytes);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Página 1"]);
    const ws = wb.worksheets[0];
    const v = sheetValues(ws);
    // título numa linha só, depois cabeçalho e linhas
    expect(String(v[0][0])).toMatch(/^Extrato da conta corrente/);
    expect(v[1]).toEqual(["Data", "Descrição", "Valor"]);
    expect(ws.getCell("A2").font?.bold).toBe(true);
    expect(ws.getCell("C2").font?.bold).toBe(true);
    expect(v).toHaveLength(2 + STATEMENT_ROWS.length);

    const rows = v.slice(2);
    expect(rows.map((x) => x[1])).toEqual(STATEMENT_ROWS.map((s) => s.desc));
    // datas reais
    expect(rows[0][0]).toBeInstanceOf(Date);
    expect((rows[0][0] as Date).toISOString()).toBe("2026-10-01T00:00:00.000Z");
    expect(ws.getCell("A3").numFmt).toBe("dd/mm/yyyy");
    // valores numéricos
    expect(rows.map((x) => x[2])).toEqual([1234.56, 350, -1200, -19.9, 0.005, 10364.66]);
    expect(ws.getCell("C4").numFmt).toBe('"R$" #,##0.00;-"R$" #,##0.00');
    expect(ws.getCell("C3").numFmt).toBe("#,##0.00");
    expect(ws.getCell("C7").numFmt).toBe("0.0%");
    expect(ws.getCell("C3").type).toBe(ExcelJS.ValueType.Number);
    // larguras de coluna proporcionais ao conteúdo
    expect(ws.getColumn(2).width).toBeGreaterThan(ws.getColumn(1).width!);
    expect(r.stats.numbers).toBe(6);
    expect(r.stats.dates).toBe(6);
  });

  it("mantém tudo como texto quando a conversão está desligada", async () => {
    const pages = await layoutOf(await makeStatementPdf());
    const r = await layoutToXlsx(pages, { convertNumbers: false, convertDates: false });
    const v = sheetValues((await readXlsx(r.bytes)).worksheets[0]);
    expect(v[2]).toEqual(["01/10/2026", "Saldo anterior", "1.234,56"]);
    expect(v[5][2]).toBe("-R$ 19,90");
    expect(r.stats.numbers + r.stats.dates).toBe(0);
  });

  it("uma planilha por página ou todas numa só (cabeçalhos repetidos em negrito)", async () => {
    const pdf = await makeStatementPdf({ pages: 3 });
    const pages = await layoutOf(pdf);
    const multi = await readXlsx((await layoutToXlsx(pages)).bytes);
    expect(multi.worksheets.map((w) => w.name)).toEqual(["Página 1", "Página 2", "Página 3"]);
    expect(String(multi.worksheets[2].getCell("A1").value)).toContain("folha 3");

    const single = await layoutToXlsx(pages, { singleSheet: true, title: "extrato-outubro" });
    const wb = await readXlsx(single.bytes);
    expect(wb.worksheets).toHaveLength(1);
    expect(wb.worksheets[0].name).toBe("extrato-outubro");
    const v = sheetValues(wb.worksheets[0]);
    expect(v).toHaveLength(3 * (2 + STATEMENT_ROWS.length));
    expect(single.grids[0].headerRows).toHaveLength(3);
    expect(single.grids[0].columns).toBe(3);
    expect(v[v.length - 1][2]).toBe(10364.66);
  });

  it("junta descrições quebradas em duas linhas e trata linhas fora da tabela", async () => {
    const doc = await PDFDocument.create();
    const reg = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const p = doc.addPage([595, 842]);
    p.drawText("Nota de débito nº 123 — Ação & Companhia Ltda.", {
      x: 50,
      y: 800,
      size: 12,
      font: bold,
    });
    const right = (t: string, y: number, f = reg) =>
      p.drawText(t, { x: 540 - f.widthOfTextAtSize(t, 10), y, size: 10, font: f });
    p.drawText("Item", { x: 50, y: 760, size: 10, font: bold });
    p.drawText("Descrição", { x: 100, y: 760, size: 10, font: bold });
    p.drawText("Qtd.", { x: 380, y: 760, size: 10, font: bold });
    right("Total", 760, bold);
    const items: [string, string, string, string, string?][] = [
      [
        "1",
        "Serviço de manutenção preventiva",
        "2",
        "R$ 1.500,00",
        "em equipamentos de refrigeração",
      ],
      ["2", "Peças de reposição", "10", "R$ 250,50"],
      ["3", "Deslocamento técnico", "1", "R$ 80,00"],
    ];
    let y = 742;
    for (const [n, d, q, t, cont] of items) {
      p.drawText(n, { x: 50, y, size: 10, font: reg });
      p.drawText(d, { x: 100, y, size: 10, font: reg });
      p.drawText(q, { x: 380, y, size: 10, font: reg });
      right(t, y);
      if (cont) {
        y -= 11;
        p.drawText(cont, { x: 100, y, size: 10, font: reg });
      }
      y -= 20;
    }
    p.drawText("Observação: pagamento em até 30 dias após a emissão.", {
      x: 50,
      y: y - 10,
      size: 10,
      font: reg,
    });
    const grids = buildGrids(await layoutOf(await doc.save()));
    const g = grids[0];
    expect(g.columns).toBe(4);
    const text = g.rows.map((r) => r.map((c) => (c ? c.value.text : "")));
    expect(text[0][0]).toBe("Nota de débito nº 123 — Ação & Companhia Ltda.");
    expect(text[1]).toEqual(["Item", "Descrição", "Qtd.", "Total"]);
    expect(text[2]).toEqual([
      "1",
      "Serviço de manutenção preventiva em equipamentos de refrigeração",
      "2",
      "R$ 1.500,00",
    ]);
    expect(text[3][1]).toBe("Peças de reposição");
    expect(text).toHaveLength(6);
    expect(text[5][0]).toBe("Observação: pagamento em até 30 dias após a emissão.");
    const qtd = g.rows[3][2]!.value;
    expect(qtd).toMatchObject({ type: "number", value: 10 });
    expect(g.headerRows).toEqual([1]);
  });

  it("aguenta 200 páginas", async () => {
    const pdf = await makeStatementPdf({ pages: 200 });
    const pages = await layoutOf(pdf);
    const t0 = Date.now();
    const r = await layoutToXlsx(pages, { singleSheet: true });
    expect(Date.now() - t0).toBeLessThan(30_000);
    expect(r.stats.rows).toBe(200 * (2 + STATEMENT_ROWS.length));
    const wb = await readXlsx(r.bytes);
    expect(wb.worksheets[0].rowCount).toBe(200 * 8);
    const many = await layoutToXlsx(pages);
    expect(many.stats.sheets).toBe(200);
  });

  it("PDF digitalizado e PDF protegido", async () => {
    const scanned = await layoutOf(await makeScannedLikePdf(2));
    expect(looksScanned(scanned)).toBe(true);
    const r = await layoutToXlsx(scanned);
    expect(r.stats.rows).toBe(0);
    expect((await readXlsx(r.bytes)).worksheets).toHaveLength(2);

    const enc = await encryptPdf(await makeStatementPdf(), { userPassword: "1234" });
    await expect(layoutOf(enc, { name: "extrato.pdf" })).rejects.toThrow(/protegido/);
    const ok = await layoutToXlsx(await layoutOf(enc, { password: "1234" }));
    expect(ok.stats.numbers).toBe(6);
  });
});
