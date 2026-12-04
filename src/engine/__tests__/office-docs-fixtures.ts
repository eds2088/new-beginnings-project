/**
 * Fixtures geradas por código para Word/Excel/HTML → PDF (usadas nos testes unitários e E2E).
 * .docx com a biblioteca "docx", .xlsx com ExcelJS e PNG mínimo com fflate.
 */
import {
  AlignmentType,
  Document,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import ExcelJS from "exceljs";
import { zlibSync } from "fflate";

// ---------------------------------------------------------------- PNG

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** PNG RGB sólido (w × h). */
export function makePng(
  w: number,
  h: number,
  rgb: [number, number, number] = [11, 122, 85],
): Uint8Array {
  const raw = new Uint8Array(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    const o = y * (1 + w * 3);
    raw[o] = 0;
    for (let x = 0; x < w; x++) raw.set(rgb, o + 1 + x * 3);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const sig = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const parts = [
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", zlibSync(raw)),
    chunk("IEND", new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

export function pngDataUri(w: number, h: number): string {
  return `data:image/png;base64,${Buffer.from(makePng(w, h)).toString("base64")}`;
}

// ---------------------------------------------------------------- Word

export const DOCX_TEXT = {
  title: "Relatório de Ação Social",
  heading: "Introdução e contexto",
  para: "Este parágrafo justificado fala de coração, ação e informação, com acentuação completa.",
  bold: "negrito",
  italic: "itálico",
  bullets: ["Primeiro item com ç", "Segundo item"],
  numbered: ["Etapa número um", "Etapa número dois"],
  table: [
    ["Município", "População"],
    ["São Paulo", "11.451.999"],
    ["Belém", "1.303.403"],
  ],
  afterBreak: "Conclusão",
  final: "Texto depois da quebra de página.",
};

/** .docx com título centralizado, títulos, negrito/itálico, listas, tabela, imagem e quebra de página. */
export async function makeDocx(
  opts: { image?: boolean; extraParagraphs?: number } = {},
): Promise<Uint8Array> {
  const t = DOCX_TEXT;
  const children: (Paragraph | Table)[] = [
    new Paragraph({ text: t.title, heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }),
    new Paragraph({ text: t.heading, heading: HeadingLevel.HEADING_1 }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      children: [
        new TextRun(t.para + " Palavra em "),
        new TextRun({ text: t.bold, bold: true }),
        new TextRun(" e outra em "),
        new TextRun({ text: t.italic, italics: true }),
        new TextRun("."),
      ],
    }),
    ...t.bullets.map((b) => new Paragraph({ text: b, bullet: { level: 0 } })),
    ...t.numbered.map((b) => new Paragraph({ text: b, numbering: { reference: "num", level: 0 } })),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: t.table.map(
        (row, r) =>
          new TableRow({
            children: row.map(
              (c) =>
                new TableCell({
                  children: [
                    new Paragraph({ children: [new TextRun({ text: c, bold: r === 0 })] }),
                  ],
                }),
            ),
          }),
      ),
    }),
  ];
  if (opts.image)
    children.push(
      new Paragraph({
        children: [
          new ImageRun({
            type: "png",
            data: makePng(120, 60),
            transformation: { width: 120, height: 60 },
          }),
        ],
      }),
    );
  for (let i = 0; i < (opts.extraParagraphs ?? 0); i++)
    children.push(new Paragraph(`Parágrafo extra número ${i + 1} com acentuação: ação.`));
  children.push(
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({ text: t.afterBreak, heading: HeadingLevel.HEADING_1 }),
    new Paragraph(t.final),
  );
  const doc = new Document({
    numbering: {
      config: [
        {
          reference: "num",
          levels: [
            { level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.START },
          ],
        },
      ],
    },
    sections: [{ children }],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

// ---------------------------------------------------------------- Excel

export interface XlsxFixtureOptions {
  /** Linhas de dados na aba "Vendas". */
  rows?: number;
  /** Colunas extras na aba "Larga". */
  wideCols?: number;
}

/**
 * Planilha com três abas visíveis e uma oculta:
 * - "Vendas": cabeçalho, moeda R$, porcentagem, data, fórmula, célula mesclada,
 *   coluna e linha ocultas, linhas/colunas vazias no fim.
 * - "Larga": muitas colunas (para testar ajuste à largura).
 * - "Vazia": sem nada.
 * - "Segredo": aba oculta.
 */
export async function makeXlsx(opts: XlsxFixtureOptions = {}): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Vendas");
  ws.columns = [{ width: 24 }, { width: 14 }, { width: 10 }, { width: 12 }, { width: 10 }];
  ws.addRow(["Produto", "Preço", "Desconto", "Data", "Oculta"]);
  const data: [string, number, number, Date][] = [
    ["Café torrado", 1234.56, 0.125, new Date(Date.UTC(2026, 2, 5))],
    ["Açúcar mascavo", -19.9, 0.5, new Date(Date.UTC(2026, 11, 31))],
    ["Pão de queijo", 7.5, 0, new Date(Date.UTC(2026, 0, 15))],
  ];
  const n = opts.rows ?? data.length;
  for (let i = 0; i < n; i++) {
    const d = data[i % data.length];
    ws.addRow([i < data.length ? d[0] : `${d[0]} ${i + 1}`, d[1], d[2], d[3], "x"]);
  }
  ws.getColumn(2).numFmt = '"R$" #,##0.00;-"R$" #,##0.00';
  ws.getColumn(3).numFmt = "0.0%";
  ws.getColumn(4).numFmt = "dd/mm/yyyy";
  ws.getColumn(5).hidden = true;
  const totalRow = ws.addRow(["Total", { formula: `SUM(B2:B${n + 1})`, result: 1222.16 }]);
  totalRow.getCell(1).font = { bold: true };
  totalRow.getCell(2).numFmt = "[$R$-416] #,##0.00";
  const hiddenRow = ws.addRow(["Linha oculta não deve aparecer"]);
  hiddenRow.hidden = true;
  const mergeRow = ws.rowCount + 1;
  ws.mergeCells(`A${mergeRow}:C${mergeRow}`);
  ws.getCell(`A${mergeRow}`).value = "Observação mesclada em três colunas";
  // célula com estilo, mas sem valor, depois do fim (não deve gerar linhas vazias)
  ws.getCell("H40").fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFF00" } };

  const wide = wb.addWorksheet("Larga");
  const cols = opts.wideCols ?? 18;
  wide.columns = Array.from({ length: cols }, () => ({ width: 14 }));
  wide.addRow(Array.from({ length: cols }, (_, i) => `Coluna ${i + 1}`));
  wide.addRow(Array.from({ length: cols }, (_, i) => (i + 1) * 1000));
  wide.getRow(2).numFmt = "#,##0";

  wb.addWorksheet("Vazia");
  const secret = wb.addWorksheet("Segredo", { state: "hidden" });
  secret.getCell("A1").value = "conteúdo da aba oculta";

  return new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}
