/**
 * HTML → PDF com texto real (selecionável), sem servidor.
 *
 * Etapas: DOMPurify (remove scripts, iframes, formulários e atributos on*) → limpeza das
 * imagens (só PNG/JPEG embutidos em data: URI; endereços externos são descartados, sem
 * nenhum download) → html-to-pdfmake → ajustes (quebras de página, imagens e tabelas que
 * cabem na página) → pdfmake.
 *
 * Isomórfico: recebe o `window` (o do navegador ou um JSDOM nos testes).
 */
import createDOMPurify from "dompurify";
import htmlToPdfmake from "html-to-pdfmake";
import {
  PAGE_BREAK_MARK,
  PDF_CREATOR,
  applyPageBreaks,
  checkEmbeddableImage,
  contentBox,
  contentText,
  dataUriBytes,
  fitImages,
  fitRules,
  hasImages,
  pageDimensions,
  pageNumberHeaderFooter,
  pdfmakeMargins,
  stripUnknownFonts,
  walk,
  type DocOrientation,
  type DocPageSize,
  type PageNumbering,
  type PdfNode,
} from "./pdfmake-doc";
import type { Margins } from "./text-pdf";
import { UserError, throwIfAborted } from "@/lib/errors";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- window do navegador ou do JSDOM
export type DomWindow = any;

/** Converte uma imagem não suportada (GIF, BMP, WEBP…) em PNG. Devolve null se não conseguir. */
export type ImageConverter = (mime: string, bytes: Uint8Array) => Promise<Uint8Array | null>;

export interface CleanReport {
  /** <script>, <noscript>, <template>. */
  scripts: number;
  /** iframe, frame, object, embed. */
  frames: number;
  /** Atributos de evento (onclick, onerror…) e links javascript:. */
  handlers: number;
  /** Blocos <style> e folhas de estilo externas (<link>). */
  styleSheets: number;
  /** Campos de formulário. */
  formFields: number;
  /** Imagens com endereço externo/relativo (não baixadas). */
  remoteImages: number;
  /** Imagens embutidas em formato que o PDF não aceita e não puderam ser convertidas. */
  unsupportedImages: number;
  /** Imagens convertidas para PNG. */
  convertedImages: number;
}

export function emptyReport(): CleanReport {
  return {
    scripts: 0,
    frames: 0,
    handlers: 0,
    styleSheets: 0,
    formFields: 0,
    remoteImages: 0,
    unsupportedImages: 0,
    convertedImages: 0,
  };
}

const FORBID_TAGS = [
  "script",
  "noscript",
  "template",
  "style",
  "link",
  "meta",
  "base",
  "title",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "form",
  "input",
  "button",
  "select",
  "option",
  "textarea",
  "video",
  "audio",
  "source",
  "track",
  "picture",
  "canvas",
  "dialog",
];

const SCRIPT_TAGS = new Set(["script", "noscript", "template"]);
const FRAME_TAGS = new Set(["iframe", "frame", "frameset", "object", "embed", "applet"]);
const FORM_TAGS = new Set(["input", "button", "select", "textarea"]);

/**
 * Sanitiza o HTML (string) e conta o que foi removido. O resultado é só o conteúdo
 * do <body>, sem nada executável.
 */
export function sanitizeHtml(
  html: string,
  win: DomWindow,
  report: CleanReport = emptyReport(),
): string {
  // <script>/<style> do <head> são descartados pelo parser antes dos hooks: conta no texto
  report.scripts += (html.match(/<script\b/gi) ?? []).length;
  report.styleSheets +=
    (html.match(/<style\b/gi) ?? []).length +
    (html.match(/<link\b[^>]*\brel\s*=\s*["']?stylesheet/gi) ?? []).length;
  const purify = createDOMPurify(win);
  purify.addHook("uponSanitizeElement", (_node, data) => {
    const tag = data.tagName;
    if (SCRIPT_TAGS.has(tag) && tag !== "script") report.scripts++;
    else if (FRAME_TAGS.has(tag)) report.frames++;
    else if (FORM_TAGS.has(tag)) report.formFields++;
  });
  purify.addHook("uponSanitizeAttribute", (_node, data) => {
    const name = data.attrName;
    if (name.startsWith("on")) report.handlers++;
    else if (
      (name === "href" || name === "src" || name === "action" || name === "xlink:href") &&
      /^\s*(javascript|vbscript):/i.test(data.attrValue)
    )
      report.handlers++;
  });
  const out = purify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS,
    FORBID_ATTR: ["srcset", "formaction", "action", "background", "ping"],
    ALLOW_DATA_ATTR: false,
  });
  purify.removeAllHooks();
  return String(out);
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * Depois da sanitização: mantém só imagens PNG/JPEG em data: URI (converte outras, se
 * houver conversor), remove links relativos e troca as quebras de página por marcadores.
 * Devolve o HTML final do corpo.
 */
export async function prepareHtml(
  cleanHtml: string,
  win: DomWindow,
  report: CleanReport,
  opts: { convertImage?: ImageConverter; signal?: AbortSignal } = {},
): Promise<string> {
  const doc = new win.DOMParser().parseFromString(
    `<!doctype html><html><body>${cleanHtml}</body></html>`,
    "text/html",
  );
  const body = doc.body;

  for (const img of Array.from(body.querySelectorAll("img")) as HTMLImageElement[]) {
    throwIfAborted(opts.signal);
    const src = (img.getAttribute("src") || "").trim();
    if (!/^data:/i.test(src)) {
      if (src) report.remoteImages++;
      img.remove();
      continue;
    }
    const data = dataUriBytes(src);
    if (!data || !data.mime.startsWith("image/")) {
      report.unsupportedImages++;
      img.remove();
      continue;
    }
    const check = checkEmbeddableImage(data.bytes);
    if (check.ok) {
      // normaliza o MIME (alguns editores declaram image/jpg ou octet-stream)
      img.setAttribute("src", `data:image/${check.format};base64,${bytesToBase64(data.bytes)}`);
      continue;
    }
    const png = opts.convertImage ? await opts.convertImage(data.mime, data.bytes) : null;
    if (png && checkEmbeddableImage(png).ok) {
      img.setAttribute("src", `data:image/png;base64,${bytesToBase64(png)}`);
      report.convertedImages++;
    } else {
      report.unsupportedImages++;
      img.remove();
    }
  }

  // links: só externos (http/https/mailto/tel) ou âncoras internas existentes
  for (const a of Array.from(body.querySelectorAll("a[href]")) as HTMLAnchorElement[]) {
    const href = (a.getAttribute("href") || "").trim();
    if (/^(https?:|mailto:|tel:)/i.test(href)) continue;
    if (href.startsWith("#") && href.length > 1) {
      const id = href.slice(1);
      if (body.querySelector(`[id="${id.replace(/"/g, '\\"')}"]`)) continue;
    }
    a.removeAttribute("href");
  }

  // quebras de página: <hr class="quebra-de-pagina"> (Word) ou CSS page-break/break-before
  const isEmptyBlock = (n: Element | null) =>
    !!n && n.tagName === "P" && !n.textContent?.trim() && !n.querySelector("img");
  for (const el of Array.from(body.querySelectorAll("hr.quebra-de-pagina")) as HTMLElement[]) {
    const mark = doc.createElement("div");
    mark.textContent = PAGE_BREAK_MARK;
    el.replaceWith(mark);
    // o parser do HTML parte <p><hr></p> em dois <p> vazios em volta da quebra
    if (isEmptyBlock(mark.previousElementSibling)) mark.previousElementSibling!.remove();
    if (isEmptyBlock(mark.nextElementSibling)) mark.nextElementSibling!.remove();
  }
  for (const el of Array.from(body.querySelectorAll("[style]")) as HTMLElement[]) {
    const style = el.getAttribute("style") || "";
    if (/(page-break-before|break-before)\s*:\s*(always|page)/i.test(style)) {
      const mark = doc.createElement("div");
      mark.textContent = PAGE_BREAK_MARK;
      el.before(mark);
    }
    if (/(page-break-after|break-after)\s*:\s*(always|page)/i.test(style)) {
      const mark = doc.createElement("div");
      mark.textContent = PAGE_BREAK_MARK;
      el.after(mark);
    }
  }

  // alinhamento vindo do Word (classes al-*)
  const ALIGN: Record<string, string> = {
    "al-center": "center",
    "al-right": "right",
    "al-justify": "justify",
  };
  for (const [cls, value] of Object.entries(ALIGN))
    for (const el of Array.from(body.querySelectorAll(`.${cls}`)) as HTMLElement[]) {
      const prev = el.getAttribute("style");
      el.setAttribute("style", `${prev ? `${prev};` : ""}text-align:${value}`);
      el.classList.remove(cls);
    }

  return body.innerHTML;
}

export interface HtmlLayoutOptions {
  pageSize: DocPageSize;
  orientation?: DocOrientation;
  margins: Margins;
  /** Tamanho base da fonte em pontos. */
  fontSize: number;
  pageNumbers?: PageNumbering;
  title?: string;
}

function defaultStyles(base: number) {
  const r = (k: number) => Math.round(base * k * 10) / 10;
  return {
    b: { bold: true },
    strong: { bold: true },
    u: { decoration: "underline" },
    del: { decoration: "lineThrough" },
    s: { decoration: "lineThrough" },
    em: { italics: true },
    i: { italics: true },
    h1: { fontSize: r(2), bold: true, marginTop: r(0.6), marginBottom: r(0.5) },
    h2: { fontSize: r(1.6), bold: true, marginTop: r(0.5), marginBottom: r(0.45) },
    h3: { fontSize: r(1.35), bold: true, marginTop: r(0.45), marginBottom: r(0.4) },
    h4: { fontSize: r(1.15), bold: true, marginTop: r(0.4), marginBottom: r(0.35) },
    h5: { fontSize: r(1.05), bold: true, marginBottom: r(0.3) },
    h6: { fontSize: r(1), bold: true, italics: true, marginBottom: r(0.3) },
    a: { color: "#0B57D0", decoration: "underline" },
    strike: { decoration: "lineThrough" },
    p: { margin: [0, 0, 0, r(0.6)] },
    ul: { marginBottom: r(0.6), marginLeft: r(0.4) },
    ol: { marginBottom: r(0.6), marginLeft: r(0.4) },
    table: { marginBottom: r(0.8) },
    th: { bold: true, fillColor: "#EEEEEE" },
    blockquote: { margin: [r(2.5), 0, 0, r(0.6)], italics: true },
    pre: { fontSize: r(0.9), preserveLeadingSpaces: true },
    code: { fontSize: r(0.9), background: "#F1F1F1" },
  };
}

/**
 * Tabelas sem largura definida (ou largas demais) passam a dividir a área útil,
 * para não vazar da página. Tabelas com larguras fixas que cabem ficam como estão.
 */
export function fitTables(content: PdfNode, width: number): number {
  let count = 0;
  walk(content, (node) => {
    const t = node?.table;
    if (!t || !Array.isArray(t.body) || t.body.length === 0) return;
    count++;
    // no pdfmake cada linha já traz as células de preenchimento dos colSpan
    const cols = Math.max(...t.body.map((row: PdfNode[]) => (Array.isArray(row) ? row.length : 0)));
    const widths: unknown[] = Array.isArray(t.widths) ? t.widths : [];
    const fixed = widths.length === cols && widths.every((w) => typeof w === "number");
    const sum = fixed ? (widths as number[]).reduce((s, w) => s + w, 0) : 0;
    if (fixed && sum <= width) return;
    if (fixed && sum > 0) t.widths = (widths as number[]).map((w) => (w / sum) * width * 0.98);
    else t.widths = Array.from({ length: cols }, () => "*");
    delete node.width;
  });
  return count;
}

export interface HtmlDocResult {
  docDefinition: PdfNode;
  report: CleanReport;
  tables: number;
  images: number;
}

/** HTML já preparado (prepareHtml) → definição de documento do pdfmake. */
export function htmlToDocDefinition(
  bodyHtml: string,
  win: DomWindow,
  o: HtmlLayoutOptions,
  report: CleanReport = emptyReport(),
): HtmlDocResult {
  const orientation = o.orientation ?? "retrato";
  const box = contentBox(o.pageSize, orientation, o.margins);
  const converted = htmlToPdfmake(bodyHtml, {
    window: win,
    imagesByReference: true,
    removeExtraBlanks: true,
    collapseMargins: true,
    defaultStyles: defaultStyles(o.fontSize),
    // propriedades que quebram o layout de página ou dependem de fontes que não temos
    ignoreStyles: ["font-family", "position", "height", "white-space"],
  }) as { content: PdfNode; images: Record<string, string> };

  let content = Array.isArray(converted.content) ? converted.content : [converted.content];
  content = applyPageBreaks(content);
  const images = converted.images ?? {};
  fitImages(content, images, box);
  fitRules(content, box.width);
  stripUnknownFonts(content);
  const tables = fitTables(content, box.width);

  if (!contentText(content).replaceAll(PAGE_BREAK_MARK, "").trim() && !hasImages(content))
    throw new UserError(
      "Não encontramos texto nem imagens para converter. Confira se o documento não está vazio.",
      "EMPTY_DOCUMENT",
    );

  const { width, height } = pageDimensions(o.pageSize, orientation);
  const docDefinition: PdfNode = {
    pageSize: { width, height },
    pageMargins: pdfmakeMargins(o.margins),
    content,
    images,
    defaultStyle: { font: "Roboto", fontSize: o.fontSize, lineHeight: 1.2 },
    info: {
      title: o.title || undefined,
      creator: PDF_CREATOR,
      producer: PDF_CREATOR,
    },
    ...pageNumberHeaderFooter(o.pageNumbers ?? "nenhuma", o.margins, Math.min(11, o.fontSize)),
  };
  return { docDefinition, report, tables, images: Object.keys(images).length };
}

/** Pipeline completo de HTML bruto até a definição do pdfmake. */
export async function htmlSourceToDocDefinition(
  html: string,
  win: DomWindow,
  o: HtmlLayoutOptions & { convertImage?: ImageConverter; signal?: AbortSignal },
): Promise<HtmlDocResult> {
  const report = emptyReport();
  const clean = sanitizeHtml(html, win, report);
  const body = await prepareHtml(clean, win, report, o);
  throwIfAborted(o.signal);
  return htmlToDocDefinition(body, win, o, report);
}

/** Avisos honestos para o usuário a partir do relatório de limpeza. */
export function reportWarnings(r: CleanReport): string[] {
  const w: string[] = [];
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  if (r.remoteImages)
    w.push(
      `${n(r.remoteImages, "imagem externa ficou", "imagens externas ficaram")} de fora: só entram imagens embutidas no próprio HTML (data:). Baixar imagens de outros sites exporia seu acesso e costuma ser bloqueado pelo navegador (CORS).`,
    );
  if (r.unsupportedImages)
    w.push(
      `${n(r.unsupportedImages, "imagem", "imagens")} em formato não suportado (por exemplo EMF/WMF/SVG) ficou de fora.`,
    );
  if (r.convertedImages)
    w.push(
      `${n(r.convertedImages, "imagem foi convertida", "imagens foram convertidas")} para PNG.`,
    );
  const removed = r.scripts + r.frames + r.handlers + r.formFields;
  if (removed)
    w.push(
      `Por segurança, removemos ${n(removed, "item ativo", "itens ativos")} (scripts, iframes, campos de formulário ou eventos como onclick). Nada foi executado.`,
    );
  if (r.styleSheets)
    w.push(
      "Folhas de estilo (<style> e CSS externo) não são aplicadas; só a formatação básica e os estilos inline (cor, negrito, alinhamento, margens).",
    );
  return w;
}
