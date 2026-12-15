import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import {
  encryptArgs,
  parsePermissions,
  passwordStrength,
  protectPdf,
  protectionInfo,
  randomOwnerPassword,
  unlockPdf,
  validateProtect,
  type ProtectOptions,
} from "@/engine/security";
import { encryptPdf, runQpdf } from "@/engine/qpdf";
import { makePdf, pageLabels, STD_FONTS } from "../../../tests/unit/helpers";

const ALL: Omit<ProtectOptions, "password"> = {
  allowPrint: true,
  allowCopy: true,
  allowModify: true,
  allowAnnotate: true,
  allowFillForms: true,
};

async function openWithPdfjs(bytes: Uint8Array, password?: string) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), password, standardFontDataUrl: STD_FONTS });
  const doc = await task.promise;
  const texts: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    texts.push(
      tc.items
        .map((it) => ("str" in it ? it.str : ""))
        .join("")
        .trim(),
    );
  }
  await task.destroy();
  return texts;
}

async function showEncryption(bytes: Uint8Array, password: string): Promise<string> {
  const r = await runQpdf(bytes, [`--password=${password}`, "--show-encryption", "@in"]);
  return r.stdout;
}

/** PDF com acentos (fonte padrão WinAnsi). */
async function accentedPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.addPage().drawText("Declaração de imposto — João", { x: 50, y: 700, size: 18, font });
  return doc.save();
}

describe("validateProtect", () => {
  it("checks length, confirmation and owner password", () => {
    expect(validateProtect({ password: "", confirm: "" })).toMatch(/Digite a senha/);
    expect(validateProtect({ password: "abc", confirm: "abc" })).toMatch(/pelo menos 4/);
    expect(validateProtect({ password: "abcd", confirm: "abce" })).toMatch(/não conferem/);
    expect(validateProtect({ password: "abcd", confirm: "abcd" })).toBeNull();
    expect(validateProtect({ password: "ção!", confirm: "ção!" })).toBeNull();
    expect(validateProtect({ password: "abcd", confirm: "abcd", ownerPassword: "abcd" })).toMatch(
      /diferente/,
    );
    expect(validateProtect({ password: "abcd", confirm: "abcd", ownerPassword: "xy" })).toMatch(
      /proprietário precisa/,
    );
    expect(validateProtect({ password: "ab\ncd", confirm: "ab\ncd" })).toMatch(/controle/);
  });
});

describe("passwordStrength", () => {
  it("grades by length and variety", () => {
    expect(passwordStrength("").score).toBe(0);
    expect(passwordStrength("1234").label).toBe("Fraca");
    expect(passwordStrength("senha123").label).toBe("Fraca");
    expect(passwordStrength("aaaaaaaaaa").label).toBe("Fraca");
    expect(passwordStrength("abcdefg").label).toBe("Razoável");
    expect(passwordStrength("abcdefghij").label).toBe("Razoável"); // só minúsculas
    expect(passwordStrength("Casa2024!").label).toBe("Boa");
    expect(passwordStrength("Minha Casa Azul 2024!").label).toBe("Forte");
    expect(passwordStrength("Ação-Ébano-42").score).toBe(4);
    expect(passwordStrength("Casa2024!").tip).toMatch(/12 caracteres/);
    expect(passwordStrength("Minha Casa Azul 2024!").tip).toBe("");
  });
});

describe("protectPdf", () => {
  it("encrypts with AES-256: pdf.js needs the password and the text is preserved", async () => {
    const src = await accentedPdf();
    const r = await protectPdf(src, { ...ALL, password: "s3nh@Forte" });
    expect(r.ownerGenerated).toBe(false);
    await expect(openWithPdfjs(r.bytes)).rejects.toMatchObject({ name: "PasswordException" });
    await expect(openWithPdfjs(r.bytes, "errada")).rejects.toMatchObject({
      name: "PasswordException",
    });
    expect(await openWithPdfjs(r.bytes, "s3nh@Forte")).toEqual(["Declaração de imposto — João"]);
    expect(await showEncryption(r.bytes, "s3nh@Forte")).toMatch(/AESv3/);
    expect((await protectionInfo(r.bytes)).status).toBe("password");
  });

  it("maps each permission switch to the right PDF permission bits", async () => {
    const src = await makePdf(1);
    const r = await protectPdf(src, {
      password: "abcd",
      ownerPassword: "dono-secreto",
      allowPrint: false,
      allowCopy: false,
      allowModify: false,
      allowAnnotate: false,
      allowFillForms: true,
    });
    // com a senha de abertura vemos as restrições (a do proprietário daria todos os direitos)
    const p = parsePermissions(await showEncryption(r.bytes, "abcd"));
    expect(p).toEqual({
      print: false,
      copy: false,
      modify: false,
      annotate: false,
      fillForms: true,
      assemble: false,
    });
    expect(await showEncryption(r.bytes, "dono-secreto")).toMatch(/Supplied password is owner/);

    const r2 = await protectPdf(src, {
      ...ALL,
      password: "abcd",
      ownerPassword: "outra",
      allowCopy: false,
    });
    expect(parsePermissions(await showEncryption(r2.bytes, "abcd"))).toEqual({
      print: true,
      copy: false,
      modify: true,
      annotate: true,
      fillForms: true,
      assemble: true,
    });
  });

  it("annotate implies fill forms (PDF rule) and the args never treat the password as an option", () => {
    const args = encryptArgs({ ...ALL, password: "@in", allowFillForms: false }, "--x");
    expect(args).toContain("--user-password=@in");
    expect(args).toContain("--owner-password=--x");
    expect(args).toContain("--form=y");
    // só o primeiro argumento é o marcador do arquivo de entrada (o runQpdf troca "@in" exato)
    expect(args.filter((a) => a === "@in")).toHaveLength(1);
    const noAnnot = encryptArgs(
      { ...ALL, password: "a", allowAnnotate: false, allowFillForms: false },
      "o",
    );
    expect(noAnnot).toContain("--form=n");
    expect(noAnnot).toContain("--annotate=n");
  });

  it("generates an owner password when there are restrictions but no owner password", async () => {
    const src = await makePdf(1);
    const r = await protectPdf(src, { ...ALL, password: "abcd", allowPrint: false });
    expect(r.ownerGenerated).toBe(true);
    const rep = await showEncryption(r.bytes, "abcd");
    expect(rep).not.toMatch(/Supplied password is owner/);
    expect(parsePermissions(rep).print).toBe(false);
    expect(randomOwnerPassword()).toHaveLength(32);
    expect(randomOwnerPassword()).not.toBe(randomOwnerPassword());
  });

  it("accepts tricky passwords literally (accents, spaces, @, leading dashes)", async () => {
    const src = await makePdf(1, { label: "Texto" });
    for (const pw of ["ção ñ senha", "@out", "@in.pdf", "--decrypt", "密码1234"]) {
      const r = await protectPdf(src, { ...ALL, password: pw });
      expect(await openWithPdfjs(r.bytes, pw)).toEqual(["Texto 1"]);
      await expect(openWithPdfjs(r.bytes)).rejects.toMatchObject({ name: "PasswordException" });
    }
  });

  it("refuses already-protected, empty, invalid and short-password inputs", async () => {
    const src = await makePdf(1);
    const enc = await encryptPdf(src, { userPassword: "x1234" });
    await expect(
      protectPdf(enc, { ...ALL, password: "abcd" }, { name: "fatura.pdf" }),
    ).rejects.toThrow(/"fatura\.pdf" já está protegido por senha/);
    const ro = await encryptPdf(src, {
      userPassword: "",
      ownerPassword: "dono",
      allowPrint: false,
    });
    await expect(protectPdf(ro, { ...ALL, password: "abcd" })).rejects.toThrow(/restrições/);
    await expect(protectPdf(new Uint8Array(), { ...ALL, password: "abcd" })).rejects.toThrow(
      /vazio/,
    );
    await expect(
      protectPdf(new TextEncoder().encode("não sou pdf"), { ...ALL, password: "abcd" }),
    ).rejects.toThrow(/não é um PDF/);
    await expect(
      protectPdf(new TextEncoder().encode("%PDF-1.4 lixo"), { ...ALL, password: "abcd" }),
    ).rejects.toThrow(/corrompido/);
    await expect(protectPdf(src, { ...ALL, password: "abc" })).rejects.toThrow(/pelo menos 4/);
  });

  it("protects a 200-page document", async () => {
    const src = await makePdf(200);
    const r = await protectPdf(src, { ...ALL, password: "duzentas" });
    const texts = await openWithPdfjs(r.bytes, "duzentas");
    expect(texts).toHaveLength(200);
    expect(texts[199]).toBe("Pagina 200");
  });
});

describe("unlockPdf", () => {
  it("removes the password with the right one and rejects a wrong one", async () => {
    const src = await accentedPdf();
    const enc = await encryptPdf(src, { userPassword: "Fatura#2026" });
    expect((await protectionInfo(enc)).status).toBe("password");
    await expect(unlockPdf(enc, "fatura#2026", { name: "fatura.pdf" })).rejects.toThrow(
      /Senha incorreta para "fatura\.pdf"/,
    );
    await expect(unlockPdf(enc, "", { name: "fatura.pdf" })).rejects.toThrow(/exige a senha/);
    const r = await unlockPdf(enc, "Fatura#2026");
    expect(r.was).toBe("password");
    expect((await protectionInfo(r.bytes)).status).toBe("none");
    expect(await openWithPdfjs(r.bytes)).toEqual(["Declaração de imposto — João"]);
  });

  it("unlocks a restrictions-only PDF without password, even if a wrong one is typed", async () => {
    const src = await makePdf(2);
    const ro = await encryptPdf(src, {
      userPassword: "",
      ownerPassword: "dono",
      allowPrint: false,
      allowCopy: false,
    });
    const info = await protectionInfo(ro);
    expect(info.status).toBe("restrictions");
    expect(info.permissions?.print).toBe(false);
    expect(info.permissions?.copy).toBe(false);
    for (const typed of ["", "qualquer"]) {
      const r = await unlockPdf(ro, typed);
      expect(r.was).toBe("restrictions");
      expect((await protectionInfo(r.bytes)).status).toBe("none");
      expect(await pageLabels(r.bytes)).toEqual(["Pagina 1", "Pagina 2"]);
    }
  });

  it("unlocks with the owner password and with an accented password", async () => {
    const src = await makePdf(1);
    const enc = await encryptPdf(src, { userPassword: "usuário", ownerPassword: "proprietário" });
    expect((await unlockPdf(enc, "proprietário")).was).toBe("password");
    expect(await pageLabels((await unlockPdf(enc, "usuário")).bytes)).toEqual(["Pagina 1"]);
  });

  it("returns unprotected PDFs unchanged and rejects invalid input", async () => {
    const src = await makePdf(1);
    const r = await unlockPdf(src, "");
    expect(r.was).toBe("none");
    expect(r.bytes).toBe(src);
    await expect(unlockPdf(new Uint8Array(), "")).rejects.toThrow(/vazio/);
    await expect(unlockPdf(new TextEncoder().encode("oi"), "")).rejects.toThrow(/não é um PDF/);
    await expect(unlockPdf(new TextEncoder().encode("%PDF-1.7 nada"), "")).rejects.toThrow(
      /corrompido/,
    );
  });

  it("round-trips protect → unlock on 200 pages", async () => {
    const src = await makePdf(200);
    const p = await protectPdf(src, { ...ALL, password: "abcd", allowCopy: false });
    const u = await unlockPdf(p.bytes, "abcd");
    const labels = await pageLabels(u.bytes);
    expect(labels).toHaveLength(200);
    expect(labels[0]).toBe("Pagina 1");
  });
});
