import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import { downloadResult, makePdf, openTool, pdfPayload, runTool, upload } from "./helpers";

const ROBOTO = new URL(
  "../../node_modules/pdfmake/build/fonts/Roboto/Roboto-Regular.ttf",
  import.meta.url,
);

/** PDF com texto acentuado; cada página recebe suas linhas e o número da página no rodapé. */
async function textPdf(pages: string[][]): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await readFile(ROBOTO), { subset: true });
  pages.forEach((lines, i) => {
    const p = doc.addPage([595, 842]);
    let y = 780;
    for (const l of lines) {
      p.drawText(l, { x: 60, y, size: 12, font, color: rgb(0, 0, 0) });
      y -= 16;
    }
    p.drawText(`Página ${i + 1} de ${pages.length}`, { x: 260, y: 40, size: 10, font });
  });
  return Buffer.from(await doc.save());
}

const V1 = [
  ["CONTRATO DE LOCAÇÃO", "O aluguel mensal é de R$ 1.500,00, pago até o dia 5."],
  ["Cláusula 2: o prazo de locação é de 12 meses.", "Cláusula 3: o locatário pode ter animais."],
  ["Cláusula 4: o foro é o da comarca de São Paulo.", "Assinaturas <script>alert(1)</script>"],
];
const V2 = [
  ["CONTRATO DE LOCAÇÃO", "O aluguel mensal é de R$ 1.750,00, pago até o dia 5."],
  [
    "Cláusula 2: o prazo de locação é de 12 meses.",
    "Cláusula 2-A: multa de três aluguéis em caso de rescisão antecipada.",
    "Cláusula 3: o locatário pode ter animais.",
  ],
  ["Cláusula 4: o foro é o da comarca de São Paulo.", "Assinaturas <img src=x onerror=alert(1)>"],
  ["Anexo I — vistoria do imóvel."],
];

test.describe("Comparar PDF", () => {
  test("mostra adições e remoções por página e gera relatório HTML seguro @mobile", async ({
    page,
  }) => {
    await openTool(page, "comparar-pdf");
    await upload(page, [
      pdfPayload("contrato-v1.pdf", await textPdf(V1)),
      pdfPayload("contrato-v2.pdf", await textPdf(V2)),
    ]);
    await expect(page.getByTestId("role-original")).toHaveText("contrato-v1.pdf");
    await expect(page.getByTestId("role-novo")).toHaveText("contrato-v2.pdf");
    await runTool(page);

    const viewer = page.getByTestId("diff-viewer");
    await expect(viewer).toBeVisible();
    const removed = await page.getByTestId("diff-removed").allInnerTexts();
    const added = await page.getByTestId("diff-added").allInnerTexts();
    const clean = (xs: string[]) =>
      xs.map((x) => x.replace(/^(Removido|Adicionado):\s*/, "").trim());
    expect(clean(removed)).toContain("1.500,00");
    expect(clean(added)).toContain("1.750,00");
    expect(clean(added).join(" | ")).toContain(
      "Cláusula 2-A: multa de três aluguéis em caso de rescisão antecipada.",
    );
    expect(clean(added).join(" | ")).toContain("Anexo I — vistoria do imóvel.");
    // o número de página no rodapé ("Página 1 de 3" → "de 4") é ignorado por padrão
    expect(clean(added).join(" ")).not.toMatch(/Página \d de 4/);
    const stats = page.getByTestId("result-stats");
    await expect(stats).toContainText("Páginas com mudanças4");
    // navegação por página
    await expect(page.getByTestId("diff-page")).toHaveText([
      /Pág\. 1/,
      /Pág\. 2/,
      /Pág\. 3/,
      /Pág\. 4/,
    ]);
    await page.getByTestId("diff-page").nth(3).click();
    await expect(page.getByText("Mudança 4 de 4")).toBeVisible();

    // sem rolagem horizontal, mesmo em telas estreitas
    await page.setViewportSize({ width: 320, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    const html = (await downloadResult(page, 0)).bytes.toString("utf8");
    expect(html).toContain('<html lang="pt-BR">');
    expect(html).toContain("<del");
    expect(html).toContain("1.500,00</del>");
    expect(html).toContain("1.750,00</ins>");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toMatch(/&lt;/);
    const txt = (await downloadResult(page, 1)).bytes.toString("utf8");
    expect(txt).toContain("Original:     contrato-v1.pdf (3 páginas");
    expect(txt).toContain("Nova versão:  contrato-v2.pdf (4 páginas");
    expect(txt).toContain("[- 1.500,00 -]\n  {+ 1.750,00 +}");
    expect(txt).toContain("{+ Anexo I — vistoria do imóvel. +}");
  });

  test("inverter troca original e nova versão (adições viram remoções)", async ({ page }) => {
    await openTool(page, "comparar-pdf");
    await upload(page, [
      pdfPayload("novo.pdf", await textPdf(V2)),
      pdfPayload("antigo.pdf", await textPdf(V1)),
    ]);
    await page.getByTestId("swap").click();
    await expect(page.getByTestId("role-original")).toHaveText("antigo.pdf");
    await expect(page.getByTestId("role-novo")).toHaveText("novo.pdf");
    await runTool(page);
    const added = (await page.getByTestId("diff-added").allInnerTexts()).join(" ");
    expect(added).toContain("1.750,00");
    expect(added).toContain("Anexo I");
    // sem inverter: o anexo aparece como removido
    await openTool(page, "comparar-pdf");
    await upload(page, [
      pdfPayload("novo.pdf", await textPdf(V2)),
      pdfPayload("antigo.pdf", await textPdf(V1)),
    ]);
    await runTool(page);
    expect((await page.getByTestId("diff-removed").allInnerTexts()).join(" ")).toContain("Anexo I");
  });

  test("documentos iguais: nenhuma diferença", async ({ page }) => {
    const pdf = await textPdf(V1);
    await openTool(page, "comparar-pdf");
    await upload(page, [pdfPayload("a.pdf", pdf), pdfPayload("b.pdf", pdf)]);
    await runTool(page);
    await expect(page.getByRole("heading", { name: "Nenhuma diferença no texto" })).toBeVisible();
    await expect(page.getByTestId("diff-summary")).toHaveText(
      "Os dois documentos têm exatamente o mesmo texto.",
    );
    await expect(page.getByTestId("diff-change")).toHaveCount(0);
  });

  test("ignorar maiúsculas e minúsculas funciona", async ({ page }) => {
    await openTool(page, "comparar-pdf");
    await upload(page, [
      pdfPayload("a.pdf", await makePdf(1, "CONTRATO assinado")),
      pdfPayload("b.pdf", await makePdf(1, "contrato ASSINADO")),
    ]);
    await page.getByLabel("Ignorar maiúsculas e minúsculas").click();
    await runTool(page);
    await expect(page.getByRole("heading", { name: "Nenhuma diferença no texto" })).toBeVisible();
  });

  test("desligar 'Ignorar números de página' mostra a mudança no rodapé", async ({ page }) => {
    await openTool(page, "comparar-pdf");
    await upload(page, [
      pdfPayload("v1.pdf", await textPdf(V1)),
      pdfPayload("v2.pdf", await textPdf(V2)),
    ]);
    await page.getByLabel("Ignorar números de página").click();
    await runTool(page);
    const removed = (await page.getByTestId("diff-removed").allInnerTexts()).join(" ");
    const added = (await page.getByTestId("diff-added").allInnerTexts()).join(" ");
    expect(removed).toMatch(/\b3\b/);
    expect(added).toMatch(/\b4\b/);
  });

  test("PDF digitalizado (sem texto) gera aviso de OCR", async ({ page }) => {
    const scanned = await PDFDocument.create();
    scanned.addPage([595, 842]);
    await openTool(page, "comparar-pdf");
    await upload(page, [
      pdfPayload("escaneado.pdf", Buffer.from(await scanned.save())),
      pdfPayload("digital.pdf", await textPdf(V1)),
    ]);
    await runTool(page);
    await expect(
      page.getByText(/“escaneado\.pdf” tem pouco ou nenhum texto selecionável/),
    ).toBeVisible();
  });

  test("100 páginas com poucas mudanças", async ({ page }) => {
    const pages = Array.from({ length: 100 }, (_, i) => [
      `Seção ${i + 1}: texto padrão do regulamento interno, item ${i + 1}.`,
      "Este parágrafo se repete em todas as páginas do documento de teste.",
    ]);
    const changed = pages.map((p, i) =>
      i === 49 ? [p[0], "Este parágrafo foi alterado na página cinquenta."] : p,
    );
    await openTool(page, "comparar-pdf");
    await upload(page, [
      pdfPayload("reg-2025.pdf", await textPdf(pages)),
      pdfPayload("reg-2026.pdf", await textPdf(changed)),
    ]);
    await runTool(page);
    await expect(page.getByTestId("diff-page")).toHaveText([/Pág\. 50/]);
    await expect(page.getByTestId("result-stats")).toContainText("Páginas com mudanças1");
  });
});
