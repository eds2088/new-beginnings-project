import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { encryptPdf, setQpdfWasmLoader } from "../../src/engine/qpdf";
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

setQpdfWasmLoader(() =>
  readFile(new URL("../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm", import.meta.url)),
);

/** Sem locale UTF-8, o Chromium headless troca nomes de download com acentos por "download". */
const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");

async function locked(pages: number, label: string, userPassword: string, ownerPassword?: string) {
  return Buffer.from(
    await encryptPdf(new Uint8Array(await makePdf(pages, label)), {
      userPassword,
      ownerPassword,
      allowPrint: ownerPassword ? false : undefined,
      allowCopy: ownerPassword ? false : undefined,
    }),
  );
}

test.describe("Desbloquear PDF", () => {
  test("remove a senha com a senha correta e o texto continua igual @mobile", async ({ page }) => {
    await openTool(page, "desbloquear-pdf");
    await upload(page, [
      pdfPayload("fatura cartão março.pdf", await locked(2, "Fatura", "123.456")),
    ]);
    await expect(page.getByTestId("unlock-status")).toContainText("Precisa da senha de abertura");
    await page.getByTestId("password").fill("123.456");
    await runTool(page);
    const { name, bytes } = await downloadResult(page);
    if (UTF8_LOCALE) expect(name).toBe("fatura cartão março-desbloqueado.pdf");
    const info = await pdfInfo(bytes);
    expect(info.encrypted).toBe(false);
    expect(info.pages).toBe(2);
    // abre sem senha
    expect(await pdfTexts(bytes)).toEqual(["Fatura 1", "Fatura 2"]);
  });

  test("senha errada mostra erro amigável e não gera arquivo", async ({ page }) => {
    await openTool(page, "desbloquear-pdf");
    await upload(page, [pdfPayload("extrato.pdf", await locked(1, "Extrato", "certa"))]);
    await page.getByTestId("password").fill("errada");
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText(/Senha incorreta/);
    await expect(page.getByTestId("result")).toHaveCount(0);
  });

  test("sem senha em PDF que exige senha pede a senha", async ({ page }) => {
    await openTool(page, "desbloquear-pdf");
    await upload(page, [pdfPayload("holerite.pdf", await locked(1, "Holerite", "abcd"))]);
    await expect(page.getByTestId("unlock-status")).toContainText("Precisa da senha de abertura");
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText(/exige a senha de abertura/);
  });

  test("PDF só com restrições (senha de usuário vazia) é liberado sem senha", async ({ page }) => {
    await openTool(page, "desbloquear-pdf");
    await upload(page, [
      pdfPayload("restrito.pdf", await locked(3, "Restrito", "", "dono-secreto")),
    ]);
    await expect(page.getByTestId("unlock-status")).toContainText("Só tem restrições");
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText(/Restrições removidas/);
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("restrito-desbloqueado.pdf");
    expect((await pdfInfo(bytes)).encrypted).toBe(false);
    expect(await pdfTexts(bytes)).toEqual(["Restrito 1", "Restrito 2", "Restrito 3"]);
  });

  test("lote misto: com senha, só restrições e sem proteção → ZIP", async ({ page }) => {
    await openTool(page, "desbloquear-pdf");
    await upload(page, [
      pdfPayload("a.pdf", await locked(1, "A", "1234")),
      pdfPayload("b.pdf", await locked(1, "B", "", "dono")),
      pdfPayload("c.pdf", await makePdf(1, "C")),
    ]);
    await expect(page.getByTestId("unlock-status")).toContainText("Não tem senha nem restrições");
    await page.getByTestId("password").fill("1234");
    await runTool(page);
    const { bytes } = await downloadResult(page, "zip");
    const entries = await unzipEntries(bytes);
    expect(Object.keys(entries).sort()).toEqual([
      "a-desbloqueado.pdf",
      "b-desbloqueado.pdf",
      "c-desbloqueado.pdf",
    ]);
    for (const [n, label] of [
      ["a-desbloqueado.pdf", "A 1"],
      ["b-desbloqueado.pdf", "B 1"],
      ["c-desbloqueado.pdf", "C 1"],
    ]) {
      expect((await pdfInfo(entries[n])).encrypted).toBe(false);
      expect(await pdfTexts(entries[n])).toEqual([label]);
    }
  });
});
