import { describe, expect, it } from "vitest";
import { zlibSync } from "fflate";
import {
  dominantPageSize,
  fitInto,
  slideSizeFor,
  slidesToPptx,
  type SlideInput,
} from "@/engine/pdf2pptx";
import { pageText } from "@/engine/pdf-layout";
import { layoutOf, makeDocLikePdf, unzip, xmlUnescape } from "./office-fixtures";
import { BRAND } from "@/config/brand";

function crc32(bytes: Uint8Array): number {
  let c = ~0;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

/** PNG RGB sólido de w×h (gerado sem canvas). */
function solidPng(w: number, h: number, rgb: [number, number, number]): Uint8Array {
  const raw = new Uint8Array((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set(rgb, y * (w * 3 + 1) + 1 + x * 3);
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    out.set(new TextEncoder().encode(type), 4);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlibSync(raw)),
    chunk("IEND", new Uint8Array(0)),
  ];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const png = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    png.set(p, o);
    o += p.length;
  }
  return png;
}

const EMU = 914400;

describe("tamanho dos slides", () => {
  it("segue a proporção da página e respeita os limites do PowerPoint", () => {
    expect(slideSizeFor(595, 842)).toEqual({ width: 8.264, height: 11.694 });
    expect(slideSizeFor(842, 595)).toEqual({ width: 11.694, height: 8.264 });
    const huge = slideSizeFor(72 * 200, 72 * 100);
    expect(huge).toEqual({ width: 56, height: 28 });
    const tiny = slideSizeFor(36, 18);
    expect(tiny).toEqual({ width: 2, height: 1 });
    expect(
      dominantPageSize([
        { widthPt: 612, heightPt: 792 },
        { widthPt: 595, heightPt: 842 },
        { widthPt: 595.3, heightPt: 841.9 },
      ]),
    ).toEqual({ widthPt: 595, heightPt: 842 });
    const box = fitInto({ width: 8.264, height: 11.694 }, 842, 595);
    expect(box.w).toBeCloseTo(8.264);
    expect(box.y).toBeGreaterThan(0);
    expect(box.x).toBe(0);
  });
});

describe("slidesToPptx", () => {
  it("cria um slide por página, com imagem e anotações pesquisáveis", async () => {
    const pages = await layoutOf(await makeDocLikePdf());
    const slides: SlideInput[] = pages.map((p, i) => ({
      image: solidPng(60, 85, i === 0 ? [255, 0, 0] : [0, 0, 255]),
      mime: "image/png",
      widthPt: p.width,
      heightPt: p.height,
      notes: pageText(p),
      page: p.page,
    }));
    const r = await slidesToPptx(slides, { title: "Relatório de ação" });
    expect(r.slides).toBe(2);
    expect(r.withNotes).toBe(2);
    const files = unzip(r.bytes);
    const slideFiles = Object.keys(files).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k));
    expect(slideFiles).toHaveLength(2);
    const media = Object.keys(files).filter((k) => /^ppt\/media\/.+\.png$/.test(k));
    expect(media).toHaveLength(2);
    // tamanho do slide = A4 retrato
    const sz = /<p:sldSz cx="(\d+)" cy="(\d+)"/.exec(files["ppt/presentation.xml"])!;
    expect(Number(sz[1]) / EMU).toBeCloseTo(8.264, 2);
    expect(Number(sz[2]) / EMU).toBeCloseTo(11.694, 2);
    // a imagem ocupa o slide inteiro
    expect(files["ppt/slides/slide1.xml"]).toContain('descr="Página 1"');
    // texto da página nas anotações (com acentos)
    const notesFiles = Object.keys(files).filter((k) =>
      /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(k),
    );
    expect(notesFiles).toHaveLength(2);
    const notes1 = xmlUnescape(files["ppt/notesSlides/notesSlide1.xml"]);
    expect(notes1).toContain("Relatório Anual de Atividades");
    expect(notes1).toContain("ação, coração e informação");
    expect(xmlUnescape(files["ppt/notesSlides/notesSlide2.xml"])).toContain("2. Conclusão");
    expect(files["docProps/core.xml"]).toContain(BRAND.name);
  });

  it("aceita páginas de tamanhos diferentes e muitas páginas", async () => {
    const img = solidPng(8, 8, [200, 200, 200]);
    const slides: SlideInput[] = Array.from({ length: 120 }, (_, i) => ({
      image: img,
      mime: "image/png",
      widthPt: i === 5 ? 842 : 595,
      heightPt: i === 5 ? 595 : 842,
      notes: i % 2 ? "" : `Página ${i + 1} — ção`,
      page: i + 1,
    }));
    const r = await slidesToPptx(slides);
    expect(r.slides).toBe(120);
    expect(r.withNotes).toBe(60);
    const files = unzip(r.bytes);
    expect(Object.keys(files).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))).toHaveLength(
      120,
    );
    // a página em paisagem fica centralizada sem distorcer (deslocamento vertical > 0)
    const pic = /<p:pic>[\s\S]*?<\/p:pic>/.exec(files["ppt/slides/slide6.xml"])![0];
    const off = /<a:off x="(\d+)" y="(\d+)"\/>/.exec(pic)!;
    expect(Number(off[1])).toBe(0);
    expect(Number(off[2])).toBeGreaterThan(0);
  });

  it("recusa lista vazia e remove caracteres inválidos das anotações", async () => {
    await expect(slidesToPptx([])).rejects.toThrow(/não tem páginas/);
    const r = await slidesToPptx([
      {
        image: solidPng(4, 4, [0, 0, 0]),
        mime: "image/png",
        widthPt: 595,
        heightPt: 842,
        notes: "texto\u0001 com controle",
        page: 1,
      },
    ]);
    const files = unzip(r.bytes);
    expect(files["ppt/notesSlides/notesSlide1.xml"]).toContain("texto com controle");
  });
});
