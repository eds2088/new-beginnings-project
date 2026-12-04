import { expect, test, type Page } from "@playwright/test";
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import {
  downloadResult,
  openTool,
  pdfInfo,
  runTool,
  unzipEntries,
  upload,
  type FilePayload,
} from "./helpers";
import { exifApp1, inspectVisual } from "../../src/engine/__tests__/stamp-fixtures";
import { stripJpegExif } from "../../src/engine/exif";

const CM = 72 / 2.54;
const near = (a: number, b: number, tol = 1) => Math.abs(a - b) <= tol;

/** Imagem gerada no próprio navegador (canvas): gradiente + quadrante superior esquerdo vermelho. */
async function canvasImage(
  page: Page,
  w: number,
  h: number,
  type: "image/jpeg" | "image/png" | "image/webp",
  opts: { quality?: number; transparent?: boolean } = {},
): Promise<Buffer> {
  const dataUrl = await page.evaluate(
    ([w, h, type, q, transparent]) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d")!;
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, "#ffeecc");
      g.addColorStop(1, "#336699");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#d00000";
      ctx.fillRect(0, 0, w / 2, h / 2);
      if (transparent) ctx.clearRect(w / 2, h / 2, w / 2, h / 2);
      return c.toDataURL(type, q);
    },
    [w, h, type, opts.quality ?? 0.92, !!opts.transparent] as const,
  );
  return Buffer.from(dataUrl.split(",")[1], "base64");
}

/** BMP 24 bits (linhas de baixo para cima, alinhadas a 4 bytes). */
function makeBmp(w: number, h: number): Buffer {
  const row = Math.ceil((w * 3) / 4) * 4;
  const buf = Buffer.alloc(54 + row * h);
  buf.write("BM", 0, "latin1");
  buf.writeUInt32LE(buf.length, 2);
  buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(w, 18);
  buf.writeInt32LE(h, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(row * h, 34);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) buf.set([200, 120, 30], 54 + y * row + x * 3); // BGR
  return buf;
}

/** GIF 1×1 mínimo. */
const GIF = Buffer.from("R0lGODlhAQABAIAAAP8AAP///yH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==", "base64");

function img(name: string, mimeType: string, buffer: Buffer): FilePayload {
  return { name, mimeType, buffer };
}

/** Imagens desenhadas em cada página (XObjects): dimensões em pixels, filtro e bytes. */
function pageImages(doc: PDFDocument, i: number) {
  const xo = doc.getPage(i).node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
  return (xo?.values() ?? []).map((ref) => {
    const s = doc.context.lookup(ref) as PDFRawStream;
    return {
      width: Number(s.dict.get(PDFName.of("Width"))?.toString()),
      height: Number(s.dict.get(PDFName.of("Height"))?.toString()),
      filter: s.dict.get(PDFName.of("Filter"))?.toString(),
      smask: s.dict.has(PDFName.of("SMask")),
      bytes: s.contents,
    };
  });
}

test.describe("JPG para PDF", () => {
  test("JPG, PNG e WEBP em um PDF, na ordem escolhida, com página A4 automática @mobile", async ({
    page,
  }) => {
    await openTool(page, "jpg-para-pdf");
    const jpg = await canvasImage(page, 400, 200, "image/jpeg");
    const png = await canvasImage(page, 200, 400, "image/png", { transparent: true });
    const webp = await canvasImage(page, 300, 300, "image/webp");
    await upload(page, [
      img("paisagem.jpg", "image/jpeg", jpg),
      img("retrato ção.png", "image/png", png),
      img("quadrada.webp", "image/webp", webp),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(3);
    // a lista é ordenável: a WEBP sobe para a 2ª posição
    await page.getByRole("button", { name: "Mover quadrada.webp para cima" }).click();
    await expect(page.getByTestId("file-row").nth(1)).toContainText("quadrada.webp");

    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("imagens-em-pdf.pdf");
    const info = await pdfInfo(bytes);
    expect(info.pages).toBe(3);
    // automática: foto deitada → A4 paisagem; quadrada e em pé → A4 retrato
    expect(info.sizes.map((s) => [Math.round(s.width), Math.round(s.height)])).toEqual([
      [842, 595],
      [595, 842],
      [595, 842],
    ]);
    const doc = await PDFDocument.load(bytes);
    const [p1, p2, p3] = [0, 1, 2].map((i) => pageImages(doc, i)[0]);
    // JPG entra sem recompressão: os bytes são os mesmos do arquivo original
    expect(p1.filter).toBe("/DCTDecode");
    expect(Buffer.from(p1.bytes).equals(jpg)).toBe(true);
    // WEBP convertida (JPEG, sem transparência) e PNG com máscara alfa preservada
    expect([p2.width, p2.height, p2.filter]).toEqual([300, 300, "/DCTDecode"]);
    expect([p3.width, p3.height, p3.smask]).toEqual([200, 400, true]);

    // margem pequena (1 cm), imagem centralizada e sem distorção
    const v = await inspectVisual(new Uint8Array(bytes), { images: true });
    const fits = [
      [400, 200],
      [300, 300],
      [200, 400],
    ];
    v.forEach((pg, i) => {
      const b = pg.images[0].bbox;
      const w = b.maxX - b.minX;
      const h = b.maxY - b.minY;
      expect(near(w / h, fits[i][0] / fits[i][1], 0.01)).toBe(true);
      expect(b.minX).toBeGreaterThanOrEqual(CM - 0.5);
      expect(b.minY).toBeGreaterThanOrEqual(CM - 0.5);
      expect(near((b.minX + b.maxX) / 2, pg.vw / 2)).toBe(true);
      expect(near((b.minY + b.maxY) / 2, pg.vh / 2)).toBe(true);
      // encosta na margem em pelo menos um dos lados
      expect(near(w, pg.vw - 2 * CM) || near(h, pg.vh - 2 * CM)).toBe(true);
    });
  });

  test("foto de celular com EXIF Orientation 6 fica em pé, sem recompressão e sem EXIF", async ({
    page,
  }) => {
    await openTool(page, "jpg-para-pdf");
    const raw = await canvasImage(page, 400, 200, "image/jpeg");
    // insere o bloco EXIF (Orientation = 6, "girar 90° no sentido horário") logo após o SOI
    const exif = Buffer.concat([raw.subarray(0, 2), Buffer.from(exifApp1(6)), raw.subarray(2)]);
    await upload(page, [img("IMG_20261117_101500.jpg", "image/jpeg", exif)]);
    await page.getByRole("radio", { name: /^Ajustar à imagem/ }).check();
    await page.getByRole("radio", { name: /^Sem margem/ }).check();
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("IMG_20261117_101500.pdf");
    const info = await pdfInfo(bytes);
    // 400×200 gravada, exibida 200×400 → página 150×300 pt (96 ppp)
    expect(info.sizes).toEqual([{ width: 150, height: 300 }]);

    const doc = await PDFDocument.load(bytes);
    const [im] = pageImages(doc, 0);
    expect([im.width, im.height]).toEqual([400, 200]);
    expect(Buffer.from(im.bytes).equals(Buffer.from(stripJpegExif(new Uint8Array(exif))))).toBe(
      true,
    );
    expect(Buffer.from(im.bytes).equals(raw)).toBe(true);
    expect(Buffer.from(im.bytes).includes(Buffer.from("Exif"))).toBe(false);

    const [pg] = await inspectVisual(new Uint8Array(bytes), { images: true });
    const v = pg.images[0];
    expect([v.bbox.minX, v.bbox.minY, v.bbox.maxX, v.bbox.maxY].map(Math.round)).toEqual([
      0, 0, 150, 300,
    ]);
    // giro horário de 90°: o canto superior esquerdo gravado (u=0, v=1) aparece no topo à direita
    expect(near(v.corners[2][0], 150) && near(v.corners[2][1], 300)).toBe(true);
    // e o canto inferior esquerdo gravado (0,0) aparece no topo à esquerda
    expect(near(v.corners[0][0], 0) && near(v.corners[0][1], 300)).toBe(true);
  });

  test("reduzir fotos grandes: lado maior vai a 2000 px em JPEG; PNG pequeno fica como está", async ({
    page,
  }) => {
    await openTool(page, "jpg-para-pdf");
    const big = await canvasImage(page, 3000, 1500, "image/jpeg", { quality: 0.95 });
    const small = await canvasImage(page, 120, 80, "image/png");
    await upload(page, [
      img("foto grande.jpg", "image/jpeg", big),
      img("print.png", "image/png", small),
    ]);
    await page.getByRole("radio", { name: /^Paisagem/ }).check();
    await page.getByRole("radio", { name: /^Grande/ }).check();
    await page.getByRole("switch", { name: /Reduzir tamanho de fotos de celular/ }).click();
    await runTool(page);
    await expect(
      page.getByTestId("result").getByText("1 imagem foi reduzida para no máximo 2.000 px."),
    ).toBeVisible();
    const { bytes } = await downloadResult(page);
    const info = await pdfInfo(bytes);
    expect(info.sizes.map((s) => [Math.round(s.width), Math.round(s.height)])).toEqual([
      [842, 595],
      [842, 595],
    ]);
    const doc = await PDFDocument.load(bytes);
    const a = pageImages(doc, 0)[0];
    const b = pageImages(doc, 1)[0];
    expect([a.width, a.height, a.filter]).toEqual([2000, 1000, "/DCTDecode"]);
    expect(a.bytes.length).toBeLessThan(big.length);
    expect([b.width, b.height, b.filter]).toEqual([120, 80, "/FlateDecode"]);
    // margem grande (2,5 cm)
    const v = await inspectVisual(new Uint8Array(bytes), { images: true });
    for (const pg of v) {
      const box = pg.images[0].bbox;
      expect(box.minX).toBeGreaterThanOrEqual(2.5 * CM - 0.5);
      expect(box.minY).toBeGreaterThanOrEqual(2.5 * CM - 0.5);
    }
  });

  test("um PDF por imagem (BMP e GIF), em Carta retrato, baixados em ZIP", async ({ page }) => {
    await openTool(page, "jpg-para-pdf");
    await upload(page, [
      img("desenho.bmp", "image/bmp", makeBmp(30, 20)),
      img("animação.gif", "image/gif", GIF),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await page.getByRole("radio", { name: /^Carta/ }).check();
    await page.getByRole("radio", { name: /^Retrato/ }).check();
    await page.getByRole("radio", { name: /^Um PDF para cada imagem/ }).check();
    await runTool(page);
    await expect(
      page.getByTestId("result").getByText("Em GIFs animados, só o primeiro quadro entra no PDF."),
    ).toBeVisible();
    const { bytes } = await downloadResult(page, "zip");
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual(["animação.pdf", "desenho.pdf"]);
    for (const [file, [w, h]] of [
      ["desenho.pdf", [30, 20]],
      ["animação.pdf", [1, 1]],
    ] as const) {
      const info = await pdfInfo(Buffer.from(entries[file]));
      expect(info.pages).toBe(1);
      expect(info.sizes[0]).toEqual({ width: 612, height: 792 });
      const doc = await PDFDocument.load(entries[file]);
      const [im] = pageImages(doc, 0);
      expect([im.width, im.height]).toEqual([w, h]);
    }
  });

  test("imagem corrompida mostra erro com o nome do arquivo", async ({ page }) => {
    await openTool(page, "jpg-para-pdf");
    const broken = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
      Buffer.alloc(200, 7),
    ]);
    await upload(page, [img("quebrada.jpg", "image/jpeg", broken)]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText("quebrada.jpg");
    await expect(page.getByTestId("result")).toHaveCount(0);
  });
});
