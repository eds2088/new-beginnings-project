import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { encryptPdf, setQpdfWasmLoader } from "../../src/engine/qpdf";
import {
  STD_FONTS,
  downloadResult,
  makePdf,
  openTool,
  pdfPayload,
  pdfTexts,
  runTool,
  unzipEntries,
  upload,
} from "./helpers";

setQpdfWasmLoader(() =>
  readFile(new URL("../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm", import.meta.url)),
);

/** Sem locale UTF-8, o Chromium headless troca nomes de download com acentos por "download". */
const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");

/** Tenta abrir com pdf.js; devolve o nome da exceção ou as permissões. */
async function openResult(bytes: Uint8Array, password?: string) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(bytes),
    password,
    standardFontDataUrl: STD_FONTS,
  });
  try {
    const doc = await task.promise;
    const perms = await doc.getPermissions();
    return { ok: true as const, perms };
  } catch (e) {
    return { ok: false as const, error: (e as { name?: string }).name };
  } finally {
    await task.destroy();
  }
}

async function fillPasswords(page: import("@playwright/test").Page, pw: string, confirm = pw) {
  await page.getByTestId("password").fill(pw);
  await page.getByTestId("password-confirm").fill(confirm);
}

test.describe("Proteger PDF", () => {
  test("gera PDF que exige senha e abre com a senha correta, com o mesmo texto @mobile", async ({
    page,
  }) => {
    await openTool(page, "proteger-pdf");
    await upload(page, [pdfPayload("contrato de locação.pdf", await makePdf(3, "Cláusula"))]);
    await expect(page.getByTestId("file-row")).toHaveCount(1);
    const pw = "café com pão 2026";
    await fillPasswords(page, pw);
    await expect(page.getByTestId("password-strength")).toContainText(/Força/);
    // mostrar/ocultar senha
    const field = page.getByTestId("password");
    await expect(field).toHaveAttribute("type", "password");
    await page.getByRole("button", { name: "Mostrar senha", exact: true }).click();
    await expect(field).toHaveAttribute("type", "text");
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    if (UTF8_LOCALE) expect(name).toBe("contrato de locação-protegido.pdf");
    expect(bytes.toString("latin1")).toMatch(/\/Encrypt\b/);
    const noPw = await openResult(bytes);
    expect(noPw.ok).toBe(false);
    if (!noPw.ok) expect(noPw.error).toBe("PasswordException");
    const wrong = await openResult(bytes, "errada");
    expect(wrong.ok).toBe(false);
    expect(await pdfTexts(bytes, pw)).toEqual(["Cláusula 1", "Cláusula 2", "Cláusula 3"]);
  });

  test("aplica restrições (sem imprimir e sem copiar) e senha de proprietário", async ({
    page,
  }) => {
    await openTool(page, "proteger-pdf");
    await upload(page, [pdfPayload("relatorio.pdf", await makePdf(1, "Relatorio"))]);
    await fillPasswords(page, "abre1234");
    await page.getByRole("switch", { name: /Permitir imprimir/ }).click();
    await page.getByRole("switch", { name: /Permitir copiar/ }).click();
    await page.getByRole("button", { name: /Avançado: senha de proprietário/ }).click();
    await page.getByTestId("owner-password").fill("dono5678");
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText(/imprimir, copiar texto/);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("relatorio-protegido.pdf");
    const user = await openResult(bytes, "abre1234");
    expect(user.ok).toBe(true);
    // PermissionFlag: PRINT=4, COPY=16, MODIFY_CONTENTS=8, MODIFY_ANNOTATIONS=32
    if (user.ok) {
      expect(user.perms).not.toBeNull();
      expect(user.perms).not.toContain(4);
      expect(user.perms).not.toContain(16);
      expect(user.perms).toContain(8);
      expect(user.perms).toContain(32);
    }
    // a senha de proprietário abre com todos os direitos
    const owner = await openResult(bytes, "dono5678");
    expect(owner.ok).toBe(true);
    expect(await pdfTexts(bytes, "dono5678")).toEqual(["Relatorio 1"]);
  });

  test("lote: dois PDFs viram ZIP com os dois protegidos", async ({ page }) => {
    await openTool(page, "proteger-pdf");
    await upload(page, [
      pdfPayload("a.pdf", await makePdf(1, "A")),
      pdfPayload("b.pdf", await makePdf(2, "B")),
    ]);
    await fillPasswords(page, "senha-forte-99");
    await runTool(page);
    const { bytes } = await downloadResult(page, "zip");
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual(["a-protegido.pdf", "b-protegido.pdf"]);
    expect(await pdfTexts(entries["b-protegido.pdf"], "senha-forte-99")).toEqual(["B 1", "B 2"]);
    expect((await openResult(entries["a-protegido.pdf"])).ok).toBe(false);
  });

  test("valida senhas diferentes, senha curta e recusa PDF já protegido", async ({ page }) => {
    await openTool(page, "proteger-pdf");
    await upload(page, [pdfPayload("x.pdf", await makePdf(1, "X"))]);
    await fillPasswords(page, "abcd", "abce");
    await expect(page.getByText("As senhas não conferem.")).toBeVisible();
    await page.getByTestId("run").click();
    await expect(page.getByText(/Digite a mesma senha nos dois campos/)).toBeVisible();
    await fillPasswords(page, "abc");
    await page.getByTestId("run").click();
    await expect(page.getByText(/pelo menos 4 caracteres/)).toBeVisible();
    await expect(page.getByTestId("result")).toHaveCount(0);

    await openTool(page, "proteger-pdf");
    const locked = await encryptPdf(new Uint8Array(await makePdf(1, "Y")), {
      userPassword: "velha",
    });
    await upload(page, [pdfPayload("ja-protegido.pdf", Buffer.from(locked))]);
    await expect(page.getByText(/já está protegido/).first()).toBeVisible();
    await fillPasswords(page, "nova1234");
    await page.getByTestId("run").click();
    await expect(page.getByText(/Desbloqueie-o antes|Desbloquear PDF/).first()).toBeVisible();
    await expect(page.getByTestId("result")).toHaveCount(0);
  });
});
