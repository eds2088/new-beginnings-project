import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { describeInfo, readMetadata, remainingMetadata, stripMetadata } from "@/engine/metadata";
import { inspectPdf } from "@/engine/inspect";
import { encryptPdf } from "@/engine/qpdf";
import { RICH, exifPhotoPdf as photoPdf, richPdf, simplePdf } from "./inspect-fixtures";
import { pageLabels } from "../../../tests/unit/helpers";

/** Texto de TODOS os objetos do arquivo (inclusive órfãos e dentro de object streams), descomprimido. */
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

function jpegStreams(doc: PDFDocument): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (const [, o] of doc.context.enumerateIndirectObjects())
    if (o instanceof PDFRawStream && String(o.dict.get(PDFName.of("Filter"))) === "/DCTDecode")
      out.push(o.contents);
  return out;
}

describe("readMetadata", () => {
  it("mostra o que há no arquivo", async () => {
    const m = await readMetadata(await richPdf());
    expect(m.info.title).toBe(RICH.title);
    expect(m.info.author).toBe(RICH.author);
    expect(m.attachments).toBe(1);
    expect(m.javascript).toBe(true);
    expect(m.comments).toBe(3); // 2 notas + 1 destaque (link e campos não contam)
    expect(m.bookmarks).toBe(true);
    expect(m.xmpStreams).toBe(2); // catálogo + página
    const rows = describeInfo(m.info);
    expect(rows.find((r) => r.label === "Autor")?.value).toBe(RICH.author);
    expect(rows.find((r) => r.label === "Company")?.value).toBe(RICH.company);
    expect(rows.find((r) => r.label === "Criado em")?.value).toBe("12/03/2024 às 17:05:09 (UTC)");
  });
});

describe("stripMetadata", () => {
  it("remove Info e XMP (sem o pdf-lib regravar Producer/ModDate) e preserva o conteúdo", async () => {
    const input = await richPdf();
    const r = await stripMetadata(input);
    const left = await remainingMetadata(r.bytes);
    expect(left.infoKeys).toEqual([]);
    expect(left.producer).toBeNull();
    expect(left.catalogMetadata).toBe(false);
    expect(left.anyMetadata).toBe(false);
    expect(r.removed.infoFields).toBeGreaterThanOrEqual(9);
    expect(r.removed.xmpStreams).toBe(2);
    expect(r.removed.pieceInfo).toBe(1);
    // nenhum resquício textual dos metadados no arquivo (nem objetos órfãos)
    const raw = await allObjectsText(r.bytes);
    expect(await allObjectsText(input)).toContain("pdfaid");
    expect(raw).not.toContain("pdfaid");
    expect(raw).not.toContain("Gerador Interno");
    expect(raw).not.toMatch(/\/Producer|\/Author|\/CreationDate|\/ModDate|\/PieceInfo/);
    // sem as opções, anexos/JS/comentários/marcadores ficam
    const after = await inspectPdf(r.bytes);
    expect(after.pages.count).toBe(6);
    expect(after.attachments.count).toBe(1);
    expect(after.javascript.present).toBe(true);
    expect(after.annotations.bySubtype.Text).toBe(2);
    expect(after.bookmarks).toBe(2);
    expect(after.forms.fields).toBe(8);
    expect(after.integrity.verdict).toBe("ok");
    expect((await pageLabels(r.bytes))[0]).toContain("Pagina 1");
  });

  it("opções: anexos, JavaScript, comentários e marcadores", async () => {
    const r = await stripMetadata(await richPdf(), {
      attachments: true,
      javascript: true,
      comments: true,
      bookmarks: true,
    });
    expect(r.removed).toMatchObject({ attachments: 1, comments: 3, bookmarks: true });
    expect(r.removed.javascript).toBeGreaterThanOrEqual(2);
    const after = await inspectPdf(r.bytes);
    expect(after.attachments.count).toBe(0);
    expect(after.javascript.present).toBe(false);
    expect(after.annotations.bySubtype.Text).toBeUndefined();
    expect(after.annotations.bySubtype.Highlight).toBeUndefined();
    expect(after.annotations.bySubtype.Link).toBe(1); // links ficam
    expect(after.forms.fields).toBe(8); // campos ficam
    expect(after.bookmarks).toBe(0);
    expect(after.pages.count).toBe(6);
    const raw = await allObjectsText(r.bytes);
    expect(raw).not.toContain("app.alert");
    expect(raw).not.toContain("this.print");
    expect(raw).not.toMatch(/\/EmbeddedFiles|\/Outlines/);
  });

  it("remove EXIF de dentro das fotos sem recomprimir", async () => {
    const input = await photoPdf();
    expect(await allObjectsText(input)).toContain("GPS -23.5505");
    const keep = await stripMetadata(input);
    expect(await allObjectsText(keep.bytes)).toContain("GPS -23.5505");
    const r = await stripMetadata(input, { exif: true });
    expect(r.removed.exifImages).toBe(1);
    const raw = await allObjectsText(r.bytes);
    expect(raw).not.toContain("GPS");
    expect(raw).not.toContain("Foto da obra");
    const doc = await PDFDocument.load(r.bytes);
    const [jpg] = jpegStreams(doc);
    expect(jpg[0]).toBe(0xff);
    expect(jpg[1]).toBe(0xd8);
    expect(jpg[2]).toBe(0xff);
    expect(jpg[3]).toBe(0xe0); // APP0 (JFIF) mantido
  });

  it("200 páginas com acentos no título", async () => {
    const r = await stripMetadata(await simplePdf(200, "Edital nº 3 — ação"));
    expect(r.pageCount).toBe(200);
    expect((await remainingMetadata(r.bytes)).infoKeys).toEqual([]);
    expect((await PDFDocument.load(r.bytes)).getPageCount()).toBe(200);
  });

  it("erros amigáveis: protegido, vazio, não-PDF", async () => {
    const enc = await encryptPdf(await simplePdf(1), { userPassword: "senha" });
    await expect(stripMetadata(enc)).rejects.toMatchObject({ code: "ENCRYPTED_PDF" });
    await expect(stripMetadata(new Uint8Array())).rejects.toMatchObject({ code: "EMPTY_FILE" });
    await expect(stripMetadata(new TextEncoder().encode("oi"))).rejects.toMatchObject({
      code: "NOT_PDF",
    });
  });
});
