/**
 * Leitura mínima de cabeçalhos de imagem (JPEG/PNG) sem decodificar pixels.
 * Isomórfico (Node e navegador): usado para respeitar a orientação EXIF de fotos de
 * celular sem recomprimir o JPEG e para remover metadados (EXIF/XMP, que podem
 * conter a localização GPS) antes de incorporar a imagem no PDF.
 */

/** Matriz afim no formato PDF [a b c d e f]: (x, y) → (a·x + c·y + e, b·x + d·y + f). */
export type Matrix = [number, number, number, number, number, number];

export interface JpegInfo {
  /** Largura e altura como estão gravadas no arquivo (antes de aplicar a orientação). */
  width: number;
  height: number;
  /** Tag EXIF Orientation (1 a 8). 1 = normal (também quando não existe). */
  orientation: number;
  /** Número de componentes de cor (1 = cinza, 3 = RGB/YCbCr, 4 = CMYK). */
  components: number;
  /** Marcador SOF (0xC0 = baseline, 0xC2 = progressivo, …). */
  sof: number;
  /** Bits por amostra (8 na quase totalidade das fotos). */
  precision: number;
}

const SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

function isStandalone(marker: number): boolean {
  return marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);
}

interface Segment {
  marker: number;
  /** posição do byte 0xFF que inicia o marcador */
  start: number;
  /** posição logo após o segmento */
  end: number;
  /** início dos dados (após os 2 bytes de comprimento) */
  dataStart: number;
}

/** Percorre os segmentos do JPEG até o início da imagem comprimida (SOS). */
function* jpegSegments(b: Uint8Array): Generator<Segment> {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return;
  let i = 2;
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) return; // estrutura inesperada
    let j = i + 1;
    while (j < b.length && b[j] === 0xff) j++; // bytes de preenchimento
    if (j >= b.length) return;
    const marker = b[j];
    if (isStandalone(marker)) {
      i = j + 1;
      continue;
    }
    if (marker === 0xd9) return; // EOI
    if (j + 2 >= b.length) return;
    const len = (b[j + 1] << 8) | b[j + 2];
    if (len < 2) return;
    const end = j + 1 + len;
    if (end > b.length) return;
    yield { marker, start: i, end, dataStart: j + 3 };
    if (marker === 0xda) return; // SOS: a partir daqui são dados comprimidos
    i = end;
  }
}

export function isJpeg(b: Uint8Array): boolean {
  return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
}

export function isPng(b: Uint8Array): boolean {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return b.length >= 24 && sig.every((v, i) => b[i] === v);
}

/** Lê a tag Orientation de um bloco APP1 "Exif\0\0". Retorna 1 se ausente/inválida. */
export function parseExifOrientation(b: Uint8Array, dataStart: number, end: number): number {
  // "Exif\0\0"
  if (end - dataStart < 14) return 1;
  const exif = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
  for (let k = 0; k < 6; k++) if (b[dataStart + k] !== exif[k]) return 1;
  const tiff = dataStart + 6;
  const little = b[tiff] === 0x49 && b[tiff + 1] === 0x49;
  const big = b[tiff] === 0x4d && b[tiff + 1] === 0x4d;
  if (!little && !big) return 1;
  const u16 = (p: number) => (little ? b[p] | (b[p + 1] << 8) : (b[p] << 8) | b[p + 1]);
  const u32 = (p: number) =>
    little
      ? (b[p] | (b[p + 1] << 8) | (b[p + 2] << 16) | (b[p + 3] << 24)) >>> 0
      : ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;
  if (tiff + 8 > end || u16(tiff + 2) !== 0x2a) return 1;
  const ifd = tiff + u32(tiff + 4);
  if (ifd + 2 > end) return 1;
  const count = u16(ifd);
  for (let k = 0; k < count; k++) {
    const entry = ifd + 2 + k * 12;
    if (entry + 12 > end) return 1;
    if (u16(entry) === 0x0112) {
      const type = u16(entry + 2);
      // SHORT (3) é o tipo oficial; alguns aparelhos gravam LONG (4)
      const value = type === 4 ? u32(entry + 8) : u16(entry + 8);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

/** Dimensões, componentes e orientação EXIF de um JPEG, ou null se não for um JPEG legível. */
export function jpegInfo(b: Uint8Array): JpegInfo | null {
  if (!isJpeg(b)) return null;
  let orientation = 1;
  let exifSeen = false;
  for (const seg of jpegSegments(b)) {
    // vale o primeiro bloco APP1 que começa com "Exif" (outros APP1 podem ser XMP)
    if (seg.marker === 0xe1 && !exifSeen && b[seg.dataStart] === 0x45) {
      orientation = parseExifOrientation(b, seg.dataStart, seg.end);
      exifSeen = true;
    }
    if (SOF_MARKERS.has(seg.marker)) {
      if (seg.dataStart + 6 > seg.end) return null;
      const p = seg.dataStart;
      const precision = b[p];
      const height = (b[p + 1] << 8) | b[p + 2];
      const width = (b[p + 3] << 8) | b[p + 4];
      const components = b[p + 5];
      if (!width || !height) return null;
      return { width, height, orientation, components, sof: seg.marker, precision };
    }
  }
  return null;
}

/**
 * O JPEG pode ir direto para o PDF (filtro DCTDecode) sem recomprimir? Leitores de PDF
 * suportam JPEG baseline/progressivo de 8 bits com 1, 3 ou 4 componentes; variantes
 * raras (aritmético, sem perdas, 12 bits) precisam ser decodificadas e recodificadas.
 */
export function isPdfCompatibleJpeg(info: JpegInfo): boolean {
  return (
    [0xc0, 0xc1, 0xc2].includes(info.sof) &&
    info.precision === 8 &&
    [1, 3, 4].includes(info.components)
  );
}

/** Só a orientação EXIF (1 a 8). */
export function readJpegOrientation(b: Uint8Array): number {
  return jpegInfo(b)?.orientation ?? 1;
}

/**
 * Remove os segmentos APP1 (EXIF e XMP: orientação, GPS, modelo do aparelho, miniatura).
 * Não recomprime nada: os dados da imagem são copiados byte a byte. APP0 (JFIF),
 * APP2 (perfil de cor ICC) e APP14 (Adobe, necessário para CMYK) são mantidos.
 */
export function stripJpegExif(b: Uint8Array): Uint8Array {
  if (!isJpeg(b)) return b;
  const remove: [number, number][] = [];
  for (const seg of jpegSegments(b)) if (seg.marker === 0xe1) remove.push([seg.start, seg.end]);
  if (remove.length === 0) return b;
  const removed = remove.reduce((s, [a, z]) => s + (z - a), 0);
  const out = new Uint8Array(b.length - removed);
  let src = 0;
  let dst = 0;
  for (const [a, z] of remove) {
    out.set(b.subarray(src, a), dst);
    dst += a - src;
    src = z;
  }
  out.set(b.subarray(src), dst);
  return out;
}

/** Largura/altura de um PNG pelo cabeçalho IHDR. */
export function pngInfo(b: Uint8Array): { width: number; height: number } | null {
  if (!isPng(b)) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const width = dv.getUint32(16);
  const height = dv.getUint32(20);
  if (!width || !height) return null;
  return { width, height };
}

/** Tamanho exibido depois de aplicar a orientação (5 a 8 trocam largura e altura). */
export function orientedSize(
  orientation: number,
  width: number,
  height: number,
): { width: number; height: number } {
  return orientation >= 5 && orientation <= 8
    ? { width: height, height: width }
    : { width, height };
}

/**
 * Matriz que leva o quadrado unitário da imagem como está gravada (convenção PDF:
 * (0,0) = canto inferior esquerdo) para o quadrado unitário da imagem como deve ser vista.
 */
export function orientationUnitMatrix(orientation: number): Matrix {
  switch (orientation) {
    case 2: // espelhada na horizontal
      return [-1, 0, 0, 1, 1, 0];
    case 3: // girada 180°
      return [-1, 0, 0, -1, 1, 1];
    case 4: // espelhada na vertical
      return [1, 0, 0, -1, 0, 1];
    case 5: // transposta
      return [0, -1, -1, 0, 1, 1];
    case 6: // precisa girar 90° no sentido horário
      return [0, -1, 1, 0, 0, 1];
    case 7: // transversa
      return [0, 1, 1, 0, 0, 0];
    case 8: // precisa girar 90° no sentido anti-horário
      return [0, 1, -1, 0, 1, 0];
    default:
      return [1, 0, 0, 1, 0, 0];
  }
}

/** Multiplica matrizes PDF: resultado = m1 aplicada depois de m2 (m2 primeiro). */
export function multiply(m1: Matrix, m2: Matrix): Matrix {
  const [a1, b1, c1, d1, e1, f1] = m1;
  const [a2, b2, c2, d2, e2, f2] = m2;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

export function applyMatrix(m: Matrix, x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/**
 * Matriz para desenhar a imagem já orientada no retângulo (x, y, w, h) da página,
 * onde w × h é o tamanho exibido (após a orientação).
 */
export function orientationMatrix(
  orientation: number,
  x: number,
  y: number,
  w: number,
  h: number,
): Matrix {
  return multiply([w, 0, 0, h, x, y], orientationUnitMatrix(orientation));
}

/**
 * Transformação de canvas 2D (origem no topo, y para baixo) para desenhar a imagem
 * gravada com `ctx.drawImage(img, 0, 0, w, h)` já na orientação correta. O canvas deve ter
 * o tamanho de `orientedSize(orientation, w, h)`. Retorna [a, b, c, d, e, f] de ctx.transform.
 */
export function canvasOrientationTransform(orientation: number, w: number, h: number): Matrix {
  switch (orientation) {
    case 2:
      return [-1, 0, 0, 1, w, 0];
    case 3:
      return [-1, 0, 0, -1, w, h];
    case 4:
      return [1, 0, 0, -1, 0, h];
    case 5:
      return [0, 1, 1, 0, 0, 0];
    case 6:
      return [0, 1, -1, 0, h, 0];
    case 7:
      return [0, -1, -1, 0, h, w];
    case 8:
      return [0, -1, 1, 0, 0, w];
    default:
      return [1, 0, 0, 1, 0, 0];
  }
}
