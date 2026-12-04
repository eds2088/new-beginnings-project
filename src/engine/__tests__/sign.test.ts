import { describe, expect, it } from "vitest";
import { PDFDict, PDFDocument, PDFName, PDFStream, degrees } from "pdf-lib";
import {
  alphaBounds,
  captionLines,
  captionObject,
  captionSize,
  clampRelative,
  defaultRubricaPlacement,
  initialsFromName,
  removeWhiteBackground,
  rubricaObjects,
} from "@/engine/sign";
import { applyOverlay, formatDateBR } from "@/engine/overlay";
import { makePdf, pageLabels } from "../../../tests/unit/helpers";
import { rgbaPng } from "./overlay-fixtures";

function imageCount(doc: PDFDocument, i: number): number {
  const xo = doc.getPage(i).node.Resources()?.lookupMaybe(PDFName.of("XObject"), PDFDict);
  if (!xo) return 0;
  return xo.keys().filter((k) => {
    const s = xo.lookup(k);
    return s instanceof PDFStream && s.dict.get(PDFName.of("Subtype"))?.toString() === "/Image";
  }).length;
}

describe("removeWhiteBackground", () => {
  it("deixa o fundo branco transparente e preserva a tinta", () => {
    // 4 pixels: branco, cinza claro (borda suave), azul escuro (tinta), quase branco
    const px = new Uint8ClampedArray([
      255, 255, 255, 255, 190, 190, 190, 255, 20, 30, 120, 255, 240, 240, 235, 255,
    ]);
    const cleared = removeWhiteBackground(px, 205, 40);
    expect(cleared).toBe(2);
    expect(px[3]).toBe(0);
    expect(px[7]).toBeGreaterThan(0);
    expect(px[7]).toBeLessThan(255);
    expect(px[11]).toBe(255);
    expect(px[15]).toBe(0);
  });

  it("sensibilidade maior remove mais (papel acinzentado de foto)", () => {
    const gray = () => new Uint8ClampedArray([200, 200, 200, 255]);
    const a = gray();
    removeWhiteBackground(a, 230, 10);
    expect(a[3]).toBe(255);
    const b = gray();
    removeWhiteBackground(b, 190, 10);
    expect(b[3]).toBe(0);
  });
});

describe("alphaBounds", () => {
  it("encontra o retângulo da assinatura e retorna null quando vazio", () => {
    const w = 10;
    const h = 6;
    const data = new Uint8ClampedArray(w * h * 4);
    expect(alphaBounds(data, w, h)).toBeNull();
    const set = (x: number, y: number) => (data[(y * w + x) * 4 + 3] = 255);
    set(2, 1);
    set(7, 4);
    expect(alphaBounds(data, w, h)).toEqual({ x: 2, y: 1, w: 6, h: 4 });
  });
});

describe("iniciais e legendas", () => {
  it("gera iniciais ignorando partículas e com acentos", () => {
    expect(initialsFromName("Maria da Silva Souza")).toBe("MSS");
    expect(initialsFromName("  joão   dos santos ")).toBe("JS");
    expect(initialsFromName("Érica")).toBe("É");
    expect(initialsFromName("")).toBe("");
  });

  it("monta nome e data abaixo da assinatura", () => {
    const d = new Date(2026, 10, 17);
    expect(captionLines({ name: "Ana Luíza", showName: true, showDate: true, date: d })).toEqual([
      "Ana Luíza",
      "17/11/2026",
    ]);
    expect(captionLines({ name: "  ", showName: true })).toEqual([]);
    expect(captionSize(40)).toBe(7);
    expect(captionSize(400)).toBe(12);
    const sig = {
      id: "s",
      type: "image" as const,
      page: 2,
      x: 100,
      y: 500,
      w: 150,
      h: 50,
      imageId: "a",
    };
    const cap = captionObject(sig, ["Ana"])!;
    expect(cap).toMatchObject({ page: 2, x: 175, align: "center", text: "Ana" });
    expect(cap.y).toBeGreaterThan(550);
    expect(captionObject(sig, [])).toBeNull();
  });
});

describe("rubrica em todas as páginas", () => {
  it("usa a mesma posição relativa em páginas de tamanhos diferentes e pula as indicadas", () => {
    const pages = [
      { width: 595, height: 842 },
      { width: 842, height: 595 },
      { width: 300, height: 300 },
    ];
    const rel = defaultRubricaPlacement(2, pages[0]);
    const objs = rubricaObjects(pages, rel, 2, "rub", new Set([2]));
    expect(objs).toHaveLength(2);
    expect(objs[0].x / 595).toBeCloseTo(objs[1].x / 842, 6);
    expect(objs[0].w / objs[0].h).toBeCloseTo(2, 6);
    // dentro da página
    for (const [i, o] of objs.entries()) {
      expect(o.x + o.w).toBeLessThanOrEqual(pages[i].width);
      expect(o.y + o.h).toBeLessThanOrEqual(pages[i].height + 0.01);
    }
    const c = clampRelative({ rx: 2, ry: -1, rw: 5 }, 1, pages[0]);
    expect(c.rw).toBe(0.9);
    expect(c.rx).toBeCloseTo(0.1, 6);
    expect(c.ry).toBe(0);
  });

  it("gera PDF com rubrica em todas as páginas e assinatura + data na última", async () => {
    const src = await makePdf(4);
    const png = rgbaPng(20, 10, (x, y) => ((x + y) % 3 === 0 ? [10, 30, 140, 255] : [0, 0, 0, 0]));
    const pages = Array.from({ length: 4 }, () => ({ width: 595, height: 842 }));
    const sig = {
      id: "sig1",
      type: "image" as const,
      page: 3,
      x: 300,
      y: 650,
      w: 180,
      h: 60,
      imageId: "sig",
    };
    const cap = captionObject(
      sig,
      captionLines({ name: "José Conceição", showName: true, showDate: true }),
    )!;
    const rub = rubricaObjects(pages, defaultRubricaPlacement(2, pages[0]), 2, "rub", new Set([3]));
    const r = await applyOverlay(src, [sig, cap, ...rub], {
      sig: { bytes: png, format: "png" },
      rub: { bytes: png, format: "png" },
    });
    const out = await PDFDocument.load(r.bytes);
    expect([0, 1, 2, 3].map((i) => imageCount(out, i))).toEqual([1, 1, 1, 1]);
    const labels = await pageLabels(r.bytes);
    expect(labels[3]).toContain("José Conceição");
    expect(labels[3]).toContain(formatDateBR());
    expect(labels[0]).toBe("Pagina 1");
  });

  it("assinatura em página girada fica dentro da página visível", async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]).setRotation(degrees(90));
    const src = await doc.save();
    const png = rgbaPng(4, 2, () => [0, 0, 0, 255]);
    const r = await applyOverlay(
      src,
      [{ id: "a", type: "image", page: 0, x: 700, y: 500, w: 100, h: 50, imageId: "p" }],
      { p: { bytes: png, format: "png" } },
    );
    const out = await PDFDocument.load(r.bytes);
    expect(imageCount(out, 0)).toBe(1);
  });
});
