import { describe, expect, it } from "vitest";
import { PDFDocument, degrees } from "pdf-lib";
import {
  buildSearchablePdf,
  buildSearchablePdfFromImages,
  displayToUser,
  hasMeaningfulText,
  meanConfidence,
  ocrPagesToText,
  sanitizeForWinAnsi,
  type OcrPageWords,
  type OcrWordBox,
} from "@/engine/ocr-layer";
import { encryptPdf } from "@/engine/qpdf";
import { makePdf, STD_FONTS } from "../../../tests/unit/helpers";

interface Item {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  mode?: number;
}

async function pdfItems(bytes: Uint8Array): Promise<Item[][]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), standardFontDataUrl: STD_FONTS });
  const doc = await task.promise;
  const out: Item[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    out.push(
      tc.items
        .filter((it) => "str" in it && it.str.trim())
        .map((it) => {
          const t = (it as { transform: number[] }).transform;
          const s = it as { str: string; width: number; height: number };
          return { str: s.str.trim(), x: t[4], y: t[5], width: s.width, height: s.height };
        }),
    );
  }
  await task.destroy();
  return out;
}

/** Página A4 (595×842 pt) "renderizada" a 300 DPI → 2479×3508 px. */
const DPI = 300;
const K = DPI / 72;
const A4_PX = { w: Math.round(595 * K), h: Math.round(842 * K) };

function line(texts: string[], lineIdx: number, topPt: number, leftPt = 72): OcrWordBox[] {
  const words: OcrWordBox[] = [];
  let x = leftPt;
  for (const t of texts) {
    const wPt = t.length * 7;
    words.push({
      text: t,
      line: lineIdx,
      bbox: { x0: x * K, y0: topPt * K, x1: (x + wPt) * K, y1: (topPt + 14) * K },
      baseline: (topPt + 11) * K,
    });
    x += wPt + 5;
  }
  return words;
}

describe("ocr-layer: camada de texto invisível", () => {
  it("escreve as palavras nas posições das caixas, na ordem certa, em modo invisível", async () => {
    const blank = await PDFDocument.create();
    blank.addPage([595, 842]);
    const original = await blank.save();
    const ocr: OcrPageWords = {
      imageWidth: A4_PX.w,
      imageHeight: A4_PX.h,
      words: [
        ...line(["Contrato", "de", "prestação", "de", "serviços"], 0, 100),
        ...line(["nº", "12345", "—", "São", "Paulo"], 1, 130),
      ],
    };
    const r = await buildSearchablePdf(original, [{ index: 0, ocr }]);
    expect(r.pageCount).toBe(1);
    expect(r.words).toBe(10);
    expect(r.font).toBe("helvetica");
    const [items] = await pdfItems(r.bytes);
    // o pdf.js junta palavras vizinhas da mesma linha em um item; a ordem é a de leitura
    expect(items.map((i) => i.str)).toEqual([
      "Contrato de prestação de serviços",
      "nº 12345 — São Paulo",
    ]);
    // posição: x da primeira palavra = 72 pt; linha de base = 842 - (100+11) = 731 pt
    expect(items[0].x).toBeCloseTo(72, 0);
    expect(items[0].y).toBeCloseTo(842 - 111, 0);
    expect(items[1].x).toBeCloseTo(72, 0);
    expect(items[1].y).toBeCloseTo(842 - 141, 0);
    // largura da linha ≈ soma das caixas (escala horizontal ajusta cada palavra à sua caixa)
    const expectedWidth = (8 + 2 + 9 + 2 + 8) * 7 + 4 * 5; // 223 pt
    expect(items[0].width).toBeGreaterThan(expectedWidth - 8);
    expect(items[0].width).toBeLessThan(expectedWidth + 8);

    // uma palavra isolada ocupa exatamente a largura da caixa
    const single = await buildSearchablePdf(original, [
      { index: 0, ocr: { ...ocr, words: line(["Contrato"], 0, 100) } },
    ]);
    const [one] = await pdfItems(single.bytes);
    expect(one[0].width).toBeCloseTo(56, 0);
    // o operador de modo de renderização 3 (invisível) está no conteúdo
    const text = new TextDecoder("latin1").decode(await contentOf(r.bytes));
    expect(text).toMatch(/\b3 Tr\b/);
    expect(text).toMatch(/\bTz\b/);
  });

  it("preserva a página original (imagem, tamanho) e não altera páginas sem OCR", async () => {
    const original = await makePdf(3, { label: "Original" });
    const ocr: OcrPageWords = {
      imageWidth: A4_PX.w,
      imageHeight: A4_PX.h,
      words: line(["Reconhecido"], 0, 300),
    };
    const r = await buildSearchablePdf(original, [{ index: 1, ocr }]);
    const pages = await pdfItems(r.bytes);
    expect(pages.map((p) => p.map((i) => i.str).join(" "))).toEqual([
      "Original 1",
      "Original 2 Reconhecido",
      "Original 3",
    ]);
    const doc = await PDFDocument.load(r.bytes);
    expect(doc.getPage(1).getSize()).toEqual({ width: 595, height: 842 });
  });

  it("converte caixas corretamente em páginas giradas (90°) e com CropBox deslocada", async () => {
    const doc = await PDFDocument.create();
    const p = doc.addPage([600, 800]);
    p.setRotation(degrees(90));
    const original = await doc.save();
    // exibida girada: 800 × 600 pt → imagem 1600 × 1200 px (2 px/pt)
    const ocr: OcrPageWords = {
      imageWidth: 1600,
      imageHeight: 1200,
      words: [{ text: "Girada", line: 0, bbox: { x0: 200, y0: 100, x1: 400, y1: 140 } }],
    };
    const r = await buildSearchablePdf(original, [{ index: 0, ocr }]);
    const [items] = await pdfItems(r.bytes);
    expect(items.map((i) => i.str)).toEqual(["Girada"]);

    const d2 = await PDFDocument.load(r.bytes);
    const map = displayToUser(d2.getPage(0), 1600, 1200);
    // canto superior esquerdo exibido = origem do espaço do usuário em página girada 90°
    expect(map(0, 0)).toEqual([0, 0]);
    expect(map(1600, 0)).toEqual([0, 800]);
    expect(map(0, 1200)).toEqual([600, 0]);

    const d3 = await PDFDocument.create();
    const p3 = d3.addPage([600, 800]);
    p3.setCropBox(50, 100, 500, 600);
    const m3 = displayToUser(p3, 1000, 1200);
    expect(m3(0, 0)).toEqual([50, 700]);
    expect(m3(1000, 1200)).toEqual([550, 100]);
  });

  it("aceita acentos, ç e símbolos; usa a Roboto quando há caracteres fora do WinAnsi", async () => {
    const blank = await PDFDocument.create();
    blank.addPage([595, 842]);
    const ocr: OcrPageWords = {
      imageWidth: A4_PX.w,
      imageHeight: A4_PX.h,
      words: line(["Ação", "Łódź", "Ωmega"], 0, 100),
    };
    const r = await buildSearchablePdf(await blank.save(), [{ index: 0, ocr }]);
    expect(r.font).toBe("unicode");
    const [items] = await pdfItems(r.bytes);
    expect(items.map((i) => i.str)).toEqual(["Ação Łódź Ωmega"]);
  });

  it("sanitiza texto para WinAnsi sem perder acentos do português", () => {
    expect(sanitizeForWinAnsi("Atenção: nº 1 — “aspas” €")).toBe("Atenção: nº 1 — “aspas” €");
    expect(sanitizeForWinAnsi("Łódź ő\u0007")).toBe("ódz o");
    expect(sanitizeForWinAnsi("日本")).toBe("");
  });

  it("rejeita PDF criptografado, inválido e vazio com mensagens claras", async () => {
    const enc = await encryptPdf(await makePdf(1), { userPassword: "senha" });
    await expect(buildSearchablePdf(enc, [], { name: "digitalizado.pdf" })).rejects.toThrow(
      /digitalizado\.pdf.*protegido/,
    );
    await expect(
      buildSearchablePdf(new TextEncoder().encode("não sou pdf"), [], { name: "x.pdf" }),
    ).rejects.toThrow(/não é um PDF/);
    await expect(buildSearchablePdf(new Uint8Array(), [])).rejects.toThrow(/vazio/);
    const ok = await makePdf(1);
    await expect(
      buildSearchablePdf(ok, [{ index: 5, ocr: { imageWidth: 10, imageHeight: 10, words: [] } }]),
    ).rejects.toThrow(/página 6 não existe/);
  });

  it("processa 200 páginas e respeita o cancelamento", async () => {
    const original = await makePdf(200, { label: "Pag" });
    const pages = Array.from({ length: 200 }, (_, i) => ({
      index: i,
      ocr: {
        imageWidth: A4_PX.w,
        imageHeight: A4_PX.h,
        words: line([`palavra${i + 1}`], 0, 400),
      },
    }));
    let last = 0;
    const r = await buildSearchablePdf(original, pages, { onProgress: (f) => (last = f) });
    expect(last).toBe(1);
    expect(r.words).toBe(200);
    const all = await pdfItems(r.bytes);
    expect(all).toHaveLength(200);
    expect(all[199].map((i) => i.str)).toEqual(["Pag 200", "palavra200"]);

    const ac = new AbortController();
    ac.abort();
    await expect(buildSearchablePdf(original, pages, { signal: ac.signal })).rejects.toThrow(
      /cancelado/,
    );
  });

  it("gera PDF pesquisável a partir de imagens (página com a imagem + texto invisível)", async () => {
    // PNG 1×1 válido, esticado para 1000×500 px "lógicos"
    const png = Uint8Array.from(
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        "base64",
      ),
    );
    const r = await buildSearchablePdfFromImages([
      {
        bytes: png,
        format: "png",
        width: 1000,
        height: 500,
        ocr: {
          imageWidth: 1000,
          imageHeight: 500,
          words: [
            { text: "Recibo", line: 0, bbox: { x0: 100, y0: 100, x1: 300, y1: 150 } },
            { text: "pago", line: 0, bbox: { x0: 320, y0: 100, x1: 450, y1: 150 } },
          ],
        },
      },
    ]);
    expect(r.pageCount).toBe(1);
    const doc = await PDFDocument.load(r.bytes);
    expect(doc.getPage(0).getSize()).toEqual({ width: 842, height: 421 });
    const [items] = await pdfItems(r.bytes);
    expect(items.map((i) => i.str)).toEqual(["Recibo pago"]);
    expect(items[0].x).toBeCloseTo(100 * 0.842, 0);
    await expect(buildSearchablePdfFromImages([])).rejects.toThrow(/Nenhuma imagem/);
  });

  it("helpers: detecção de texto existente, confiança média e .txt por página", () => {
    expect(hasMeaningfulText("  3 ")).toBe(false);
    expect(hasMeaningfulText("Contrato de locação")).toBe(true);
    expect(meanConfidence([90, 80, NaN])).toBe(85);
    expect(meanConfidence([])).toBeNull();
    expect(ocrPagesToText([{ page: 1, text: "Olá\n" }])).toBe("Olá");
    expect(
      ocrPagesToText([
        { page: 1, text: "A" },
        { page: 3, text: "Ç" },
      ]),
    ).toBe("— Página 1 —\nA\n\n— Página 3 —\nÇ");
  });
});

async function contentOf(bytes: Uint8Array): Promise<Uint8Array> {
  const { PDFRawStream, decodePDFRawStream, PDFArray, PDFName } = await import("pdf-lib");
  const doc = await PDFDocument.load(bytes);
  const contents = doc.getPage(0).node.Contents();
  const streams = contents instanceof PDFArray ? contents.asArray() : contents ? [contents] : [];
  const chunks: Uint8Array[] = [];
  for (const ref of streams) {
    const s = doc.context.lookup(ref);
    if (s instanceof PDFRawStream) {
      const filter = s.dict.get(PDFName.of("Filter"));
      chunks.push(filter ? decodePDFRawStream(s).decode() : s.contents);
    }
  }
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}
