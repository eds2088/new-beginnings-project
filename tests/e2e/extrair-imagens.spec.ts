import { expect, test } from "@playwright/test";
import { inflateSync } from "node:zlib";
import {
  PDFDocument,
  PDFName,
  concatTransformationMatrix,
  drawObject,
  popGraphicsState,
  pushGraphicsState,
} from "pdf-lib";
import {
  downloadResult,
  makePdf,
  openTool,
  pdfPayload,
  runTool,
  unzipEntries,
  upload,
} from "./helpers";
import { JPEG_64x48, makeRgbaPng } from "../../src/engine/__tests__/extraction-fixtures";

/** Decodifica PNG de 8 bits (IHDR + IDAT, filtros 0–4). */
function decodePng(b: Uint8Array) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const width = dv.getUint32(16);
  const height = dv.getUint32(20);
  const ch = ({ 0: 1, 2: 3, 4: 2, 6: 4 } as Record<number, number>)[b[25]];
  const idat: Buffer[] = [];
  for (let off = 8; off + 12 <= b.length; ) {
    const len = dv.getUint32(off);
    if (String.fromCharCode(...b.subarray(off + 4, off + 8)) === "IDAT")
      idat.push(Buffer.from(b.subarray(off + 8, off + 8 + len)));
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * ch;
  const px = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const t = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i];
      const a = i >= ch ? px[y * stride + i - ch] : 0;
      const up = y > 0 ? px[(y - 1) * stride + i] : 0;
      const c = y > 0 && i >= ch ? px[(y - 1) * stride + i - ch] : 0;
      const p = a + up - c;
      const pr =
        Math.abs(p - a) <= Math.abs(p - up) && Math.abs(p - a) <= Math.abs(p - c)
          ? a
          : Math.abs(p - up) <= Math.abs(p - c)
            ? up
            : c;
      px[y * stride + i] = (x + [0, a, up, (a + up) >> 1, pr][t]) & 255;
    }
  }
  return { width, height, ch, px };
}

/** RunLengthDecode (só literais) — formato que o motor isomórfico deixa para o pdf.js. */
function runLength(data: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < data.length; i += 128) {
    const chunk = data.subarray(i, i + 128);
    out.push(chunk.length - 1, ...chunk);
  }
  out.push(128);
  return Uint8Array.from(out);
}

async function imagesPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const jpg = await doc.embedJpg(JPEG_64x48);
  const png = await doc.embedPng(makeRgbaPng(50, 40).png);
  const p1 = doc.addPage([400, 400]);
  p1.drawImage(jpg, { x: 10, y: 10 });
  p1.drawImage(png, { x: 100, y: 100 });
  const p2 = doc.addPage([400, 400]);
  p2.drawImage(jpg, { x: 10, y: 200, width: 128, height: 96 }); // mesmo objeto, outra página
  // mesmo JPG incorporado de novo como outro objeto: duplicata por conteúdo
  p2.drawImage(await doc.embedJpg(JPEG_64x48), { x: 150, y: 200 });
  // imagem 40×36 RGB em RunLengthDecode: metade vermelha, metade azul
  const w = 40;
  const h = 36;
  const rgb = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) rgb.set(i % w < 20 ? [255, 0, 0] : [0, 0, 255], i * 3);
  const ctx = doc.context;
  const rl = ctx.register(
    ctx.stream(runLength(rgb), {
      Type: "XObject",
      Subtype: "Image",
      Width: w,
      Height: h,
      ColorSpace: "DeviceRGB",
      BitsPerComponent: 8,
      Filter: "RunLengthDecode",
    }),
  );
  p2.node.setXObject(PDFName.of("RL"), rl);
  // ícone minúsculo (deve ser ignorado)
  const tiny = await doc.embedPng(makeRgbaPng(8, 8).png);
  p2.drawImage(tiny, { x: 300, y: 300 });
  // q 40 0 0 36 200 50 cm /RL Do Q
  p2.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(w, 0, 0, h, 200, 50),
    drawObject("RL"),
    popGraphicsState(),
  );
  return Buffer.from(await doc.save());
}

test.describe("Extrair imagens", () => {
  test("extrai JPG original, PNG com transparência e imagem RunLength via pdf.js; ignora repetidas e minúsculas @mobile", async ({
    page,
  }) => {
    await openTool(page, "extrair-imagens");
    await upload(page, [pdfPayload("catálogo ação.pdf", await imagesPdf())]);
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Imagens3");
    await expect(page.getByTestId("image-gallery").locator("img")).toHaveCount(3);
    await expect(page.getByText(/1 imagem repetida foi ignorada/)).toBeVisible();
    await expect(page.getByText(/1 imagem pequena foi deixada de fora/)).toBeVisible();
    const entries = await unzipEntries((await downloadResult(page, "zip")).bytes);
    expect(Object.keys(entries)).toEqual([
      "catálogo ação-imagem-01.jpg",
      "catálogo ação-imagem-02.png",
      "catálogo ação-imagem-03.png",
    ]);
    expect(
      Buffer.from(entries["catálogo ação-imagem-01.jpg"]).equals(Buffer.from(JPEG_64x48)),
    ).toBe(true);
    const alpha = decodePng(entries["catálogo ação-imagem-02.png"]);
    expect([alpha.width, alpha.height, alpha.ch]).toEqual([50, 40, 4]);
    expect(Buffer.from(alpha.px).equals(Buffer.from(makeRgbaPng(50, 40).data))).toBe(true);
    const rl = decodePng(entries["catálogo ação-imagem-03.png"]);
    expect([rl.width, rl.height]).toEqual([40, 36]);
    expect(Array.from(rl.px.subarray(0, 3))).toEqual([255, 0, 0]);
    expect(Array.from(rl.px.subarray(30 * rl.ch, 30 * rl.ch + 3))).toEqual([0, 0, 255]);
  });

  test("desligar 'Ignorar imagens pequenas' inclui o ícone", async ({ page }) => {
    await openTool(page, "extrair-imagens");
    await upload(page, [pdfPayload("icones.pdf", await imagesPdf())]);
    await page.getByLabel(/Ignorar imagens pequenas/).click();
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Imagens4");
    const entries = await unzipEntries((await downloadResult(page, "zip")).bytes);
    const sizes = Object.entries(entries)
      .filter(([n]) => n.endsWith(".png"))
      .map(([, d]) => decodePng(d))
      .map((d) => `${d.width}x${d.height}`);
    expect(sizes).toContain("8x8");
  });

  test("PDF só com texto: mensagem clara, sem erro e sem arquivo", async ({ page }) => {
    await openTool(page, "extrair-imagens");
    await upload(page, [pdfPayload("contrato.pdf", await makePdf(3, "Texto"))]);
    await runTool(page);
    await expect(page.getByRole("heading", { name: "Nenhuma imagem encontrada" })).toBeVisible();
    await expect(page.getByText(/use a ferramenta PDF para JPG/)).toBeVisible();
    await expect(page.getByTestId("download")).toHaveCount(0);
    await expect(page.getByTestId("error")).toHaveCount(0);
  });

  test("uma única imagem baixa direto, sem ZIP", async ({ page }) => {
    const doc = await PDFDocument.create();
    doc.addPage([300, 300]).drawImage(await doc.embedJpg(JPEG_64x48), { x: 0, y: 0 });
    await openTool(page, "extrair-imagens");
    await upload(page, [pdfPayload("foto.pdf", Buffer.from(await doc.save()))]);
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("foto-imagem-01.jpg");
    expect(bytes.equals(Buffer.from(JPEG_64x48))).toBe(true);
  });
});
