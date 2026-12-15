import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName, PDFDict } from "pdf-lib";
import { mergePdfs } from "@/engine/merge";
import { encryptPdf } from "@/engine/qpdf";
import { makePdf, pageLabels } from "../../../tests/unit/helpers";

describe("mergePdfs", () => {
  it("merges in the given order and supports page subsets", async () => {
    const a = await makePdf(2, { label: "A" });
    const b = await makePdf(3, { label: "B" });
    const r = await mergePdfs([
      { bytes: b, name: "b.pdf", pages: [3, 1] },
      { bytes: a, name: "a.pdf" },
    ]);
    expect(r.pageCount).toBe(4);
    expect(await pageLabels(r.bytes)).toEqual(["B 3", "B 1", "A 1", "A 2"]);
    expect(r.starts).toEqual([0, 2]);
  });

  it("pads odd files for duplex printing and adds bookmarks", async () => {
    const a = await makePdf(1, { label: "A" });
    const b = await makePdf(2, { label: "B" });
    const r = await mergePdfs(
      [
        { bytes: a, name: "Contrato assinado.pdf" },
        { bytes: b, name: "Anexo.pdf" },
      ],
      { padOddForDuplex: true, bookmarks: true },
    );
    expect(r.pageCount).toBe(4);
    expect(await pageLabels(r.bytes)).toEqual(["A 1", "", "B 1", "B 2"]);
    const doc = await PDFDocument.load(r.bytes);
    const outlines = doc.catalog.lookup(PDFName.of("Outlines"), PDFDict);
    const first = outlines.lookup(PDFName.of("First"), PDFDict);
    expect(first.lookup(PDFName.of("Title"))?.toString()).toContain("FEFF"); // UTF-16 com BOM
  });

  it("rejects encrypted and invalid inputs with friendly errors", async () => {
    const enc = await encryptPdf(await makePdf(1), { userPassword: "x" });
    await expect(
      mergePdfs([
        { bytes: enc, name: "fatura.pdf" },
        { bytes: await makePdf(1), name: "b.pdf" },
      ]),
    ).rejects.toThrow(/fatura\.pdf.*protegido/);
    await expect(
      mergePdfs([{ bytes: new TextEncoder().encode("oi"), name: "x.pdf" }]),
    ).rejects.toThrow(/não é um PDF/);
  });

  it("handles a 300-page merge", async () => {
    const big = await makePdf(150);
    const r = await mergePdfs([
      { bytes: big, name: "1.pdf" },
      { bytes: big, name: "2.pdf" },
    ]);
    expect(r.pageCount).toBe(300);
  });
});
