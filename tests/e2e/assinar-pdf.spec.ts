import { expect, test, type Page } from "@playwright/test";
import { PDFDict, PDFDocument, PDFName, PDFNumber, PDFStream } from "pdf-lib";
import { rgbaPng } from "../../src/engine/__tests__/overlay-fixtures";
import { downloadResult, makePdf, openTool, pdfPayload, pdfTexts, upload } from "./helpers";

const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");

function todayBR(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Imagens (XObject /Image) usadas em cada página, com largura e presença de transparência. */
async function pageImages(bytes: Buffer) {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((p) => {
    const xo = p.node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
    if (!xo) return [];
    return xo
      .keys()
      .map((k) => xo.lookup(k))
      .filter(
        (s): s is PDFStream =>
          s instanceof PDFStream && s.dict.get(PDFName.of("Subtype"))?.toString() === "/Image",
      )
      .map((s) => ({
        width: (s.dict.lookup(PDFName.of("Width")) as PDFNumber).asNumber(),
        height: (s.dict.lookup(PDFName.of("Height")) as PDFNumber).asNumber(),
        smask: s.dict.has(PDFName.of("SMask")),
      }));
  });
}

async function scrolledBox(page: Page, testId: string) {
  const el = page.getByTestId(testId);
  await expect(el).toBeVisible();
  await el.evaluate((n) => window.scrollBy(0, n.getBoundingClientRect().top - 120));
  const box = await el.boundingBox();
  if (!box) throw new Error(`${testId} sem caixa`);
  return box;
}

async function drawSignature(page: Page) {
  const b = await scrolledBox(page, "signature-pad");
  const pts: [number, number][] = [];
  for (let i = 0; i <= 30; i++) pts.push([0.1 + i * 0.025, 0.5 + 0.25 * Math.sin(i / 3)]);
  await page.mouse.move(b.x + pts[0][0] * b.width, b.y + pts[0][1] * b.height);
  await page.mouse.down();
  for (const [x, y] of pts)
    await page.mouse.move(b.x + x * b.width, b.y + y * b.height, { steps: 2 });
  await page.mouse.up();
  // segundo traço (pingo)
  await page.mouse.move(b.x + 0.85 * b.width, b.y + 0.3 * b.height);
  await page.mouse.down();
  await page.mouse.move(b.x + 0.9 * b.width, b.y + 0.7 * b.height, { steps: 5 });
  await page.mouse.up();
}

async function tapStage(page: Page, fx: number, fy: number) {
  const stage = page.getByTestId("overlay-stage");
  await expect(stage).toHaveAttribute("data-scale", /\d/);
  const b = await scrolledBox(page, "overlay-stage");
  await page.mouse.click(
    b.x + fx * b.width,
    Math.min(b.y + fy * b.height, (page.viewportSize()?.height ?? 800) - 10),
  );
}

test.describe("Assinar PDF", () => {
  test("assinatura desenhada na última página, rubrica nas demais e data abaixo @mobile", async ({
    page,
  }) => {
    await openTool(page, "assinar-pdf");
    await upload(page, [pdfPayload("contrato de locação.pdf", await makePdf(3, "Clausula"))]);
    await expect(page.getByTestId("legal-notice")).toContainText("assinatura eletrônica simples");
    await expect(page.getByTestId("legal-notice")).toContainText("ICP-Brasil");
    await expect(page.getByTestId("legal-notice")).toContainText("gov.br");

    // vazio → orientação
    await page.getByTestId("sig-done").click();
    await expect(page.getByTestId("sig-error")).toContainText("Desenhe sua assinatura");

    await page.getByTestId("ink-preto").click();
    await drawSignature(page);
    await page.getByTestId("pad-undo").click();
    await drawSignature(page);
    await page.getByTestId("sig-done").click();
    await expect(page.getByTestId("signature-ready")).toBeVisible();

    // vai para a página 3 e toca para posicionar
    await page.getByTestId("page-next").click();
    await page.getByTestId("page-next").click();
    await expect(page.getByTestId("page-indicator")).toHaveText("Página 3 de 3");
    await expect(page.getByTestId("place-mode")).toHaveAttribute("aria-pressed", "true");
    await tapStage(page, 0.5, 0.4);
    await expect(page.getByTestId("remove-signature")).toBeVisible();

    await page.getByRole("switch", { name: "Rubricar todas as páginas" }).click();
    await expect(page.getByTestId("rubrica-count")).toHaveText("2 páginas receberão rubrica.");
    await page.getByRole("switch", { name: /Adicionar a data/ }).click();

    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 60_000 });
    const { name, bytes } = await downloadResult(page);
    if (UTF8_LOCALE) expect(name).toBe("contrato de locação-assinado.pdf");
    else expect(name).toMatch(/assinado\.pdf$|^download$/);

    const imgs = await pageImages(bytes);
    expect(imgs.map((l) => l.length)).toEqual([1, 1, 1]);
    expect(imgs.every((l) => l[0].smask)).toBe(true); // PNG transparente
    const texts = await pdfTexts(bytes);
    expect(texts[0]).toBe("Clausula 1");
    expect(texts[2]).toContain("Clausula 3");
    expect(texts[2]).toContain(todayBR());
  });

  test("assinatura digitada em letra cursiva com nome abaixo e rubrica com iniciais", async ({
    page,
  }) => {
    await openTool(page, "assinar-pdf");
    await upload(page, [pdfPayload("procuração.pdf", await makePdf(2, "Folha"))]);
    await page.getByTestId("sig-mode-type").click();
    await page.getByTestId("sig-name").fill("José da Conceição");
    await page.getByTestId("sig-font-vibes").click();
    await page.getByTestId("sig-done").click();
    await expect(page.getByTestId("signature-ready")).toBeVisible();
    await page.getByTestId("place-here").click();

    await page.getByRole("switch", { name: "Rubricar todas as páginas" }).click();
    await page.getByRole("radio", { name: /Iniciais/ }).check();
    await expect(page.getByRole("textbox", { name: "Iniciais da rubrica" })).toHaveValue("JC");
    await page.getByRole("switch", { name: /já têm a assinatura completa/ }).click();
    await expect(page.getByTestId("rubrica-count")).toHaveText("2 páginas receberão rubrica.");
    await page.getByRole("switch", { name: /Adicionar o nome/ }).click();
    await expect(page.getByRole("textbox", { name: "Nome abaixo da assinatura" })).toHaveValue(
      "José da Conceição",
    );

    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 60_000 });
    const { bytes } = await downloadResult(page);
    const imgs = await pageImages(bytes);
    // página 1: assinatura + rubrica (imagens diferentes); página 2: rubrica
    expect(imgs.map((l) => l.length)).toEqual([2, 1]);
    // a assinatura digitada é mais larga que alta; as iniciais são menores
    const [a, b] = imgs[0].sort((x, y) => y.width - x.width);
    expect(a.width / a.height).toBeGreaterThan(2);
    expect(b.width).toBeLessThan(a.width);
    const texts = await pdfTexts(bytes);
    expect(texts[0]).toContain("José da Conceição");
    expect(texts[1]).toBe("Folha 2");
  });

  test("foto da assinatura com fundo branco removido e recortada", async ({ page }) => {
    await openTool(page, "assinar-pdf");
    await upload(page, [pdfPayload("recibo.pdf", await makePdf(1, "Recibo"))]);
    await page.getByTestId("sig-mode-upload").click();
    // folha branca 300×150 com um traço escuro no meio (120×20)
    const photo = Buffer.from(
      rgbaPng(300, 150, (x, y) =>
        x >= 90 && x < 210 && y >= 65 && y < 85 ? [20, 30, 90, 255] : [248, 248, 246, 255],
      ),
    );
    await page
      .getByTestId("sig-photo-input")
      .setInputFiles({ name: "assinatura.png", mimeType: "image/png", buffer: photo });
    await expect(page.getByTestId("sig-photo-preview").locator("img")).toBeVisible();
    await page.getByTestId("sig-done").click();
    await expect(page.getByTestId("signature-ready")).toBeVisible();
    await tapStage(page, 0.3, 0.3);
    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 60_000 });
    const { bytes } = await downloadResult(page);
    const imgs = await pageImages(bytes);
    expect(imgs[0]).toHaveLength(1);
    expect(imgs[0][0].smask).toBe(true);
    // recortada rente ao traço (120×20 + margem), não a folha inteira
    expect(imgs[0][0].width).toBeLessThan(140);
    expect(imgs[0][0].height).toBeLessThan(40);
  });
});
