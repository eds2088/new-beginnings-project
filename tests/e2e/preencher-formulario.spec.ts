import { expect, test } from "@playwright/test";
import { PDFDocument, PDFHexString, PDFName, StandardFonts } from "pdf-lib";
import { downloadResult, makePdf, openTool, pdfPayload, pdfTexts, upload } from "./helpers";

// sem locale UTF-8, o Chromium headless não repassa nomes de download com acentos
const UTF8_LOCALE = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || "");

/** Formulário AcroForm com todos os tipos de campo. */
async function makeForm(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText("Ficha de inscrição", { x: 50, y: 790, size: 18, font });
  const form = doc.getForm();
  const nome = form.createTextField("dados.nome_completo");
  nome.acroField.dict.set(PDFName.of("TU"), PDFHexString.fromText("Nome completo"));
  nome.addToPage(page, { x: 50, y: 720, width: 400, height: 24 });
  const uf = form.createTextField("estadoUF");
  uf.setMaxLength(2);
  uf.addToPage(page, { x: 50, y: 680, width: 60, height: 24 });
  const obs = form.createTextField("observacoes");
  obs.enableMultiline();
  obs.addToPage(page, { x: 50, y: 560, width: 400, height: 90 });
  const termos = form.createCheckBox("aceito_termos");
  termos.addToPage(page, { x: 50, y: 520, width: 18, height: 18 });
  const turno = form.createRadioGroup("turno");
  turno.addOptionToPage("Manhã", page, { x: 50, y: 480, width: 16, height: 16 });
  turno.addOptionToPage("Noite", page, { x: 120, y: 480, width: 16, height: 16 });
  const curso = form.createDropdown("curso");
  curso.addOptions(["Administração", "Direito", "Enfermagem"]);
  curso.addToPage(page, { x: 50, y: 430, width: 200, height: 24 });
  const idiomas = form.createOptionList("idiomas");
  idiomas.addOptions(["Espanhol", "Inglês", "Libras"]);
  idiomas.enableMultiselect();
  idiomas.addToPage(page, { x: 50, y: 340, width: 200, height: 70 });
  return Buffer.from(await doc.save());
}

async function fillAll(page: import("@playwright/test").Page) {
  await page.getByLabel("Nome completo").fill("João Conceição");
  await page.getByLabel("Estado uf").fill("SP");
  await page.getByLabel("Observacoes").fill("Primeira linha\nSegunda linha");
  await page.getByLabel("Aceito termos").check();
  await page.getByRole("radio", { name: "Noite" }).check();
  await page.getByLabel("Curso").selectOption("Enfermagem");
  await page.getByRole("checkbox", { name: "Inglês" }).check();
  await page.getByRole("checkbox", { name: "Libras" }).check();
}

test.describe("Preencher formulário", () => {
  test("lê os campos, preenche todos os tipos e o PDF baixado tem os valores (editável) @mobile", async ({
    page,
  }) => {
    await openTool(page, "preencher-formulario");
    await upload(page, [pdfPayload("ficha de inscrição.pdf", await makeForm())]);
    await expect(page.getByTestId("form-count")).toHaveText(/7 campos/);
    // limite de caracteres aparece
    await expect(page.getByText("0/2 caracteres")).toBeVisible();
    await fillAll(page);
    await expect(page.getByText("2/2 caracteres")).toBeVisible();
    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 60_000 });
    const { name, bytes } = await downloadResult(page);
    if (UTF8_LOCALE) expect(name).toBe("ficha de inscrição-preenchido.pdf");
    else expect(name).toMatch(/preenchido\.pdf$|^download$/);

    const doc = await PDFDocument.load(bytes);
    const form = doc.getForm();
    expect(form.getTextField("dados.nome_completo").getText()).toBe("João Conceição");
    expect(form.getTextField("estadoUF").getText()).toBe("SP");
    expect(form.getTextField("observacoes").getText()).toBe("Primeira linha\nSegunda linha");
    expect(form.getCheckBox("aceito_termos").isChecked()).toBe(true);
    expect(form.getRadioGroup("turno").getSelected()).toBe("Noite");
    expect(form.getDropdown("curso").getSelected()).toEqual(["Enfermagem"]);
    expect(form.getOptionList("idiomas").getSelected()).toEqual(["Inglês", "Libras"]);
  });

  test("travar respostas achata o formulário: sem campos e com o texto na página", async ({
    page,
  }) => {
    await openTool(page, "preencher-formulario");
    await upload(page, [pdfPayload("ficha.pdf", await makeForm())]);
    await expect(page.getByTestId("form-count")).toBeVisible();
    await fillAll(page);
    await page.getByRole("switch", { name: /Travar respostas/ }).click();
    await page.getByTestId("run").click();
    await expect(page.getByTestId("result")).toBeVisible({ timeout: 60_000 });
    const { name, bytes } = await downloadResult(page);
    expect(name).toBe("ficha-preenchido-travado.pdf");
    const doc = await PDFDocument.load(bytes);
    expect(doc.getForm().getFields()).toHaveLength(0);
    const text = (await pdfTexts(bytes))[0];
    expect(text).toContain("João Conceição");
    expect(text).toContain("Primeira linha");
    expect(text).toContain("Enfermagem");
  });

  test("PDF sem campos mostra aviso e atalho para o Editar PDF", async ({ page }) => {
    await openTool(page, "preencher-formulario");
    await upload(page, [pdfPayload("sem-campos.pdf", await makePdf(1, "Folha"))]);
    await expect(page.getByTestId("no-form-fields")).toBeVisible();
    await page.getByTestId("open-editor").click();
    await expect(page).toHaveURL(/\/editar-pdf$/);
    await expect(page.getByTestId("custom-workspace")).toBeVisible();
  });
});
