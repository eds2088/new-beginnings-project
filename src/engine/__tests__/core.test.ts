import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { loadPdf, looksLikePdf, copyPagesToNew, savePdf } from "@/engine/pdf";
import { parseRangeGroups, parsePageList, formatPageList } from "@/engine/ranges";
import {
  encryptPdf,
  decryptPdf,
  checkPdf,
  requiresPassword,
  optimizeStructure,
} from "@/engine/qpdf";
import { repairDocument } from "@/engine/repair";
import { detectKindFromBytes } from "@/lib/files";
import { makePdf, pageLabels } from "../../../tests/unit/helpers";

describe("ranges", () => {
  it("parses groups", () => {
    expect(parseRangeGroups("1-3, 5, 8-", 10)).toEqual([[1, 2, 3], [5], [8, 9, 10]]);
    expect(parseRangeGroups("2 a 4; ultima", 6)).toEqual([[2, 3, 4], [6]]);
    expect(parsePageList("5,1-2,2", 5)).toEqual([1, 2, 5]);
    expect(formatPageList([1, 2, 3, 5, 7, 8])).toBe("1-3, 5, 7-8");
  });
  it("rejects out of range and garbage", () => {
    expect(() => parseRangeGroups("0-2", 3)).toThrow(/não existe/);
    expect(() => parseRangeGroups("4", 3)).toThrow(/não existe/);
    expect(() => parseRangeGroups("abc", 3)).toThrow(/inválido/);
    expect(() => parseRangeGroups("", 3)).toThrow();
  });
});

describe("file kind detection", () => {
  it("detects by magic bytes, not extension", async () => {
    const pdf = await makePdf(1);
    expect(detectKindFromBytes(pdf.slice(0, 4096), "foto.jpg")).toBe("pdf");
    expect(detectKindFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "x.pdf")).toBe("jpg");
    expect(detectKindFromBytes(new TextEncoder().encode("<!doctype html><p>oi</p>"), "a.txt")).toBe(
      "html",
    );
    expect(detectKindFromBytes(new TextEncoder().encode("olá mundo"), "a.txt")).toBe("txt");
    expect(detectKindFromBytes(new Uint8Array([0, 1, 2, 3]), "a.pdf")).toBe("unknown");
  });
});

describe("pdf core", () => {
  it("loads, copies pages and rejects invalid input", async () => {
    const bytes = await makePdf(4);
    expect(looksLikePdf(bytes)).toBe(true);
    const doc = await loadPdf(bytes);
    const sub = await copyPagesToNew(doc, [3, 0]);
    const out = await savePdf(sub);
    expect(await pageLabels(out)).toEqual(["Pagina 4", "Pagina 1"]);
    await expect(loadPdf(new Uint8Array())).rejects.toThrow(/vazio/);
    await expect(loadPdf(new TextEncoder().encode("hello"))).rejects.toThrow(/não é um PDF/);
    await expect(loadPdf(new TextEncoder().encode("%PDF-1.4 garbage garbage"))).rejects.toThrow();
  });
});

describe("qpdf", () => {
  it("encrypts with AES-256 and decrypts only with the right password", async () => {
    const bytes = await makePdf(2);
    const enc = await encryptPdf(bytes, { userPassword: "s3nh@", allowCopy: false });
    expect(await requiresPassword(enc)).toBe(true);
    const check = await checkPdf(enc, "s3nh@");
    expect(check.report).toMatch(/AESv3/);
    expect(check.report).toMatch(/extract for any purpose: not allowed/);
    await expect(loadPdf(enc)).rejects.toThrow(/protegido por senha/);
    await expect(decryptPdf(enc, "errada")).rejects.toThrow(/Senha incorreta/);
    const dec = await decryptPdf(enc, "s3nh@");
    expect(await requiresPassword(dec)).toBe(false);
    expect(await pageLabels(dec)).toEqual(["Pagina 1", "Pagina 2"]);
  });

  it("optimizes structure without changing content", async () => {
    const bytes = await PDFDocument.create().then(async (d) => {
      const src = await PDFDocument.load(await makePdf(30));
      const pages = await d.copyPages(src, src.getPageIndices());
      pages.forEach((p) => d.addPage(p));
      return d.save({ useObjectStreams: false });
    });
    const opt = await optimizeStructure(bytes);
    expect(opt.length).toBeLessThan(bytes.length);
    expect((await pageLabels(opt)).length).toBe(30);
  });

  it("repairs files with broken xref offsets, missing xref and truncation", async () => {
    const bytes = await PDFDocument.load(await makePdf(3)).then((d) =>
      d.save({ useObjectStreams: false }),
    );
    // Buffer "latin1" é ISO-8859-1 real (TextDecoder("latin1") é windows-1252 e corromperia binários)
    const s = Buffer.from(bytes).toString("latin1");
    const enc = (x: string) => new Uint8Array(Buffer.from(x, "latin1"));
    const variants = {
      shifted: s.replace("%PDF-1.7", "%PDF-1.7\n%lixo-inserido-que-desloca-os-offsets\n"),
      badStartxref: s.replace(/startxref\s+\d+/, "startxref\n999999"),
      noXref: s.slice(0, s.lastIndexOf("xref")),
    };
    for (const [name, v] of Object.entries(variants)) {
      const r = await repairDocument(enc(v));
      expect(await pageLabels(r.bytes), name).toEqual(["Pagina 1", "Pagina 2", "Pagina 3"]);
    }
    await expect(repairDocument(enc("%PDF-1.4\nnada aqui"))).rejects.toThrow(/recuper/);
  });
});
