import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  CM,
  decodeTextBytes,
  expandTabs,
  normalizeText,
  textToPdf,
  wrapLine,
} from "@/engine/text-pdf";
import { STD_FONTS } from "../../../tests/unit/helpers";

/** Linhas visuais (texto e posição) de cada página, via pdf.js. */
async function pdfLines(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), standardFontDataUrl: STD_FONTS });
  const doc = await task.promise;
  const pages: { str: string; x: number; y: number; right: number }[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    pages.push(
      tc.items
        .filter((it) => "str" in it && it.str !== "")
        .map((it) => {
          const t = it as { str: string; transform: number[]; width: number };
          return {
            str: t.str,
            x: t.transform[4],
            y: t.transform[5],
            right: t.transform[4] + t.width,
          };
        }),
    );
  }
  await task.destroy();
  return pages;
}

const charWidth = (s: string) => s.length * 10; // medidor fixo para os testes de quebra

describe("wrapLine", () => {
  it("quebra por palavra, sem espaços no ponto de quebra", () => {
    expect(wrapLine("aaa bbb ccc", 70, charWidth)).toEqual(["aaa bbb", "ccc"]);
    expect(wrapLine("aaa  bbb", 100, charWidth)).toEqual(["aaa  bbb"]);
    expect(wrapLine("aaa      bbb", 50, charWidth)).toEqual(["aaa", "bbb"]);
  });

  it("parte palavras maiores que a linha", () => {
    expect(wrapLine("abcdefghij", 40, charWidth)).toEqual(["abcd", "efgh", "ij"]);
    expect(wrapLine("x abcdefghij y", 40, charWidth)).toEqual(["x", "abcd", "efgh", "ij y"]);
  });

  it("preserva recuo e linha em branco", () => {
    expect(wrapLine("    recuo", 200, charWidth)).toEqual(["    recuo"]);
    expect(wrapLine("   ", 200, charWidth)).toEqual([""]);
    expect(wrapLine("", 200, charWidth)).toEqual([""]);
  });

  it("não parte emojis/surrogates ao quebrar palavras longas", () => {
    const out = wrapLine("😀😀😀😀", 20, (s) => Array.from(s).length * 10);
    expect(out).toEqual(["😀😀", "😀😀"]);
  });
});

describe("normalização", () => {
  it("tabulações até a próxima parada", () => {
    expect(expandTabs("a\tb", 4)).toBe("a   b");
    expect(expandTabs("abcd\te", 4)).toBe("abcd    e");
    expect(expandTabs("\t\tx", 2)).toBe("    x");
  });

  it("quebras de linha do Windows/Mac antigo e BOM", () => {
    expect(normalizeText("\ufeffa\r\nb\rc\u0007")).toBe("a\nb\nc");
  });
});

describe("decodeTextBytes", () => {
  it("UTF-8 (com e sem BOM)", () => {
    const s = "Coração, ação e pão — “aspas” €";
    expect(decodeTextBytes(new TextEncoder().encode(s))).toEqual({ text: s, encoding: "utf-8" });
    const bom = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(s)]);
    expect(decodeTextBytes(bom).text).toBe(s);
  });

  it("Windows-1252 legado (UTF-8 inválido)", () => {
    // "Ação é ótima — São Paulo" em cp1252
    const bytes = new Uint8Array([
      0x41, 0xe7, 0xe3, 0x6f, 0x20, 0xe9, 0x20, 0xf3, 0x74, 0x69, 0x6d, 0x61, 0x20, 0x97, 0x20,
      0x53, 0xe3, 0x6f, 0x20, 0x50, 0x61, 0x75, 0x6c, 0x6f,
    ]);
    expect(decodeTextBytes(bytes)).toEqual({
      text: "Ação é ótima — São Paulo",
      encoding: "windows-1252",
    });
  });

  it("UTF-16 com BOM (Bloco de Notas 'Unicode')", () => {
    const s = "Olá, João";
    const le = new Uint8Array(2 + s.length * 2);
    le.set([0xff, 0xfe]);
    for (let i = 0; i < s.length; i++) {
      le[2 + i * 2] = s.charCodeAt(i) & 255;
      le[3 + i * 2] = s.charCodeAt(i) >> 8;
    }
    expect(decodeTextBytes(le)).toEqual({ text: s, encoding: "utf-16le" });
  });
});

describe("textToPdf", () => {
  it("gera A4 com o texto, linhas em branco e recuo preservados", async () => {
    const text =
      "Título do documento\n\nPrimeiro parágrafo com acentuação: ação, pão, você.\n\tLinha recuada\n\n\nFim";
    const r = await textToPdf(text, {
      margins: 72,
      fontSize: 12,
      lineHeight: 1.5,
      title: "Meu texto",
    });
    expect(r.font).toBe("Helvetica");
    expect(r.pageCount).toBe(1);
    expect(r.lineCount).toBe(7);
    const doc = await PDFDocument.load(r.bytes);
    expect(doc.getTitle()).toBe("Meu texto");
    const { width, height } = doc.getPage(0).getSize();
    expect(width).toBeCloseTo(595.28, 1);
    expect(height).toBeCloseTo(841.89, 1);
    const [lines] = await pdfLines(r.bytes);
    expect(lines.map((l) => l.str)).toEqual([
      "Título do documento",
      "Primeiro parágrafo com acentuação: ação, pão, você.",
      "Linha recuada",
      "Fim",
    ]);
    // recuo da tabulação: 4 espaços Helvetica 12 pt (0,278 em cada) antes do texto
    expect(lines[2].x).toBeCloseTo(72 + 4 * 0.278 * 12, 0);
    // linhas em branco ocupam espaço: "Fim" está 6 linhas abaixo do título
    expect(lines[0].y - lines[3].y).toBeCloseTo(6 * 18, 1);
    expect(lines[0].x).toBeCloseTo(72, 1);
  });

  it("quebra linhas longas dentro da margem e cria páginas automaticamente (Carta)", async () => {
    const para =
      "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor. ".repeat(40);
    const text = Array.from({ length: 30 }, (_, i) => `${i + 1}. ${para}`).join("\n");
    const r = await textToPdf(text, { pageSize: "Carta", margins: 2.5 * CM, fontSize: 11 });
    expect(r.pageCount).toBeGreaterThan(20);
    const doc = await PDFDocument.load(r.bytes);
    expect(doc.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
    const pages = await pdfLines(r.bytes);
    for (const lines of pages) {
      for (const l of lines) {
        expect(l.x).toBeGreaterThanOrEqual(2.5 * CM - 0.5);
        expect(l.right).toBeLessThanOrEqual(612 - 2.5 * CM + 0.5);
        expect(l.y).toBeGreaterThanOrEqual(2.5 * CM - 0.5);
        expect(l.y).toBeLessThanOrEqual(792 - 2.5 * CM);
      }
    }
    // nenhuma palavra se perdeu
    const all = pages
      .flat()
      .map((l) => l.str)
      .join(" ");
    expect(all.match(/Lorem/g)).toHaveLength(30 * 40);
    expect(all).toContain("30. Lorem");
  });

  it("parte palavras gigantes (URL, hash) sem ultrapassar a margem", async () => {
    const url = `https://exemplo.com.br/${"a".repeat(600)}`;
    const r = await textToPdf(url, { margins: 50, fontSize: 10 });
    const [lines] = await pdfLines(r.bytes);
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.map((l) => l.str).join("")).toBe(url);
    for (const l of lines) expect(l.right).toBeLessThanOrEqual(595.28 - 50 + 0.5);
  });

  it("monoespaçada usa Courier e mantém alinhamento de colunas", async () => {
    const r = await textToPdf("Item\tQtd\tValor\nCafé\t2\t10,00", { monospace: true, tabSize: 8 });
    expect(r.font).toBe("Courier");
    const [items] = await pdfLines(r.bytes);
    const at = (str: string) => items.find((l) => l.str === str)!;
    // colunas alinhadas: cada coluna começa no mesmo x nas duas linhas (tabulação de 8)
    const col = 0.6 * 11; // largura de um caractere Courier 11 pt
    expect(at("Qtd").x - at("Item").x).toBeCloseTo(8 * col, 1);
    expect(at("2").x).toBeCloseTo(at("Qtd").x, 1);
    expect(at("10,00").x).toBeCloseTo(at("Valor").x, 1);
    expect(at("Valor").x - at("Item").x).toBeCloseTo(16 * col, 1);
    expect(at("Café").y).toBeCloseTo(at("Item").y - 11 * 1.4, 1);
  });

  it("Unicode fora do WinAnsi usa Roboto; emoji vira ? com aviso", async () => {
    const r = await textToPdf("Ελληνικά — Привет — Łódź — 😀 fim", { monospace: true });
    expect(r.font).toBe("Roboto");
    expect(r.warnings.join(" ")).toMatch(/monoespaçada/);
    expect(r.warnings.join(" ")).toMatch(/trocados por/);
    const [lines] = await pdfLines(r.bytes);
    expect(lines.map((l) => l.str).join("")).toBe("Ελληνικά — Привет — Łódź — ? fim");
  });

  it("caractere de nova página (\\f) e linhas em branco no fim", async () => {
    const r = await textToPdf("Capítulo 1\fCapítulo 2\n\f\nCapítulo 3\n\n\n\n");
    expect(r.pageCount).toBe(3);
    const pages = await pdfLines(r.bytes);
    expect(pages.map((p) => p.map((l) => l.str))).toEqual([
      ["Capítulo 1"],
      ["Capítulo 2"],
      ["Capítulo 3"],
    ]);
  });

  it("muitas linhas (≈200 páginas) com progresso", async () => {
    const text = Array.from({ length: 10_000 }, (_, i) => `Linha ${i + 1}`).join("\n");
    const progress: number[] = [];
    const r = await textToPdf(text, {
      fontSize: 10,
      lineHeight: 1.2,
      onProgress: (f) => progress.push(f),
    });
    expect(r.lineCount).toBe(10_000);
    expect(r.pageCount).toBeGreaterThan(150);
    expect(progress.at(-1)).toBe(1);
    const pages = await pdfLines(r.bytes);
    expect(pages.at(-1)!.at(-1)!.str).toBe("Linha 10000");
  });

  it("recuos e sequências enormes de espaços não travam (tempo linear)", async () => {
    const t0 = Date.now();
    const r = await textToPdf(
      " ".repeat(200_000) +
        "recuado\n" +
        "a" +
        " ".repeat(200_000) +
        "b\n" +
        "fim" +
        " ".repeat(300_000),
    );
    expect(Date.now() - t0).toBeLessThan(10_000);
    const words = (await pdfLines(r.bytes)).flat().map((l) => l.str.trim());
    expect(words).toContain("recuado");
    expect(words).toContain("fim");
    // o recuo é limitado a metade da largura útil
    const recuado = (await pdfLines(r.bytes))[0].find((l) => l.str.includes("recuado"))!;
    expect(recuado.x).toBeLessThan(595.28 / 2 + 10);
  }, 30_000);

  it("uma linha gigante sem quebras aceita cancelamento no meio", async () => {
    const ac = new AbortController();
    const huge = "palavra ".repeat(400_000); // ≈ 3,2 milhões de caracteres numa linha só
    let calls = 0;
    const p = textToPdf(huge, { signal: ac.signal });
    // cancela assim que o laço ceder a vez pela primeira vez
    const timer = setInterval(() => {
      calls++;
      ac.abort();
    }, 0);
    await expect(p).rejects.toThrow(/cancelad/);
    clearInterval(timer);
    expect(calls).toBeGreaterThan(0);
  }, 60_000);

  it("erros: vazio, margens impossíveis, cancelado", async () => {
    await expect(textToPdf("  \n\t\n ")).rejects.toThrow(/vazio/);
    await expect(textToPdf("oi", { margins: 300 })).rejects.toThrow(/margens/);
    const ac = new AbortController();
    ac.abort();
    const big = Array.from({ length: 2000 }, () => "x").join("\n");
    await expect(textToPdf(big, { signal: ac.signal })).rejects.toThrow(/cancelado/);
  });
});
