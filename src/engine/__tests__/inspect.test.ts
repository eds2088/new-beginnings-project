import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import {
  encryptionMethod,
  formatPdfDate,
  formatReport,
  inspectPdf,
  paperName,
  parseCheck,
  parsePdfDate,
  xmpClaims,
} from "@/engine/inspect";
import { encryptPdf } from "@/engine/qpdf";
import { RICH, richPdf, simplePdf } from "./inspect-fixtures";

describe("datas do PDF", () => {
  it("lê o formato completo com fuso e formata em pt-BR sem converter o fuso", () => {
    const d = parsePdfDate("D:20240312140509-03'00'");
    expect(d).toMatchObject({
      year: 2024,
      month: 3,
      day: 12,
      hour: 14,
      minute: 5,
      second: 9,
      offsetMinutes: -180,
    });
    expect(d!.date.toISOString()).toBe("2024-03-12T17:05:09.000Z");
    expect(formatPdfDate(d)).toBe("12/03/2024 às 14:05:09 (UTC−03:00)");
  });
  it("aceita variações: Z, sem apóstrofo, só o ano, sem D:", () => {
    expect(formatPdfDate(parsePdfDate("D:20240101120000Z"))).toBe("01/01/2024 às 12:00:00 (UTC)");
    expect(parsePdfDate("D:20240101120000+0530")!.offsetMinutes).toBe(330);
    expect(parsePdfDate("D:2023")).toMatchObject({ year: 2023, month: 1, day: 1 });
    expect(formatPdfDate(parsePdfDate("20231231235959"))).toBe(
      "31/12/2023 às 23:59:59 (fuso não informado)",
    );
  });
  it("rejeita datas inválidas", () => {
    expect(parsePdfDate("")).toBeNull();
    expect(parsePdfDate("ontem")).toBeNull();
    expect(parsePdfDate("D:20241399")).toBeNull();
    expect(formatPdfDate(null)).toBe("—");
  });
});

describe("formatos de papel", () => {
  it("reconhece A4, Carta e Ofício com tolerância, em qualquer orientação", () => {
    expect(paperName(210, 297)).toBe("A4");
    expect(paperName(297.5, 209)).toBe("A4");
    expect(paperName(215.9, 279.4)).toBe("Carta");
    expect(paperName(216, 330)).toBe("Ofício (216 × 330 mm)");
    expect(paperName(215.9, 355.6)).toMatch(/Legal/);
    expect(paperName(100, 100)).toBe("Personalizado");
    expect(paperName(205, 297)).toBe("Personalizado"); // fora da tolerância de 3 mm
  });
});

describe("saídas do qpdf", () => {
  it("identifica o método de criptografia", () => {
    expect(encryptionMethod("R = 6\nstream encryption method: AESv3")).toBe("AES-256");
    expect(encryptionMethod("R = 4\nstream encryption method: AESv2")).toBe("AES-128");
    expect(encryptionMethod("R = 2\nstream encryption method: RC4")).toMatch(/40 bits/);
  });
  it("interpreta o --check", () => {
    const ok = parseCheck(
      0,
      "checking /in.pdf\nPDF Version: 1.7\nFile is not encrypted\nFile is not linearized\nNo syntax or stream encoding errors found; the file may still contain\nerrors that qpdf cannot detect",
      "",
    );
    expect(ok).toMatchObject({ verdict: "ok", messages: [], linearized: false });
    const warn = parseCheck(3, "checking /in.pdf", "WARNING: /in.pdf: file is damaged");
    expect(warn.verdict).toBe("warnings");
    expect(warn.messages[0]).toMatch(/damaged/);
    expect(parseCheck(2, "", "threads.js: /in.pdf (offset 9): expected n n obj").verdict).toBe(
      "errors",
    );
  });
  it("lê a declaração PDF/A e PDF/UA do XMP (atributo ou elemento)", () => {
    expect(xmpClaims('<x pdfaid:part="1" pdfaid:conformance="A"/>')).toEqual({
      pdfa: "PDF/A-1a",
      pdfua: null,
    });
    expect(
      xmpClaims(
        "<pdfaid:part>3</pdfaid:part><pdfaid:conformance>U</pdfaid:conformance><pdfuaid:part>1</pdfuaid:part>",
      ),
    ).toEqual({ pdfa: "PDF/A-3u", pdfua: "PDF/UA-1" });
    expect(xmpClaims("<rdf:RDF/>")).toEqual({ pdfa: null, pdfua: null });
  });
});

describe("inspectPdf", () => {
  it("relatório completo de um PDF com tudo", async () => {
    const r = await inspectPdf(await richPdf());
    expect(r.headerVersion).toBe("1.7");
    expect(r.infoReadable).toBe(true);
    expect(r.info).toMatchObject({
      title: RICH.title,
      author: RICH.author,
      subject: RICH.subject,
      keywords: "orçamento ação",
      creator: RICH.creator,
      producer: RICH.producer,
    });
    expect(r.info.creationDate!.date.toISOString()).toBe(RICH.creation.toISOString());
    expect(r.info.custom).toEqual([{ key: "Company", value: RICH.company }]);
    expect(r.language).toBe("pt-BR");

    expect(r.pages.count).toBe(6);
    expect(r.pages.rotated).toBe(1);
    // A4 retrato (p1) + A4 girada 90° (vira paisagem) + A4 paisagem (p2) ...
    expect(r.pages.portrait).toBe(3); // p1, Carta, Ofício
    expect(r.pages.landscape).toBe(2); // p2 e p3 (girada)
    expect(r.pages.square).toBe(1);
    const sizes = Object.fromEntries(
      r.pages.sizes.map((s) => [`${s.name} ${s.widthMm}x${s.heightMm}`, s.count]),
    );
    expect(sizes).toEqual({
      "A4 210x297": 1,
      "A4 297x210": 2,
      "Carta 216x279": 1,
      "Ofício (216 × 330 mm) 216x330": 1,
      "Personalizado 100x100": 1,
    });

    expect(r.encryption.status).toBe("none");
    expect(r.forms.byKind).toEqual({
      texto: 2,
      "caixa-de-selecao": 1,
      "opcao-unica": 1,
      "lista-suspensa": 1,
      lista: 1,
      botao: 1,
      assinatura: 1,
    });
    expect(r.forms.fields).toBe(8);
    expect(r.forms.signatures).toBe(1);
    expect(r.forms.signed).toBe(0);
    expect(r.forms.xfa).toBe(false);

    expect(r.javascript.present).toBe(true);
    expect(r.javascript.locations.join(" | ")).toMatch(/1 script no nível do documento/);
    expect(r.javascript.locations.join(" | ")).toMatch(/OpenAction/);

    expect(r.attachments).toEqual({ count: 1, names: [RICH.attachment] });
    expect(r.annotations.bySubtype).toMatchObject({ Text: 2, Highlight: 1, Link: 1, Widget: 9 });
    expect(r.images).toBe(1);
    expect(r.bookmarks).toBe(2);

    const helv = r.fonts.find((f) => f.name === "Helvetica");
    expect(helv).toMatchObject({ type: "Type1", embedded: false });
    const roboto = r.fonts.find((f) => /Roboto/.test(f.name));
    expect(roboto).toMatchObject({ embedded: true, type: "Type0" });

    expect(r.xmp).toMatchObject({ present: true, readable: true, pdfa: "PDF/A-2b" });
    expect(r.tagged).toBe(true);
    expect(r.integrity.verdict).toBe("ok");
    expect(r.linearized).toBe(false);

    const txt = formatReport(r, { fileName: "relatório ção.pdf", brand: "Teste" });
    expect(txt).toContain("Arquivo: relatório ção.pdf");
    expect(txt).toContain(`Título: ${RICH.title}`);
    expect(txt).toContain("Criado em: 12/03/2024 às 17:05:09 (UTC)");
    expect(txt).toContain('Campo extra "Company": Empresa Fictícia Ltda.');
    expect(txt).toContain("Declara PDF/A: PDF/A-2b");
    expect(txt).toMatch(/Helvetica \[Type1\] NÃO incorporada/);
    expect(txt).toMatch(/Campos de formulário: 8 \(2 texto/);
    expect(txt).toContain(`Anexos: 1: ${RICH.attachment}`);
  });

  it("PDF protegido por senha: sem a senha mostra só a estrutura; com a senha, tudo", async () => {
    const plain = await simplePdf(3, "Holerite março");
    const enc = await encryptPdf(plain, { userPassword: "ç@1 senha", allowCopy: false });
    const locked = await inspectPdf(enc);
    expect(locked.encryption.status).toBe("password");
    expect(locked.infoReadable).toBe(false);
    expect(locked.info.title).toBeNull();
    // a estrutura cifrada (object streams) só é lida com a senha
    if (locked.structureReadable) expect(locked.pages.count).toBe(3);
    else expect(locked.pages.count).toBe(0);
    expect(locked.integrity.verdict).toBe("unchecked");
    expect(formatReport(locked, { fileName: "x.pdf" })).toContain("protegidas pela senha");

    const open = await inspectPdf(enc, { password: "ç@1 senha" });
    expect(open.encryption).toMatchObject({
      status: "password",
      method: "AES-256",
      unlockedWithPassword: true,
    });
    expect(open.encryption.permissions).toMatchObject({ copy: false, print: true });
    expect(open.info.title).toBe("Holerite março");
    expect(open.integrity.verdict).toBe("ok");
    expect(open.structureReadable).toBe(true);
    expect(open.pages.count).toBe(3);

    await expect(inspectPdf(enc, { password: "errada" })).rejects.toMatchObject({
      code: "WRONG_PASSWORD",
    });
  });

  it("PDF com senha só de proprietário: abre e lista as restrições", async () => {
    const enc = await encryptPdf(await simplePdf(1), {
      userPassword: "",
      ownerPassword: "dono",
      allowPrint: false,
    });
    const r = await inspectPdf(enc);
    expect(r.encryption.status).toBe("restrictions");
    expect(r.encryption.permissions).toMatchObject({ print: false, copy: true });
    expect(r.info.title).toBe("Contrato de locação");
  });

  it("200 páginas", async () => {
    const r = await inspectPdf(await simplePdf(200));
    expect(r.pages.count).toBe(200);
    expect(r.pages.sizes).toEqual([{ name: "A4", widthMm: 210, heightMm: 297, count: 200 }]);
    expect(r.fonts).toEqual([{ name: "Helvetica", type: "Type1", embedded: false, subset: false }]);
    expect(r.javascript.present).toBe(false);
    expect(r.xmp.present).toBe(false);
  });

  it("arquivo com tabela xref quebrada: relatório sai e a integridade aponta o problema", async () => {
    const bytes = await PDFDocument.load(await simplePdf(2)).then((d) =>
      d.save({ useObjectStreams: false }),
    );
    const s = Buffer.from(bytes)
      .toString("latin1")
      .replace(/startxref\s+\d+/, "startxref\n999999");
    const r = await inspectPdf(new Uint8Array(Buffer.from(s, "latin1")));
    expect(r.pages.count).toBe(2);
    expect(["warnings", "errors"]).toContain(r.integrity.verdict);
    expect(r.integrity.messages.length).toBeGreaterThan(0);
  });

  it("erros amigáveis para vazio e não-PDF", async () => {
    await expect(inspectPdf(new Uint8Array())).rejects.toMatchObject({ code: "EMPTY_FILE" });
    await expect(inspectPdf(new TextEncoder().encode("não sou pdf"))).rejects.toMatchObject({
      code: "NOT_PDF",
    });
  });

  it("respeita o cancelamento", async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(inspectPdf(await simplePdf(1), { signal: ac.signal })).rejects.toMatchObject({
      code: "ABORTED",
    });
  });
});
