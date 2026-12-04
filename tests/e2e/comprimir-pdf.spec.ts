import { expect, test, type Page } from "@playwright/test";
import { deflateSync } from "node:zlib";
import { PDFDocument, PDFName, PDFRawStream, StandardFonts } from "pdf-lib";
import {
  downloadResult,
  makePdf,
  openTool,
  pdfInfo,
  pdfPayload,
  pdfTexts,
  runTool,
  unzipEntries,
  upload,
} from "./helpers";

// ───────────── PNG mínimo (RGB 8 bits) gerado no Node ─────────────

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Degradê com ruído (simula uma foto/digitalização); com `alpha`, grava RGBA. */
function noisyGradientPng(w: number, h: number, seed = 7, alpha = false): Buffer {
  let s = seed;
  const rnd = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const ch = alpha ? 4 : 3;
  const row = 1 + w * ch;
  const raw = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    raw[y * row] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * row + 1 + x * ch;
      const n = () => Math.floor((rnd() - 0.5) * 24);
      raw[o] = Math.max(0, Math.min(255, Math.round((x / w) * 200) + 30 + n()));
      raw[o + 1] = Math.max(0, Math.min(255, Math.round((y / h) * 180) + 40 + n()));
      raw[o + 2] = Math.max(0, Math.min(255, 140 + n()));
      if (alpha) raw[o + 3] = x < 40 ? 0 : 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bits
  ihdr[9] = alpha ? 6 : 2; // RGBA / RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

let photoCache: Buffer | null = null;

/** PDF de 2 páginas: foto grande (PNG → Flate) + texto; a 2ª página só com texto. */
async function photoPdf(): Promise<Buffer> {
  if (photoCache) return photoCache;
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const img = await doc.embedPng(noisyGradientPng(2000, 1500));
  const p1 = doc.addPage([595, 842]);
  p1.drawText("Laudo com foto", { x: 72, y: 760, size: 24, font });
  p1.drawImage(img, { x: 48, y: 300, width: 500, height: 375 });
  const p2 = doc.addPage([595, 842]);
  p2.drawText("Segunda pagina", { x: 72, y: 760, size: 24, font });
  photoCache = Buffer.from(await doc.save());
  return photoCache;
}

/** PDF de 1 página com uma imagem grande com canal alfa (fica com /SMask). */
async function alphaPdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const img = await doc.embedPng(noisyGradientPng(1400, 1000, 11, true));
  const p = doc.addPage([595, 842]);
  p.drawText("Imagem com transparencia", { x: 72, y: 760, size: 24, font });
  p.drawImage(img, { x: 48, y: 300, width: 500, height: 357 });
  return Buffer.from(await doc.save());
}

/** Filtros das imagens do PDF (ex.: ["DCTDecode"]). */
async function imageFilters(bytes: Buffer): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  const out: string[] = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    if (obj.dict.get(PDFName.of("Subtype"))?.toString() !== "/Image") continue;
    out.push(String(obj.dict.get(PDFName.of("Filter"))).replace("/", ""));
  }
  return out;
}

/** Sem locale UTF-8 o Chromium troca nomes de download com acento por "download". */
const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");

const radio = (page: Page, name: RegExp) => page.getByRole("radio", { name }).check();

test.describe("Comprimir PDF", () => {
  test("Recomendado reduz um PDF com foto em mais de 30% e mantém páginas e texto @mobile", async ({
    page,
  }) => {
    const original = await photoPdf();
    expect(original.length).toBeGreaterThan(2_000_000);
    await openTool(page, "comprimir-pdf");
    await upload(page, [pdfPayload("relatório de obra.pdf", original)]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    await expect(page.getByRole("radio", { name: /^Recomendado/ })).toBeChecked();
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    await expect(page.getByTitle("relatório de obra-comprimido.pdf")).toBeVisible();
    if (UTF8_LOCALE) expect(name).toBe("relatório de obra-comprimido.pdf");
    expect(bytes.length).toBeLessThan(original.length * 0.7);
    const info = await pdfInfo(bytes);
    expect(info.pages).toBe(2);
    expect(await pdfTexts(bytes)).toEqual(["Laudo com foto", "Segunda pagina"]);
    expect(await imageFilters(bytes)).toEqual(["DCTDecode"]);
    const stats = page.getByTestId("result-stats");
    await expect(stats).toContainText("Redução");
    await expect(stats).toContainText("Imagens recomprimidas1 de 1");
    await expect(page.getByRole("heading", { name: /PDF comprimido: \d+% menor/ })).toBeVisible();
  });

  test("PDF só com texto: devolve o arquivo original com aviso de já otimizado", async ({
    page,
  }) => {
    const original = await makePdf(3, "Texto");
    await openTool(page, "comprimir-pdf");
    await upload(page, [pdfPayload("declaração.pdf", original)]);
    await runTool(page);
    await expect(page.getByText(/já estava otimizado/).first()).toBeVisible();
    const { name, bytes } = await downloadResult(page);
    await expect(page.getByTitle("declaração.pdf")).toBeVisible();
    if (UTF8_LOCALE) expect(name).toBe("declaração.pdf");
    expect(bytes.equals(original)).toBe(true);
    await expect(page.getByTestId("result-stats")).toContainText("Redução0%");
  });

  test("meta de tamanho: fica abaixo de 1 MB e informa o nível usado", async ({ page }) => {
    const original = await photoPdf();
    await openTool(page, "comprimir-pdf");
    await upload(page, [pdfPayload("inscricao.pdf", original)]);
    await radio(page, /^Ficar abaixo de um tamanho/);
    await radio(page, /^1 MB/);
    await expect(page.getByTestId("options")).toContainText("Seu arquivo tem");
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("inscricao-comprimido.pdf");
    expect(bytes.length).toBeLessThanOrEqual(1_000_000);
    expect((await pdfInfo(bytes)).pages).toBe(2);
    expect((await pdfTexts(bytes))[0]).toBe("Laudo com foto");
    const stats = page.getByTestId("result-stats");
    await expect(stats).toContainText("Meta: abaixo de 1 MBalcançada");
    await expect(stats).toContainText("Nível usado");
  });

  test("meta impossível sem rasterizar: resultado honesto com o menor tamanho alcançado", async ({
    page,
  }) => {
    // imagem com transparência (SMask) não é recomprimida: sem rasterizar, não há como chegar a 1 MB
    const original = await alphaPdf();
    expect(original.length).toBeGreaterThan(1_500_000);
    await openTool(page, "comprimir-pdf");
    await upload(page, [pdfPayload("apostila.pdf", original)]);
    await radio(page, /^Ficar abaixo de um tamanho/);
    await radio(page, /^1 MB/);
    await runTool(page);
    await expect(
      page.getByRole("heading", { name: /Não deu para ficar abaixo de 1 MB/ }),
    ).toBeVisible();
    await expect(page.getByText(/menor tamanho alcançado foi/).first()).toBeVisible();
    await expect(page.getByTestId("result-stats")).toContainText(
      "Meta: abaixo de 1 MBnão alcançada",
    );
    const { bytes } = await downloadResult(page);
    expect((await pdfInfo(bytes)).pages).toBe(1);
    expect((await pdfTexts(bytes))[0]).toBe("Imagem com transparencia");
  });

  test("Extremo: avisa antes e transforma as páginas em imagem (sem texto selecionável)", async ({
    page,
  }) => {
    const original = await photoPdf();
    await openTool(page, "comprimir-pdf");
    await upload(page, [pdfPayload("scan.pdf", original)]);
    await radio(page, /^Extremo/);
    await expect(page.getByTestId("extremo-warning")).toContainText(
      "texto deixa de ser selecionável",
    );
    await runTool(page);
    await expect(page.getByText(/texto deixou de ser selecionável/).first()).toBeVisible();
    const { bytes } = await downloadResult(page);
    expect(bytes.length).toBeLessThan(original.length * 0.3);
    const info = await pdfInfo(bytes);
    expect(info.pages).toBe(2);
    expect(info.sizes.map((s) => [Math.round(s.width), Math.round(s.height)])).toEqual([
      [595, 842],
      [595, 842],
    ]);
    expect(await pdfTexts(bytes)).toEqual(["", ""]);
  });

  test("Leve (sem perda): compressão estrutural reduz e mantém o texto idêntico", async ({
    page,
  }) => {
    // PDF de 150 páginas sem object streams nem compressão de conteúdo: só a estrutura muda
    const doc = await PDFDocument.load(await makePdf(150, "Clausula"));
    const original = Buffer.from(await doc.save({ useObjectStreams: false }));
    await openTool(page, "comprimir-pdf");
    await upload(page, [pdfPayload("regulamento.pdf", original)]);
    await radio(page, /^Leve/);
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("regulamento-comprimido.pdf");
    expect(bytes.length).toBeLessThan(original.length * 0.9);
    const texts = await pdfTexts(bytes);
    expect(texts).toHaveLength(150);
    expect(texts[149]).toBe("Clausula 150");
  });

  test("lote: comprime vários PDFs e entrega um ZIP com os nomes certos", async ({ page }) => {
    const text = await makePdf(2, "Recibo");
    await openTool(page, "comprimir-pdf");
    await upload(page, [
      pdfPayload("foto.pdf", await photoPdf()),
      pdfPayload("recibo-ção.pdf", text),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Arquivos2");
    const { name, bytes } = await downloadResult(page, "zip");
    expect(name).toMatch(/\.zip$/);
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual(["foto-comprimido.pdf", "recibo-ção.pdf"]);
    expect(await pdfTexts(Buffer.from(entries["foto-comprimido.pdf"]))).toEqual([
      "Laudo com foto",
      "Segunda pagina",
    ]);
    expect(Buffer.from(entries["recibo-ção.pdf"]).equals(text)).toBe(true);
    await expect(page.getByText(/recibo-ção\.pdf: .*já estava otimizado/)).toBeVisible();
  });
});
