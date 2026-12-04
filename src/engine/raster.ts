import { zlibSync } from "fflate";

/**
 * Utilitários isomórficos de imagem rasterizada (sem DOM):
 * codificador PNG mínimo, gravação de DPI (pHYs no PNG, JFIF no JPEG),
 * leitura de dimensões e hash rápido para eliminar duplicatas.
 */

// ───────────── CRC32 (PNG) ─────────────

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(b: Uint8Array, start = 0, end = b.length): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function isPngBytes(b: Uint8Array): boolean {
  return b.length >= 33 && PNG_SIG.every((v, i) => b[i] === v);
}

function isJpegBytes(b: Uint8Array): boolean {
  return b.length >= 4 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ───────────── Codificador PNG ─────────────

export interface RawImage {
  width: number;
  height: number;
  /** 1 = cinza, 2 = cinza + alfa, 3 = RGB, 4 = RGBA (8 bits por canal). */
  channels: 1 | 2 | 3 | 4;
  data: Uint8Array;
}

const COLOR_TYPE: Record<RawImage["channels"], number> = { 1: 0, 2: 4, 3: 2, 4: 6 };

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

/**
 * Codifica pixels de 8 bits em PNG (sem perdas). Escolhe o filtro de cada linha pela
 * heurística da soma mínima (a mesma do libpng), o que comprime bem fotos e desenhos.
 */
export function encodePng(img: RawImage, opts: { dpi?: number; level?: number } = {}): Uint8Array {
  const { width, height, channels, data } = img;
  if (width < 1 || height < 1) throw new Error("Imagem vazia");
  const stride = width * channels;
  if (data.length < stride * height) throw new Error("Dados de imagem incompletos");
  const filtered = new Uint8Array((stride + 1) * height);
  const candidate = new Uint8Array(stride);
  const best = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    const prev = row - stride;
    let bestSum = Infinity;
    let bestType = 0;
    for (let type = 0; type < 5; type++) {
      let sum = 0;
      for (let i = 0; i < stride; i++) {
        const x = data[row + i];
        const a = i >= channels ? data[row + i - channels] : 0;
        const b = y > 0 ? data[prev + i] : 0;
        const c = y > 0 && i >= channels ? data[prev + i - channels] : 0;
        let v: number;
        switch (type) {
          case 0:
            v = x;
            break;
          case 1:
            v = x - a;
            break;
          case 2:
            v = x - b;
            break;
          case 3:
            v = x - ((a + b) >> 1);
            break;
          default:
            v = x - paeth(a, b, c);
        }
        v &= 0xff;
        candidate[i] = v;
        sum += v < 128 ? v : 256 - v;
        if (sum >= bestSum) break;
      }
      if (sum < bestSum) {
        bestSum = sum;
        bestType = type;
        best.set(candidate);
      }
    }
    filtered[y * (stride + 1)] = bestType;
    filtered.set(best, y * (stride + 1) + 1);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = COLOR_TYPE[channels];
  const parts = [new Uint8Array(PNG_SIG), pngChunk("IHDR", ihdr)];
  if (opts.dpi) parts.push(pngChunk("pHYs", physData(opts.dpi)));
  parts.push(
    pngChunk("IDAT", zlibSync(filtered, { level: (opts.level ?? 6) as 6 })),
    pngChunk("IEND", new Uint8Array()),
  );
  return concat(parts);
}

function physData(dpi: number): Uint8Array {
  const ppm = Math.round(dpi / 0.0254);
  const d = new Uint8Array(9);
  const dv = new DataView(d.buffer);
  dv.setUint32(0, ppm);
  dv.setUint32(4, ppm);
  d[8] = 1; // unidade: metro
  return d;
}

// ───────────── DPI nos metadados ─────────────

/**
 * Grava a resolução (DPI) no PNG (bloco pHYs logo após o IHDR, substituindo um existente).
 * Assim Word, Windows e impressoras usam o tamanho físico certo. Pixels não mudam.
 */
export function setPngDpi(png: Uint8Array, dpi: number): Uint8Array {
  if (!isPngBytes(png)) return png;
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const parts: Uint8Array[] = [png.subarray(0, 8)];
  let off = 8;
  let inserted = false;
  while (off + 12 <= png.length) {
    const len = dv.getUint32(off);
    const type = String.fromCharCode(png[off + 4], png[off + 5], png[off + 6], png[off + 7]);
    const end = off + 12 + len;
    if (end > png.length) return png; // arquivo truncado: não mexe
    if (type !== "pHYs") parts.push(png.subarray(off, end));
    if (type === "IHDR" && !inserted) {
      parts.push(pngChunk("pHYs", physData(dpi)));
      inserted = true;
    }
    off = end;
    if (type === "IEND") break;
  }
  return inserted ? concat(parts) : png;
}

/**
 * Grava a resolução (DPI) no cabeçalho JFIF do JPEG (unidade = polegada). Insere um APP0
 * JFIF se o arquivo não tiver. Os dados da imagem são copiados sem recompressão.
 */
export function setJpegDpi(jpg: Uint8Array, dpi: number): Uint8Array {
  if (!isJpegBytes(jpg)) return jpg;
  const d = Math.max(1, Math.min(65535, Math.round(dpi)));
  const isJfif =
    jpg[2] === 0xff &&
    jpg[3] === 0xe0 &&
    jpg.length > 18 &&
    String.fromCharCode(jpg[6], jpg[7], jpg[8], jpg[9]) === "JFIF" &&
    jpg[10] === 0;
  if (isJfif) {
    const out = jpg.slice();
    out[13] = 1;
    out[14] = d >> 8;
    out[15] = d & 0xff;
    out[16] = d >> 8;
    out[17] = d & 0xff;
    return out;
  }
  const app0 = new Uint8Array([
    0xff,
    0xe0,
    0x00,
    0x10,
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00,
    0x01,
    0x01,
    0x01,
    d >> 8,
    d & 0xff,
    d >> 8,
    d & 0xff,
    0x00,
    0x00,
  ]);
  return concat([jpg.subarray(0, 2), app0, jpg.subarray(2)]);
}

// ───────────── Leitura de dimensões e DPI ─────────────

export interface ImageHeader {
  format: "png" | "jpg";
  width: number;
  height: number;
  /** DPI gravado no arquivo, quando houver. */
  dpi?: number;
  /** PNG: tipo de cor (0 cinza, 2 RGB, 3 paleta, 4 cinza+alfa, 6 RGBA). */
  colorType?: number;
}

const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

/** Lê formato, largura, altura e DPI de um PNG ou JPEG (cabeçalhos IHDR/pHYs e SOF/JFIF). */
export function readImageHeader(b: Uint8Array): ImageHeader | null {
  if (isPngBytes(b)) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const h: ImageHeader = {
      format: "png",
      width: dv.getUint32(16),
      height: dv.getUint32(20),
      colorType: b[25],
    };
    let off = 8;
    while (off + 12 <= b.length) {
      const len = dv.getUint32(off);
      const type = String.fromCharCode(b[off + 4], b[off + 5], b[off + 6], b[off + 7]);
      if (type === "pHYs" && b[off + 16] === 1) h.dpi = Math.round(dv.getUint32(off + 8) * 0.0254);
      if (type === "IDAT" || type === "IEND") break;
      off += 12 + len;
    }
    return h;
  }
  if (isJpegBytes(b)) {
    let dpi: number | undefined;
    let off = 2;
    while (off + 4 <= b.length) {
      if (b[off] !== 0xff) return null;
      const marker = b[off + 1];
      if (marker === 0xff) {
        off++;
        continue;
      }
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        off += 2;
        continue;
      }
      const len = (b[off + 2] << 8) | b[off + 3];
      if (
        marker === 0xe0 &&
        String.fromCharCode(b[off + 4], b[off + 5], b[off + 6], b[off + 7]) === "JFIF"
      ) {
        const units = b[off + 11];
        const x = (b[off + 12] << 8) | b[off + 13];
        if (units === 1) dpi = x;
        else if (units === 2) dpi = Math.round(x * 2.54);
      }
      if (SOF.has(marker)) {
        return {
          format: "jpg",
          height: (b[off + 5] << 8) | b[off + 6],
          width: (b[off + 7] << 8) | b[off + 8],
          dpi,
        };
      }
      if (marker === 0xda || marker === 0xd9) return null;
      off += 2 + len;
    }
  }
  return null;
}

// ───────────── Hash rápido (duplicatas) ─────────────

/** Hash não criptográfico de 64 bits (duas faixas de 32) — suficiente para achar duplicatas. */
export function hashBytes(b: Uint8Array, seed = ""): string {
  let h1 = 0x811c9dc5 ^ b.length;
  let h2 = 0x9747b28c ^ b.length;
  for (let i = 0; i < seed.length; i++) {
    h1 = Math.imul(h1 ^ seed.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ seed.charCodeAt(i), 0x5bd1e995);
  }
  for (let i = 0; i < b.length; i++) {
    h1 = Math.imul(h1 ^ b[i], 16777619);
    h2 = Math.imul(h2 ^ b[i], 0x5bd1e995);
    h2 ^= h2 >>> 15;
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}:${b.length}`;
}

// ───────────── Páginas → imagens ─────────────

/** Tamanho em pixels de uma página (pontos PDF) renderizada a `dpi`, igual ao pdf.js/renderPage. */
export function pagePixelSize(widthPt: number, heightPt: number, dpi: number): [number, number] {
  const scale = dpi / 72;
  return [Math.max(1, Math.floor(widthPt * scale)), Math.max(1, Math.floor(heightPt * scale))];
}

/** "relatorio" + página 3 de 120 → "relatorio-pagina-003.jpg" (mínimo 2 dígitos). */
export function pageImageName(base: string, page: number, totalPages: number, ext: string): string {
  const digits = Math.max(2, String(totalPages).length);
  return `${base}-pagina-${String(page).padStart(digits, "0")}.${ext}`;
}
