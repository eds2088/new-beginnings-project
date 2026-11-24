import { expect, test, type Page } from "@playwright/test";
import {
  downloadResult,
  makePdf,
  openTool,
  pdfInfo,
  pdfPayload,
  pdfTexts,
  runTool,
  upload,
} from "./helpers";

const tiles = (page: Page) => page.getByTestId("org-tile");
const tile = (page: Page, i: number) => tiles(page).nth(i);
/** Botão da miniatura (selecionar / arrastar) do item na posição i (0-based). */
const thumb = (page: Page, i: number) => tile(page, i).getByRole("button").first();

async function menuAction(page: Page, description: string, action: string, nth = 0) {
  await page
    .getByRole("button", { name: `Mais ações: ${description}` })
    .nth(nth)
    .click();
  await page.getByRole("menuitem", { name: action }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
}

/** Ordem atual das páginas na grade, pelo atributo data-page e pela letra/rótulo. */
async function gridLabels(page: Page): Promise<string[]> {
  return tiles(page).evaluateAll((els) =>
    els.map((el) => {
      const btn = el.querySelector("button");
      return (btn?.getAttribute("aria-label") ?? "").replace(/^Posição \d+: /, "");
    }),
  );
}

test.describe("Organizar PDF", () => {
  test("move, gira, duplica, insere em branco e exclui páginas de 2 PDFs; o PDF salvo segue a grade @mobile", async ({
    page,
  }) => {
    await openTool(page, "organizar-pdf");
    await upload(page, [
      pdfPayload("a.pdf", await makePdf(3, "A")),
      pdfPayload("b.pdf", await makePdf(2, "B")),
    ]);
    await expect(page.getByTestId("custom-workspace")).toBeVisible();
    await expect(tiles(page)).toHaveCount(5);
    await expect(page.getByTestId("org-count")).toHaveText("5 páginas de 2 arquivos");

    // B1 uma posição para a esquerda (antes de A3)
    await page.getByRole("button", { name: "Mover para a esquerda: página 1 de b.pdf" }).click();
    await menuAction(page, "página 1 de a.pdf", "Girar para a direita");
    await expect(tile(page, 0)).toHaveAttribute("data-rotation", "90");
    await menuAction(page, "página 2 de a.pdf", "Duplicar");
    await menuAction(page, "página 3 de a.pdf", "Inserir página em branco depois");
    await menuAction(page, "página 2 de b.pdf", "Excluir");
    await expect(tiles(page)).toHaveCount(6);
    expect(await gridLabels(page)).toEqual([
      "página 1 de a.pdf, girada 90°",
      "página 2 de a.pdf",
      "página 2 de a.pdf",
      "página 1 de b.pdf",
      "página 3 de a.pdf",
      "página em branco",
    ]);

    await runTool(page);
    const stats = page.getByTestId("result-stats");
    await expect(stats).toContainText("Páginas6");
    await expect(stats).toContainText("Giradas1");
    await expect(stats).toContainText("Excluídas1");
    await expect(stats).toContainText("Duplicadas1");
    await expect(stats).toContainText("Em branco inseridas1");
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("a-organizado.pdf");
    expect(await pdfTexts(bytes)).toEqual(["A 1", "A 2", "A 2", "B 1", "A 3", ""]);
    const info = await pdfInfo(bytes);
    expect(info.rotations).toEqual([90, 0, 0, 0, 0, 0]);
    // a página em branco tem o tamanho da anterior (A4 em pé)
    expect([Math.round(info.sizes[5].width), Math.round(info.sizes[5].height)]).toEqual([595, 842]);
  });

  test("seleção múltipla com ações em lote, Ctrl+Z e Desfazer", async ({ page }) => {
    await openTool(page, "organizar-pdf");
    await upload(page, [pdfPayload("lote ação.pdf", await makePdf(4, "P"))]);
    await expect(tiles(page)).toHaveCount(4);
    await thumb(page, 0).click();
    await thumb(page, 2).click();
    await expect(thumb(page, 2)).toHaveAttribute("aria-pressed", "true");
    const bulk = page.getByTestId("org-bulk");
    await expect(bulk).toContainText("2 selecionadas");
    await bulk.getByRole("button", { name: "Girar selecionadas para a esquerda" }).click();
    await expect(tile(page, 0)).toHaveAttribute("data-rotation", "270");
    await expect(tile(page, 2)).toHaveAttribute("data-rotation", "270");
    await bulk.getByRole("button", { name: "Excluir selecionadas" }).click();
    await expect(tiles(page)).toHaveCount(2);
    await expect(bulk).toHaveCount(0); // seleção some junto com as páginas excluídas

    await page.keyboard.press("Control+z");
    await expect(tiles(page)).toHaveCount(4);
    await page.getByRole("button", { name: "Selecionar todas" }).click();
    await bulk.getByRole("button", { name: "Duplicar selecionadas" }).click();
    await expect(tiles(page)).toHaveCount(8);
    await page.getByTestId("org-undo").click();
    await expect(tiles(page)).toHaveCount(4);

    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    await expect(page.getByRole("list", { name: "Arquivos gerados" })).toContainText(
      "lote ação-organizado.pdf",
    );
    expect(["lote ação-organizado.pdf", "download"]).toContain(name); // Chromium sem locale UTF-8
    expect(await pdfTexts(bytes)).toEqual(["P 1", "P 2", "P 3", "P 4"]);
    expect((await pdfInfo(bytes)).rotations).toEqual([270, 0, 270, 0]);
  });

  test("adiciona outro PDF depois e reordena arrastando com o mouse", async ({ page }) => {
    await openTool(page, "organizar-pdf");
    await upload(page, [pdfPayload("a.pdf", await makePdf(2, "A"))]);
    await expect(tiles(page)).toHaveCount(2);
    await expect(page.getByTestId("org-count")).toHaveText("2 páginas");
    // "Adicionar outro PDF" usa o mesmo input de arquivo (data-testid=file-input)
    await upload(page, [pdfPayload("b.pdf", await makePdf(2, "B"))]);
    await expect(tiles(page)).toHaveCount(4);
    await expect(page.getByTestId("org-count")).toHaveText("4 páginas de 2 arquivos");

    const from = await thumb(page, 3).boundingBox();
    const to = await thumb(page, 0).boundingBox();
    if (!from || !to) throw new Error("miniaturas sem posição");
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 - 12, from.y + from.height / 2, { steps: 3 });
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 20 });
    await page.mouse.up();
    await expect
      .poll(() => gridLabels(page))
      .toEqual([
        "página 2 de b.pdf",
        "página 1 de a.pdf",
        "página 2 de a.pdf",
        "página 1 de b.pdf",
      ]);
    // arrastar não deve selecionar a página
    await expect(page.getByTestId("org-bulk")).toHaveCount(0);

    // desfazer a adição do arquivo também funciona
    await page.getByTestId("org-undo").click();
    await page.getByTestId("org-undo").click();
    await expect(tiles(page)).toHaveCount(2);
    await page.getByRole("button", { name: "Tirar todas as páginas de a.pdf" }).click();
    await expect(page.getByText("Todas as páginas foram excluídas")).toBeVisible();
    await expect(page.getByTestId("run")).toBeDisabled();
    await page.getByTestId("org-undo").click();
    await expect(tiles(page)).toHaveCount(2);

    await upload(page, [pdfPayload("b.pdf", await makePdf(2, "B"))]);
    await expect(tiles(page)).toHaveCount(4);
    await page
      .getByRole("button", { name: "Mover para a esquerda: página 1 de b.pdf" })
      .nth(0)
      .click();
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("a-organizado.pdf");
    expect(await pdfTexts(bytes)).toEqual(["A 1", "B 1", "A 2", "B 2"]);
  });

  test("no celular: toque seleciona e toque longo arrasta a página @mobile", async ({
    page,
    browserName,
  }, testInfo) => {
    test.skip(
      browserName !== "chromium" || !testInfo.project.use.hasTouch,
      "toque via CDP: só no Chromium com tela de toque (projeto mobile)",
    );
    await openTool(page, "organizar-pdf");
    await upload(page, [pdfPayload("fotos.pdf", await makePdf(4, "T"))]);
    await expect(tiles(page)).toHaveCount(4);
    await thumb(page, 1).tap();
    await expect(page.getByTestId("org-bulk")).toContainText("1 selecionada");
    await page.getByRole("button", { name: "Excluir selecionadas" }).tap();
    await expect(tiles(page)).toHaveCount(3);
    // o Desfazer fixo no rodapé (celular) recupera a página excluída
    await page.getByTestId("org-undo-sticky").tap();
    await expect(tiles(page)).toHaveCount(4);
    await expect(page.getByTestId("org-bulk")).toHaveCount(0);

    // deixa a primeira linha da grade visível (abaixo do cabeçalho fixo)
    await page.evaluate(() => {
      const grid = document.querySelector('[data-testid="org-grid"]')!;
      const top = grid.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top, behavior: "instant" });
    });
    const from = await thumb(page, 1).boundingBox();
    const to = await thumb(page, 0).boundingBox();
    if (!from || !to) throw new Error("miniaturas sem posição");
    const cdp = await page.context().newCDPSession(page);
    const pt = (x: number, y: number) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
    const x0 = from.x + from.width / 2;
    const y0 = from.y + from.height / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(x0, y0) });
    await page.waitForTimeout(450); // toque longo (ativa o arrastar)
    const x1 = to.x + to.width / 2;
    const y1 = to.y + to.height / 2;
    for (let i = 1; i <= 15; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: pt(x0 + ((x1 - x0) * i) / 15, y0 + ((y1 - y0) * i) / 15),
      });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect
      .poll(() => gridLabels(page))
      .toEqual([
        "página 2 de fotos.pdf",
        "página 1 de fotos.pdf",
        "página 3 de fotos.pdf",
        "página 4 de fotos.pdf",
      ]);
    await expect(page.getByTestId("org-bulk")).toHaveCount(0); // arrastar não seleciona
    // no celular o usuário toca (um clique de mouse logo após toques via CDP pode ser descartado)
    await page.getByTestId("run").tap();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 110_000 });
    expect(await pdfTexts((await downloadResult(page)).bytes)).toEqual([
      "T 2",
      "T 1",
      "T 3",
      "T 4",
    ]);
  });

  test("cabe numa tela de 320 px sem rolagem horizontal e com alvos de toque de 44 px @mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await openTool(page, "organizar-pdf");
    await upload(page, [
      pdfPayload("um nome de arquivo bem comprido com acentuação.pdf", await makePdf(3, "A")),
      pdfPayload("b.pdf", await makePdf(2, "B", [842, 595])),
    ]);
    await expect(tiles(page)).toHaveCount(5);
    await thumb(page, 0).click();
    await expect(page.getByTestId("org-bulk")).toBeVisible();
    const layout = await page.evaluate(() => {
      const de = document.documentElement;
      const small: string[] = [];
      const root = document.querySelector('[data-testid="custom-workspace"]')!;
      for (const b of root.querySelectorAll("button")) {
        const r = b.getBoundingClientRect();
        if (r.width === 0 || b.closest('[data-testid="org-grid"] li > button') === b) continue;
        if (r.width < 44 || r.height < 44)
          small.push(b.getAttribute("aria-label") ?? b.textContent!);
      }
      return { overflow: de.scrollWidth - de.clientWidth, small };
    });
    expect(layout.overflow).toBe(0);
    expect(layout.small).toEqual([]);
    // a barra de ações em lote cabe numa linha só
    const bar = await page.getByTestId("org-bulk").boundingBox();
    expect(bar!.height).toBeLessThan(70);
  });

  test("PDF com senha fica de fora; página em branco no início e aviso quando nada muda", async ({
    page,
  }) => {
    await openTool(page, "organizar-pdf");
    await upload(page, [
      pdfPayload("ok.pdf", await makePdf(2, "O", [842, 595])),
      pdfPayload("cofre.pdf", await encryptedPdf()),
    ]);
    await expect(page.getByTestId("org-locked")).toContainText(
      "“cofre.pdf” está protegido por senha e ficou de fora",
    );
    await expect(tiles(page)).toHaveCount(2);
    await page.getByRole("button", { name: "Branco no início" }).click();
    await expect(tiles(page)).toHaveCount(3);
    await expect(tile(page, 0)).toHaveAttribute("data-page", "branco");
    await runTool(page);
    const { bytes } = await downloadResult(page);
    expect(await pdfTexts(bytes)).toEqual(["", "O 1", "O 2"]);
    const info = await pdfInfo(bytes);
    // em branco no início usa o tamanho da primeira página real (paisagem)
    expect([Math.round(info.sizes[0].width), Math.round(info.sizes[0].height)]).toEqual([842, 595]);

    await page.getByRole("button", { name: "Processar outro" }).click();
    await upload(page, [pdfPayload("igual.pdf", await makePdf(2, "I"))]);
    await expect(tiles(page)).toHaveCount(2);
    await runTool(page);
    await expect(page.getByTestId("result")).toContainText("Nenhuma alteração foi feita");
    expect(await pdfTexts((await downloadResult(page)).bytes)).toEqual(["I 1", "I 2"]);
  });
});

/** PDF criptografado de verdade (qpdf/AES-256) com senha de abertura. */
async function encryptedPdf(): Promise<Buffer> {
  const { readFile } = await import("node:fs/promises");
  const { encryptPdf, setQpdfWasmLoader } = await import("../../src/engine/qpdf");
  setQpdfWasmLoader(() =>
    readFile(new URL("../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm", import.meta.url)),
  );
  return Buffer.from(
    await encryptPdf(new Uint8Array(await makePdf(2, "S")), { userPassword: "1234" }),
  );
}
