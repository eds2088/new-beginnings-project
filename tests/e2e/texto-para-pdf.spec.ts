import { expect, test } from "@playwright/test";
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import {
  downloadResult,
  openTool,
  pdfInfo,
  pdfTexts,
  runTool,
  unzipEntries,
  upload,
} from "./helpers";
import { inspectVisual } from "../../src/engine/__tests__/stamp-fixtures";

const CM = 72 / 2.54;
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;

function fontNames(doc: PDFDocument): string[] {
  const names = new Set<string>();
  for (const page of doc.getPages()) {
    const fonts = page.node.Resources()?.lookupMaybe(PDFName.of("Font"), PDFDict);
    for (const v of fonts?.values() ?? [])
      names.add(doc.context.lookup(v, PDFDict).get(PDFName.of("BaseFont"))?.toString() ?? "");
  }
  return [...names];
}

/** Codifica em Windows-1252 (só caracteres Latin-1, suficientes para o teste). */
function cp1252(text: string): Buffer {
  return Buffer.from(text, "latin1");
}

test.describe("Texto para PDF", () => {
  test("texto colado vira PDF A4 com acentos, linhas em branco e palavras longas dentro da margem @mobile", async ({
    page,
  }) => {
    await openTool(page, "texto-para-pdf");
    const longWord = `https://exemplo.com.br/${"abcdefghij".repeat(20)}`;
    const text = [
      "Relatório de atividades — março",
      "",
      "    Item recuado com ação e coração.",
      "",
      "",
      longWord,
      "Fim do texto, você viu?",
    ].join("\n");
    await page.getByLabel("Texto", { exact: true }).fill(text);
    await expect(page.getByTestId("text-count")).toContainText(`${text.length} caracteres`);
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("texto.pdf");
    const info = await pdfInfo(bytes);
    expect(info.pages).toBe(1);
    expect(near(info.sizes[0].width, 595.28) && near(info.sizes[0].height, 841.89)).toBe(true);

    const [pg] = await inspectVisual(new Uint8Array(bytes));
    const lines = pg.texts.filter((t) => t.str.trim());
    expect(lines[0].str).toBe("Relatório de atividades — março");
    expect(lines[1].str.trim()).toBe("Item recuado com ação e coração.");
    expect(lines.at(-1)!.str).toBe("Fim do texto, você viu?");
    // margens normais (2,5 cm): nada passa da margem direita
    const right = 595.28 - 2.5 * CM;
    for (const t of lines) expect(t.x + t.width).toBeLessThanOrEqual(right + 0.5);
    // a palavra gigante foi partida em várias linhas e nada se perdeu
    const urlParts = lines.filter((t) => /abcdefghij|https/.test(t.str));
    expect(urlParts.length).toBeGreaterThan(1);
    expect(urlParts.map((t) => t.str).join("")).toBe(longWord);
    // o recuo é mantido e as linhas em branco abrem espaço vertical (12 pt × 1,4 por linha)
    expect(lines[1].x).toBeGreaterThan(lines[0].x + 5);
    const leading = 12 * 1.4;
    const gap = (i: number) => lines[i].y - lines[i + 1].y;
    expect(near(gap(0), 2 * leading, 0.1)).toBe(true); // 1 linha em branco
    expect(near(gap(1), 3 * leading, 0.1)).toBe(true); // 2 linhas em branco
  });

  test("vários .txt (UTF-8 e Windows-1252 antigo) viram PDFs separados num ZIP", async ({
    page,
  }) => {
    await openTool(page, "texto-para-pdf");
    await upload(page, [
      {
        name: "anotações antigas.txt",
        mimeType: "text/plain",
        buffer: cp1252("Ação, pão e você.\r\nSegunda linha çÇ."),
      },
      {
        name: "novo.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Olá, mundo!\nÁgua e café ☕ e Ω.", "utf8"),
      },
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await runTool(page);
    await expect(page.getByText(/lido como Windows-1252/).first()).toBeVisible();
    const { bytes } = await downloadResult(page, "zip");
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual(["anotações antigas.pdf", "novo.pdf"]);
    expect(await pdfTexts(entries["anotações antigas.pdf"])).toEqual([
      "Ação, pão e você. Segunda linha çÇ.",
    ]);
    const novo = (await pdfTexts(entries["novo.pdf"]))[0];
    expect(novo).toContain("Olá, mundo!");
    expect(novo).toContain("Água e café ? e Ω.");
    // fora do WinAnsi usa a Roboto incorporada; o emoji (sem desenho na fonte) vira "?" com aviso
    expect(
      fontNames(await PDFDocument.load(entries["novo.pdf"])).some((f) => /Roboto/.test(f)),
    ).toBe(true);
    await expect(page.getByText(/não existem na fonte/).first()).toBeVisible();
  });

  test("Carta, monoespaçada e quebra de página automática", async ({ page }) => {
    await openTool(page, "texto-para-pdf");
    const lines = Array.from(
      { length: 150 },
      (_, i) => `${String(i + 1).padStart(3, "0")}\tvalor\t${i * 10}`,
    );
    await page.getByLabel("Texto", { exact: true }).fill(lines.join("\n"));
    await page.getByRole("radio", { name: /^Carta/ }).check();
    await page.getByRole("radio", { name: /^Monoespaçada/ }).check();
    await page.getByRole("radio", { name: /^ABNT/ }).check();
    await runTool(page);
    const { bytes } = await downloadResult(page);
    const info = await pdfInfo(bytes);
    expect(info.pages).toBeGreaterThan(2);
    expect(info.sizes.every((s) => s.width === 612 && s.height === 792)).toBe(true);
    const doc = await PDFDocument.load(bytes);
    expect(fontNames(doc)).toEqual(["/Courier"]);
    const v = await inspectVisual(new Uint8Array(bytes));
    // pdf.js separa os itens nos espaços: reagrupa por linha de base
    const rows = v.flatMap((p) => {
      const byY = new Map<number, typeof p.texts>();
      for (const t of p.texts.filter((x) => x.str.trim())) {
        const k = Math.round(t.y * 10);
        byY.set(k, [...(byY.get(k) ?? []), t]);
      }
      return [...byY.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([, items]) => items.sort((a, b) => a.x - b.x));
    });
    expect(rows).toHaveLength(150);
    expect(rows[0].map((t) => t.str)).toEqual(["001", "valor", "0"]);
    expect(rows[149].map((t) => t.str)).toEqual(["150", "valor", "1490"]);
    // tabulações viram espaços até a próxima parada (4 colunas) e a Courier mantém as colunas
    const col = 12 * 0.6; // largura de um caractere da Courier a 12 pt
    for (const r of rows) {
      expect(near(r[0].x, 3 * CM, 0.5)).toBe(true); // ABNT: 3 cm à esquerda
      expect(near(r[1].x, 3 * CM + 4 * col, 0.5)).toBe(true);
      expect(near(r[2].x, 3 * CM + 12 * col, 0.5)).toBe(true);
    }
    // ABNT: nenhuma linha invade a margem inferior (2 cm) nem a superior (3 cm)
    for (const p of v)
      for (const t of p.texts) {
        expect(t.y).toBeGreaterThan(2 * CM);
        expect(t.y).toBeLessThan(792 - 3 * CM);
      }
  });

  test("sem texto e sem arquivo, ou com .txt só de espaços, mostra erro claro", async ({
    page,
  }) => {
    await openTool(page, "texto-para-pdf");
    await page.getByTestId("run").click();
    await expect(page.getByText("Cole um texto ou envie um arquivo .txt.").first()).toBeVisible();
    await expect(page.getByTestId("result")).toHaveCount(0);

    await upload(page, [
      { name: "branco.txt", mimeType: "text/plain", buffer: Buffer.from("   \n\n  \n") },
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText("Não há texto para converter");
  });
});
