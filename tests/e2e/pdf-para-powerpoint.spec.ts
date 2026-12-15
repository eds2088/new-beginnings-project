import { expect, test } from "@playwright/test";
import { strFromU8 } from "fflate";
import {
  downloadResult,
  makePdf,
  openTool,
  pdfPayload,
  runTool,
  unzipEntries,
  upload,
} from "./helpers";
import { makeScannedLikePdf } from "../../src/engine/__tests__/office-fixtures";

const EMU = 914400;

/** Largura e altura de um JPEG (marcador SOF). */
function jpegSize(b: Uint8Array): { width: number; height: number } {
  expect(b[0]).toBe(0xff);
  expect(b[1]).toBe(0xd8);
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = b[i + 1];
    const len = (b[i + 2] << 8) | b[i + 3];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { height: (b[i + 5] << 8) | b[i + 6], width: (b[i + 7] << 8) | b[i + 8] };
    i += 2 + len;
  }
  throw new Error("JPEG sem SOF");
}

async function inspect(bytes: Buffer) {
  const files = await unzipEntries(bytes);
  const names = Object.keys(files);
  const slides = names.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  const media = names.filter((n) => /^ppt\/media\/.+\.(jpe?g|png)$/i.test(n)).sort();
  const pres = strFromU8(files["ppt/presentation.xml"]);
  const sz = /<p:sldSz cx="(\d+)" cy="(\d+)"/.exec(pres)!;
  const notes = (i: number) => {
    const f = files[`ppt/notesSlides/notesSlide${i}.xml`];
    return f ? strFromU8(f) : "";
  };
  return {
    files,
    slides,
    media,
    size: { w: Number(sz[1]) / EMU, h: Number(sz[2]) / EMU },
    notes,
  };
}

test.describe("PDF para PowerPoint", () => {
  test("cada página vira um slide-imagem com o texto nas anotações @mobile", async ({ page }) => {
    await openTool(page, "pdf-para-powerpoint");
    await upload(page, [pdfPayload("apresentacao.pdf", await makePdf(3, "Slide numero"))]);
    await expect(page.getByTestId("engine-choice")).toHaveCount(0);
    await expect(page.getByText(/o texto dos slides não é editável/)).toBeVisible();
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Slides");
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("apresentacao.pptx");
    const r = await inspect(bytes);
    expect(r.slides).toHaveLength(3);
    expect(r.media).toHaveLength(3);
    // slide com a proporção A4 retrato (595 × 842 pt)
    expect(r.size.w).toBeCloseTo(595 / 72, 2);
    expect(r.size.h).toBeCloseTo(842 / 72, 2);
    // imagens em 150 DPI
    const img = jpegSize(r.files[r.media[0]]);
    expect(img.width).toBe(Math.floor((595 * 150) / 72));
    expect(img.height).toBe(Math.floor((842 * 150) / 72));
    expect(r.notes(1)).toContain("Slide numero 1");
    expect(r.notes(3)).toContain("Slide numero 3");
  });

  test("qualidade alta e sem anotações", async ({ page }) => {
    await openTool(page, "pdf-para-powerpoint");
    await upload(page, [pdfPayload("paisagem.pdf", await makePdf(2, "Paisagem", [842, 595]))]);
    await page.getByRole("radio", { name: /Alta \(200 DPI\)/ }).check();
    await page.getByRole("switch", { name: /texto de cada página nas anotações/ }).click();
    await runTool(page);
    const r = await inspect((await downloadResult(page)).bytes);
    expect(r.slides).toHaveLength(2);
    expect(r.size.w).toBeCloseTo(842 / 72, 2);
    expect(r.size.h).toBeCloseTo(595 / 72, 2);
    const img = jpegSize(r.files[r.media[0]]);
    expect(img.width).toBe(Math.floor((842 * 200) / 72));
    expect(r.notes(1)).not.toContain("Paisagem");
  });

  test("PDF digitalizado converte e avisa que as anotações ficaram vazias", async ({ page }) => {
    await openTool(page, "pdf-para-powerpoint");
    await upload(page, [pdfPayload("scan.pdf", Buffer.from(await makeScannedLikePdf(2)))]);
    await runTool(page);
    await expect(page.getByTestId("result")).toContainText("OCR em PDF");
    const r = await inspect((await downloadResult(page)).bytes);
    expect(r.slides).toHaveLength(2);
    expect(r.media).toHaveLength(2);
  });
});
