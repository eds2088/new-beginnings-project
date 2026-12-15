import { describe, expect, it } from "vitest";
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  StandardFonts,
  concatTransformationMatrix,
  degrees,
  rgb,
} from "pdf-lib";
import {
  addPageNumbers,
  addWatermark,
  formatPageLabel,
  pageGeometry,
  parseHexColor,
  planPageNumbers,
  tileCenters,
  visualToUser,
  type NumberPosition,
  type WatermarkPlacement,
} from "@/engine/stamp";
import { encryptPdf } from "@/engine/qpdf";
import { makePdf, pageLabels } from "../../../tests/unit/helpers";
import { inspectVisual, makeFakeJpeg, makePng, type VisualText } from "./stamp-fixtures";

/**
 * Páginas "difíceis": /Rotate 0/90/180/270 combinados com MediaBox e CropBox que não
 * começam em 0,0. Cada página tem o texto "conteudo N" para conferir que nada sumiu.
 */
async function trickyPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const specs = [
    { rot: 0, media: [0, 0, 595, 842], crop: null },
    { rot: 90, media: [100, 200, 595, 842], crop: [120, 230, 500, 700] },
    { rot: 180, media: [-300, -400, 612, 792], crop: null },
    { rot: 270, media: [50, 60, 842, 595], crop: [70, 80, 700, 500] },
    { rot: -90, media: [0, 0, 400, 600], crop: null },
  ] as const;
  specs.forEach((s, i) => {
    const page = doc.addPage([s.media[2], s.media[3]]);
    page.setMediaBox(s.media[0], s.media[1], s.media[2], s.media[3]);
    if (s.crop) page.setCropBox(s.crop[0], s.crop[1], s.crop[2], s.crop[3]);
    page.setRotation(degrees(s.rot));
    const box = s.crop ?? s.media;
    page.drawText(`conteudo ${i + 1}`, { x: box[0] + 40, y: box[1] + 40, size: 10, font });
  });
  return doc.save();
}

const near = (a: number, b: number, tol = 2) => Math.abs(a - b) <= tol;

function findText(texts: VisualText[], re: RegExp): VisualText {
  const t = texts.find((x) => re.test(x.str));
  if (!t)
    throw new Error(`texto ${re} não encontrado em ${JSON.stringify(texts.map((x) => x.str))}`);
  return t;
}

describe("geometria da página", () => {
  it("considera /Rotate, MediaBox deslocada e CropBox", async () => {
    const doc = await PDFDocument.load(await trickyPdf());
    const g = doc.getPages().map(pageGeometry);
    expect(g[0]).toMatchObject({
      x: 0,
      y: 0,
      width: 595,
      height: 842,
      rotation: 0,
      vw: 595,
      vh: 842,
    });
    expect(g[1]).toMatchObject({
      x: 120,
      y: 230,
      width: 500,
      height: 700,
      rotation: 90,
      vw: 700,
      vh: 500,
    });
    expect(g[2]).toMatchObject({ x: -300, y: -400, rotation: 180, vw: 612, vh: 792 });
    expect(g[3]).toMatchObject({
      x: 70,
      y: 80,
      width: 700,
      height: 500,
      rotation: 270,
      vw: 500,
      vh: 700,
    });
    expect(g[4].rotation).toBe(270); // -90 normalizado
  });

  it("converte cantos visuais para o espaço do PDF", () => {
    const g = { x: 10, y: 20, width: 100, height: 200, rotation: 90 as const, vw: 200, vh: 100 };
    // canto inferior esquerdo visual de uma página girada 90° = canto inferior direito do PDF
    expect(visualToUser(g, 0, 0)).toEqual([110, 20]);
    expect(visualToUser(g, 200, 100)).toEqual([10, 220]);
  });

  it("mosaico cobre a página e respeita o limite de peças", () => {
    const c = tileCenters(595, 842, 200, 40, 45);
    expect(c.length).toBeGreaterThan(6);
    expect(c.some(([x, y]) => near(x, 297.5, 1) && near(y, 421, 1))).toBe(true);
    expect(tileCenters(595, 842, 5, 5, 0, 50)).toHaveLength(50);
  });

  it("cores hexadecimais", () => {
    expect(parseHexColor("#ff0000")).toEqual(rgb(1, 0, 0));
    expect(parseHexColor("0f0")).toEqual(rgb(0, 1, 0));
    expect(parseHexColor("azul")).toEqual(rgb(0, 0, 0));
  });
});

describe("formatos de numeração", () => {
  it("gera os rótulos de cada formato", () => {
    expect(formatPageLabel("n", 3, 12)).toBe("3");
    expect(formatPageLabel("n-de-total", 3, 12)).toBe("3 de 12");
    expect(formatPageLabel("pagina-n", 3, 12)).toBe("Página 3");
    expect(formatPageLabel("pagina-n-de-total", 3, 12)).toBe("Página 3 de 12");
    expect(formatPageLabel("n-barra-total", 3, 12)).toBe("3/12");
    expect(formatPageLabel("personalizado", 7, 9, "Processo 123 — fl. {n}")).toBe(
      "Processo 123 — fl. 7",
    );
    expect(formatPageLabel("personalizado", 7, 9, "{ n } / { TOTAL }\n")).toBe("7 / 9 ");
  });

  it("planeja páginas com intervalo, capa pulada e início personalizado", () => {
    expect(planPageNumbers(5, { skipFirst: true, format: "n-de-total" })).toEqual([
      { page: 2, label: "1 de 4" },
      { page: 3, label: "2 de 4" },
      { page: 4, label: "3 de 4" },
      { page: 5, label: "4 de 4" },
    ]);
    expect(planPageNumbers(10, { pages: "3-5", startAt: 10, format: "n-barra-total" })).toEqual([
      { page: 3, label: "10/12" },
      { page: 4, label: "11/12" },
      { page: 5, label: "12/12" },
    ]);
    expect(planPageNumbers(3, { pages: "todas" })).toHaveLength(3);
    expect(() => planPageNumbers(3, { pages: "2-9" })).toThrow(/não existe/);
  });
});

describe("addPageNumbers", () => {
  it("numera no rodapé central por padrão, sem perder o conteúdo", async () => {
    const r = await addPageNumbers(await makePdf(3));
    expect(r).toMatchObject({ pageCount: 3, stamped: 3, warnings: [] });
    const v = await inspectVisual(r.bytes);
    for (let i = 0; i < 3; i++) {
      const t = findText(v[i].texts, /^\d+$/);
      expect(t.str).toBe(String(i + 1));
      expect(near(t.x + t.width / 2, v[i].vw / 2)).toBe(true);
      expect(t.y).toBeGreaterThan(28);
      expect(t.y).toBeLessThan(40);
      expect(near(t.angle, 0, 0.5)).toBe(true);
      expect(findText(v[i].texts, /Pagina/).str).toBe(`Pagina ${i + 1}`);
    }
  });

  const positions: NumberPosition[] = [
    "topo-esquerda",
    "topo-centro",
    "topo-direita",
    "rodape-esquerda",
    "rodape-centro",
    "rodape-direita",
  ];

  it.each(positions)(
    "posição %s fica de pé e no lugar certo em páginas giradas e com caixas deslocadas",
    async (position) => {
      const margin = 30;
      const r = await addPageNumbers(await trickyPdf(), {
        position,
        format: "pagina-n-de-total",
        margin,
        fontSize: 12,
      });
      const v = await inspectVisual(r.bytes);
      expect(v).toHaveLength(5);
      v.forEach((pg, i) => {
        const t = findText(pg.texts, /^Página/);
        expect(t.str).toBe(`Página ${i + 1} de 5`);
        // de pé, como o leitor mostra
        expect(near(t.angle, 0, 0.5)).toBe(true);
        const left = t.x;
        const right = t.x + t.width;
        if (position.endsWith("esquerda")) expect(near(left, margin)).toBe(true);
        else if (position.endsWith("direita")) expect(near(right, pg.vw - margin)).toBe(true);
        else expect(near((left + right) / 2, pg.vw / 2)).toBe(true);
        if (position.startsWith("topo")) {
          expect(t.y).toBeLessThan(pg.vh - margin - 7);
          expect(t.y).toBeGreaterThan(pg.vh - margin - 14);
        } else {
          expect(t.y).toBeGreaterThan(margin);
          expect(t.y).toBeLessThan(margin + 5);
        }
        // conteúdo original preservado
        expect(pg.texts.some((x) => x.str === `conteudo ${i + 1}`)).toBe(true);
      });
    },
  );

  it("modelo personalizado com acentos usa Helvetica; fora do WinAnsi usa Roboto", async () => {
    const pdf = await makePdf(2);
    const a = await addPageNumbers(pdf, {
      format: "personalizado",
      template: "Processo nº 123 — fl. {n} (ação)",
      startAt: 41,
    });
    expect(await pageLabels(a.bytes)).toEqual([
      "Pagina 1Processo nº 123 — fl. 41 (ação)",
      "Pagina 2Processo nº 123 — fl. 42 (ação)",
    ]);
    const fontsA = await fontNames(a.bytes);
    expect(fontsA.some((f) => /Helvetica/.test(f))).toBe(true);
    expect(fontsA.some((f) => /Roboto/.test(f))).toBe(false);

    const b = await addPageNumbers(pdf, {
      format: "personalizado",
      template: "Ω Folha {n} de {total} → ✓",
    });
    const vb = await inspectVisual(b.bytes);
    expect(findText(vb[0].texts, /Folha/).str).toContain("Folha 1 de 2");
    expect((await fontNames(b.bytes)).some((f) => /Roboto/.test(f))).toBe(true);
  });

  it("troca caracteres sem desenho (emoji) por ? e avisa", async () => {
    const r = await addPageNumbers(await makePdf(1), {
      format: "personalizado",
      template: "Pág. {n} 🙂",
    });
    expect(r.warnings.join(" ")).toMatch(/não existem na fonte/);
    expect((await pageLabels(r.bytes))[0]).toContain("Pág. 1 ?");
  });

  it("pula a capa, aplica intervalo e cor", async () => {
    const r = await addPageNumbers(await makePdf(6), {
      skipFirst: true,
      pages: "1-4",
      format: "n-de-total",
      color: "#cc0000",
    });
    expect(r.stamped).toBe(3);
    const labels = await pageLabels(r.bytes);
    expect(labels).toEqual([
      "Pagina 1",
      "Pagina 21 de 3",
      "Pagina 32 de 3",
      "Pagina 43 de 3",
      "Pagina 5",
      "Pagina 6",
    ]);
    const doc = await PDFDocument.load(r.bytes);
    const content = await pageContentText(doc, 1);
    expect(content).toMatch(/0\.8 0 0 rg/);
  });

  it("isola o conteúdo original: uma matriz deixada aberta não desloca o número", async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    // conteúdo "mal-comportado": espelha a página e não restaura o estado gráfico
    page.pushOperators(concatTransformationMatrix(1, 0, 0, -1, 0, 842));
    const bytes = await doc.save();
    const r = await addPageNumbers(bytes, { position: "rodape-direita", margin: 20 });
    const v = await inspectVisual(r.bytes);
    const t = findText(v[0].texts, /^1$/);
    expect(near(t.x + t.width, 575)).toBe(true);
    expect(t.y).toBeLessThan(30);
    expect(near(t.angle, 0, 0.5)).toBe(true);
  });

  it("aguenta 200 páginas e informa o progresso", async () => {
    const progress: number[] = [];
    const r = await addPageNumbers(await makePdf(200), {
      format: "n-barra-total",
      onProgress: (f) => progress.push(f),
    });
    expect(r.stamped).toBe(200);
    const labels = await pageLabels(r.bytes);
    expect(labels[199]).toBe("Pagina 200200/200");
    expect(progress.at(-1)).toBe(1);
    expect(progress.length).toBeGreaterThan(3);
  });

  it("erros amigáveis: protegido, inválido, sem páginas, modelo sem {n}, cancelado", async () => {
    const enc = await encryptPdf(await makePdf(1), { userPassword: "segredo" });
    await expect(addPageNumbers(enc, { name: "relatório ção.pdf" })).rejects.toThrow(
      /relatório ção\.pdf.*protegido/,
    );
    await expect(addPageNumbers(new TextEncoder().encode("não é pdf"))).rejects.toThrow(
      /não é um PDF/,
    );
    await expect(addPageNumbers(new Uint8Array())).rejects.toThrow(/vazio/);
    await expect(addPageNumbers(await makePdf(1), { skipFirst: true })).rejects.toThrow(
      /Nenhuma página/,
    );
    await expect(
      addPageNumbers(await makePdf(1), { format: "personalizado", template: "fl." }),
    ).rejects.toThrow(/\{n\}/);
    const ac = new AbortController();
    ac.abort();
    await expect(addPageNumbers(await makePdf(2), { signal: ac.signal })).rejects.toThrow(
      /cancelado/,
    );
  });
});

describe("addWatermark", () => {
  it("texto no centro, a 45°, com opacidade", async () => {
    const r = await addWatermark(await makePdf(2), { text: "CONFIDENCIAL", opacity: 0.25 });
    const v = await inspectVisual(r.bytes);
    for (const pg of v) {
      const t = findText(pg.texts, /CONFIDENCIAL/);
      expect(near(t.angle, 45, 0.5)).toBe(true);
      expect(near(t.cx, pg.vw / 2, 6)).toBe(true);
      expect(near(t.cy, pg.vh / 2, 6)).toBe(true);
    }
    const doc = await PDFDocument.load(r.bytes);
    const gs = extGStates(doc, 0);
    expect(gs.some((d) => d.get(PDFName.of("ca"))?.toString() === "0.25")).toBe(true);
  });

  it("fica de pé e centralizado como o leitor vê em páginas giradas/deslocadas", async () => {
    const r = await addWatermark(await trickyPdf(), {
      text: "RASCUNHO",
      rotation: 0,
      fontSize: 40,
    });
    const v = await inspectVisual(r.bytes);
    v.forEach((pg) => {
      const t = findText(pg.texts, /RASCUNHO/);
      expect(near(t.angle, 0, 0.5)).toBe(true);
      expect(near(t.cx, pg.vw / 2, 4)).toBe(true);
      expect(near(t.cy, pg.vh / 2, 6)).toBe(true);
    });
  });

  const corners: WatermarkPlacement[] = [
    "superior-esquerdo",
    "superior-direito",
    "inferior-esquerdo",
    "inferior-direito",
  ];
  it.each(corners)("canto %s em páginas giradas", async (placement) => {
    const margin = 24;
    const r = await addWatermark(await trickyPdf(), {
      text: "CÓPIA",
      rotation: 0,
      fontSize: 20,
      placement,
      margin,
    });
    const v = await inspectVisual(r.bytes);
    v.forEach((pg) => {
      const t = findText(pg.texts, /CÓPIA/);
      expect(near(t.angle, 0, 0.5)).toBe(true);
      if (placement.endsWith("esquerdo")) expect(near(t.x, margin)).toBe(true);
      else expect(near(t.x + t.width, pg.vw - margin)).toBe(true);
      if (placement.startsWith("superior")) expect(t.y).toBeGreaterThan(pg.vh - margin - 20);
      else expect(t.y).toBeLessThan(margin + 8);
    });
  });

  it("mosaico repete o texto girado pela página", async () => {
    const r = await addWatermark(await trickyPdf(), {
      text: "Uso restrito",
      placement: "mosaico",
      fontSize: 24,
      rotation: 30,
    });
    const v = await inspectVisual(r.bytes);
    for (const pg of v) {
      const marks = pg.texts.filter((t) => t.str === "Uso restrito");
      expect(marks.length).toBeGreaterThan(8);
      expect(marks.every((t) => near(t.angle, 30, 0.5))).toBe(true);
      // espalhado: há marcas nas quatro metades da página
      expect(marks.some((t) => t.cx < pg.vw / 2)).toBe(true);
      expect(marks.some((t) => t.cx > pg.vw / 2)).toBe(true);
      expect(marks.some((t) => t.cy < pg.vh / 2)).toBe(true);
      expect(marks.some((t) => t.cy > pg.vh / 2)).toBe(true);
    }
  });

  it("aplica só no intervalo pedido e usa Roboto quando precisa", async () => {
    const r = await addWatermark(await makePdf(4), {
      text: "Ação № 5 — ✓",
      pages: "2, 4",
      rotation: 0,
    });
    expect(r.stamped).toBe(2);
    const v = await inspectVisual(r.bytes);
    expect(v.map((p) => p.texts.some((t) => /Ação № 5/.test(t.str)))).toEqual([
      false,
      true,
      false,
      true,
    ]);
    expect((await fontNames(r.bytes)).some((f) => /Roboto/.test(f))).toBe(true);
  });

  it("imagem PNG centralizada com a escala pedida, inclusive em página girada", async () => {
    const png = makePng(40, 20, (x) => (x < 20 ? [255, 0, 0, 255] : [0, 0, 255, 128]));
    const r = await addWatermark(await trickyPdf(), {
      image: png,
      imageScale: 0.5,
      rotation: 0,
      opacity: 0.5,
    });
    const v = await inspectVisual(r.bytes, { images: true });
    v.forEach((pg) => {
      expect(pg.images).toHaveLength(1);
      const im = pg.images[0];
      const w = im.bbox.maxX - im.bbox.minX;
      const h = im.bbox.maxY - im.bbox.minY;
      expect(near(w, pg.vw * 0.5, 1)).toBe(true);
      expect(near(h, w / 2, 1)).toBe(true);
      expect(near(im.center[0], pg.vw / 2, 1)).toBe(true);
      expect(near(im.center[1], pg.vh / 2, 1)).toBe(true);
      // de pé: o canto (0,0) da imagem (inferior esquerdo) fica embaixo à esquerda
      const [x0, y0] = im.corners[0];
      expect(near(x0, im.bbox.minX, 1) && near(y0, im.bbox.minY, 1)).toBe(true);
    });
  });

  it("JPEG com EXIF Orientation 6 aparece de pé (sem recomprimir e sem EXIF)", async () => {
    const jpg = makeFakeJpeg(40, 20, { orientation: 6 });
    const r = await addWatermark(await makePdf(1), {
      image: jpg,
      imageScale: 0.4,
      rotation: 0,
      placement: "inferior-direito",
      margin: 10,
    });
    const [pg] = await inspectVisual(r.bytes, { images: true });
    const im = pg.images[0];
    const w = im.bbox.maxX - im.bbox.minX;
    const h = im.bbox.maxY - im.bbox.minY;
    expect(near(w, 595 * 0.4, 1)).toBe(true);
    expect(near(h, w * 2, 1)).toBe(true); // retrato depois de girar
    expect(near(im.bbox.maxX, 585, 1)).toBe(true);
    expect(near(im.bbox.minY, 10, 1)).toBe(true);
    // topo esquerdo gravado (0,1) deve aparecer no topo direito (giro horário de 90°)
    expect(near(im.corners[2][0], im.bbox.maxX, 1)).toBe(true);
    expect(near(im.corners[2][1], im.bbox.maxY, 1)).toBe(true);
    // a imagem incorporada não carrega mais o bloco EXIF
    const doc = await PDFDocument.load(r.bytes);
    const raw = await imageStreamBytes(doc);
    expect(raw.length).toBeLessThan(jpg.length);
    expect([raw[0], raw[1]]).toEqual([0xff, 0xd8]);
    expect(Buffer.from(raw).includes(Buffer.from("Exif"))).toBe(false);
  });

  it("imagem girada a 45° continua centralizada", async () => {
    const r = await addWatermark(await makePdf(1), {
      image: makePng(10, 10),
      imageScale: 0.3,
      rotation: 45,
    });
    const [pg] = await inspectVisual(r.bytes, { images: true });
    const im = pg.images[0];
    expect(near(im.center[0], 297.5, 1)).toBe(true);
    expect(near(im.center[1], 421, 1)).toBe(true);
    expect(near(im.bbox.maxX - im.bbox.minX, 595 * 0.3 * Math.SQRT2, 2)).toBe(true);
  });

  it("avisa quando o texto é maior que a página", async () => {
    const r = await addWatermark(await makePdf(1), {
      text: "CONFIDENCIAL CONFIDENCIAL",
      fontSize: 200,
      rotation: 0,
    });
    expect(r.warnings.join(" ")).toMatch(/maior que a página/);
  });

  it("erros amigáveis", async () => {
    await expect(addWatermark(await makePdf(1), { text: "   " })).rejects.toThrow(/texto/);
    await expect(
      addWatermark(await makePdf(1), {
        image: new TextEncoder().encode("GIF89a........................"),
      }),
    ).rejects.toThrow(/PNG ou JPG/);
    const broken = makePng(4, 4).slice(0, 40);
    await expect(addWatermark(await makePdf(1), { image: broken })).rejects.toThrow(
      /imagem da marca d'água/,
    );
    const enc = await encryptPdf(await makePdf(1), { userPassword: "x" });
    await expect(addWatermark(enc, { text: "X", name: "fatura.pdf" })).rejects.toThrow(
      /fatura\.pdf.*protegido/,
    );
    await expect(addWatermark(await makePdf(2), { text: "X", pages: "5" })).rejects.toThrow(
      /não existe/,
    );
  });

  it("mosaico em 200 páginas", async () => {
    const r = await addWatermark(await makePdf(200), { text: "CÓPIA", placement: "mosaico" });
    expect(r.stamped).toBe(200);
    const doc = await PDFDocument.load(r.bytes);
    expect(doc.getPageCount()).toBe(200);
    // o estado gráfico de opacidade é um só objeto compartilhado
    const refs = new Set(
      [0, 199].flatMap((i) => {
        const res = doc.getPage(i).node.Resources()!;
        const dict = res.lookup(PDFName.of("ExtGState"), PDFDict);
        return dict.values().map((v) => v.toString());
      }),
    );
    expect(refs.size).toBe(1);
  });
});

// ───────────── utilidades de inspeção ─────────────

async function fontNames(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  const names: string[] = [];
  for (const page of doc.getPages()) {
    const fonts = page.node.Resources()?.lookupMaybe(PDFName.of("Font"), PDFDict);
    if (!fonts) continue;
    for (const v of fonts.values()) {
      const d = doc.context.lookup(v, PDFDict);
      names.push(d.get(PDFName.of("BaseFont"))?.toString() ?? "");
    }
  }
  return names;
}

function extGStates(doc: PDFDocument, pageIndex: number): PDFDict[] {
  const res = doc.getPage(pageIndex).node.Resources();
  const dict = res?.lookupMaybe(PDFName.of("ExtGState"), PDFDict);
  return dict ? dict.values().map((v) => doc.context.lookup(v, PDFDict)) : [];
}

async function pageContentText(doc: PDFDocument, pageIndex: number): Promise<string> {
  const { inflateSync } = await import("node:zlib");
  const contents = doc.getPage(pageIndex).node.Contents();
  const streams =
    contents instanceof PDFArray
      ? contents.asArray().map((r) => doc.context.lookup(r))
      : [contents];
  return streams
    .map((s) => {
      const raw = s as unknown as { contents: Uint8Array; dict: PDFDict };
      const filter = raw.dict.get(PDFName.of("Filter"))?.toString();
      const data =
        filter === "/FlateDecode" ? inflateSync(raw.contents) : Buffer.from(raw.contents);
      return data.toString("latin1");
    })
    .join("\n");
}

async function imageStreamBytes(doc: PDFDocument): Promise<Uint8Array> {
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    const s = obj as unknown as { dict?: PDFDict; contents?: Uint8Array };
    if (s.dict?.get(PDFName.of("Subtype"))?.toString() === "/Image" && s.contents)
      return s.contents;
  }
  throw new Error("sem imagem");
}
