import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName, PDFNumber, PDFString, StandardFonts, degrees } from "pdf-lib";
import {
  buildDocument,
  extractPages,
  groupLabel,
  groupsEvery,
  groupsHalves,
  normalizeAngle,
  pageInfos,
  planGroups,
  removePages,
  rotatePages,
  rotationDeltas,
  splitByGroups,
  splitEvery,
  splitPdf,
} from "@/engine/organize";
import { encryptPdf } from "@/engine/qpdf";
import { makePdf, pageLabels } from "../../../tests/unit/helpers";

async function rotations(bytes: Uint8Array): Promise<number[]> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((p) => p.getRotation().angle);
}

async function sizes(bytes: Uint8Array): Promise<[number, number][]> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((p) => {
    const s = p.getSize();
    return [Math.round(s.width), Math.round(s.height)];
  });
}

/** PDF com páginas de orientações variadas: retrato, paisagem, retrato girado 90 (aparece deitado). */
async function mixedPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const sizesPt: [number, number][] = [
    [595, 842],
    [842, 595], // paisagem
    [595, 842],
  ];
  sizesPt.forEach((s, i) => {
    const p = doc.addPage(s);
    p.drawText(`M ${i + 1}`, { x: 72, y: s[1] - 100, size: 24, font });
  });
  doc.getPages()[2].setRotation(degrees(90)); // retrato exibido deitado
  return doc.save();
}

const garbage = new TextEncoder().encode("isto não é um pdf");

describe("grupos de páginas (puro)", () => {
  it("calcula grupos a cada N, metades e rótulos", () => {
    expect(groupsEvery(7, 3)).toEqual([[1, 2, 3], [4, 5, 6], [7]]);
    expect(groupsEvery(2, 5)).toEqual([[1, 2]]);
    expect(groupsHalves(7)).toEqual([
      [1, 2, 3, 4],
      [5, 6, 7],
    ]);
    expect(groupsHalves(2)).toEqual([[1], [2]]);
    expect(() => groupsHalves(1)).toThrow(/só 1 página/);
    expect(() => groupsEvery(5, 0)).toThrow(/maior que zero/);
    expect(groupLabel([1, 2, 3])).toBe("1-3");
    expect(groupLabel([5])).toBe("5");
    expect(groupLabel([5, 4, 3])).toBe("5-3");
    expect(groupLabel([1, 3, 4])).toBe("1_3_4");
  });

  it("interpreta planos de divisão e recusa os impossíveis", () => {
    expect(planGroups({ mode: "ranges", ranges: "1-3, 4-8, 9-" }, 10)).toEqual([
      [1, 2, 3],
      [4, 5, 6, 7, 8],
      [9, 10],
    ]);
    expect(planGroups({ mode: "single" }, 3)).toEqual([[1], [2], [3]]);
    expect(planGroups({ mode: "every", n: 2 }, 5)).toEqual([[1, 2], [3, 4], [5]]);
    expect(() => planGroups({ mode: "every", n: 5 }, 5)).toThrow(/menor que 5/);
    expect(() => planGroups({ mode: "every", n: 1.5 }, 5)).toThrow(/inteiro/);
    expect(() => planGroups({ mode: "single" }, 1)).toThrow(/só 1 página/);
    expect(() => planGroups({ mode: "ranges", ranges: "1-3, 12" }, 10)).toThrow(/não existe/);
    expect(() => planGroups({ mode: "ranges", ranges: "" }, 10)).toThrow(/Informe/);
  });

  it("normaliza ângulos", () => {
    expect([0, 90, 180, 270, 360, 450, -90, -180, 89, 271].map(normalizeAngle)).toEqual([
      0, 90, 180, 270, 0, 90, 270, 180, 90, 270,
    ]);
    expect(normalizeAngle(Number.NaN)).toBe(0);
  });
});

describe("dividir", () => {
  it("gera um PDF por grupo, mantendo o conteúdo e a ordem (inclusive decrescente e sobreposta)", async () => {
    const src = await makePdf(10, { label: "P" });
    const parts = await splitByGroups(src, [[1, 2, 3], [9, 10], [5, 4], [3]]);
    expect(parts).toHaveLength(4);
    expect(await pageLabels(parts[0])).toEqual(["P 1", "P 2", "P 3"]);
    expect(await pageLabels(parts[1])).toEqual(["P 9", "P 10"]);
    expect(await pageLabels(parts[2])).toEqual(["P 5", "P 4"]);
    expect(await pageLabels(parts[3])).toEqual(["P 3"]);
  });

  it("divide a cada N páginas", async () => {
    const parts = await splitEvery(await makePdf(7, { label: "N" }), 3);
    expect(parts).toHaveLength(3);
    expect(await pageLabels(parts[2])).toEqual(["N 7"]);
    const counts = await Promise.all(
      parts.map(async (p) => (await PDFDocument.load(p)).getPageCount()),
    );
    expect(counts).toEqual([3, 3, 1]);
  });

  it("divide ao meio e por intervalos de texto", async () => {
    const src = await makePdf(7, { label: "H" });
    const half = await splitPdf(src, { mode: "half" });
    expect(half.total).toBe(7);
    expect(half.parts.map((p) => p.pages)).toEqual([
      [1, 2, 3, 4],
      [5, 6, 7],
    ]);
    expect(await pageLabels(half.parts[1].bytes)).toEqual(["H 5", "H 6", "H 7"]);
    const r = await splitPdf(src, { mode: "ranges", ranges: "2 a 3; 6-" });
    expect(r.parts.map((p) => p.pages)).toEqual([
      [2, 3],
      [6, 7],
    ]);
  });

  it("separa um PDF de 200 páginas em 200 arquivos, com progresso", async () => {
    const src = await makePdf(200, { label: "G" });
    const progress: number[] = [];
    const r = await splitPdf(src, { mode: "single" }, { onProgress: (f) => progress.push(f) });
    expect(r.parts).toHaveLength(200);
    expect(await pageLabels(r.parts[0].bytes)).toEqual(["G 1"]);
    expect(await pageLabels(r.parts[199].bytes)).toEqual(["G 200"]);
    expect(progress.at(-1)).toBe(1);
  });

  it("copia metadados com acentos para cada parte", async () => {
    const src = await makePdf(2, { title: "Relatório de ação — 2º semestre", author: "João Conceição" });
    const [a] = await splitByGroups(src, [[1]]);
    const doc = await PDFDocument.load(a);
    expect(doc.getTitle()).toBe("Relatório de ação — 2º semestre");
    expect(doc.getAuthor()).toBe("João Conceição");
  });

  it("recusa grupos inválidos, PDF protegido, vazio e falso", async () => {
    const src = await makePdf(3);
    await expect(splitByGroups(src, [[1, 4]])).rejects.toThrow(/página 4 não existe/);
    await expect(splitByGroups(src, [[]])).rejects.toThrow(/pelo menos uma página/);
    const enc = await encryptPdf(src, { userPassword: "senha" });
    await expect(splitEvery(enc, 1, { name: "boleto.pdf" })).rejects.toThrow(
      /boleto\.pdf.*protegido/,
    );
    await expect(splitPdf(new Uint8Array(), { mode: "single" })).rejects.toThrow(/vazio/);
    await expect(splitPdf(garbage, { mode: "single" }, { name: "x.pdf" })).rejects.toThrow(
      /não é um PDF/,
    );
  });

  it("respeita o cancelamento", async () => {
    const ac = new AbortController();
    ac.abort();
    await expect(
      splitPdf(await makePdf(3), { mode: "single" }, { signal: ac.signal }),
    ).rejects.toThrow(/cancelado/);
  });
});

describe("extrair", () => {
  it("extrai as páginas na ordem pedida e mantém título, autor e idioma", async () => {
    const base = await PDFDocument.load(
      await makePdf(6, { label: "Seção ç", title: "Edital nº 3/2026", author: "Prefeitura" }),
    );
    base.catalog.set(PDFName.of("Lang"), PDFString.of("pt-BR"));
    const src = await base.save();
    const out = await extractPages(src, [5, 2, 6]);
    expect(await pageLabels(out)).toEqual(["Seção ç 5", "Seção ç 2", "Seção ç 6"]);
    const doc = await PDFDocument.load(out);
    expect(doc.getTitle()).toBe("Edital nº 3/2026");
    expect(doc.getAuthor()).toBe("Prefeitura");
    expect(doc.catalog.lookup(PDFName.of("Lang"))?.toString()).toBe("(pt-BR)");
  });

  it("preserva o tamanho e a rotação original das páginas extraídas", async () => {
    const out = await extractPages(await mixedPdf(), [2, 3]);
    expect(await sizes(out)).toEqual([
      [842, 595],
      [595, 842],
    ]);
    expect(await rotations(out)).toEqual([0, 90]);
  });

  it("recusa lista vazia, página inexistente e PDF protegido", async () => {
    const src = await makePdf(3);
    await expect(extractPages(src, [])).rejects.toThrow(/pelo menos uma página/);
    await expect(extractPages(src, [0])).rejects.toThrow(/não existe/);
    await expect(extractPages(src, [4], { name: "a.pdf" })).rejects.toThrow(/"a\.pdf"/);
    const enc = await encryptPdf(src, { userPassword: "x" });
    await expect(extractPages(enc, [1])).rejects.toThrow(/protegido/);
  });
});

describe("remover", () => {
  it("remove páginas e informa o que sobrou", async () => {
    const r = await removePages(await makePdf(5, { label: "R" }), [4, 2, 2]);
    expect(r.removed).toEqual([2, 4]);
    expect(r.kept).toEqual([1, 3, 5]);
    expect(r.total).toBe(5);
    expect(await pageLabels(r.bytes)).toEqual(["R 1", "R 3", "R 5"]);
  });

  it("não deixa remover todas as páginas", async () => {
    await expect(removePages(await makePdf(3), [1, 2, 3])).rejects.toThrow(/todas as páginas/);
    await expect(removePages(await makePdf(3), [])).rejects.toThrow(/pelo menos uma/);
    await expect(removePages(await makePdf(3), [7])).rejects.toThrow(/não existe/);
  });

  it("remove 150 de 200 páginas e diminui o arquivo", async () => {
    const src = await makePdf(200, { label: "Z" });
    const drop = Array.from({ length: 150 }, (_, i) => i + 1);
    const r = await removePages(src, drop);
    expect(r.kept).toHaveLength(50);
    const labels = await pageLabels(r.bytes);
    expect(labels[0]).toBe("Z 151");
    expect(labels.at(-1)).toBe("Z 200");
    expect(r.bytes.length).toBeLessThan(src.length);
  });

  it("recusa PDF protegido e arquivo inválido", async () => {
    const enc = await encryptPdf(await makePdf(2), { userPassword: "x", ownerPassword: "y" });
    await expect(removePages(enc, [1])).rejects.toThrow(/protegido/);
    await expect(removePages(garbage, [1])).rejects.toThrow(/não é um PDF/);
  });
});

describe("girar", () => {
  it("soma ao /Rotate existente e normaliza", async () => {
    const src = await mixedPdf(); // rotações [0, 0, 90]
    const r = await rotatePages(src, { angle: 270 });
    expect(r.rotated).toEqual([1, 2, 3]);
    expect(await rotations(r.bytes)).toEqual([270, 270, 0]);
    const r2 = await rotatePages(r.bytes, { angle: 180 });
    expect(await rotations(r2.bytes)).toEqual([90, 90, 180]);
    // conteúdo preservado
    expect(await pageLabels(r2.bytes)).toEqual(["M 1", "M 2", "M 3"]);
  });

  it("filtra por orientação exibida (retrato/paisagem) e por páginas", async () => {
    const src = await mixedPdf();
    // exibidas: 1 retrato, 2 paisagem, 3 paisagem (retrato girado 90)
    expect((await pageInfos(src)).map((i) => [Math.round(i.width), Math.round(i.height)])).toEqual(
      [
        [595, 842],
        [842, 595],
        [842, 595],
      ],
    );
    const land = await rotatePages(src, { angle: 90, only: "landscape" });
    expect(land.rotated).toEqual([2, 3]);
    expect(await rotations(land.bytes)).toEqual([0, 90, 180]);
    const port = await rotatePages(src, { angle: 180, only: "portrait" });
    expect(port.rotated).toEqual([1]);
    expect(await rotations(port.bytes)).toEqual([180, 0, 90]);
    const some = await rotatePages(src, { angle: 90, pages: [1, 3], only: "portrait" });
    expect(some.rotated).toEqual([1]);
    const perPage = await rotatePages(src, { angle: 90, pages: [], perPage: { 2: 180, 3: 270 } });
    expect(perPage.rotated).toEqual([2, 3]);
    expect(await rotations(perPage.bytes)).toEqual([0, 180, 0]);
  });

  it("calcula deltas de prévia iguais aos aplicados", () => {
    const infos = [
      { width: 595, height: 842 },
      { width: 842, height: 595 },
    ];
    expect(rotationDeltas(infos, { angle: 90, only: "landscape", perPage: { 1: 90 } })).toEqual([
      90, 90,
    ]);
    expect(rotationDeltas(infos, { angle: 180, pages: [2], perPage: { 2: 180 } })).toEqual([0, 0]);
  });

  it("lida com /Rotate herdado do nó Pages e valores fora do padrão", async () => {
    const doc = await PDFDocument.load(await makePdf(2));
    doc.catalog.Pages().set(PDFName.of("Rotate"), PDFNumber.of(180));
    doc.getPages()[1].node.set(PDFName.of("Rotate"), PDFNumber.of(-90));
    const src = await doc.save();
    const r = await rotatePages(src, { angle: 90 });
    expect(await rotations(r.bytes)).toEqual([270, 0]);
  });

  it("devolve o arquivo original quando nada precisa girar", async () => {
    const src = await makePdf(2); // só retrato
    const r = await rotatePages(src, { angle: 90, only: "landscape" });
    expect(r.rotated).toEqual([]);
    expect(r.bytes).toBe(src);
  });

  it("preserva marcadores e metadados (altera o documento no lugar)", async () => {
    const doc = await PDFDocument.load(await makePdf(2, { title: "Declaração" }));
    const outline = doc.context.obj({ Type: "Outlines", Count: 0 });
    doc.catalog.set(PDFName.of("Outlines"), doc.context.register(outline));
    const r = await rotatePages(await doc.save(), { angle: 90 });
    const out = await PDFDocument.load(r.bytes);
    expect(out.getTitle()).toBe("Declaração");
    expect(out.catalog.get(PDFName.of("Outlines"))).toBeDefined();
  });

  it("gira 200 páginas e recusa entradas inválidas", async () => {
    const r = await rotatePages(await makePdf(200), { angle: 180 });
    expect(r.rotated).toHaveLength(200);
    expect(new Set(await rotations(r.bytes))).toEqual(new Set([180]));
    const src = await makePdf(2);
    await expect(rotatePages(src, { angle: 45 as never })).rejects.toThrow(/Ângulo inválido/);
    await expect(rotatePages(src, { angle: 90, pages: [3] })).rejects.toThrow(/não existe/);
    const enc = await encryptPdf(src, { userPassword: "x" });
    await expect(rotatePages(enc, { angle: 90 }, { name: "rg.pdf" })).rejects.toThrow(
      /rg\.pdf.*protegido/,
    );
  });
});

describe("montar documento (organizar)", () => {
  it("reordena, duplica, gira e intercala páginas de dois PDFs", async () => {
    const a = await makePdf(3, { label: "A" });
    const b = await makePdf(2, { label: "B" });
    const r = await buildDocument(
      [a, b],
      [
        { src: 1, page: 2, rotation: 0 },
        { src: 0, page: 1, rotation: 90 },
        { src: 0, page: 1, rotation: -90 },
        { src: 1, page: 1, rotation: 180 },
        { src: 0, page: 3, rotation: 0 },
      ],
    );
    expect(r.pageCount).toBe(5);
    expect(await pageLabels(r.bytes)).toEqual(["B 2", "A 1", "A 1", "B 1", "A 3"]);
    expect(await rotations(r.bytes)).toEqual([0, 90, 270, 180, 0]);
  });

  it("insere páginas em branco do tamanho (exibido) da página anterior", async () => {
    const mixed = await mixedPdf(); // 1 retrato, 2 paisagem, 3 retrato girado
    const r = await buildDocument(
      [mixed],
      [
        { src: 0, page: null, rotation: 0 }, // antes de tudo: como a primeira real (girada 90 → deitada)
        { src: 0, page: 1, rotation: 90 },
        { src: 0, page: 2, rotation: 0 },
        { src: 0, page: null, rotation: 0 },
        { src: 0, page: 3, rotation: 0 },
        { src: 0, page: null, rotation: 90 },
      ],
    );
    expect(await pageLabels(r.bytes)).toEqual(["", "M 1", "M 2", "", "M 3", ""]);
    const s = await sizes(r.bytes);
    expect(s[0]).toEqual([842, 595]);
    expect(s[3]).toEqual([842, 595]);
    // anterior é retrato girado 90 (exibido 842x595) → branco 842x595, girado 90
    expect(s[5]).toEqual([842, 595]);
    expect(await rotations(r.bytes)).toEqual([0, 90, 0, 0, 90, 90]);
  });

  it("usa A4 quando só há páginas em branco e copia metadados do primeiro PDF", async () => {
    const r = await buildDocument([await makePdf(1)], [{ src: 0, page: null, rotation: 0 }]);
    expect(await sizes(r.bytes)).toEqual([[595, 842]]);
    const t = await buildDocument(
      [await makePdf(1, { title: "Ofício" }), await makePdf(1, { title: "Outro" })],
      [
        { src: 0, page: 1, rotation: 0 },
        { src: 1, page: 1, rotation: 0 },
      ],
    );
    expect((await PDFDocument.load(t.bytes)).getTitle()).toBe("Ofício");
  });

  it("monta 200 páginas de 2 arquivos e recusa planos inválidos", async () => {
    const a = await makePdf(100, { label: "A" });
    const b = await makePdf(100, { label: "B" });
    const plan = Array.from({ length: 200 }, (_, i) => ({
      src: i % 2,
      page: Math.floor(i / 2) + 1,
      rotation: 0,
    }));
    const r = await buildDocument([a, b], plan);
    expect(r.pageCount).toBe(200);
    const labels = await pageLabels(r.bytes);
    expect(labels.slice(0, 4)).toEqual(["A 1", "B 1", "A 2", "B 2"]);
    await expect(buildDocument([a], [])).rejects.toThrow(/pelo menos uma página/);
    await expect(buildDocument([a], [{ src: 3, page: 1, rotation: 0 }])).rejects.toThrow(
      /origem inválido/,
    );
    await expect(buildDocument([a], [{ src: 0, page: 101, rotation: 0 }])).rejects.toThrow(
      /não existe/,
    );
    const enc = await encryptPdf(a, { userPassword: "x" });
    await expect(
      buildDocument([enc], [{ src: 0, page: 1, rotation: 0 }], { names: ["cofre.pdf"] }),
    ).rejects.toThrow(/cofre\.pdf.*protegido/);
  });
});
