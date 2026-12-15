/** Fixtures e utilitários de teste para PDF → Word / Excel / PowerPoint (Node). */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { unzipSync, strFromU8 } from "fflate";
import {
  extractLayout,
  openPdfForLayout,
  type LayoutPage,
  type PdfjsLib,
} from "@/engine/pdf-layout";
import { STD_FONTS } from "../../../tests/unit/helpers";

export async function pdfjsNode(): Promise<PdfjsLib> {
  return (await import("pdfjs-dist/legacy/build/pdf.mjs")) as unknown as PdfjsLib;
}

/** Abre o PDF com pdf.js (legacy, Node) e extrai o layout. */
export async function layoutOf(
  bytes: Uint8Array,
  opts: { name?: string; password?: string } = {},
): Promise<LayoutPage[]> {
  const doc = await openPdfForLayout(await pdfjsNode(), bytes, {
    ...opts,
    extra: { standardFontDataUrl: STD_FONTS },
  });
  try {
    return await extractLayout(doc);
  } finally {
    await doc.loadingTask.destroy();
  }
}

/** Escreve texto quebrando linhas na largura dada. Retorna o y da próxima linha. */
export function drawWrapped(
  page: PDFPage,
  text: string,
  o: { x: number; y: number; width: number; size: number; font: PDFFont; leading?: number },
): number {
  const words = text.split(/\s+/);
  const lead = o.leading ?? o.size * 1.3;
  let line = "";
  let y = o.y;
  for (const w of words) {
    const tryLine = line ? `${line} ${w}` : w;
    if (o.font.widthOfTextAtSize(tryLine, o.size) > o.width && line) {
      page.drawText(line, { x: o.x, y, size: o.size, font: o.font, color: rgb(0, 0, 0) });
      y -= lead;
      line = w;
    } else line = tryLine;
  }
  if (line) page.drawText(line, { x: o.x, y, size: o.size, font: o.font, color: rgb(0, 0, 0) });
  return y - lead;
}

/** Desenha segmentos com fontes diferentes na mesma linha. */
export function drawSegments(
  page: PDFPage,
  segs: [string, PDFFont][],
  o: { x: number; y: number; size: number },
): void {
  let x = o.x;
  for (const [t, f] of segs) {
    page.drawText(t, { x, y: o.y, size: o.size, font: f });
    x += f.widthOfTextAtSize(t, o.size);
  }
}

export const PARA1 =
  "Este relatório apresenta as atividades realizadas durante o ano, com destaque para a ampliação do atendimento, a criação de novos serviços e a redução dos custos de operação em todas as unidades da organização.";
export const PARA3 =
  "A conclusão é que o processo funciona bem e deve continuar no próximo ciclo, com acompanhamento trimestral dos indicadores de qualidade.";

/** Documento com título, subtítulo, parágrafos, negrito/itálico, lista e 2 páginas. */
export async function makeDocLikePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ital = await doc.embedFont(StandardFonts.HelveticaOblique);
  const p1 = doc.addPage([595, 842]);
  p1.drawText("Relatório Anual de Atividades", { x: 72, y: 770, size: 22, font: bold });
  p1.drawText("1. Introdução e contexto", { x: 72, y: 730, size: 15, font: bold });
  let y = drawWrapped(p1, PARA1, { x: 72, y: 700, width: 451, size: 11, font: reg });
  y -= 10;
  drawSegments(
    p1,
    [
      ["Este parágrafo tem uma palavra em ", reg],
      ["negrito", bold],
      [" e outra em ", reg],
      ["itálico", ital],
      [" no meio da frase.", reg],
    ],
    { x: 72, y, size: 11 },
  );
  y -= 14.3 + 10;
  p1.drawText("•", { x: 80, y, size: 11, font: reg });
  p1.drawText("Primeiro item da lista: ação, coração e informação", {
    x: 92,
    y,
    size: 11,
    font: reg,
  });
  y -= 14.3;
  p1.drawText("•", { x: 80, y, size: 11, font: reg });
  p1.drawText("Segundo item da lista", { x: 92, y, size: 11, font: reg });
  y -= 14.3 + 10;
  drawWrapped(p1, "Texto final da primeira página, depois da lista.", {
    x: 72,
    y,
    width: 451,
    size: 11,
    font: reg,
  });
  const p2 = doc.addPage([595, 842]);
  p2.drawText("2. Conclusão", { x: 72, y: 770, size: 15, font: bold });
  drawWrapped(p2, PARA3, { x: 72, y: 740, width: 451, size: 11, font: reg });
  return doc.save();
}

export interface StatementRow {
  data: string;
  desc: string;
  valor: string;
}

export const STATEMENT_ROWS: StatementRow[] = [
  { data: "01/10/2026", desc: "Saldo anterior", valor: "1.234,56" },
  { data: "03/10/2026", desc: "PIX recebido - João da Silva", valor: "R$ 350,00" },
  { data: "05/10/2026", desc: "Pagamento de boleto - Condomínio", valor: "-1.200,00" },
  { data: "10/10/2026", desc: "Tarifa de manutenção", valor: "-R$ 19,90" },
  { data: "15/10/2026", desc: "Rendimento poupança", valor: "0,5%" },
  { data: "31/10/2026", desc: "Saldo final", valor: "R$ 10.364,66" },
];

/**
 * Extrato bancário desenhado em posições x fixas: Data (esquerda), Descrição (esquerda)
 * e Valor (alinhado à direita), com um título acima da tabela.
 */
export async function makeStatementPdf(
  opts: { pages?: number; rows?: StatementRow[] } = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const rows = opts.rows ?? STATEMENT_ROWS;
  for (let pg = 0; pg < (opts.pages ?? 1); pg++) {
    const p = doc.addPage([595, 842]);
    p.drawText(`Extrato da conta corrente — outubro de 2026 (folha ${pg + 1})`, {
      x: 50,
      y: 790,
      size: 13,
      font: bold,
    });
    let y = 750;
    const right = (t: string, f: PDFFont, yy: number) =>
      p.drawText(t, { x: 540 - f.widthOfTextAtSize(t, 10), y: yy, size: 10, font: f });
    p.drawText("Data", { x: 50, y, size: 10, font: bold });
    p.drawText("Descrição", { x: 140, y, size: 10, font: bold });
    right("Valor", bold, y);
    for (const r of rows) {
      y -= 18;
      p.drawText(r.data, { x: 50, y, size: 10, font: reg });
      p.drawText(r.desc, { x: 140, y, size: 10, font: reg });
      right(r.valor, reg, y);
    }
  }
  return doc.save();
}

/** PDF sem camada de texto (só um retângulo desenhado), como um documento digitalizado. */
export async function makeScannedLikePdf(pages = 2): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([595, 842]);
    p.drawRectangle({ x: 50, y: 50, width: 495, height: 742, color: rgb(0.9, 0.9, 0.9) });
  }
  return doc.save();
}

export function unzip(bytes: Uint8Array): Record<string, string> {
  const files = unzipSync(bytes);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(files)) out[k] = /\.(xml|rels)$/.test(k) ? strFromU8(v) : "";
  return out;
}

export function xmlUnescape(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

export interface DocxPara {
  style: string | null;
  text: string;
  xml: string;
}

/** Parágrafos do word/document.xml (estilo + texto). */
export function docxParagraphs(documentXml: string): DocxPara[] {
  const out: DocxPara[] = [];
  const re = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(documentXml))) {
    const xml = m[1];
    const style = /<w:pStyle w:val="([^"]+)"/.exec(xml)?.[1] ?? null;
    const text = [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>/g)]
      .map((t) => (t[0] === "<w:tab/>" ? "\t" : t[0] === "<w:br/>" ? "\n" : xmlUnescape(t[1])))
      .join("");
    out.push({ style, text, xml });
  }
  return out;
}

/** Runs (<w:r>) de um parágrafo com texto e flags de negrito/itálico. */
export function docxRuns(paraXml: string): { text: string; bold: boolean; italic: boolean }[] {
  return [...paraXml.matchAll(/<w:r>([\s\S]*?)<\/w:r>/g)].map((m) => ({
    text: [...m[1].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)]
      .map((t) => xmlUnescape(t[1]))
      .join(""),
    bold: /<w:b\/>|<w:b w:val="(?:true|1)"\/>/.test(m[1]),
    italic: /<w:i\/>|<w:i w:val="(?:true|1)"\/>/.test(m[1]),
  }));
}
