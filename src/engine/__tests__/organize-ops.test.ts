import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildDocument } from "@/engine/organize";
import {
  duplicateKey,
  duplicateKeys,
  insertBlankAfter,
  isUnchanged,
  itemsForFile,
  moveBy,
  moveTo,
  pruneSelection,
  removeFile,
  removeKeys,
  rotateKeys,
  summarize,
  toBuildPlan,
  type OrgItem,
} from "@/engine/organize-ops";
import { encryptPdf } from "@/engine/qpdf";
import { makePdf, pageLabels } from "../../../tests/unit/helpers";

function keys() {
  let n = 0;
  return () => `k${++n}`;
}

const pagesOf = (items: OrgItem[]) =>
  items.map((i) => (i.page === null ? "branco" : `${i.fileId}${i.page}`));

describe("operações do organizador (puras)", () => {
  it("cria itens, move por arrastar e pelos botões", () => {
    const mk = keys();
    const a = itemsForFile("A", 4, mk);
    expect(pagesOf(a)).toEqual(["A1", "A2", "A3", "A4"]);
    expect(new Set(a.map((i) => i.key)).size).toBe(4);
    expect(pagesOf(moveTo(a, 0, 3))).toEqual(["A2", "A3", "A4", "A1"]);
    expect(pagesOf(moveTo(a, 3, 0))).toEqual(["A4", "A1", "A2", "A3"]);
    expect(pagesOf(moveTo(a, 1, 99))).toEqual(["A1", "A3", "A4", "A2"]);
    expect(moveTo(a, 2, 2)).toBe(a);
    expect(pagesOf(moveBy(a, a[1].key, -1))).toEqual(["A2", "A1", "A3", "A4"]);
    expect(pagesOf(moveBy(a, a[1].key, 1))).toEqual(["A1", "A3", "A2", "A4"]);
    // nas pontas não faz nada
    expect(moveBy(a, a[0].key, -1)).toBe(a);
    expect(moveBy(a, a[3].key, 1)).toBe(a);
    expect(moveBy(a, "inexistente", 1)).toBe(a);
  });

  it("gira, duplica, insere em branco e exclui", () => {
    const mk = keys();
    const a = itemsForFile("A", 3, mk);
    const r = rotateKeys(a, [a[0].key, a[2].key], -90);
    expect(r.map((i) => i.rotation)).toEqual([270, 0, 270]);
    expect(rotateKeys(r, [a[0].key], 90)[0].rotation).toBe(0);
    expect(rotateKeys(r, [a[2].key], 180)[2].rotation).toBe(90);
    expect(rotateKeys(a, [], 90)).toBe(a);

    const d = duplicateKey(r, a[0].key, mk);
    expect(pagesOf(d)).toEqual(["A1", "A1", "A2", "A3"]);
    expect(d[1].rotation).toBe(270); // a cópia herda o giro
    expect(d[1].key).not.toBe(d[0].key);
    expect(pagesOf(duplicateKeys(a, [a[0].key, a[2].key], mk))).toEqual([
      "A1",
      "A1",
      "A2",
      "A3",
      "A3",
    ]);

    const b = insertBlankAfter(a, a[1].key, mk);
    expect(pagesOf(b)).toEqual(["A1", "A2", "branco", "A3"]);
    expect(pagesOf(insertBlankAfter(a, null, mk))).toEqual(["branco", "A1", "A2", "A3"]);
    expect(pagesOf(insertBlankAfter(a, a[2].key, mk))).toEqual(["A1", "A2", "A3", "branco"]);

    const x = removeKeys(b, [b[0].key, b[2].key]);
    expect(pagesOf(x)).toEqual(["A2", "A3"]);
    expect(removeKeys(b, [])).toBe(b);
  });

  it("remove arquivo inteiro e limpa a seleção de itens que sumiram", () => {
    const mk = keys();
    const items = [...itemsForFile("A", 2, mk), ...itemsForFile("B", 2, mk)];
    const onlyA = removeFile(items, "B");
    expect(pagesOf(onlyA)).toEqual(["A1", "A2"]);
    const sel = new Set([items[0].key, items[3].key]);
    expect([...pruneSelection(onlyA, sel)]).toEqual([items[0].key]);
    const same = new Set([items[0].key]);
    expect(pruneSelection(onlyA, same)).toBe(same);
  });

  it("gera o plano de montagem com índices de origem na ordem de uso", () => {
    const mk = keys();
    const a = itemsForFile("arqA", 2, mk);
    const b = itemsForFile("arqB", 2, mk);
    let items = [b[1], a[0], b[0]];
    items = insertBlankAfter(items, a[0].key, mk);
    items = rotateKeys(items, [b[0].key], 90);
    const { sources, plan } = toBuildPlan(items);
    expect(sources).toEqual(["arqB", "arqA"]);
    expect(plan).toEqual([
      { src: 0, page: 2, rotation: 0 },
      { src: 1, page: 1, rotation: 0 },
      { src: 0, page: null, rotation: 0 },
      { src: 0, page: 1, rotation: 90 },
    ]);
    expect(summarize(items)).toEqual({ pages: 4, blanks: 1, rotated: 1, files: 2 });
  });

  it("detecta quando nada mudou", () => {
    const mk = keys();
    const a = itemsForFile("A", 3, mk);
    expect(isUnchanged(a, "A", 3)).toBe(true);
    expect(isUnchanged(moveTo(a, 0, 1), "A", 3)).toBe(false);
    expect(isUnchanged(rotateKeys(a, [a[0].key], 90), "A", 3)).toBe(false);
    expect(isUnchanged(removeKeys(a, [a[0].key]), "A", 3)).toBe(false);
  });
});

describe("organizador → PDF (buildDocument)", () => {
  it("monta o PDF exatamente como a lista editada (2 arquivos com acentos)", async () => {
    const mk = keys();
    const bytes: Record<string, Uint8Array> = {
      contrato: await makePdf(3, { label: "Contrato ção", title: "Contrato de locação" }),
      anexo: await makePdf(2, { label: "Anexo é" }),
    };
    let items = [...itemsForFile("contrato", 3, mk), ...itemsForFile("anexo", 2, mk)];
    const [c1, c2, c3, a1, a2] = items;
    items = moveTo(items, 4, 0); // anexo 2 para o início
    items = removeKeys(items, [c2.key]);
    items = duplicateKey(items, c3.key, mk);
    items = insertBlankAfter(items, c1.key, mk);
    items = rotateKeys(items, [a1.key], 270);
    expect(pagesOf(items)).toEqual([
      "anexo2",
      "contrato1",
      "branco",
      "contrato3",
      "contrato3",
      "anexo1",
    ]);
    void a2;
    const { sources, plan } = toBuildPlan(items);
    const r = await buildDocument(
      sources.map((s) => bytes[s]),
      plan,
      { names: sources.map((s) => `${s}.pdf`) },
    );
    expect(r.pageCount).toBe(6);
    expect(await pageLabels(r.bytes)).toEqual([
      "Anexo é 2",
      "Contrato ção 1",
      "",
      "Contrato ção 3",
      "Contrato ção 3",
      "Anexo é 1",
    ]);
    const doc = await PDFDocument.load(r.bytes);
    expect(doc.getPages().map((p) => p.getRotation().angle)).toEqual([0, 0, 0, 0, 0, 270]);
    // metadados vêm do primeiro arquivo usado (o anexo, que não tem título)
    expect(doc.getTitle()).toBeUndefined();
  });

  it("organiza 200 páginas invertendo a ordem", async () => {
    const mk = keys();
    const src = await makePdf(200, { label: "Q" });
    const items = itemsForFile("f", 200, mk).reverse();
    const { sources, plan } = toBuildPlan(items);
    expect(sources).toEqual(["f"]);
    const r = await buildDocument([src], plan);
    const labels = await pageLabels(r.bytes);
    expect(labels[0]).toBe("Q 200");
    expect(labels[199]).toBe("Q 1");
  });

  it("recusa lista vazia e PDF protegido", async () => {
    await expect(buildDocument([], toBuildPlan([]).plan)).rejects.toThrow(/pelo menos uma página/);
    const enc = await encryptPdf(await makePdf(2), { userPassword: "1234" });
    const { plan } = toBuildPlan(itemsForFile("e", 2, keys()));
    await expect(buildDocument([enc], plan, { names: ["extrato.pdf"] })).rejects.toThrow(
      /extrato\.pdf.*protegido/,
    );
  });
});
