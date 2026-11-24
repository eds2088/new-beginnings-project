import { describe, expect, it } from "vitest";
import { PDFDocument, PDFHexString, PDFName, StandardFonts } from "pdf-lib";
import { fillForm, humanizeFieldName, readFormFields } from "@/engine/forms";
import { encryptPdf } from "@/engine/qpdf";
import { makePdf, pageLabels } from "../../../tests/unit/helpers";

/** Formulário de cadastro com todos os tipos de campo, em 2 páginas. */
async function makeForm(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p1 = doc.addPage([595, 842]);
  const p2 = doc.addPage([595, 842]);
  p1.drawText("Ficha de inscricao", { x: 50, y: 800, size: 18, font });
  const form = doc.getForm();
  const nome = form.createTextField("dados.nome_completo");
  nome.addToPage(p1, { x: 50, y: 700, width: 300, height: 24 });
  nome.acroField.dict.set(PDFName.of("TU"), PDFHexString.fromText("Nome completo do candidato"));
  const cpf = form.createTextField("cpf");
  cpf.setMaxLength(11);
  cpf.addToPage(p1, { x: 50, y: 650, width: 200, height: 24 });
  const obs = form.createTextField("observacoes");
  obs.enableMultiline();
  obs.addToPage(p1, { x: 50, y: 500, width: 400, height: 100 });
  const aceite = form.createCheckBox("aceiteTermos");
  aceite.addToPage(p1, { x: 50, y: 450, width: 16, height: 16 });
  const turno = form.createRadioGroup("turno");
  turno.addOptionToPage("Manha", p1, { x: 50, y: 400, width: 16, height: 16 });
  turno.addOptionToPage("Noite", p1, { x: 120, y: 400, width: 16, height: 16 });
  const estado = form.createDropdown("estado");
  estado.addOptions(["SP", "RJ", "MG", "BA"]);
  estado.select("SP");
  estado.addToPage(p2, { x: 50, y: 700, width: 100, height: 24 });
  const cursos = form.createOptionList("cursos");
  cursos.addOptions(["Direito", "Medicina", "Engenharia"]);
  cursos.enableMultiselect();
  cursos.addToPage(p2, { x: 50, y: 550, width: 200, height: 80 });
  const fixo = form.createTextField("protocolo");
  fixo.setText("ABC-1");
  fixo.enableReadOnly();
  fixo.addToPage(p2, { x: 50, y: 450, width: 100, height: 20 });
  const btn = form.createButton("enviar");
  btn.addToPage("Enviar", p2, { x: 50, y: 300, width: 80, height: 24 });
  return doc.save();
}

describe("humanizeFieldName", () => {
  it("transforma nomes técnicos em rótulos legíveis", () => {
    expect(humanizeFieldName("topmostSubform[0].Page1[0].nome_completo[0]")).toBe("Nome completo");
    expect(humanizeFieldName("dataNascimento")).toBe("Data nascimento");
    expect(humanizeFieldName("endereco-rua.numero2")).toBe("Numero 2");
    expect(humanizeFieldName("CPF")).toBe("Cpf");
  });
});

describe("readFormFields", () => {
  it("lê todos os tipos de campo na ordem da página, com dicas e limites", async () => {
    const s = await readFormFields(await makeForm());
    expect(s.fields.map((f) => f.name)).toEqual([
      "dados.nome_completo",
      "cpf",
      "observacoes",
      "aceiteTermos",
      "turno",
      "estado",
      "cursos",
      "protocolo",
    ]);
    const by = Object.fromEntries(s.fields.map((f) => [f.name, f]));
    expect(by["dados.nome_completo"]).toMatchObject({
      label: "Nome completo do candidato",
      type: "text",
      page: 0,
    });
    expect(by.cpf).toMatchObject({ maxLength: 11, label: "Cpf" });
    expect(by.observacoes.multiline).toBe(true);
    expect(by.aceiteTermos).toMatchObject({
      type: "checkbox",
      checked: false,
      label: "Aceite termos",
    });
    expect(by.turno).toMatchObject({ type: "radio", options: ["Manha", "Noite"], selected: [] });
    expect(by.estado).toMatchObject({ type: "dropdown", selected: ["SP"], page: 1 });
    expect(by.cursos).toMatchObject({ type: "optionlist", multiSelect: true });
    expect(by.protocolo).toMatchObject({ readOnly: true, value: "ABC-1" });
    expect(s.skipped.button).toBe(1);
  });

  it("PDF sem formulário retorna lista vazia; protegido e inválido dão erro amigável", async () => {
    const plain = await makePdf(2);
    expect((await readFormFields(plain)).fields).toEqual([]);
    await expect(
      readFormFields(await encryptPdf(plain, { userPassword: "x" }), { name: "ficha.pdf" }),
    ).rejects.toThrow(/ficha\.pdf.*protegido/);
    await expect(readFormFields(new Uint8Array())).rejects.toThrow(/vazio/);
  });
});

describe("fillForm", () => {
  it("preenche todos os tipos e mantém o formulário editável", async () => {
    const r = await fillForm(await makeForm(), {
      "dados.nome_completo": "Conceição Araújo",
      cpf: "12345678901",
      observacoes: "Linha 1\nLinha 2 — ç",
      aceiteTermos: true,
      turno: "Noite",
      estado: "MG",
      cursos: ["Direito", "Engenharia"],
      protocolo: "TENTATIVA",
      inexistente: "x",
    });
    expect(r.changed).toBe(7);
    const doc = await PDFDocument.load(r.bytes);
    const form = doc.getForm();
    expect(form.getTextField("dados.nome_completo").getText()).toBe("Conceição Araújo");
    expect(form.getTextField("observacoes").getText()).toBe("Linha 1\nLinha 2 — ç");
    expect(form.getCheckBox("aceiteTermos").isChecked()).toBe(true);
    expect(form.getRadioGroup("turno").getSelected()).toBe("Noite");
    expect(form.getDropdown("estado").getSelected()).toEqual(["MG"]);
    expect(form.getOptionList("cursos").getSelected()).toEqual(["Direito", "Engenharia"]);
    expect(form.getTextField("protocolo").getText()).toBe("ABC-1"); // somente leitura
  });

  it("valida o limite de caracteres", async () => {
    await expect(fillForm(await makeForm(), { cpf: "123456789012" })).rejects.toThrow(
      /"Cpf" aceita no máximo 11 caracteres/,
    );
  });

  it("aceita texto fora do WinAnsi (fonte Unicode nas aparências)", async () => {
    const r = await fillForm(
      await makeForm(),
      { "dados.nome_completo": "Łukasz Ωmega" },
      { flatten: true },
    );
    expect((await pageLabels(r.bytes))[0]).toContain("Łukasz Ωmega");
  });

  it("achata: remove os campos e deixa as respostas como conteúdo da página", async () => {
    const r = await fillForm(
      await makeForm(),
      { "dados.nome_completo": "Maria José", cpf: "98765432100", aceiteTermos: true, estado: "BA" },
      { flatten: true },
    );
    expect(r.flattened).toBe(true);
    const doc = await PDFDocument.load(r.bytes);
    expect(doc.catalog.has(PDFName.of("AcroForm"))).toBe(false);
    expect(doc.getForm().getFields()).toHaveLength(0);
    for (const p of doc.getPages()) {
      const annots = p.node.Annots();
      expect(annots ? annots.size() : 0).toBe(0);
    }
    const labels = await pageLabels(r.bytes);
    expect(labels[0]).toContain("Maria José");
    expect(labels[0]).toContain("98765432100");
    expect(labels[1]).toContain("BA");
    expect(labels[1]).toContain("ABC-1");
  });

  it("recusa PDF sem formulário e funciona com formulário grande (200 campos)", async () => {
    await expect(fillForm(await makePdf(1), { a: "b" })).rejects.toThrow(/não tem campos/);
    const doc = await PDFDocument.create();
    const form = doc.getForm();
    for (let i = 0; i < 200; i++) {
      const page = i % 20 === 0 ? doc.addPage([595, 842]) : doc.getPage(doc.getPageCount() - 1);
      form
        .createTextField(`campo_${i}`)
        .addToPage(page, { x: 40, y: 800 - (i % 20) * 38, width: 200, height: 20 });
    }
    const bytes = await doc.save();
    const s = await readFormFields(bytes);
    expect(s.fields).toHaveLength(200);
    expect(s.fields[0].page).toBe(0);
    expect(s.fields[199].page).toBe(9);
    const values = Object.fromEntries(s.fields.map((f, i) => [f.name, `valor ${i}`]));
    const r = await fillForm(bytes, values, { flatten: true });
    expect(r.changed).toBe(200);
    expect((await pageLabels(r.bytes))[9]).toContain("valor 199");
  });
});
