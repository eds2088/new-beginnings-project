import { expect, type Page } from "@playwright/test";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { fileURLToPath } from "node:url";

export const STD_FONTS = fileURLToPath(
  new URL("../../node_modules/pdfjs-dist/standard_fonts/", import.meta.url),
);

export interface FilePayload {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

/** PDF com N páginas e o texto "<label> i" em cada uma. */
export async function makePdf(
  pages: number,
  label = "Pagina",
  size: [number, number] = [595, 842],
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const p = doc.addPage(size);
    p.drawText(`${label} ${i}`, {
      x: 72,
      y: p.getHeight() - 100,
      size: 24,
      font,
      color: rgb(0, 0, 0),
    });
  }
  return Buffer.from(await doc.save());
}

export function pdfPayload(name: string, buffer: Buffer): FilePayload {
  return { name, mimeType: "application/pdf", buffer };
}

/** Abre a ferramenta e envia arquivos pelo input. */
export async function openTool(page: Page, id: string): Promise<void> {
  await page.goto(`/${id}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

export async function upload(page: Page, files: FilePayload[]): Promise<void> {
  const input = page.getByTestId("file-input").first();
  await input.setInputFiles(files);
}

/** Clica no botão principal e espera o painel de resultado. */
export async function runTool(page: Page): Promise<void> {
  await page.getByTestId("run").click();
  await expect(page.getByTestId("result")).toBeVisible({ timeout: 110_000 });
}

/** Baixa o arquivo único (ou o ZIP) do resultado e retorna os bytes e o nome sugerido. */
export async function downloadResult(
  page: Page,
  which: "single" | "zip" | number = "single",
): Promise<{ name: string; bytes: Buffer }> {
  const testId =
    which === "single" ? "download" : which === "zip" ? "download-zip" : `download-${which}`;
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId(testId).click()]);
  const stream = await dl.createReadStream();
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.from(c));
  return { name: dl.suggestedFilename(), bytes: Buffer.concat(chunks) };
}

/** Texto de cada página (pdf.js no Node). */
export async function pdfTexts(bytes: Buffer | Uint8Array, password?: string): Promise<string[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(bytes),
    password,
    standardFontDataUrl: STD_FONTS,
  });
  const doc = await task.promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    out.push(
      tc.items
        .map((it) => ("str" in it ? it.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim(),
    );
  }
  await task.destroy();
  return out;
}

export async function pdfInfo(bytes: Buffer | Uint8Array) {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return {
    pages: doc.getPageCount(),
    encrypted: doc.isEncrypted,
    sizes: doc.getPages().map((p) => p.getSize()),
    rotations: doc.getPages().map((p) => p.getRotation().angle),
    title: doc.getTitle(),
    author: doc.getAuthor(),
  };
}

/** Lista entradas de um ZIP (fflate no Node). */
export async function unzipEntries(bytes: Buffer): Promise<Record<string, Uint8Array>> {
  const { unzipSync } = await import("fflate");
  return unzipSync(new Uint8Array(bytes));
}
