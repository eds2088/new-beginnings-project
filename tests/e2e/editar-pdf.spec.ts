import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import { encryptPdf, setQpdfWasmLoader } from "../../src/engine/qpdf";
import { rgbaPng } from "../../src/engine/__tests__/overlay-fixtures";
import {
  STD_FONTS,
  downloadResult,
  makePdf,
  openTool,
  pdfPayload,
  pdfTexts,
  upload,
} from "./helpers";

setQpdfWasmLoader(() =>
  readFile(new URL("../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm", import.meta.url)),
);

const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");

function todayBR(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Contagem de operações de desenho por página (pdf.js no Node). */
async function drawOps(bytes: Buffer) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), standardFontDataUrl: STD_FONTS });
  const doc = await task.promise;
  const out: { strokes: number; fills: number; images: number; texts: number }[] = [];
  const O = pdfjs.OPS;
  for (let i = 1; i <= doc.numPages; i++) {
    const ops = await (await doc.getPage(i)).getOperatorList();
    const count = (...codes: number[]) => ops.fnArray.filter((f) => codes.includes(f)).length;
    // pdf.js v6 agrupa caminhos em constructPath com o operador final como argumento
    let strokes = count(O.stroke, O.closeStroke);
    let fills = count(O.fill, O.eoFill, O.fillStroke, O.eoFillStroke);
    ops.fnArray.forEach((f, k) => {
      if (f !== O.constructPath) return;
      const op = ops.argsArray[k]?.[0];
      if (op === O.stroke || op === O.closeStroke) strokes++;
      if (op === O.fill || op === O.eoFill) fills++;
      if (op === O.fillStroke || op === O.eoFillStroke) fills++;
    });
    out.push({
      strokes,
      fills,
      images: count(O.paintImageXObject),
      texts: count(O.showText),
    });
  }
  await task.destroy();
  return out;
}

async function stageBox(page: Page) {
  const stage = page.getByTestId("overlay-stage");
  await expect(stage).toBeVisible();
  // espera a página renderizar (escala definida)
  await expect(stage).toHaveAttribute("data-scale", /\d/);
  // deixa o topo do palco logo abaixo do cabeçalho e da barra de ferramentas fixos
  await stage.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 170));
  const box = await stage.boundingBox();
  if (!box) throw new Error("palco sem caixa");
  return box;
}

async function drag(page: Page, from: [number, number], to: [number, number], steps = 8) {
  const box = await stageBox(page);
  await page.mouse.move(box.x + from[0], box.y + from[1]);
  await page.mouse.down();
  await page.mouse.move(box.x + to[0], box.y + to[1], { steps });
  await page.mouse.up();
}

async function tapStage(page: Page, x: number, y: number) {
  const box = await stageBox(page);
  await page.mouse.click(box.x + x, box.y + y);
}

test.describe("Editar PDF", () => {
  test("texto com acentos, data, caneta e ✓ em outra página vão para o PDF salvo @mobile", async ({
    page,
  }) => {
    await openTool(page, "editar-pdf");
    await upload(page, [pdfPayload("relatório final.pdf", await makePdf(2, "Pagina"))]);
    await expect(page.getByTestId("editor-notice")).toContainText("não altera o texto original");

    // texto
    await page.getByTestId("tool-text").click();
    await tapStage(page, 40, 160);
    const editor = page.getByTestId("text-editor");
    await expect(editor).toBeFocused();
    await page.keyboard.type("Olá, João — ação");
    await page.getByTestId("bold").click();
    await page.getByTestId("tool-select").click();
    await expect(page.getByTestId("object-count")).toHaveText("1 item adicionado");

    // data de hoje
    await page.getByTestId("tool-date").click();
    await tapStage(page, 40, 220);
    // caneta
    await page.getByTestId("tool-pen").click();
    await page.getByTestId("color-dc2626").click();
    await drag(page, [60, 260], [180, 300], 12);
    await expect(page.getByTestId("object-count")).toHaveText("3 itens adicionados");

    // ✓ na página 2
    await page.getByTestId("page-next").click();
    await expect(page.getByTestId("page-indicator")).toHaveText("Página 2 de 2");
    await page.getByTestId("tool-check").click();
    await tapStage(page, 50, 120);
    await expect(page.getByTestId("object-count")).toHaveText("4 itens adicionados");

    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 60_000 });
    const { name, bytes } = await downloadResult(page);
    if (UTF8_LOCALE) expect(name).toBe("relatório final-editado.pdf");
    else expect(name).toMatch(/editado\.pdf$|^download$/);

    const texts = await pdfTexts(bytes);
    expect(texts).toHaveLength(2);
    expect(texts[0]).toContain("Pagina 1");
    expect(texts[0]).toContain("Olá, João — ação");
    expect(texts[0]).toContain(todayBR());
    expect(texts[1]).toBe("Pagina 2");
    const ops = await drawOps(bytes);
    expect(ops[0].strokes).toBeGreaterThanOrEqual(1); // traço da caneta
    expect(ops[1].strokes).toBeGreaterThanOrEqual(1); // ✓
  });

  test("formas, seta, marca-texto, corretivo e imagem; desfazer, refazer, mover e excluir", async ({
    page,
  }) => {
    await openTool(page, "editar-pdf");
    await upload(page, [pdfPayload("planta.pdf", await makePdf(1, "Pagina"))]);
    const count = page.getByTestId("object-count");

    await page.getByTestId("tool-rect").click();
    await drag(page, [60, 300], [200, 380]);
    await page.getByTestId("tool-ellipse").click();
    await drag(page, [250, 300], [350, 380]);
    await page.getByTestId("tool-arrow").click();
    await drag(page, [60, 420], [300, 460]);
    await page.getByTestId("tool-highlight").click();
    await drag(page, [60, 500], [300, 500]);
    await page.getByTestId("tool-whiteout").click();
    // cobre o texto "Pagina 1" (x=72pt, y≈100pt do topo)
    await drag(page, [20, 40], [400, 140]);
    await expect(count).toHaveText("5 itens adicionados");

    // desfazer / refazer
    await page.getByTestId("undo").click();
    await expect(count).toHaveText("4 itens adicionados");
    await page.getByTestId("redo").click();
    await expect(count).toHaveText("5 itens adicionados");

    // imagem PNG transparente
    const png = Buffer.from(rgbaPng(40, 20, (x) => (x < 20 ? [200, 30, 30, 255] : [0, 0, 0, 0])));
    await page
      .getByTestId("image-input")
      .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: png });
    await expect(count).toHaveText("6 itens adicionados");
    await expect(page.getByTestId("tool-select")).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("delete-object")).toBeVisible();

    // seleciona a elipse, muda a cor e exclui
    await page.getByTestId("tool-select").click();
    const ellipse = page.locator('[data-testid="overlay-hit"]').nth(1);
    await ellipse.click();
    await page.getByTestId("delete-object").click();
    await expect(count).toHaveText("5 itens adicionados");

    // move o retângulo para baixo
    const rect = page.locator('[data-testid="overlay-hit"]').first();
    await stageBox(page);
    const rb = (await rect.boundingBox())!;
    await page.mouse.move(rb.x + rb.width / 2, rb.y + 2);
    await page.mouse.down();
    await page.mouse.move(rb.x + rb.width / 2, rb.y + 102, { steps: 6 });
    await page.mouse.up();
    const rb2 = (await rect.boundingBox())!;
    expect(rb2.y - rb.y).toBeGreaterThan(80);

    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId("result").getByText(/corretivo só cobre/i)).toBeVisible();
    const { bytes } = await downloadResult(page);
    const ops = (await drawOps(bytes))[0];
    expect(ops.images).toBe(1);
    // retângulo + seta (haste) + marca-texto
    expect(ops.strokes).toBeGreaterThanOrEqual(3);
    // corretivo + ponta da seta
    expect(ops.fills).toBeGreaterThanOrEqual(2);
    // honesto: o corretivo cobre, mas o texto original continua no arquivo
    expect((await pdfTexts(bytes))[0]).toContain("Pagina 1");
    // imagem com transparência (SMask)
    const doc = await PDFDocument.load(bytes);
    const smasks = doc.context
      .enumerateIndirectObjects()
      .filter(([, o]) =>
        String((o as { dict?: { toString(): string } }).dict ?? "").includes("/SMask"),
      );
    expect(smasks.length).toBeGreaterThanOrEqual(1);
  });

  test("texto fica no lugar certo em página girada (/Rotate 90)", async ({ page }) => {
    const src = await PDFDocument.create();
    const font = await src.embedFont(StandardFonts.Helvetica);
    const p = src.addPage([595, 842]);
    p.drawText("Original", { x: 72, y: 700, size: 20, font });
    p.setRotation(degrees(90));
    await openTool(page, "editar-pdf");
    await upload(page, [pdfPayload("girado.pdf", Buffer.from(await src.save()))]);
    const box = await stageBox(page);
    expect(box.width).toBeGreaterThan(box.height); // paisagem na tela
    await page.getByTestId("tool-text").click();
    await tapStage(page, 30, 40);
    await page.keyboard.type("Canto superior");
    await page.getByTestId("tool-select").click();
    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 60_000 });
    const { bytes } = await downloadResult(page);

    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await pdfjs.getDocument({
      data: new Uint8Array(bytes),
      standardFontDataUrl: STD_FONTS,
    }).promise;
    const pg = await doc.getPage(1);
    const vp = pg.getViewport({ scale: 1 });
    expect(vp.width).toBeCloseTo(842, 0);
    const tc = await pg.getTextContent();
    const item = tc.items.find((it) => "str" in it && it.str.includes("Canto superior"));
    expect(item).toBeTruthy();
    const t = (item as { transform: number[] }).transform;
    const [vx, vy] = vp.convertToViewportPoint(t[4], t[5]);
    // posição visual perto do canto superior esquerdo e texto na horizontal
    expect(vx).toBeLessThan(120);
    expect(vy).toBeLessThan(120);
    const [ax, ay] = vp.convertToViewportPoint(t[4] + t[0], t[5] + t[1]);
    expect(Math.abs(ay - vy)).toBeLessThan(1);
    expect(ax).toBeGreaterThan(vx);
  });

  test("edita um texto já inserido: muda o conteúdo, o tamanho e a cor", async ({ page }) => {
    await openTool(page, "editar-pdf");
    await upload(page, [pdfPayload("ficha.pdf", await makePdf(1, "Pagina"))]);
    await page.getByTestId("tool-text").click();
    await tapStage(page, 60, 300);
    await page.keyboard.type("Rascunho");
    await page.getByTestId("tool-select").click();
    // o texto recém-criado fica selecionado; um novo toque nele abre a edição
    const hit = page.locator('[data-testid="overlay-hit"]').first();
    await expect(page.getByTestId("delete-object")).toBeVisible();
    await page.getByTestId("font-size").selectOption("32");
    await page.getByTestId("color-15803d").click();
    await hit.click();
    const editor = page.getByTestId("text-editor");
    await expect(editor).toBeFocused();
    await editor.fill("Versão final");
    await page.getByTestId("tool-select").click();
    await expect(page.getByTestId("object-count")).toHaveText("1 item adicionado");
    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 60_000 });
    const { bytes } = await downloadResult(page);
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await pdfjs.getDocument({
      data: new Uint8Array(bytes),
      standardFontDataUrl: STD_FONTS,
    }).promise;
    const pg = await doc.getPage(1);
    const tc = await pg.getTextContent();
    const item = tc.items.find((it) => "str" in it && it.str.includes("Versão final")) as
      | { transform: number[] }
      | undefined;
    expect(item).toBeTruthy();
    expect(item!.transform[3]).toBeCloseTo(32, 0);
    expect(tc.items.some((it) => "str" in it && it.str.includes("Rascunho"))).toBe(false);
    const ops = await pg.getOperatorList();
    const colors = ops.fnArray
      .map((f, i) => (f === pdfjs.OPS.setFillRGBColor ? String(ops.argsArray[i][0]) : null))
      .filter(Boolean);
    expect(colors).toContain("#15803d");
  });

  test("PDF protegido por senha mostra aviso", async ({ page }) => {
    const locked = Buffer.from(
      await encryptPdf(new Uint8Array(await makePdf(1, "Segredo")), { userPassword: "1234" }),
    );
    await openTool(page, "editar-pdf");
    await upload(page, [pdfPayload("protegido.pdf", locked)]);
    await expect(page.getByTestId("error")).toContainText("protegido por senha");
  });

  test("salvar sem itens mostra orientação", async ({ page }) => {
    await openTool(page, "editar-pdf");
    await upload(page, [pdfPayload("vazio.pdf", await makePdf(1))]);
    await stageBox(page);
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText("Adicione pelo menos um item");
  });
});
