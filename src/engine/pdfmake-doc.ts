/**
 * Base comum das conversões Office/HTML → PDF feitas com pdfmake (isomórfico, sem DOM).
 *
 * O pdfmake é injetado (`PdfMakeLike`): no navegador vem de src/lib/pdfmake-browser.ts
 * (fontes Roboto baixadas de /vendor/fonts); nos testes em Node, do build de servidor.
 * Aqui ficam tamanhos de página, margens, numeração, ajuste de imagens e
 * o pós-processamento do conteúdo gerado.
 */
import { CM, TEXT_PAGE_SIZES, type Margins } from "./text-pdf";
import { isPdfCompatibleJpeg, jpegInfo, pngInfo } from "./exif";
import { UserError, throwIfAborted } from "@/lib/errors";
import { BRAND } from "@/config/brand";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- árvore de conteúdo do pdfmake é heterogênea
export type PdfNode = any;

export type DocPageSize = "A4" | "Carta";
export type DocOrientation = "retrato" | "paisagem";
export type MarginPreset = "normais" | "estreitas" | "abnt";
export type PageNumbering = "nenhuma" | "rodape" | "topo-direita";

export const MARGIN_PRESETS: Record<MarginPreset, Margins> = {
  normais: { top: 2.5 * CM, right: 2.5 * CM, bottom: 2.5 * CM, left: 2.5 * CM },
  estreitas: { top: 1.27 * CM, right: 1.27 * CM, bottom: 1.27 * CM, left: 1.27 * CM },
  // ABNT NBR 14724: 3 cm em cima e à esquerda, 2 cm embaixo e à direita
  abnt: { top: 3 * CM, right: 2 * CM, bottom: 2 * CM, left: 3 * CM },
};

/** Marcador de quebra de página (caractere de uso privado U+E001) entre o HTML e o conteúdo do pdfmake. */
export const PAGE_BREAK_MARK = "\uE001";

export interface PdfMakeDocument {
  getBuffer(): Promise<Uint8Array>;
}

export interface PdfMakeLike {
  createPdf(docDefinition: PdfNode): PdfMakeDocument;
}

export const PDF_CREATOR = BRAND.name;

/** Largura × altura em pontos, já na orientação pedida. */
export function pageDimensions(size: DocPageSize, orientation: DocOrientation = "retrato") {
  const [w, h] = TEXT_PAGE_SIZES[size];
  return orientation === "paisagem" ? { width: h, height: w } : { width: w, height: h };
}

/** Margens no formato do pdfmake: [esquerda, topo, direita, base]. */
export function pdfmakeMargins(m: Margins): [number, number, number, number] {
  return [m.left, m.top, m.right, m.bottom];
}

/** Área útil (dentro das margens). */
export function contentBox(size: DocPageSize, orientation: DocOrientation, m: Margins) {
  const { width, height } = pageDimensions(size, orientation);
  return { width: width - m.left - m.right, height: height - m.top - m.bottom };
}

/**
 * Cabeçalho/rodapé com o número da página. "topo-direita" segue a posição pedida pela
 * ABNT (canto superior direito, a 2 cm da borda); "rodape" centraliza embaixo.
 */
export function pageNumberHeaderFooter(
  mode: PageNumbering,
  m: Margins,
  fontSize = 10,
): { header?: PdfNode; footer?: PdfNode } {
  if (mode === "nenhuma") return {};
  if (mode === "topo-direita") {
    return {
      header: (current: number) => ({
        text: String(current),
        alignment: "right",
        fontSize,
        // 2 cm do topo (a margem superior fica livre para o texto)
        margin: [m.left, Math.max(12, 2 * CM - fontSize), m.right, 0],
      }),
    };
  }
  return {
    footer: (current: number, total: number) => ({
      text: `${current} de ${total}`,
      alignment: "center",
      fontSize: fontSize - 1,
      color: "#555555",
      margin: [m.left, Math.max(6, m.bottom / 2 - fontSize / 2), m.right, 0],
    }),
  };
}

/** Gera o PDF e devolve os bytes. */
export async function renderPdf(
  pdfMake: PdfMakeLike,
  docDefinition: PdfNode,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  throwIfAborted(signal);
  let buf: Uint8Array;
  try {
    buf = await pdfMake.createPdf(docDefinition).getBuffer();
  } catch (e) {
    if (e instanceof UserError) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    if (/Invalid image|Unknown image format|image/i.test(msg))
      throw new UserError(
        "Uma das imagens do documento não pôde ser lida. Tente salvar as imagens como PNG ou JPG e converta de novo.",
        "BAD_IMAGE",
      );
    throw e;
  }
  throwIfAborted(signal);
  // Buffer do pdfmake → Uint8Array próprio
  return new Uint8Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

// ---------------------------------------------------------------- imagens

const DATA_URI = /^data:([a-z0-9.+/-]+)?(;[a-z0-9=.+-]+)*?(;base64)?,/i;

/** Decodifica um data: URI em bytes (base64 ou texto percent-encoded). */
export function dataUriBytes(uri: string): { mime: string; bytes: Uint8Array } | null {
  const m = DATA_URI.exec(uri);
  if (!m) return null;
  const mime = (m[1] || "text/plain").toLowerCase();
  const payload = uri.slice(m[0].length);
  try {
    if (m[3]) {
      const bin = atob(payload.replace(/\s+/g, ""));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { mime, bytes };
    }
    return { mime, bytes: new TextEncoder().encode(decodeURIComponent(payload)) };
  } catch {
    return null;
  }
}

export interface ImageCheck {
  ok: boolean;
  /** "png" | "jpeg" quando aceito diretamente pelo pdfmake. */
  format?: "png" | "jpeg";
  width?: number;
  height?: number;
}

/** O pdfmake (pdfkit) só desenha PNG e JPEG: verifica pelo conteúdo, não pelo MIME. */
export function checkEmbeddableImage(bytes: Uint8Array): ImageCheck {
  const png = pngInfo(bytes);
  if (png) {
    // pdfkit não lê PNG entrelaçado (Adam7) de forma confiável
    const interlaced = bytes.length > 28 && bytes[28] === 1;
    return interlaced ? { ok: false } : { ok: true, format: "png", ...png };
  }
  const jpg = jpegInfo(bytes);
  if (jpg && isPdfCompatibleJpeg(jpg))
    return { ok: true, format: "jpeg", width: jpg.width, height: jpg.height };
  return { ok: false };
}

/** Dimensões em pixels de uma imagem data: (PNG/JPEG), ou null. */
export function dataUriImageSize(uri: string): { width: number; height: number } | null {
  const d = dataUriBytes(uri);
  if (!d) return null;
  const c = checkEmbeddableImage(d.bytes);
  return c.ok && c.width && c.height ? { width: c.width, height: c.height } : null;
}

const PX_TO_PT = 0.75;

/**
 * Ajusta as imagens do conteúdo: tamanho natural (96 dpi) quando o HTML não diz o tamanho,
 * proporção mantida e nunca maior que a área útil da página.
 */
export function fitImages(
  content: PdfNode,
  images: Record<string, string>,
  box: { width: number; height: number },
): void {
  walk(content, (node) => {
    if (!node || typeof node !== "object" || typeof node.image !== "string") return;
    const src = images[node.image] ?? node.image;
    const nat = dataUriImageSize(src);
    const ratio = nat ? nat.height / nat.width : 1;
    let w = typeof node.width === "number" && node.width > 0 ? node.width : undefined;
    let h = typeof node.height === "number" && node.height > 0 ? node.height : undefined;
    if (w && !h) h = w * ratio;
    else if (h && !w) w = h / ratio;
    else if (!w || !h) {
      w = (nat?.width ?? 200) * PX_TO_PT;
      h = (nat?.height ?? 200) * PX_TO_PT;
    }
    const maxH = box.height * 0.95;
    const k = Math.min(1, box.width / w, maxH / h);
    node.width = w * k;
    node.height = h * k;
    delete node.fit;
  });
}

// ---------------------------------------------------------------- pós-processamento

/** Percorre a árvore de conteúdo do pdfmake (pré-ordem). */
export function walk(node: PdfNode, fn: (n: PdfNode) => void): void {
  if (Array.isArray(node)) {
    for (const c of node) walk(c, fn);
    return;
  }
  if (!node || typeof node !== "object") return;
  fn(node);
  for (const key of ["stack", "columns", "ul", "ol", "text"]) {
    if (Array.isArray(node[key])) walk(node[key], fn);
    else if (node[key] && typeof node[key] === "object") walk(node[key], fn);
  }
  if (node.table && Array.isArray(node.table.body))
    for (const row of node.table.body) walk(row, fn);
}

function plainText(node: PdfNode): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(plainText).join("");
  if (node && typeof node === "object") {
    if (node.text !== undefined) return plainText(node.text);
    if (Array.isArray(node.stack)) return node.stack.map(plainText).join("");
  }
  return "";
}

/**
 * Troca os parágrafos-marcador de quebra de página por `pageBreak: "before"` no
 * elemento seguinte (o marcador some). Marcadores no início do documento são ignorados.
 */
export function applyPageBreaks(content: PdfNode): PdfNode {
  const fix = (arr: PdfNode[], topLevel: boolean): PdfNode[] => {
    const out: PdfNode[] = [];
    let pending = false;
    for (const item of arr) {
      if (plainText(item).trim() === PAGE_BREAK_MARK) {
        pending = true;
        continue;
      }
      if (item && typeof item === "object" && !Array.isArray(item)) {
        for (const key of ["stack", "columns"]) {
          if (Array.isArray(item[key])) item[key] = fix(item[key], false);
        }
      }
      if (pending) {
        pending = false;
        const hasBefore = out.length > 0 || !topLevel;
        if (hasBefore) {
          const node = typeof item === "string" ? { text: item } : item;
          if (node && typeof node === "object" && !Array.isArray(node)) node.pageBreak = "before";
          out.push(node);
          continue;
        }
      }
      out.push(item);
    }
    return out;
  };
  return Array.isArray(content) ? fix(content, true) : content;
}

/** Ajusta a largura das linhas horizontais (<hr>) à área útil. */
export function fitRules(content: PdfNode, width: number): void {
  walk(content, (node) => {
    if (node?.nodeName === "HR" && Array.isArray(node.canvas))
      for (const c of node.canvas) if (c.type === "line") c.x2 = width;
  });
}

/** Remove propriedades de fonte que não existem no pdfmake (evita erro de fonte indefinida). */
export function stripUnknownFonts(content: PdfNode, known: string[] = ["Roboto"]): void {
  walk(content, (node) => {
    if (typeof node.font === "string" && !known.includes(node.font)) delete node.font;
  });
}

/** Texto plano de todo o conteúdo (para verificar se há algo a converter). */
export function contentText(content: PdfNode): string {
  const parts: string[] = [];
  walk(content, (n) => {
    if (typeof n.text === "string") parts.push(n.text);
    else if (Array.isArray(n.text))
      for (const t of n.text) if (typeof t === "string") parts.push(t);
  });
  return parts.join(" ");
}

/** Há alguma imagem no conteúdo? */
export function hasImages(content: PdfNode): boolean {
  let found = false;
  walk(content, (n) => {
    if (typeof n.image === "string") found = true;
  });
  return found;
}
