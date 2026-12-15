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
import { pngDataUri } from "../../src/engine/__tests__/office-docs-fixtures";

test.describe("HTML para PDF", () => {
  test("HTML colado vira PDF com texto, tabela e imagem embutida; scripts e eventos não executam @mobile", async ({
    page,
  }) => {
    const requests: string[] = [];
    page.on("request", (r) => requests.push(r.url()));
    await openTool(page, "html-para-pdf");
    await expect(page.getByTestId("url-disabled").getByRole("textbox")).toBeDisabled();
    const html = `
      <h1>Relatório de inspeção</h1>
      <p style="color:#0B7A55">Parágrafo com <b>negrito</b>, <i>itálico</i> e acentuação: ação, coração, pão.</p>
      <script>window.__xss = "script"; document.title = "hackeado";</script>
      <img src="x" onerror="window.__xss='onerror'">
      <img src="https://imagens.exemplo.invalid/foto.png" alt="remota">
      <img src="${pngDataUri(80, 40)}" alt="embutida">
      <a href="javascript:window.__xss='link'">link perigoso</a>
      <iframe src="https://exemplo.invalid/"></iframe>
      <table>
        <tr><th>Item</th><th>Situação</th></tr>
        <tr><td>Extintor</td><td>Conforme</td></tr>
      </table>
      <div onclick="window.__xss='click'">Fim do documento</div>`;
    await page.getByLabel("Código HTML", { exact: true }).fill(html);
    // sem rolagem horizontal mesmo em 320 px de largura
    await page.setViewportSize({ width: 320, height: 760 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("documento-html.pdf");
    const [text] = await pdfTexts(bytes);
    for (const s of [
      "Relatório de inspeção",
      "negrito",
      "itálico",
      "ação, coração, pão",
      "Item",
      "Situação",
      "Extintor",
      "Conforme",
      "link perigoso",
      "Fim do documento",
    ])
      expect(text).toContain(s);
    // nada executável chega ao PDF nem roda na página
    expect(text).not.toContain("__xss");
    expect(text).not.toContain("hackeado");
    expect(
      await page.evaluate(() => (window as unknown as { __xss?: string }).__xss),
    ).toBeUndefined();
    await expect(page).not.toHaveTitle("hackeado");
    // a imagem embutida entrou; a remota não foi baixada
    expect(bytes.includes(Buffer.from("/Subtype /Image"))).toBe(true);
    expect(requests.some((u) => u.includes("exemplo.invalid"))).toBe(false);
    const result = page.getByTestId("result");
    await expect(result).toContainText("2 imagens externas ficaram de fora");
    await expect(result).toContainText("Nada foi executado");
  });

  test("arquivo .html com quebra de página CSS, título e paisagem", async ({ page }) => {
    await openTool(page, "html-para-pdf");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Cardápio da Semana</title>
      <style>body{font-family:Georgia}</style></head><body>
      <h2>Segunda-feira</h2><p>Feijoada completa</p>
      <h2 style="page-break-before: always">Terça-feira</h2><p>Moqueca de peixe</p>
      </body></html>`;
    await upload(page, [
      { name: "cardápio.html", mimeType: "text/html", buffer: Buffer.from(html, "utf-8") },
    ]);
    await page.getByRole("radio", { name: /^Paisagem/ }).check();
    await runTool(page);
    const { bytes } = await downloadResult(page);
    const info = await pdfInfo(bytes);
    expect(info.pages).toBe(2);
    expect(info.title).toBe("Cardápio da Semana");
    expect(info.sizes[0].width).toBeGreaterThan(info.sizes[0].height);
    const texts = await pdfTexts(bytes);
    expect(texts[0]).toContain("Segunda-feira");
    expect(texts[0]).toContain("Feijoada completa");
    expect(texts[1]).toContain("Terça-feira");
    expect(texts[1]).toContain("Moqueca de peixe");
    expect(texts.join(" ")).not.toContain("Georgia");
    await expect(page.getByTestId("result")).toContainText("Folhas de estilo");
  });

  test("arquivo e código colado juntos geram dois PDFs num ZIP", async ({ page }) => {
    await openTool(page, "html-para-pdf");
    await upload(page, [
      {
        name: "pagina.html",
        mimeType: "text/html",
        buffer: Buffer.from("<p>Conteúdo do arquivo</p>"),
      },
    ]);
    await page.getByLabel("Código HTML adicional (opcional)").fill("<p>Conteúdo colado</p>");
    await runTool(page);
    const { bytes } = await downloadResult(page, "zip");
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual(["documento-html.pdf", "pagina.pdf"]);
    expect((await pdfTexts(Buffer.from(entries["pagina.pdf"])))[0]).toBe("Conteúdo do arquivo");
    expect((await pdfTexts(Buffer.from(entries["documento-html.pdf"])))[0]).toBe("Conteúdo colado");
  });

  test("sem conteúdo pede HTML; HTML só com script avisa que não há o que converter", async ({
    page,
  }) => {
    await openTool(page, "html-para-pdf");
    await page.getByTestId("run").click();
    await expect(
      page.getByText("Cole um código HTML ou envie um arquivo .html.").first(),
    ).toBeVisible();
    await page.getByLabel("Código HTML", { exact: true }).fill("<script>alert(1)</script>");
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText("Não encontramos texto");
  });
});
