import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument, PDFName, StandardFonts } from "pdf-lib";
import { encryptPdf, setQpdfWasmLoader } from "../../src/engine/qpdf";
import { downloadResult, openTool, pdfInfo, pdfPayload, pdfTexts, upload } from "./helpers";

setQpdfWasmLoader(() =>
  readFile(new URL("../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm", import.meta.url)),
);

/** Sem locale UTF-8, o Chromium headless troca nomes de download com acentos por "download". */
const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");

/** PDF de 2 páginas: linhas de texto em cada página (Helvetica, WinAnsi). */
async function makeDoc(pages: string[][], title?: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  if (title) {
    doc.setTitle(title);
    doc.setAuthor("Maria Conceição");
  }
  for (const lines of pages) {
    const p = doc.addPage([595, 842]);
    lines.forEach((l, i) => p.drawText(l, { x: 72, y: 760 - i * 30, size: 14, font }));
  }
  return Buffer.from(await doc.save());
}

const CPF = "529.982.247-25";
const EMAIL = "maria.souza@exemplo.com.br";

async function waitWorkspace(page: Page) {
  await expect(page.getByTestId("custom-workspace")).toBeVisible();
  await expect(page.getByTestId("redact-page")).toBeVisible({ timeout: 30_000 });
}

async function applyAndDownload(page: Page) {
  await page.getByTestId("run").click();
  await expect(page.getByTestId("result")).toBeVisible({ timeout: 110_000 });
  await expect(page.getByTestId("redact-verified")).toContainText("Verificado:");
  return downloadResult(page);
}

test.describe("Ocultar dados (tarjar)", () => {
  test("detecta CPF e e-mail, tarja de verdade e a página sem dados mantém o texto @mobile", async ({
    page,
  }) => {
    await openTool(page, "ocultar-dados");
    await upload(page, [
      pdfPayload(
        "ficha cadastral.pdf",
        await makeDoc(
          [
            [
              "Nome: Maria Souza",
              `CPF: ${CPF}`,
              `E-mail: ${EMAIL}`,
              "Texto normal da primeira pagina",
            ],
            ["Pagina dois sem dados pessoais."],
          ],
          "Ficha de Maria",
        ),
      ),
    ]);
    await waitWorkspace(page);
    await expect(page.getByTestId("match-count")).toHaveText("2");
    const rows = page.getByTestId("match-row");
    await expect(rows.filter({ hasText: CPF })).toHaveCount(1);
    await expect(rows.filter({ hasText: EMAIL })).toHaveCount(1);
    await expect(page.getByTestId("run")).toContainText("Tarjar 1 página");

    const { name, bytes } = await applyAndDownload(page);
    if (UTF8_LOCALE) expect(name).toBe("ficha cadastral-tarjado.pdf");
    const texts = await pdfTexts(bytes);
    expect(texts).toHaveLength(2);
    const all = texts.join(" ");
    expect(all).not.toContain("529.982");
    expect(all.replace(/\D/g, "")).not.toContain("52998224725");
    expect(all).not.toContain("exemplo.com");
    // página tarjada vira imagem (sem texto); a outra continua igual
    expect(texts[0]).toBe("");
    expect(texts[1]).toBe("Pagina dois sem dados pessoais.");
    const info = await pdfInfo(bytes);
    expect(info.pages).toBe(2);
    expect(info.sizes[0]).toEqual({ width: 595, height: 842 });
    expect(info.title).toBeUndefined();
    expect(info.author).toBeUndefined();
    // nada do conteúdo removido nos bytes (metadados inclusive)
    expect(bytes.toString("latin1")).not.toMatch(/529\.982|exemplo\.com|Concei|Ficha de Maria/);
  });

  test("desmarcar uma ocorrência mantém o dado; termos personalizados ignoram acentos", async ({
    page,
  }) => {
    await openTool(page, "ocultar-dados");
    await upload(page, [
      pdfPayload(
        "contrato.pdf",
        await makeDoc([
          ["Contratante: João da Silva", `CPF ${CPF}`],
          [`Suporte: ${EMAIL}`, "Clausula final."],
        ]),
      ),
    ]);
    await waitWorkspace(page);
    await expect(page.getByTestId("match-count")).toHaveText("2");
    await page.getByLabel("Outros termos (separados por vírgula)").fill("joao da silva");
    await expect(page.getByTestId("match-count")).toHaveText("3");
    await expect(page.getByTestId("match-row").filter({ hasText: "João da Silva" })).toHaveCount(1);
    // mantém o e-mail (página 2 não deve mudar)
    await page.getByTestId("match-row").filter({ hasText: EMAIL }).getByRole("checkbox").uncheck();
    await expect(page.getByTestId("redact-summary")).toContainText("2 dados marcados");
    const { bytes } = await applyAndDownload(page);
    const texts = await pdfTexts(bytes);
    expect(texts[0]).toBe("");
    expect(texts[1]).toBe(`Suporte: ${EMAIL} Clausula final.`);
    expect(texts.join(" ")).not.toMatch(/Jo[aã]o|529\.982/);
    await expect(page.getByText(/ocorrência desmarcada foi mantida/)).toBeVisible();
  });

  test("tarja desenhada à mão: desenha, remove, desenha de novo e só aquela página vira imagem", async ({
    page,
  }) => {
    await openTool(page, "ocultar-dados");
    await upload(page, [
      pdfPayload(
        "anotacoes.pdf",
        await makeDoc([["Primeira pagina"], ["Assinatura do cliente aqui"]]),
      ),
    ]);
    await waitWorkspace(page);
    await expect(page.getByTestId("match-count")).toHaveText("0");
    await expect(page.getByTestId("run")).toBeDisabled();
    await page.getByTestId("page-next").click();
    await expect(page.getByTestId("page-indicator")).toHaveText("Página 2 de 2");

    const draw = async () => {
      const svg = page.getByTestId("redact-canvas");
      await svg.scrollIntoViewIfNeeded();
      const box = (await svg.boundingBox())!;
      // no meio da página (fora do alcance do cabeçalho fixo do site)
      await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.45);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5, { steps: 4 });
      await page.mouse.move(box.x + box.width * 0.9, box.y + box.height * 0.55, { steps: 4 });
      await page.mouse.up();
    };
    await draw();
    await expect(page.getByTestId("manual-box")).toHaveCount(1);
    await page.getByTestId("remove-box").click();
    await expect(page.getByTestId("manual-box")).toHaveCount(0);
    await draw();
    await expect(page.getByTestId("manual-box")).toHaveCount(1);
    await expect(page.getByTestId("redact-summary")).toContainText("1 tarja desenhada");
    // 150 DPI
    await page.getByText("150 DPI", { exact: true }).click();

    const { bytes } = await applyAndDownload(page);
    const texts = await pdfTexts(bytes);
    expect(texts).toEqual(["Primeira pagina", ""]);
    const doc = await PDFDocument.load(bytes);
    // página 2: uma única imagem cobrindo a página (150 DPI → ~1240 px de largura)
    const res = doc.getPage(1).node.Resources();
    const xobj = res?.lookup(PDFName.of("XObject"));
    expect(xobj).toBeTruthy();
    const raw = bytes.toString("latin1");
    const widths = [...raw.matchAll(/\/Width (\d+)/g)].map((m) => Number(m[1]));
    expect(widths).toHaveLength(1);
    expect(widths[0]).toBeGreaterThan(1200);
    expect(widths[0]).toBeLessThan(1260);
  });

  test("toque: desenha tarja com o dedo no modo desenho e a tela de 320 px não rola na horizontal @mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await openTool(page, "ocultar-dados");
    await upload(page, [pdfPayload("recibo.pdf", await makeDoc([["Recibo assinado por Fulano"]]))]);
    await waitWorkspace(page);
    const noHScroll = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      );
    expect(await noHScroll()).toBe(true);
    const svg = page.getByTestId("redact-canvas");
    await svg.scrollIntoViewIfNeeded();
    const touch = async (type: string, fx: number, fy: number) => {
      const b = (await svg.boundingBox())!;
      await svg.dispatchEvent(type, {
        pointerId: 7,
        pointerType: "touch",
        isPrimary: true,
        button: type === "pointermove" ? -1 : 0,
        bubbles: true,
        clientX: b.x + b.width * fx,
        clientY: b.y + b.height * fy,
      });
    };
    // fora do modo desenho, o dedo rola a página e não desenha
    await page.getByTestId("draw-mode").click();
    await expect(page.getByTestId("draw-mode")).toHaveAttribute("aria-pressed", "false");
    await expect(svg).toHaveCSS("touch-action", "pan-y pinch-zoom");
    await touch("pointerdown", 0.1, 0.4);
    await touch("pointermove", 0.8, 0.5);
    await touch("pointerup", 0.8, 0.5);
    await expect(page.getByTestId("manual-box")).toHaveCount(0);
    // no modo desenho, desenha
    await page.getByTestId("draw-mode").click();
    await expect(svg).toHaveCSS("touch-action", "none");
    await touch("pointerdown", 0.05, 0.05);
    await touch("pointermove", 0.5, 0.1);
    await touch("pointermove", 0.95, 0.15);
    await touch("pointerup", 0.95, 0.15);
    await expect(page.getByTestId("manual-box")).toHaveCount(1);
    expect(await noHScroll()).toBe(true);
    const { bytes } = await applyAndDownload(page);
    expect(await pdfTexts(bytes)).toEqual([""]);
    expect(await noHScroll()).toBe(true);
  });

  test("PDF protegido mostra aviso para desbloquear antes", async ({ page }) => {
    await openTool(page, "ocultar-dados");
    const locked = await encryptPdf(new Uint8Array(await makeDoc([[`CPF ${CPF}`]])), {
      userPassword: "1234",
    });
    await upload(page, [pdfPayload("protegido.pdf", Buffer.from(locked))]);
    await expect(page.getByText(/está protegido por senha ou tem restrições/)).toBeVisible();
    await expect(
      page.getByTestId("custom-workspace").getByRole("link", { name: "Desbloquear PDF" }),
    ).toBeVisible();
    await expect(page.getByTestId("run")).toHaveCount(0);
  });
});
