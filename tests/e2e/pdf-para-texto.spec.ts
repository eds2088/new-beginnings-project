import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import { downloadResult, openTool, pdfPayload, runTool, unzipEntries, upload } from "./helpers";
import { JPEG_64x48 } from "../../src/engine/__tests__/extraction-fixtures";

const ROBOTO = new URL(
  "../../node_modules/pdfmake/build/fonts/Roboto/Roboto-Regular.ttf",
  import.meta.url,
);

/** PDF com texto acentuado (Roboto), uma lista de linhas por página. */
async function textPdf(pages: string[][]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await readFile(ROBOTO), { subset: true });
  for (const lines of pages) {
    const p = doc.addPage([595, 842]);
    let y = 780;
    for (const l of lines) {
      if (l) p.drawText(l, { x: 60, y, size: 12, font, color: rgb(0, 0, 0) });
      y -= l ? 16 : 18;
    }
  }
  return Buffer.from(await doc.save());
}

const P1 = [
  "A presente cláusula estabelece que o pagamento será efetuado em até trinta",
  "dias corridos após a emissão da nota fiscal, mediante comprovação da execução",
  "dos serviços contratados.",
  "",
  "Parágrafo único: a multa por atraso é de 2% ao mês.",
];
const P2 = ["Seção 2 — Rescisão", "Ação, coração e informação."];

test.describe("PDF para texto", () => {
  test("junta parágrafos, preserva acentos e o .txt baixado é UTF-8 @mobile", async ({ page }) => {
    await openTool(page, "pdf-para-texto");
    // (o Chromium headless do Playwright devolve "download" como nome sugerido quando há
    // acentos no nome; nomes acentuados são conferidos dentro do ZIP no teste de lote)
    await upload(page, [pdfPayload("contrato de prestacao.pdf", await textPdf([P1, P2]))]);
    await runTool(page);
    const expected =
      "A presente cláusula estabelece que o pagamento será efetuado em até trinta dias corridos após a emissão da nota fiscal, mediante comprovação da execução dos serviços contratados.\n\nParágrafo único: a multa por atraso é de 2% ao mês.\n\nSeção 2 — Rescisão\n\nAção, coração e informação.\n";
    await expect(page.getByTestId("result-text")).toHaveValue(expected);
    await expect(page.getByTestId("result-stats")).toContainText("Páginas2");
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("contrato de prestacao.txt");
    expect(new TextDecoder("utf-8", { fatal: true }).decode(bytes)).toBe(expected);
    await expect(page.getByTestId("ocr-hint")).toHaveCount(0);
  });

  test("mantém as linhas e marca o início de cada página", async ({ page }) => {
    await openTool(page, "pdf-para-texto");
    await upload(page, [pdfPayload("lei.pdf", await textPdf([P1, P2]))]);
    await page.getByRole("radio", { name: /Manter as linhas/ }).check();
    await page.getByLabel(/Marcar início de cada página/).click();
    await runTool(page);
    const txt = new TextDecoder().decode((await downloadResult(page)).bytes);
    expect(txt).toBe(
      `--- Página 1 ---\n\n${P1.join("\n")}\n\n--- Página 2 ---\n\n${P2.join("\n")}\n`,
    );
  });

  test("lote: um .txt por PDF no ZIP", async ({ page }) => {
    await openTool(page, "pdf-para-texto");
    await upload(page, [
      pdfPayload("relatório ação.pdf", await textPdf([["Primeiro arquivo"]])),
      pdfPayload("dois.pdf", await textPdf([["Segundo arquivo"], ["Outra página"]])),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await runTool(page);
    const value = await page.getByTestId("result-text").inputValue();
    expect(value).toContain("===== relatório ação.pdf =====\n\nPrimeiro arquivo");
    expect(value).toContain("===== dois.pdf =====\n\nSegundo arquivo");
    const entries = await unzipEntries((await downloadResult(page, "zip")).bytes);
    expect(Object.keys(entries)).toEqual(["relatório ação.txt", "dois.txt"]);
    expect(new TextDecoder().decode(entries["dois.txt"])).toBe("Segundo arquivo\n\nOutra página\n");
  });

  test("PDF digitalizado (só imagem) avisa e indica o OCR em PDF", async ({ page }) => {
    const doc = await PDFDocument.create();
    const img = await doc.embedJpg(JPEG_64x48);
    for (let i = 0; i < 2; i++)
      doc.addPage([595, 842]).drawImage(img, { x: 0, y: 0, width: 595, height: 842 });
    await openTool(page, "pdf-para-texto");
    await upload(page, [pdfPayload("escaneado.pdf", Buffer.from(await doc.save()))]);
    await runTool(page);
    await expect(
      page.getByRole("heading", { name: "Nenhum texto selecionável encontrado" }),
    ).toBeVisible();
    const hint = page.getByTestId("ocr-hint");
    await expect(hint).toContainText("OCR em PDF");
    await hint.getByRole("link", { name: /OCR em PDF/ }).click();
    await expect(page).toHaveURL(/\/ocr-pdf$/);
  });
});
