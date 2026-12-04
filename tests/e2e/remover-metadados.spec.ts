import { expect, test } from "@playwright/test";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import {
  RICH,
  exifPhotoPdf,
  richPdf,
  simplePdf,
} from "../../src/engine/__tests__/inspect-fixtures";
import {
  downloadResult,
  openTool,
  pdfInfo,
  pdfPayload,
  pdfTexts,
  runTool,
  unzipEntries,
  upload,
} from "./helpers";

/** Sem locale UTF-8 o Chromium troca nomes de download com acento por "download". */
const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");

/** Texto de todos os objetos do PDF (inclusive órfãos e dentro de object streams). */
async function allObjectsText(bytes: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const parts: string[] = [];
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    if (o instanceof PDFRawStream) {
      parts.push(o.dict.toString());
      try {
        parts.push(Buffer.from(decodePDFRawStream(o).decode()).toString("latin1"));
      } catch {
        parts.push(Buffer.from(o.contents).toString("latin1"));
      }
    } else parts.push(o.toString());
  }
  return parts.join("\n");
}

async function structure(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const infoRef = doc.context.trailerInfo.Info;
  const catalog = doc.catalog;
  const annots = doc.getPages().flatMap((p) => {
    const a = p.node.lookup(PDFName.of("Annots"));
    if (!(a instanceof PDFArray)) return [];
    return a.asArray().map((r) => {
      const d = doc.context.lookup(r);
      return d instanceof PDFDict ? String(d.get(PDFName.of("Subtype"))).replace("/", "") : "?";
    });
  });
  return {
    hasInfo: infoRef !== undefined,
    hasMetadata: catalog.get(PDFName.of("Metadata")) !== undefined,
    hasOutlines: catalog.get(PDFName.of("Outlines")) !== undefined,
    annots,
  };
}

test.describe("Remover metadados", () => {
  test("mostra os metadados atuais e entrega o PDF sem Info nem XMP @mobile", async ({ page }) => {
    const input = Buffer.from(await richPdf());
    await openTool(page, "remover-metadados");
    await upload(page, [pdfPayload("relatório ação.pdf", input)]);
    const current = page.getByTestId("current-metadata");
    await expect(current).toContainText(RICH.title);
    await expect(current).toContainText(RICH.author);
    await expect(current).toContainText("Gerador Interno 2.0");
    await expect(current).toContainText("12/03/2024 às 17:05:09 (UTC)");
    await expect(current).toContainText("Empresa Fictícia Ltda.");
    await expect(current).toContainText("1 anexo");
    await expect(current).toContainText("JavaScript");
    await runTool(page);
    await expect(page.getByRole("heading", { name: "Metadados removidos" })).toBeVisible();
    await expect(page.getByTitle("relatório ação-sem-metadados.pdf")).toBeVisible();
    const { name, bytes } = await downloadResult(page);
    if (UTF8_LOCALE) expect(name).toBe("relatório ação-sem-metadados.pdf");

    const s = await structure(bytes);
    expect(s.hasInfo).toBe(false);
    expect(s.hasMetadata).toBe(false);
    const raw = await allObjectsText(bytes);
    for (const leak of [
      "Gerador Interno",
      "pdfaid",
      "/Author",
      "/Producer",
      "/CreationDate",
      "/ModDate",
    ])
      expect(raw, leak).not.toContain(leak);
    const info = await pdfInfo(bytes);
    expect(info.pages).toBe(6);
    expect(info.title).toBeUndefined();
    expect(info.author).toBeUndefined();
    expect((await pdfTexts(bytes))[0]).toContain("Pagina 1");
    // sem as opções extras, comentários e marcadores continuam
    expect(s.annots).toContain("Text");
    expect(s.hasOutlines).toBe(true);
  });

  test("opções: anexos, JavaScript, comentários e marcadores também saem", async ({ page }) => {
    await openTool(page, "remover-metadados");
    await upload(page, [pdfPayload("completo.pdf", Buffer.from(await richPdf()))]);
    await expect(page.getByTestId("current-metadata")).toContainText(RICH.title);
    for (const label of ["Anexos", "JavaScript", "Anotações e comentários", "Marcadores (sumário)"])
      await page
        .getByRole("switch", { name: new RegExp(`^${label.replace(/[()]/g, "\\$&")}`) })
        .click();
    await runTool(page);
    const stats = page.getByTestId("result-stats");
    await expect(stats).toContainText("Anexos removidos1");
    await expect(stats).toContainText("Comentários removidos3");
    await expect(stats).toContainText("Marcadoresremovidos");
    const { bytes } = await downloadResult(page);
    const s = await structure(bytes);
    expect(s.hasOutlines).toBe(false);
    expect(s.annots).not.toContain("Text");
    expect(s.annots).not.toContain("Highlight");
    expect(s.annots).toContain("Link");
    expect(s.annots).toContain("Widget");
    const raw = await allObjectsText(bytes);
    expect(raw).not.toContain("app.alert");
    expect(raw).not.toContain("this.print");
    expect(raw).not.toContain("EmbeddedFiles");
    expect((await pdfInfo(bytes)).pages).toBe(6);
  });

  test("EXIF das fotos (GPS) sai sem recomprimir a imagem", async ({ page }) => {
    const input = Buffer.from(await exifPhotoPdf());
    expect(await allObjectsText(input)).toContain("GPS -23.5505");
    await openTool(page, "remover-metadados");
    await upload(page, [pdfPayload("foto.pdf", input)]);
    await expect(page.getByTestId("current-metadata")).toContainText("1 foto com dados EXIF");
    await expect(page.getByRole("switch", { name: /^Dados EXIF das fotos/ })).toBeChecked();
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Fotos sem EXIF1");
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("foto-sem-metadados.pdf");
    const raw = await allObjectsText(bytes);
    expect(raw).not.toContain("GPS");
    expect(raw).not.toContain("Foto da obra");
  });

  test("lote: vários PDFs num ZIP, todos limpos", async ({ page }) => {
    await openTool(page, "remover-metadados");
    await upload(page, [
      pdfPayload("contrato.pdf", Buffer.from(await simplePdf(2, "Contrato de locação"))),
      pdfPayload("edital.pdf", Buffer.from(await simplePdf(200, "Edital nº 3"))),
    ]);
    await expect(page.getByTestId("file-row")).toHaveCount(2);
    await expect(page.getByTestId("current-metadata")).toContainText("e mais 1 arquivo");
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Arquivos2");
    const { bytes } = await downloadResult(page, "zip");
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual([
      "contrato-sem-metadados.pdf",
      "edital-sem-metadados.pdf",
    ]);
    for (const [n, b] of Object.entries(entries)) {
      const s = await structure(b);
      expect(s.hasInfo, n).toBe(false);
    }
    expect((await pdfInfo(Buffer.from(entries["edital-sem-metadados.pdf"]))).pages).toBe(200);
  });
});
