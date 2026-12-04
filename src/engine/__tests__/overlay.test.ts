import { describe, expect, it } from "vitest";
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFStream,
  StandardFonts,
  degrees,
} from "pdf-lib";
import {
  TEXT_ASCENT,
  applyOverlay,
  arrowGeometry,
  formatDateBR,
  markPath,
  objectBounds,
  pageGeom,
  resizeObject,
  smoothPath,
  simplifyPoints,
  translateObject,
  visualToUser,
  type OverlayObject,
  type TextObj,
} from "@/engine/overlay";
import { encryptPdf } from "@/engine/qpdf";
import { STD_FONTS, makePdf } from "../../../tests/unit/helpers";
import { rgbaPng } from "./overlay-fixtures";

// ───────── fixtures ─────────

/** Cabeçalho JPEG mínimo (SOF0) — o pdf-lib só lê o cabeçalho ao incorporar. */
function fakeJpeg(w: number, h: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    h >> 8,
    h & 255,
    w >> 8,
    w & 255,
    0x03,
    0x01,
    0x11,
    0x00,
    0x02,
    0x11,
    0x01,
    0x03,
    0x11,
    0x01,
    0xff,
    0xd9,
  ]);
}

async function pdfjsDoc(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), standardFontDataUrl: STD_FONTS });
  const doc = await task.promise;
  return Object.assign(doc, { close: () => task.destroy() });
}

/** Itens de texto com posição VISUAL (viewport do pdf.js, escala 1) e direção. */
async function visualText(bytes: Uint8Array, pageNo = 1) {
  const doc = await pdfjsDoc(bytes);
  const page = await doc.getPage(pageNo);
  const vp = page.getViewport({ scale: 1 });
  const tc = await page.getTextContent();
  const out = tc.items
    .filter((it): it is Extract<typeof it, { str: string }> => "str" in it && !!it.str.trim())
    .map((it) => {
      const t = it.transform as number[];
      const [vx, vy] = vp.convertToViewportPoint(t[4], t[5]);
      const [dx, dy] = vp.convertToViewportPoint(t[4] + t[0], t[5] + t[1]);
      return { str: it.str, x: vx, y: vy, dirX: dx - vx, dirY: dy - vy };
    });
  await doc.close();
  return { items: out, width: vp.width, height: vp.height };
}

async function opNames(bytes: Uint8Array, pageNo = 1): Promise<string[]> {
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjsDoc(bytes);
  const page = await doc.getPage(pageNo);
  const ops = await page.getOperatorList();
  const names = Object.fromEntries(Object.entries(lib.OPS).map(([k, v]) => [v, k]));
  await doc.close();
  return ops.fnArray.map((f: number) => names[f]);
}

function imageXObjects(doc: PDFDocument, pageIndex: number): number {
  const res = doc.getPage(pageIndex).node.Resources();
  const xo = res?.lookupMaybe(PDFName.of("XObject"), PDFDict);
  if (!xo) return 0;
  return xo
    .keys()
    .map((k) => xo.lookup(k))
    .filter(
      (s) => s instanceof PDFStream && s.dict.get(PDFName.of("Subtype"))?.toString() === "/Image",
    ).length;
}

const text = (o: Partial<TextObj> & { text: string }): TextObj => ({
  id: "t",
  type: "text",
  page: 0,
  x: 100,
  y: 120,
  size: 14,
  color: "#000000",
  ...o,
});

// ───────── testes ─────────

describe("geometria das páginas", () => {
  it("considera /Rotate e CropBox ao converter coordenadas visuais", async () => {
    const doc = await PDFDocument.create();
    const p = doc.addPage([600, 800]);
    p.setCropBox(50, 100, 400, 500); // x0=50 y0=100 x1=450 y1=600
    const g0 = pageGeom(p);
    expect(g0).toMatchObject({ x0: 50, y0: 100, x1: 450, y1: 600, width: 400, height: 500 });
    expect(visualToUser(g0, 0, 0)).toEqual([50, 600]); // topo esquerdo
    p.setRotation(degrees(90));
    const g90 = pageGeom(p);
    expect([g90.width, g90.height]).toEqual([500, 400]);
    expect(visualToUser(g90, 0, 0)).toEqual([50, 100]);
    expect(visualToUser(g90, 500, 0)).toEqual([50, 600]);
    p.setRotation(degrees(180));
    expect(visualToUser(pageGeom(p), 0, 0)).toEqual([450, 100]);
    p.setRotation(degrees(270));
    expect(visualToUser(pageGeom(p), 0, 0)).toEqual([450, 600]);
    p.setRotation(degrees(-90)); // = 270
    expect(pageGeom(p).rotation).toBe(270);
  });

  it("texto fica na posição visual certa e na horizontal em páginas giradas e recortadas", async () => {
    for (const rot of [0, 90, 180, 270]) {
      const doc = await PDFDocument.create();
      const p = doc.addPage([595, 842]);
      p.setCropBox(30, 40, 500, 700);
      p.setRotation(degrees(rot));
      const src = await doc.save();
      const r = await applyOverlay(src, [text({ text: "Olá, ação", x: 60, y: 80, size: 20 })]);
      const { items } = await visualText(r.bytes);
      const it = items.find((i) => i.str.includes("Olá"));
      expect(it, `rotação ${rot}`).toBeTruthy();
      expect(it!.x).toBeCloseTo(60, 0);
      expect(it!.y).toBeCloseTo(80 + 20 * TEXT_ASCENT, 0);
      // a direção do texto aponta para a direita na tela (não fica de lado)
      expect(it!.dirX).toBeGreaterThan(0.9);
      expect(Math.abs(it!.dirY)).toBeLessThan(0.01);
    }
  });

  it("CropBox herdada da árvore de páginas é respeitada", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([400, 400]);
    const pages = doc.catalog.lookup(PDFName.of("Pages"), PDFDict);
    pages.set(PDFName.of("CropBox"), doc.context.obj([100, 100, 300, 300]));
    const page = doc.getPage(0);
    expect(pageGeom(page)).toMatchObject({ x0: 100, y0: 100, width: 200, height: 200 });
  });
});

describe("applyOverlay", () => {
  it("desenha texto multilinha, negrito, centralizado e com caracteres fora do WinAnsi", async () => {
    const src = await makePdf(2);
    const r = await applyOverlay(src, [
      text({ id: "a", text: "Nome: João Conceição\nCPF: 123", bold: true }),
      text({ id: "b", page: 1, text: "Łódź — Ωmega", color: "#1d4ed8" }),
      text({ id: "c", page: 1, text: "Centro", align: "center", x: 297, y: 400 }),
      text({ id: "vazio", text: "   " }),
    ]);
    expect(r.pagesChanged).toBe(2);
    expect(r.objectsDrawn).toBe(3);
    const p1 = await visualText(r.bytes, 1);
    expect(p1.items.map((i) => i.str)).toEqual(
      expect.arrayContaining(["Nome: João Conceição", "CPF: 123"]),
    );
    const l1 = p1.items.find((i) => i.str.startsWith("Nome"))!;
    const l2 = p1.items.find((i) => i.str.startsWith("CPF"))!;
    expect(l2.y - l1.y).toBeCloseTo(14 * 1.2, 0);
    const p2 = await visualText(r.bytes, 2);
    expect(p2.items.map((i) => i.str).join("|")).toContain("Łódź — Ωmega");
    const c = p2.items.find((i) => i.str === "Centro")!;
    const doc = await PDFDocument.create();
    const w = (await doc.embedFont(StandardFonts.Helvetica)).widthOfTextAtSize("Centro", 14);
    expect(c.x).toBeCloseTo(297 - w / 2, 0);
    // a fonte Unicode (Roboto) foi incorporada só para a página 2
    const out = await PDFDocument.load(r.bytes);
    const fontNames = (pi: number) => {
      const f = out.getPage(pi).node.Resources()!.lookup(PDFName.of("Font"), PDFDict);
      return f
        .keys()
        .map((k) => (f.lookup(k, PDFDict).get(PDFName.of("BaseFont")) ?? "").toString());
    };
    expect(fontNames(0).join()).toContain("Helvetica-Bold");
    expect(fontNames(1).join()).toMatch(/Roboto/);
  });

  it("desenha traços, formas, linhas com seta, marcas, corretivo e marca-texto", async () => {
    const src = await makePdf(1);
    const objs: OverlayObject[] = [
      {
        id: "s",
        type: "stroke",
        page: 0,
        points: [
          { x: 10, y: 10 },
          { x: 20, y: 30 },
          { x: 40, y: 20 },
          { x: 60, y: 50 },
        ],
        color: "#dc2626",
        width: 3,
      },
      { id: "dot", type: "stroke", page: 0, points: [{ x: 200, y: 200 }], color: "#000", width: 4 },
      {
        id: "r",
        type: "rect",
        page: 0,
        x: 50,
        y: 300,
        w: 100,
        h: 40,
        stroke: "#16a34a",
        strokeWidth: 2,
        fill: null,
      },
      {
        id: "e",
        type: "ellipse",
        page: 0,
        x: 200,
        y: 300,
        w: 80,
        h: 50,
        stroke: "#1d4ed8",
        strokeWidth: 2,
        fill: null,
      },
      {
        id: "w",
        type: "rect",
        page: 0,
        x: 60,
        y: 80,
        w: 150,
        h: 30,
        stroke: null,
        strokeWidth: 0,
        fill: "#ffffff",
        whiteout: true,
      },
      {
        id: "h",
        type: "rect",
        page: 0,
        x: 60,
        y: 90,
        w: 150,
        h: 14,
        stroke: null,
        strokeWidth: 0,
        fill: "#fde047",
        fillOpacity: 0.4,
        highlight: true,
      },
      {
        id: "hs",
        type: "stroke",
        page: 0,
        points: [
          { x: 70, y: 500 },
          { x: 300, y: 500 },
        ],
        color: "#fde047",
        width: 12,
        opacity: 0.4,
        highlight: true,
      },
      {
        id: "l",
        type: "line",
        page: 0,
        x1: 300,
        y1: 600,
        x2: 450,
        y2: 650,
        color: "#000000",
        width: 2,
        arrow: true,
      },
      {
        id: "m1",
        type: "mark",
        page: 0,
        kind: "check",
        x: 400,
        y: 100,
        size: 16,
        color: "#16a34a",
      },
      {
        id: "m2",
        type: "mark",
        page: 0,
        kind: "cross",
        x: 430,
        y: 100,
        size: 16,
        color: "#dc2626",
      },
    ];
    const r = await applyOverlay(src, objs);
    expect(r.objectsDrawn).toBe(objs.length);
    const ops = await opNames(r.bytes);
    expect(ops.filter((o) => o === "constructPath").length).toBeGreaterThanOrEqual(objs.length);
    expect(ops).toContain("setGState");
    // a mistura "multiplicar" do marca-texto e as opacidades ficam em ExtGState
    const out = await PDFDocument.load(r.bytes);
    const gs = out.getPage(0).node.Resources()!.lookup(PDFName.of("ExtGState"), PDFDict);
    const states = gs.keys().map((k) => gs.lookup(k, PDFDict));
    expect(states.some((s) => s.get(PDFName.of("BM"))?.toString() === "/Multiply")).toBe(true);
    expect(states.some((s) => s.get(PDFName.of("CA"))?.toString() === "0.4")).toBe(true);
    // o texto original continua no arquivo (corretivo só cobre, não apaga)
    const { items } = await visualText(r.bytes);
    expect(items.map((i) => i.str).join(" ")).toContain("Pagina 1");
    // conteúdo original foi isolado em q/Q antes do desenho novo
    const contents = out.getPage(0).node.Contents();
    expect(contents).toBeInstanceOf(PDFArray);
  });

  it("incorpora imagens PNG (com transparência) e JPG, reaproveitando a mesma imagem", async () => {
    const png = rgbaPng(8, 4, (x) => (x < 4 ? [0, 0, 200, 255] : [0, 0, 0, 0]));
    const src = await makePdf(3);
    const r = await applyOverlay(
      src,
      [
        { id: "i1", type: "image", page: 0, x: 10, y: 10, w: 80, h: 40, imageId: "sig" },
        { id: "i2", type: "image", page: 1, x: 10, y: 10, w: 80, h: 40, imageId: "sig" },
        { id: "i3", type: "image", page: 1, x: 100, y: 10, w: 50, h: 50, imageId: "foto" },
        { id: "i4", type: "image", page: 2, x: 100, y: 10, w: 50, h: 50, imageId: "inexistente" },
        { id: "t", type: "text", page: 2, x: 10, y: 10, text: "ok", size: 10, color: "#000" },
      ],
      { sig: { bytes: png, format: "png" }, foto: { bytes: fakeJpeg(30, 20), format: "jpg" } },
    );
    const out = await PDFDocument.load(r.bytes);
    expect(imageXObjects(out, 0)).toBe(1);
    expect(imageXObjects(out, 1)).toBe(2);
    expect(imageXObjects(out, 2)).toBe(0);
    // PNG transparente vira imagem com SMask
    const xo = out.getPage(0).node.Resources()!.lookup(PDFName.of("XObject"), PDFDict);
    const img = xo.lookup(xo.keys()[0], PDFStream);
    expect(img.dict.has(PDFName.of("SMask"))).toBe(true);
    await expect(
      applyOverlay(
        src,
        [{ id: "x", type: "image", page: 0, x: 0, y: 0, w: 10, h: 10, imageId: "b" }],
        {
          b: { bytes: new Uint8Array([1, 2, 3]), format: "png" },
        },
      ),
    ).rejects.toThrow(/imagens inseridas/);
  });

  it("recusa edição vazia, PDF inválido e PDF protegido por senha", async () => {
    const src = await makePdf(1);
    await expect(applyOverlay(src, [])).rejects.toThrow(/Nada foi adicionado/);
    await expect(applyOverlay(src, [text({ text: "x", page: 5 })])).rejects.toThrow(
      /Nada foi adicionado/,
    );
    await expect(
      applyOverlay(new TextEncoder().encode("oi"), [text({ text: "x" })]),
    ).rejects.toThrow(/não é um PDF/);
    const enc = await encryptPdf(src, { userPassword: "1234" });
    await expect(
      applyOverlay(enc, [text({ text: "x" })], {}, { name: "contrato ç.pdf" }),
    ).rejects.toThrow(/contrato ç\.pdf.*protegido/);
  });

  it("aplica em 200 páginas, reporta progresso e respeita o cancelamento", async () => {
    const src = await makePdf(200);
    const objs = Array.from({ length: 200 }, (_, i) =>
      text({ id: `t${i}`, page: i, text: `Rubrica ${i + 1}` }),
    );
    const progress: number[] = [];
    const r = await applyOverlay(src, objs, {}, { onProgress: (f) => progress.push(f) });
    expect(r.pagesChanged).toBe(200);
    expect(progress.at(-1)).toBe(1);
    const { items } = await visualText(r.bytes, 200);
    expect(items.map((i) => i.str)).toContain("Rubrica 200");
    const ac = new AbortController();
    ac.abort();
    await expect(applyOverlay(src, objs, {}, { signal: ac.signal })).rejects.toThrow(/cancelado/);
  });
});

describe("funções de objetos", () => {
  it("suaviza o traço com curvas e remove pontos repetidos", () => {
    const pts = [
      { x: 0, y: 0 },
      { x: 0.1, y: 0.1 },
      { x: 10, y: 10 },
      { x: 20, y: 0 },
    ];
    expect(simplifyPoints(pts)).toHaveLength(3);
    const d = smoothPath(simplifyPoints(pts));
    expect(d).toMatch(/^M0 0 Q10 10 15 5 L20 0$/);
    expect(smoothPath([{ x: 5, y: 5 }])).toMatch(/^M5 5 L5\.01 5$/);
    expect(smoothPath([])).toBe("");
  });

  it("calcula caixas, move e redimensiona cada tipo", () => {
    const stroke: OverlayObject = {
      id: "s",
      type: "stroke",
      page: 0,
      points: [
        { x: 10, y: 10 },
        { x: 30, y: 50 },
      ],
      color: "#000",
      width: 2,
    };
    expect(objectBounds(stroke)).toEqual({ x: 9, y: 9, w: 22, h: 42 });
    const moved = translateObject(stroke, 5, -5);
    expect(moved.type === "stroke" && moved.points[0]).toEqual({ x: 15, y: 5 });
    const b = objectBounds(stroke);
    const big = resizeObject(stroke, b, { ...b, w: b.w * 2, h: b.h * 2 });
    expect(big.type === "stroke" && big.points[1]).toEqual({ x: 51, y: 91 });

    const t = text({ text: "Olá\nmundo", size: 10 });
    const tb = objectBounds(t, (l, s) => l.length * s * 0.5);
    expect(tb).toEqual({ x: 100, y: 120, w: 25, h: 24 });
    const t2 = resizeObject(t, tb, { x: 0, y: 0, w: 50, h: 48 });
    expect(t2).toMatchObject({ size: 20, x: 0, y: 0 });

    const line: OverlayObject = {
      id: "l",
      type: "line",
      page: 0,
      x1: 0,
      y1: 0,
      x2: 100,
      y2: 0,
      color: "#000",
      width: 2,
    };
    const lb = objectBounds(line);
    const l2 = resizeObject(line, lb, { ...lb, w: lb.w / 2 });
    expect(l2.type === "line" && l2.x2).toBeCloseTo(49.5, 5);
    expect(arrowGeometry({ ...line, arrow: true })!.head[0]).toEqual({ x: 100, y: 0 });

    const mark: OverlayObject = {
      id: "m",
      type: "mark",
      kind: "check",
      page: 0,
      x: 0,
      y: 0,
      size: 10,
      color: "#000",
    };
    expect(resizeObject(mark, objectBounds(mark), { x: 1, y: 2, w: 30, h: 20 })).toMatchObject({
      size: 20,
      x: 1,
      y: 2,
    });
    expect(markPath("cross", 0, 0, 10).match(/M/g)).toHaveLength(2);
  });

  it("formata a data como dd/mm/aaaa", () => {
    expect(formatDateBR(new Date(2026, 0, 5))).toBe("05/01/2026");
    expect(formatDateBR(new Date(2026, 10, 17))).toBe("17/11/2026");
  });
});
