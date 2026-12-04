/**
 * PDF → PowerPoint (PPTX) local. Cada página do PDF vira um slide com a página inteira como
 * imagem (renderizada antes, no navegador) e o texto da página nas anotações do orador
 * (pesquisável no PowerPoint). O tamanho do slide segue a proporção da página.
 *
 * Isomórfico: recebe as imagens prontas (bytes JPEG/PNG), então roda no navegador e no Node.
 * Os slides NÃO têm texto editável — isso é dito com clareza na página da ferramenta.
 */
import PptxGenJS from "pptxgenjs";
import { BRAND } from "@/config/brand";
import { UserError, throwIfAborted } from "@/lib/errors";

export interface SlideInput {
  /** imagem da página (JPEG ou PNG) */
  image: Uint8Array;
  mime: "image/jpeg" | "image/png";
  /** tamanho da página em pontos (1/72 pol.) */
  widthPt: number;
  heightPt: number;
  /** texto da página para as anotações do slide ("" = sem anotações) */
  notes: string;
  /** número da página de origem (1-based) */
  page: number;
}

export interface PptxOptions {
  title?: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

/** O PowerPoint aceita slides entre 1 e 56 polegadas de cada lado. */
const MIN_IN = 1;
const MAX_IN = 56;

/** Tamanho do slide (polegadas) com a mesma proporção da página, dentro dos limites do PowerPoint. */
export function slideSizeFor(widthPt: number, heightPt: number): { width: number; height: number } {
  let w = Math.max(1, widthPt) / 72;
  let h = Math.max(1, heightPt) / 72;
  const down = Math.min(1, MAX_IN / w, MAX_IN / h);
  w *= down;
  h *= down;
  const up = Math.max(1, MIN_IN / w, MIN_IN / h);
  w = Math.min(MAX_IN, w * up);
  h = Math.min(MAX_IN, h * up);
  return { width: Math.round(w * 1000) / 1000, height: Math.round(h * 1000) / 1000 };
}

/** Tamanho de página mais comum (por área arredondada) — vira o tamanho de todos os slides. */
export function dominantPageSize(slides: Pick<SlideInput, "widthPt" | "heightPt">[]): {
  widthPt: number;
  heightPt: number;
} {
  const count = new Map<string, { n: number; w: number; h: number }>();
  for (const s of slides) {
    const k = `${Math.round(s.widthPt)}x${Math.round(s.heightPt)}`;
    const e = count.get(k) ?? { n: 0, w: s.widthPt, h: s.heightPt };
    e.n++;
    count.set(k, e);
  }
  let best = { n: 0, w: 595, h: 842 };
  for (const e of count.values()) if (e.n > best.n) best = e;
  return { widthPt: best.w, heightPt: best.h };
}

/** Encaixa uma página de outro tamanho no slide, centralizada, sem distorcer. */
export function fitInto(
  slide: { width: number; height: number },
  pageWpt: number,
  pageHpt: number,
): { x: number; y: number; w: number; h: number } {
  const ar = pageWpt / Math.max(1, pageHpt);
  let w = slide.width;
  let h = w / ar;
  if (h > slide.height) {
    h = slide.height;
    w = h * ar;
  }
  return { x: (slide.width - w) / 2, y: (slide.height - h) / 2, w, h };
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk)
    s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}

/** Remove caracteres que o XML do PowerPoint não aceita. */
function cleanNotes(s: string): string {
  return (
    s
      // eslint-disable-next-line no-control-regex -- remove caracteres de controle inválidos em XML
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "")
      .normalize("NFC")
      .trim()
  );
}

export interface PptxResult {
  bytes: Uint8Array;
  slides: number;
  /** tamanho do slide em polegadas */
  size: { width: number; height: number };
  /** slides com texto nas anotações */
  withNotes: number;
}

export async function slidesToPptx(
  slides: SlideInput[],
  opts: PptxOptions = {},
): Promise<PptxResult> {
  if (slides.length === 0) throw new UserError("O PDF não tem páginas para converter.", "NO_PAGES");
  const pptx = new PptxGenJS();
  const ref = dominantPageSize(slides);
  const size = slideSizeFor(ref.widthPt, ref.heightPt);
  pptx.defineLayout({ name: "PAGINA_PDF", width: size.width, height: size.height });
  pptx.layout = "PAGINA_PDF";
  pptx.author = BRAND.name;
  pptx.company = BRAND.name;
  if (opts.title) pptx.title = opts.title;
  let withNotes = 0;
  slides.forEach((s, i) => {
    throwIfAborted(opts.signal);
    const slide = pptx.addSlide();
    slide.background = { color: "FFFFFF" };
    const box = fitInto(size, s.widthPt, s.heightPt);
    slide.addImage({
      data: `data:${s.mime};base64,${toBase64(s.image)}`,
      ...box,
      altText: `Página ${s.page}`,
    });
    const notes = cleanNotes(s.notes);
    if (notes) {
      slide.addNotes(notes);
      withNotes++;
    }
    opts.onProgress?.((i + 1) / slides.length);
  });
  throwIfAborted(opts.signal);
  const out = (await pptx.write({ outputType: "uint8array" })) as Uint8Array;
  return { bytes: new Uint8Array(out), slides: slides.length, size, withNotes };
}
