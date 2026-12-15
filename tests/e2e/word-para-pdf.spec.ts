import { expect, test } from "@playwright/test";
import {
  downloadResult,
  openTool,
  pdfInfo,
  pdfTexts,
  runTool,
  unzipEntries,
  upload,
} from "./helpers";
import { DOCX_TEXT, makeDocx } from "../../src/engine/__tests__/office-docs-fixtures";
import { inspectVisual } from "../../src/engine/__tests__/stamp-fixtures";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const CM = 72 / 2.54;
/** Sem locale UTF-8 o Chromium troca nomes de download com acento por "download". */
const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");

test.describe("Word para PDF", () => {
  test("converte .docx com acentos, listas, tabela, imagem e quebra de página em PDF com texto real @mobile", async ({
    page,
  }) => {
    await openTool(page, "word-para-pdf");
    await upload(page, [
      {
        name: "Relatório Ação.docx",
        mimeType: DOCX_MIME,
        buffer: Buffer.from(await makeDocx({ image: true })),
      },
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    // sem rolagem horizontal mesmo em 320 px de largura
    await page.setViewportSize({ width: 320, height: 760 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    await expect(page.getByTitle("Relatório Ação.pdf")).toBeVisible();
    if (UTF8_LOCALE) expect(name).toBe("Relatório Ação.pdf");
    const info = await pdfInfo(bytes);
    expect(info.pages).toBe(2);
    expect(Math.round(info.sizes[0].width)).toBe(595);
    expect(info.title).toBe("Relatório Ação");
    const texts = await pdfTexts(bytes);
    const t = DOCX_TEXT;
    expect(texts[0]).toContain(t.title);
    expect(texts[0]).toContain(t.heading);
    expect(texts[0]).toContain("coração, ação e informação");
    expect(texts[0]).toContain(t.bold);
    expect(texts[0]).toContain(t.italic);
    for (const b of t.bullets) expect(texts[0]).toContain(b);
    for (const b of t.numbered) expect(texts[0]).toContain(b);
    for (const row of t.table) for (const c of row) expect(texts[0]).toContain(c);
    // a quebra de página do Word foi respeitada
    expect(texts[1]).toContain(t.afterBreak);
    expect(texts[1]).toContain(t.final);
    expect(texts[0]).not.toContain(t.final);
    // a imagem PNG do documento foi embutida
    expect(bytes.includes(Buffer.from("/Subtype /Image"))).toBe(true);
  });

  test("margens ABNT, Carta e numeração no canto superior direito são aplicadas", async ({
    page,
  }) => {
    await openTool(page, "word-para-pdf");
    await upload(page, [
      { name: "tcc.docx", mimeType: DOCX_MIME, buffer: Buffer.from(await makeDocx()) },
    ]);
    await page.getByRole("radio", { name: /^Carta/ }).check();
    await page.getByRole("radio", { name: /^ABNT/ }).check();
    await page.getByRole("radio", { name: /Canto superior direito/ }).check();
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("tcc.pdf");
    const info = await pdfInfo(bytes);
    expect(info.sizes[0]).toEqual({ width: 612, height: 792 });
    const pages = await inspectVisual(new Uint8Array(bytes));
    expect(pages.length).toBe(2);
    // margem esquerda de 3 cm: o texto do corpo começa em x ≈ 85 pt
    const body = pages[0].texts.find((x) => x.str.includes("Introdução"))!;
    expect(Math.abs(body.x - 3 * CM)).toBeLessThan(1.5);
    // número da página no alto, alinhado à margem direita (2 cm)
    for (const [i, pg] of pages.entries()) {
      const num = pg.texts.find((x) => x.str.trim() === String(i + 1))!;
      expect(num).toBeTruthy();
      expect(num.y).toBeGreaterThan(792 - 3 * CM);
      expect(Math.abs(num.x + num.width - (612 - 2 * CM))).toBeLessThan(1.5);
    }
  });

  test("vários .docx viram PDFs separados num ZIP", async ({ page }) => {
    await openTool(page, "word-para-pdf");
    const docx = Buffer.from(await makeDocx());
    await upload(page, [
      { name: "contrato.docx", mimeType: DOCX_MIME, buffer: docx },
      { name: "currículo.docx", mimeType: DOCX_MIME, buffer: docx },
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await runTool(page);
    const { bytes } = await downloadResult(page, "zip");
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual(["contrato.pdf", "currículo.pdf"]);
    for (const pdf of Object.values(entries)) {
      const texts = await pdfTexts(Buffer.from(pdf));
      expect(texts[0]).toContain(DOCX_TEXT.title);
    }
  });

  test(".doc antigo sem servidor ativado mostra orientação para salvar como .docx", async ({
    page,
  }) => {
    await openTool(page, "word-para-pdf");
    const ole = Buffer.alloc(2048);
    Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(ole);
    await upload(page, [{ name: "antigo.doc", mimeType: "application/msword", buffer: ole }]);
    await expect(page.getByTestId("legacy-warning")).toContainText("Salvar como");
    await page.getByTestId("run").click();
    await expect(page.getByText(/só pode ser convertido em servidor/).first()).toBeVisible();
    await expect(page.getByTestId("result")).toHaveCount(0);
  });

  test("arquivo .docx corrompido mostra erro amigável", async ({ page }) => {
    await openTool(page, "word-para-pdf");
    // começa como ZIP com "word/" para ser reconhecido como .docx, mas não é um pacote válido
    const broken = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from("word/document.xml lixo".repeat(20)),
    ]);
    await upload(page, [{ name: "quebrado.docx", mimeType: DOCX_MIME, buffer: broken }]);
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText("corrompido");
  });
});
