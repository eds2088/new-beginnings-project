/**
 * Utilitários de teste (Node) para inspecionar o que o leitor de PDF realmente mostra:
 * posições de texto e de imagens no espaço visual (pdf.js aplica /Rotate e CropBox).
 */
import { deflateSync } from "node:zlib";
import { STD_FONTS } from "../../../tests/unit/helpers";

// ───────────── PNG mínimo (sem dependências) ─────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** PNG RGBA 8 bits gerado em memória. */
export function makePng(
  w: number,
  h: number,
  pixel: (x: number, y: number) => [number, number, number, number] = () => [200, 30, 30, 255],
): Uint8Array {
  const raw = new Uint8Array(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 4)] = 0;
    for (let x = 0; x < w; x++) raw.set(pixel(x, y), y * (1 + w * 4) + 1 + x * 4);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", new Uint8Array(deflateSync(raw))),
    chunk("IEND", new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ───────────── JPEG estrutural (cabeçalhos válidos, sem pixels reais) ─────────────

/** Bloco APP1 Exif com a tag Orientation. */
export function exifApp1(orientation: number, little = true, asLong = false): Uint8Array {
  const tiff: number[] = [];
  const u16 = (v: number) => (little ? [v & 255, v >> 8] : [v >> 8, v & 255]);
  const u32 = (v: number) =>
    little
      ? [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]
      : [(v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255];
  tiff.push(...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(0x2a), ...u32(8));
  // IFD0 com 2 entradas: Make (ignorada) e Orientation
  tiff.push(...u16(2));
  tiff.push(...u16(0x010f), ...u16(2), ...u32(4), 0x41, 0x42, 0x43, 0x00); // Make "ABC"
  if (asLong) tiff.push(...u16(0x0112), ...u16(4), ...u32(1), ...u32(orientation));
  else tiff.push(...u16(0x0112), ...u16(3), ...u32(1), ...u16(orientation), 0, 0);
  tiff.push(...u32(0)); // próximo IFD
  const body = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff];
  const len = body.length + 2;
  return new Uint8Array([0xff, 0xe1, len >> 8, len & 255, ...body]);
}

/**
 * JPEG estrutural: SOI, [APP0], [APP1 Exif], SOF0 com as dimensões, SOS mínimo e EOI.
 * Suficiente para o pdf-lib incorporar e para testar a leitura de cabeçalhos.
 */
export function makeFakeJpeg(
  w: number,
  h: number,
  opts: { orientation?: number; little?: boolean; xmp?: boolean } = {},
): Uint8Array {
  const parts: number[] = [0xff, 0xd8];
  // APP0 JFIF
  parts.push(0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 1, 1, 0, 0, 1, 0, 1, 0, 0);
  if (opts.xmp) {
    const ns = Array.from(new TextEncoder().encode("http://ns.adobe.com/xap/1.0/\0<x/>"));
    parts.push(0xff, 0xe1, (ns.length + 2) >> 8, (ns.length + 2) & 255, ...ns);
  }
  if (opts.orientation) parts.push(...exifApp1(opts.orientation, opts.little ?? true));
  // SOF0: comprimento 17, precisão 8, altura, largura, 3 componentes
  parts.push(0xff, 0xc0, 0x00, 0x11, 8, h >> 8, h & 255, w >> 8, w & 255, 3);
  parts.push(1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1);
  // SOS
  parts.push(0xff, 0xda, 0x00, 0x0c, 3, 1, 0, 2, 0x11, 3, 0x11, 0, 0x3f, 0);
  parts.push(0x00, 0x00, 0xff, 0xd9);
  return new Uint8Array(parts);
}

// ───────────── inspeção visual com pdf.js ─────────────

export interface VisualText {
  str: string;
  /** origem (linha de base, início do texto) no espaço visual, origem no canto inferior esquerdo */
  x: number;
  y: number;
  /** ângulo visual em graus (anti-horário) */
  angle: number;
  /** avanço do texto */
  width: number;
  /** centro aproximado do texto (meia altura de ~0,35·tamanho acima da linha de base) */
  cx: number;
  cy: number;
  size: number;
}

export interface VisualImage {
  /** cantos do quadrado unitário da imagem (0,0) (1,0) (0,1) (1,1) no espaço visual */
  corners: [number, number][];
  center: [number, number];
  bbox: { minX: number; maxX: number; minY: number; maxY: number };
}

export interface VisualPage {
  vw: number;
  vh: number;
  texts: VisualText[];
  images: VisualImage[];
}

type M = number[];
function mul(m1: M, m2: M): M {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

/** Lê o que o leitor mostra em cada página (texto e imagens) em coordenadas visuais. */
export async function inspectVisual(
  bytes: Uint8Array,
  opts: { images?: boolean } = {},
): Promise<VisualPage[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: bytes.slice(), standardFontDataUrl: STD_FONTS });
  const doc = await task.promise;
  const out: VisualPage[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const vt = vp.transform as M;
    const toVisual = (x: number, y: number): [number, number] => {
      const [vx, vy] = vp.convertToViewportPoint(x, y) as [number, number];
      return [vx, vp.height - vy];
    };
    const tc = await page.getTextContent();
    const texts: VisualText[] = [];
    for (const it of tc.items) {
      if (!("str" in it) || !it.str) continue;
      const t = it.transform as M;
      const m = mul(vt, t);
      const angle = (Math.atan2(-m[1], m[0]) * 180) / Math.PI;
      const size = Math.hypot(t[0], t[1]);
      const [x, y] = toVisual(t[4], t[5]);
      const rad = (angle * Math.PI) / 180;
      const along = it.width / 2;
      const up = size * 0.35;
      texts.push({
        str: it.str,
        x,
        y,
        angle,
        width: it.width,
        size,
        cx: x + along * Math.cos(rad) - up * Math.sin(rad),
        cy: y + along * Math.sin(rad) + up * Math.cos(rad),
      });
    }
    const images: VisualImage[] = [];
    if (opts.images) {
      const ops = await page.getOperatorList();
      const OPS = pdfjs.OPS;
      let ctm: M = [1, 0, 0, 1, 0, 0];
      const stack: M[] = [];
      for (let k = 0; k < ops.fnArray.length; k++) {
        const fn = ops.fnArray[k];
        const args = ops.argsArray[k] as unknown[];
        if (fn === OPS.save) stack.push(ctm);
        else if (fn === OPS.restore) ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
        else if (fn === OPS.transform) ctm = mul(ctm, args as M);
        else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
          const corners = (
            [
              [0, 0],
              [1, 0],
              [0, 1],
              [1, 1],
            ] as [number, number][]
          ).map(([u, v]) =>
            toVisual(ctm[0] * u + ctm[2] * v + ctm[4], ctm[1] * u + ctm[3] * v + ctm[5]),
          );
          const xs = corners.map((c) => c[0]);
          const ys = corners.map((c) => c[1]);
          images.push({
            corners,
            center: [(xs[0] + xs[3]) / 2, (ys[0] + ys[3]) / 2],
            bbox: {
              minX: Math.min(...xs),
              maxX: Math.max(...xs),
              minY: Math.min(...ys),
              maxY: Math.max(...ys),
            },
          });
        }
      }
    }
    out.push({ vw: vp.width, vh: vp.height, texts, images });
    page.cleanup();
  }
  await task.destroy();
  return out;
}
