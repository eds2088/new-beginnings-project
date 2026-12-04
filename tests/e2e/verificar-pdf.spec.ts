import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";
import { encryptPdf, setQpdfWasmLoader } from "../../src/engine/qpdf";
import { RICH, richPdf, simplePdf } from "../../src/engine/__tests__/inspect-fixtures";
import { downloadResult, openTool, pdfPayload, runTool, upload } from "./helpers";

setQpdfWasmLoader(() =>
  readFile(new URL("../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm", import.meta.url)),
);

test.describe("Verificar PDF", () => {
  test("relatório completo na tela e em .txt @mobile", async ({ page }) => {
    await openTool(page, "verificar-pdf");
    await upload(page, [pdfPayload("relatorio-acao.pdf", Buffer.from(await richPdf()))]);
    await expect(page.getByTestId("inspect-intro")).toBeVisible();
    await runTool(page);
    await expect(page.getByRole("heading", { name: /nenhum erro de estrutura/ })).toBeVisible();
    const stats = page.getByTestId("result-stats");
    await expect(stats).toContainText("Páginas6");
    await expect(stats).toContainText("VersãoPDF 1.7");
    await expect(stats).toContainText("ProteçãoSem proteção");

    const report = page.getByTestId("inspect-report");
    await expect(report.getByTestId("report-props")).toContainText(RICH.title);
    await expect(report.getByTestId("report-props")).toContainText(RICH.author);
    await expect(report.getByTestId("report-props")).toContainText("12/03/2024 às 17:05:09 (UTC)");
    await expect(report.getByTestId("report-props")).toContainText("Empresa Fictícia Ltda.");
    const pages = report.getByTestId("report-pages");
    await expect(pages).toContainText("A4");
    await expect(pages).toContainText("Carta");
    await expect(pages).toContainText("Ofício (216 × 330 mm)");
    await expect(pages).toContainText("3 retrato · 2 paisagem · 1 quadrada");
    const sec = report.getByTestId("report-security");
    await expect(sec).toContainText("OpenAction");
    await expect(sec).toContainText("1 campo · 0 assinados");
    const content = report.getByTestId("report-content");
    await expect(content).toContainText("8 (2 texto");
    await expect(content).toContainText(RICH.attachment);
    await expect(content).toContainText("2 — Notas");
    await expect(report.getByTestId("report-fonts")).toContainText("Helvetica");
    await expect(report.getByTestId("report-fonts")).toContainText("não incorporada");
    await expect(report.getByTestId("report-integrity")).toContainText("PDF/A-2b");

    // sem rolagem horizontal no celular
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("relatorio-acao-relatorio.txt");
    const txt = bytes.toString("utf8");
    expect(txt).toContain("Arquivo: relatorio-acao.pdf");
    expect(txt).toContain(`Título: ${RICH.title}`);
    expect(txt).toContain(`Autor: ${RICH.author}`);
    expect(txt).toContain("Páginas: 6");
    expect(txt).toMatch(/Helvetica \[Type1\] NÃO incorporada/);
    expect(txt).toContain("Declara PDF/A: PDF/A-2b");
    expect(txt).toContain("Integridade: Nenhum erro de estrutura encontrado");
  });

  test("PDF com senha: sem senha mostra a proteção; com a senha, o relatório completo", async ({
    page,
  }) => {
    const enc = Buffer.from(
      await encryptPdf(await simplePdf(4, "Holerite de março"), {
        userPassword: "Açaí 2024",
        allowCopy: false,
      }),
    );
    await openTool(page, "verificar-pdf");
    await upload(page, [pdfPayload("holerite.pdf", enc)]);
    await expect(page.getByTestId("inspect-password")).toBeVisible();
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Protegido por senha de abertura");
    await expect(page.getByTestId("report-props")).toContainText("Protegidas pela senha");
    await expect(page.getByText(/informe a senha nas opções/i).first()).toBeVisible();

    await page.getByRole("button", { name: /Processar outro/ }).click();
    await upload(page, [pdfPayload("holerite.pdf", enc)]);
    await page.getByTestId("inspect-password").fill("Açaí 2024");
    await runTool(page);
    await expect(page.getByTestId("report-props")).toContainText("Holerite de março");
    await expect(page.getByTestId("result-stats")).toContainText("Páginas4");
    const sec = page.getByTestId("report-security");
    await expect(sec).toContainText("AES-256");
    await expect(sec).toContainText(/Copiar texto e imagens\s*Não/);
    const { bytes } = await downloadResult(page);
    expect(bytes.toString("utf8")).toContain("Título: Holerite de março");
  });

  test("senha errada: mensagem clara", async ({ page }) => {
    const enc = Buffer.from(await encryptPdf(await simplePdf(1), { userPassword: "certa" }));
    await openTool(page, "verificar-pdf");
    await upload(page, [pdfPayload("x.pdf", enc)]);
    await page.getByTestId("inspect-password").fill("errada");
    await page.getByTestId("run").click();
    await expect(page.getByTestId("error")).toContainText("Senha incorreta");
  });

  test("estrutura danificada: aponta o problema e sugere o reparo", async ({ page }) => {
    const bytes = await PDFDocument.load(await simplePdf(2)).then((d) =>
      d.save({ useObjectStreams: false }),
    );
    const s = Buffer.from(bytes)
      .toString("latin1")
      .replace(/startxref\s+\d+/, "startxref\n999999");
    await openTool(page, "verificar-pdf");
    await upload(page, [pdfPayload("quebrado.pdf", Buffer.from(s, "latin1"))]);
    await runTool(page);
    await expect(page.getByTestId("result-stats")).toContainText("Integridade");
    await expect(page.getByTestId("result-stats")).not.toContainText(
      "Nenhum erro de estrutura encontrado",
    );
    await expect(page.getByTestId("report-integrity").getByText(/Detalhes técnicos/)).toBeVisible();
    await expect(page.getByTestId("result-stats")).toContainText("Páginas2");
    await expect(page.getByText(/tente a ferramenta Reparar PDF/)).toBeVisible();
  });
});
