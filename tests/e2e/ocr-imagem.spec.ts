import { expect, test, type Page } from "@playwright/test";
import { downloadResult, openTool, pdfInfo, pdfTexts, runTool, upload } from "./helpers";

const LINES = ["Contrato de prestação de serviços", "nº 12345 — São Paulo"];

/** Desenha o texto em um canvas no navegador e devolve o PNG (bytes reais de imagem). */
async function renderTextPng(page: Page, lines: string[], rotate = false): Promise<Buffer> {
  const b64 = await page.evaluate(
    async ({ lines, rotate }) => {
      const w = 1400;
      const h = 120 + lines.length * 90;
      const c = document.createElement("canvas");
      c.width = rotate ? h : w;
      c.height = rotate ? w : h;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, c.width, c.height);
      if (rotate) {
        // texto "deitado" (girado 90° no sentido horário), como foto de celular sem EXIF
        ctx.translate(c.width, 0);
        ctx.rotate(Math.PI / 2);
      }
      ctx.fillStyle = "#111111";
      ctx.font = "56px Arial, Helvetica, sans-serif";
      ctx.textBaseline = "top";
      lines.forEach((l, i) => ctx.fillText(l, 60, 60 + i * 90));
      const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/png"));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = "";
      for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return btoa(s);
    },
    { lines, rotate },
  );
  return Buffer.from(b64, "base64");
}

/** Registra todas as requisições (página e workers) para provar que nada sai do site. */
function trackRequests(page: Page): string[] {
  const urls: string[] = [];
  page.context().on("request", (r) => urls.push(r.url()));
  return urls;
}

function externalRequests(urls: string[], base: string): string[] {
  const origin = new URL(base).origin;
  return urls.filter((u) => !u.startsWith(origin) && !/^(data|blob):/.test(u));
}

function pngSize(buf: Buffer): { width: number; height: number } {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

test.describe("OCR de imagem", () => {
  test.setTimeout(240_000);

  test("reconhece o texto de um PNG, mostra na tela e baixa o .txt (sem CDN) @mobile", async ({
    page,
    baseURL,
  }) => {
    await openTool(page, "ocr-imagem");
    const png = await renderTextPng(page, LINES);
    expect(png.length).toBeLessThan(300_000);
    const urls = trackRequests(page);
    await upload(page, [{ name: "contrato-foto.png", mimeType: "image/png", buffer: png }]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    await expect(page.getByRole("switch", { name: /Português/ })).toBeChecked();
    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 200_000 });

    const text = await page.getByTestId("result-text").inputValue();
    expect(text).toContain("Contrato");
    expect(text).toContain("12345");
    expect(text).toContain("Paulo");
    expect(text).toMatch(/presta[çc][ãa]o/);
    await expect(page.getByTestId("result-stats")).toContainText("Confiança média");

    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("contrato-foto-texto.txt");
    const txt = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    expect(txt).toBe(text);

    // os arquivos do OCR vieram do próprio site, e nada foi para fora (nem CDN)
    expect(urls.some((u) => u.includes("/vendor/tesseract/worker.min.js"))).toBe(true);
    expect(urls.some((u) => /\/vendor\/tesseract\/core\/tesseract-core.*\.wasm\.js/.test(u))).toBe(
      true,
    );
    expect(urls.some((u) => u.includes("/vendor/tesseract/lang/por.traineddata.gz"))).toBe(true);
    expect(urls.filter((u) => u.includes("cdn.jsdelivr.net"))).toEqual([]);
    expect(externalRequests(urls, baseURL!)).toEqual([]);
  });

  test("gera PDF pesquisável com várias imagens (inclusive em inglês) e endireita foto com EXIF", async ({
    page,
    baseURL,
  }) => {
    await openTool(page, "ocr-imagem");
    const pt = await renderTextPng(page, LINES);
    const en = await renderTextPng(page, ["Invoice number 98765", "Total amount due"]);
    // foto "deitada" com orientação EXIF 8 (girar 90° anti-horário para ficar em pé)
    const rotated = await renderTextPng(page, ["Recibo de aluguel 2024"], true);
    const exifJpeg = await page.evaluate(async (b64) => {
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const c = document.createElement("canvas");
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext("2d")!.drawImage(bmp, 0, 0);
      const jpg: Blob = await new Promise((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.92));
      const j = new Uint8Array(await jpg.arrayBuffer());
      // segmento APP1/EXIF mínimo (big-endian) com Orientation = 8, logo após o SOI
      const tiff = [
        0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00,
        0x00, 0x00, 0x01, 0x00, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      ];
      const payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
      const len = payload.length + 2;
      const app1 = [0xff, 0xe1, len >> 8, len & 0xff, ...payload];
      const out = new Uint8Array(j.length + app1.length);
      out.set(j.subarray(0, 2), 0);
      out.set(app1, 2);
      out.set(j.subarray(2), 2 + app1.length);
      let s = "";
      for (let i = 0; i < out.length; i++) s += String.fromCharCode(out[i]);
      return btoa(s);
    }, rotated.toString("base64"));
    const rotatedSize = pngSize(rotated);
    expect(rotatedSize.height).toBeGreaterThan(rotatedSize.width);

    const urls = trackRequests(page);
    await upload(page, [
      { name: "página ação 1.png", mimeType: "image/png", buffer: pt },
      { name: "invoice.png", mimeType: "image/png", buffer: en },
      {
        name: "recibo-celular.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from(exifJpeg, "base64"),
      },
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(3);
    await page.getByRole("switch", { name: /Inglês/ }).click();
    await page.getByRole("switch", { name: /Gerar também PDF pesquisável/ }).click();
    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 220_000 });

    const text = await page.getByTestId("result-text").inputValue();
    expect(text).toContain("===== página ação 1.png =====");
    expect(text).toContain("12345");
    expect(text).toContain("Invoice");
    expect(text).toContain("98765");
    // a foto com EXIF foi endireitada antes do OCR (senão o texto sairia ilegível)
    expect(text).toContain("aluguel");

    const txt = await downloadResult(page, 0);
    expect(txt.name).toBe("texto-reconhecido.txt");
    expect(new TextDecoder().decode(txt.bytes)).toBe(text);

    const pdf = await downloadResult(page, 1);
    expect(pdf.name).toBe("imagens-pesquisaveis.pdf");
    const info = await pdfInfo(pdf.bytes);
    expect(info.pages).toBe(3);
    // a foto estava gravada "em pé" (retrato) com EXIF 8: a página sai na orientação correta
    expect(info.sizes[0].width).toBeGreaterThan(info.sizes[0].height);
    expect(info.sizes[2].width).toBeGreaterThan(info.sizes[2].height * 3);
    const pages = await pdfTexts(pdf.bytes);
    expect(pages[0]).toContain("Contrato");
    expect(pages[0]).toContain("Paulo");
    expect(pages[1]).toContain("Invoice");
    expect(pages[2]).toContain("aluguel");

    expect(urls.some((u) => u.includes("/vendor/tesseract/lang/eng.traineddata.gz"))).toBe(true);
    expect(externalRequests(urls, baseURL!)).toEqual([]);
  });

  test("cancelar interrompe o OCR e uma nova tentativa funciona", async ({ page }) => {
    await openTool(page, "ocr-imagem");
    const png = await renderTextPng(page, [...LINES, ...LINES, ...LINES]);
    await upload(
      page,
      Array.from({ length: 6 }, (_, i) => ({
        name: `foto-${i + 1}.png`,
        mimeType: "image/png",
        buffer: png,
      })),
    );
    await expect(page.getByTestId("file-row")).toHaveCount(6);
    await page.getByTestId("run").click();
    await expect(page.getByTestId("progress")).toBeVisible();
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(page.getByTestId("progress")).toHaveCount(0);
    await expect(page.getByTestId("result")).toHaveCount(0);
    await expect(page.getByTestId("run")).toBeEnabled();
    // o worker encerrado no cancelamento é recriado na próxima execução
    await page.getByRole("button", { name: "Remover foto-6.png" }).click();
    await page.getByRole("button", { name: "Remover foto-5.png" }).click();
    await page.getByRole("button", { name: "Remover foto-4.png" }).click();
    await page.getByRole("button", { name: "Remover foto-3.png" }).click();
    await page.getByRole("button", { name: "Remover foto-2.png" }).click();
    await runTool(page);
    expect(await page.getByTestId("result-text").inputValue()).toContain("12345");
  });

  test("avisa quando a imagem não tem texto", async ({ page }) => {
    await openTool(page, "ocr-imagem");
    const blank = await renderTextPng(page, []);
    await upload(page, [{ name: "branca.png", mimeType: "image/png", buffer: blank }]);
    await runTool(page);
    await expect(page.getByTestId("result")).toContainText("Nenhum texto foi encontrado");
    expect((await page.getByTestId("result-text").inputValue()).trim()).toBe("");
  });
  test("opções cabem em 320 px sem rolagem horizontal e com alvos de toque de 44 px @mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await openTool(page, "ocr-imagem");
    await upload(page, [
      { name: "a.png", mimeType: "image/png", buffer: await renderTextPng(page, LINES) },
    ]);
    await expect(page.getByTestId("options")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const box = await page.getByTestId("run").boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    for (const sw of await page.getByTestId("options").getByRole("switch").all()) {
      const row = await sw.locator("xpath=..").boundingBox();
      expect(row!.height).toBeGreaterThanOrEqual(44);
    }
  });
});
