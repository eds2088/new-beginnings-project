import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  decodePDFRawStream,
  type PDFContext,
  type PDFObject,
} from "pdf-lib";
import { Errors, UserError, throwIfAborted } from "@/lib/errors";
import { looksLikePdf } from "./pdf";
import { decryptPdf, runQpdf } from "./qpdf";
import { parsePermissions, type PermissionReport } from "./security";

/**
 * Inspeção de PDF (isomórfica, sem DOM): propriedades, páginas, segurança, formulários,
 * JavaScript, anexos, anotações, fontes, imagens, XMP/PDF-A e integridade (qpdf --check).
 * Nada é alterado: o arquivo só é lido.
 */

// ───────────────────────────── tipos ─────────────────────────────

export interface PdfDate {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** deslocamento em minutos em relação ao UTC (ex.: -180 = UTC−03:00); null = não informado */
  offsetMinutes: number | null;
  /** instante equivalente (em UTC quando o fuso não foi informado) */
  date: Date;
}

export interface DocInfo {
  title: string | null;
  author: string | null;
  subject: string | null;
  keywords: string | null;
  creator: string | null;
  producer: string | null;
  creationDate: PdfDate | null;
  modDate: PdfDate | null;
  /** campos fora do padrão gravados no dicionário Info (ex.: "Company", "SourceModified") */
  custom: { key: string; value: string }[];
}

export interface PageSizeGroup {
  /** ex.: "A4", "Carta", "Ofício (216 × 330 mm)" ou "Personalizado" */
  name: string;
  /** largura × altura em milímetros como exibido (rotação aplicada), arredondado */
  widthMm: number;
  heightMm: number;
  count: number;
}

export type EncryptionStatus = "none" | "password" | "restrictions" | "unknown";

export interface EncryptionInfo {
  status: EncryptionStatus;
  /** ex.: "AES-256", "AES-128", "RC4 de 128 bits" */
  method: string | null;
  permissions: PermissionReport | null;
  /** o relatório completo foi gerado a partir da senha informada */
  unlockedWithPassword: boolean;
}

export type FieldKind =
  | "texto"
  | "caixa-de-selecao"
  | "opcao-unica"
  | "botao"
  | "lista-suspensa"
  | "lista"
  | "assinatura"
  | "outro";

export interface FontInfo {
  /** nome sem o prefixo de subconjunto (ex.: "ABCDEF+Roboto" → "Roboto") */
  name: string;
  /** Type1, TrueType, Type0, Type3, MMType1 */
  type: string;
  embedded: boolean;
  subset: boolean;
}

export type IntegrityVerdict = "ok" | "warnings" | "errors" | "unchecked";

export interface InspectReport {
  fileSize: number;
  /** versão declarada no cabeçalho (%PDF-x.y) */
  headerVersion: string | null;
  /** versão declarada no catálogo (/Version), quando maior que a do cabeçalho */
  catalogVersion: string | null;
  /** metadados legíveis? (falso quando o PDF exige senha e ela não foi informada) */
  infoReadable: boolean;
  /** estrutura (páginas, fontes, anotações) lida? Falso quando ela está cifrada e falta a senha */
  structureReadable: boolean;
  info: DocInfo;
  pages: {
    count: number;
    sizes: PageSizeGroup[];
    portrait: number;
    landscape: number;
    square: number;
    /** páginas com /Rotate diferente de 0 */
    rotated: number;
  };
  encryption: EncryptionInfo;
  forms: {
    fields: number;
    byKind: Partial<Record<FieldKind, number>>;
    /** formulário XFA (Adobe LiveCycle), que muitos leitores não exibem */
    xfa: boolean;
    signatures: number;
    signed: number;
  };
  javascript: { present: boolean; locations: string[] };
  attachments: { count: number; names: string[] };
  annotations: { total: number; bySubtype: Record<string, number> };
  fonts: FontInfo[];
  images: number;
  bookmarks: number;
  xmp: { present: boolean; readable: boolean; pdfa: string | null; pdfua: string | null };
  /** estrutura de tags (acessibilidade) declarada em /MarkInfo */
  tagged: boolean;
  language: string | null;
  linearized: boolean | null;
  integrity: { verdict: IntegrityVerdict; messages: string[] };
}

export interface InspectOptions {
  password?: string;
  name?: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number, label?: string) => void;
}

// ───────────────────────────── utilidades ─────────────────────────────

const N = (k: string) => PDFName.of(k);

function nameOf(obj: PDFObject | undefined): string | undefined {
  return obj instanceof PDFName ? obj.decodeText() : undefined;
}

function deref(context: PDFContext, obj: PDFObject | undefined): PDFObject | undefined {
  return obj instanceof PDFRef ? context.lookup(obj) : obj;
}

function dictOf(context: PDFContext, obj: PDFObject | undefined): PDFDict | undefined {
  const o = deref(context, obj);
  if (o instanceof PDFDict) return o;
  if (o instanceof PDFStream) return o.dict;
  return undefined;
}

function arrayOf(context: PDFContext, obj: PDFObject | undefined): PDFArray | undefined {
  const o = deref(context, obj);
  return o instanceof PDFArray ? o : undefined;
}

function numOf(context: PDFContext, obj: PDFObject | undefined): number | undefined {
  const o = deref(context, obj);
  return o instanceof PDFNumber ? o.asNumber() : undefined;
}

/** Texto de um PDFString/PDFHexString (PDFDocEncoding ou UTF-16), sem caracteres de controle. */
export function textOf(context: PDFContext, obj: PDFObject | undefined): string | null {
  const o = deref(context, obj);
  let s: string | null = null;
  try {
    if (o instanceof PDFString || o instanceof PDFHexString) s = o.decodeText();
    else if (o instanceof PDFName) s = o.decodeText();
  } catch {
    s = null;
  }
  if (s === null) return null;
  // eslint-disable-next-line no-control-regex -- remove caracteres de controle de metadados
  s = s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufeff]/g, "").trim();
  return s || null;
}

/** Percorre uma árvore de nomes (/Names + /Kids) e devolve os pares [chave, valor]. */
export function nameTreeEntries(
  context: PDFContext,
  root: PDFObject | undefined,
  limit = 10_000,
): [string, PDFObject][] {
  const out: [string, PDFObject][] = [];
  const seen = new Set<PDFDict>();
  const walk = (node: PDFObject | undefined, depth: number) => {
    const d = dictOf(context, node);
    if (!d || seen.has(d) || depth > 32 || out.length >= limit) return;
    seen.add(d);
    const names = arrayOf(context, d.get(N("Names")));
    if (names)
      for (let i = 0; i + 1 < names.size(); i += 2)
        out.push([textOf(context, names.get(i)) ?? "", names.get(i + 1)]);
    const kids = arrayOf(context, d.get(N("Kids")));
    if (kids) for (let i = 0; i < kids.size(); i++) walk(kids.get(i), depth + 1);
  };
  walk(root, 0);
  return out;
}

// ───────────────────────────── datas ─────────────────────────────

/**
 * Lê uma data no formato do PDF: D:AAAAMMDDHHmmSSOHH'mm' (partes finais opcionais).
 * Aceita variações comuns (sem "D:", sem apóstrofos, "Z").
 */
export function parsePdfDate(input: string | null | undefined): PdfDate | null {
  if (!input) return null;
  const m =
    /^\s*(?:D:)?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?\s*(?:([Zz+-])\s*(\d{2})?'?\s*(\d{2})?'?)?/.exec(
      input,
    );
  if (!m) return null;
  const year = Number(m[1]);
  const month = m[2] ? Number(m[2]) : 1;
  const day = m[3] ? Number(m[3]) : 1;
  const hour = m[4] ? Number(m[4]) : 0;
  const minute = m[5] ? Number(m[5]) : 0;
  const second = m[6] ? Number(m[6]) : 0;
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59)
    return null;
  let offsetMinutes: number | null = null;
  if (m[7]) {
    if (m[7] === "Z" || m[7] === "z") offsetMinutes = 0;
    else {
      const oh = m[8] ? Number(m[8]) : 0;
      const om = m[9] ? Number(m[9]) : 0;
      if (oh > 23 || om > 59) return null;
      offsetMinutes = (m[7] === "-" ? -1 : 1) * (oh * 60 + om);
    }
  }
  const utc = Date.UTC(year, month - 1, day, hour, minute, second) - (offsetMinutes ?? 0) * 60_000;
  return { year, month, day, hour, minute, second, offsetMinutes, date: new Date(utc) };
}

const pad = (n: number, l = 2) => String(Math.abs(n)).padStart(l, "0");

/** "12/03/2024 às 14:05:09 (UTC−03:00)" — como gravado no arquivo, sem converter o fuso. */
export function formatPdfDate(d: PdfDate | null): string {
  if (!d) return "—";
  const base = `${pad(d.day)}/${pad(d.month)}/${d.year} às ${pad(d.hour)}:${pad(d.minute)}:${pad(d.second)}`;
  if (d.offsetMinutes === null) return `${base} (fuso não informado)`;
  if (d.offsetMinutes === 0) return `${base} (UTC)`;
  const sign = d.offsetMinutes < 0 ? "−" : "+";
  const abs = Math.abs(d.offsetMinutes);
  return `${base} (UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)})`;
}

// ───────────────────────────── metadados ─────────────────────────────

const STANDARD_INFO = [
  "Title",
  "Author",
  "Subject",
  "Keywords",
  "Creator",
  "Producer",
  "CreationDate",
  "ModDate",
  "Trapped",
];

/** Lê o dicionário Info do trailer (sem criá-lo, ao contrário de doc.getTitle()). */
export function readDocInfo(doc: PDFDocument): DocInfo {
  const context = doc.context;
  const info = dictOf(context, context.trailerInfo.Info);
  const text = (k: string) => (info ? textOf(context, info.get(N(k))) : null);
  const custom: DocInfo["custom"] = [];
  if (info) {
    for (const [key, value] of info.entries()) {
      const k = key.decodeText();
      if (STANDARD_INFO.includes(k)) continue;
      const v = textOf(context, value);
      if (v) custom.push({ key: k, value: v.slice(0, 500) });
    }
  }
  return {
    title: text("Title"),
    author: text("Author"),
    subject: text("Subject"),
    keywords: text("Keywords"),
    creator: text("Creator"),
    producer: text("Producer"),
    creationDate: parsePdfDate(text("CreationDate")),
    modDate: parsePdfDate(text("ModDate")),
    custom,
  };
}

/** Conteúdo XMP do catálogo (null se ausente ou ilegível). */
export function readXmp(doc: PDFDocument): { present: boolean; xml: string | null } {
  const context = doc.context;
  const ref = doc.catalog.get(N("Metadata"));
  const stream = deref(context, ref);
  if (!(stream instanceof PDFStream)) return { present: false, xml: null };
  try {
    const bytes =
      stream instanceof PDFRawStream ? decodePDFRawStream(stream).decode() : stream.getContents();
    const xml = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return { present: true, xml: /<x:xmpmeta|<rdf:RDF|xmlns:/.test(xml) ? xml : null };
  } catch {
    return { present: true, xml: null };
  }
}

function xmpValue(xml: string, prefix: string, prop: string): string | null {
  const attr = new RegExp(`${prefix}:${prop}\\s*=\\s*["']([^"']*)["']`).exec(xml);
  if (attr) return attr[1].trim();
  const el = new RegExp(`<${prefix}:${prop}>\\s*([^<]*?)\\s*</${prefix}:${prop}>`).exec(xml);
  return el ? el[1].trim() : null;
}

/** Declaração de conformidade PDF/A (ex.: "PDF/A-2b") e PDF/UA no XMP. */
export function xmpClaims(xml: string): { pdfa: string | null; pdfua: string | null } {
  const part = xmpValue(xml, "pdfaid", "part");
  const conf = xmpValue(xml, "pdfaid", "conformance");
  const ua = xmpValue(xml, "pdfuaid", "part");
  return {
    pdfa: part ? `PDF/A-${part}${conf ? conf.toLowerCase() : ""}` : null,
    pdfua: ua ? `PDF/UA-${ua}` : null,
  };
}

// ───────────────────────────── páginas ─────────────────────────────

const MM_PER_PT = 25.4 / 72;

const KNOWN_SIZES: { name: string; w: number; h: number }[] = [
  { name: "A4", w: 210, h: 297 },
  { name: "A3", w: 297, h: 420 },
  { name: "A5", w: 148, h: 210 },
  { name: "Carta", w: 215.9, h: 279.4 },
  { name: "Ofício (216 × 330 mm)", w: 216, h: 330 },
  { name: "Ofício americano / Legal (216 × 356 mm)", w: 215.9, h: 355.6 },
];

/** Tolerância (mm) para reconhecer um formato de papel. */
export const SIZE_TOLERANCE_MM = 3;

/** Nome do formato de papel (independe da orientação) ou "Personalizado". */
export function paperName(widthMm: number, heightMm: number): string {
  const a = Math.min(widthMm, heightMm);
  const b = Math.max(widthMm, heightMm);
  for (const s of KNOWN_SIZES)
    if (Math.abs(a - s.w) <= SIZE_TOLERANCE_MM && Math.abs(b - s.h) <= SIZE_TOLERANCE_MM)
      return s.name;
  return "Personalizado";
}

function pageBox(context: PDFContext, page: PDFDict): [number, number] | null {
  // CropBox (área visível) ou MediaBox, com herança da árvore de páginas
  for (const key of ["CropBox", "MediaBox"]) {
    let node: PDFDict | undefined = page;
    for (let depth = 0; node && depth < 32; depth++) {
      const box = arrayOf(context, node.get(N(key)));
      if (box && box.size() === 4) {
        const v = [0, 1, 2, 3].map((i) => numOf(context, box.get(i)) ?? 0);
        const w = Math.abs(v[2] - v[0]);
        const h = Math.abs(v[3] - v[1]);
        if (w > 0 && h > 0) return [w, h];
      }
      node = dictOf(context, node.get(N("Parent")));
    }
  }
  return null;
}

function inherited(context: PDFContext, page: PDFDict, key: string): PDFObject | undefined {
  let node: PDFDict | undefined = page;
  for (let depth = 0; node && depth < 32; depth++) {
    const v = node.get(N(key));
    if (v !== undefined) return v;
    node = dictOf(context, node.get(N("Parent")));
  }
  return undefined;
}

// ───────────────────────────── fontes ─────────────────────────────

function fontEmbedded(context: PDFContext, font: PDFDict): boolean {
  const subtype = nameOf(deref(context, font.get(N("Subtype"))));
  if (subtype === "Type3") return true; // glifos definidos no próprio PDF
  let descriptor = dictOf(context, font.get(N("FontDescriptor")));
  if (subtype === "Type0") {
    const desc = arrayOf(context, font.get(N("DescendantFonts")));
    const child = desc && desc.size() > 0 ? dictOf(context, desc.get(0)) : undefined;
    descriptor = child ? dictOf(context, child.get(N("FontDescriptor"))) : undefined;
  }
  if (!descriptor) return false;
  return ["FontFile", "FontFile2", "FontFile3"].some((k) => descriptor!.get(N(k)) !== undefined);
}

/** Fontes do documento (dicionários /Type /Font), sem repetir nome+tipo+incorporação. */
export function listFonts(doc: PDFDocument): FontInfo[] {
  const context = doc.context;
  const dicts = new Set<PDFDict>();
  const consider = (obj: PDFObject | undefined) => {
    const d = dictOf(context, obj);
    if (!d) return;
    const type = nameOf(d.get(N("Type")));
    const subtype = nameOf(d.get(N("Subtype")));
    const isFont =
      type === "Font" ||
      (type === undefined &&
        d.get(N("BaseFont")) !== undefined &&
        ["Type1", "TrueType", "Type0", "Type3", "MMType1"].includes(subtype ?? ""));
    if (isFont && subtype !== "CIDFontType0" && subtype !== "CIDFontType2") dicts.add(d);
  };
  for (const [, obj] of context.enumerateIndirectObjects()) consider(obj);
  // fontes diretas dentro de /Resources /Font
  for (const [, obj] of context.enumerateIndirectObjects()) {
    const d = obj instanceof PDFDict ? obj : obj instanceof PDFStream ? obj.dict : undefined;
    const res = d ? dictOf(context, d.get(N("Resources"))) : undefined;
    const fonts = res ? dictOf(context, res.get(N("Font"))) : undefined;
    if (fonts) for (const [, f] of fonts.entries()) if (!(f instanceof PDFRef)) consider(f);
  }
  const seen = new Map<string, FontInfo>();
  for (const d of dicts) {
    const base =
      textOf(context, d.get(N("BaseFont"))) ?? textOf(context, d.get(N("Name"))) ?? "(sem nome)";
    const subset = /^[A-Z]{6}\+/.test(base);
    const name = subset ? base.slice(7) : base;
    const type = nameOf(deref(context, d.get(N("Subtype")))) ?? "?";
    const embedded = fontEmbedded(context, d);
    const key = `${name}|${type}|${embedded}`;
    if (!seen.has(key)) seen.set(key, { name, type, embedded, subset });
    else if (subset) seen.get(key)!.subset = true;
  }
  return [...seen.values()].sort(
    (a, b) => Number(a.embedded) - Number(b.embedded) || a.name.localeCompare(b.name),
  );
}

// ───────────────────────────── formulários ─────────────────────────────

const FF_RADIO = 1 << 15;
const FF_PUSHBUTTON = 1 << 16;
const FF_COMBO = 1 << 17;

function inspectForms(doc: PDFDocument): InspectReport["forms"] {
  const context = doc.context;
  const out: InspectReport["forms"] = {
    fields: 0,
    byKind: {},
    xfa: false,
    signatures: 0,
    signed: 0,
  };
  const acro = dictOf(context, doc.catalog.get(N("AcroForm")));
  if (!acro) return out;
  out.xfa = acro.get(N("XFA")) !== undefined;
  const seen = new Set<PDFDict>();
  const walk = (obj: PDFObject | undefined, ft: string | undefined, ff: number, depth: number) => {
    const d = dictOf(context, obj);
    if (!d || seen.has(d) || depth > 32) return;
    seen.add(d);
    const myFt = nameOf(d.get(N("FT"))) ?? ft;
    const myFf = numOf(context, d.get(N("Ff"))) ?? ff;
    const kids = arrayOf(context, d.get(N("Kids")));
    // um nó com filhos que também têm /T (nome) é um campo intermediário;
    // filhos sem /T são apenas os widgets (aparências) do mesmo campo
    const fieldKids =
      kids?.asArray().filter((k) => dictOf(context, k)?.get(N("T")) !== undefined) ?? [];
    if (fieldKids.length > 0) {
      for (const k of fieldKids) walk(k, myFt, myFf, depth + 1);
      return;
    }
    out.fields++;
    let kind: FieldKind = "outro";
    if (myFt === "Tx") kind = "texto";
    else if (myFt === "Btn")
      kind = myFf & FF_PUSHBUTTON ? "botao" : myFf & FF_RADIO ? "opcao-unica" : "caixa-de-selecao";
    else if (myFt === "Ch") kind = myFf & FF_COMBO ? "lista-suspensa" : "lista";
    else if (myFt === "Sig") {
      kind = "assinatura";
      out.signatures++;
      if (d.get(N("V")) !== undefined) out.signed++;
    }
    out.byKind[kind] = (out.byKind[kind] ?? 0) + 1;
  };
  const fields = arrayOf(context, acro.get(N("Fields")));
  if (fields) for (let i = 0; i < fields.size(); i++) walk(fields.get(i), undefined, 0, 0);
  return out;
}

// ───────────────────────────── ações / JavaScript ─────────────────────────────

/** A ação (ou a cadeia /Next) contém JavaScript? */
function actionHasJs(context: PDFContext, obj: PDFObject | undefined, depth = 0): boolean {
  if (depth > 16) return false;
  const o = deref(context, obj);
  if (o instanceof PDFArray) return o.asArray().some((a) => actionHasJs(context, a, depth + 1));
  const d = dictOf(context, o);
  if (!d) return false;
  if (nameOf(d.get(N("S"))) === "JavaScript" || d.get(N("JS")) !== undefined) return true;
  return actionHasJs(context, d.get(N("Next")), depth + 1);
}

function aaHasJs(context: PDFContext, aa: PDFObject | undefined): boolean {
  const d = dictOf(context, aa);
  if (!d) return false;
  for (const [, v] of d.entries()) if (actionHasJs(context, v)) return true;
  return false;
}

function inspectJavascript(doc: PDFDocument): InspectReport["javascript"] {
  const context = doc.context;
  const locations: string[] = [];
  const names = dictOf(context, doc.catalog.get(N("Names")));
  const scripts = names ? nameTreeEntries(context, names.get(N("JavaScript"))).length : 0;
  if (scripts > 0)
    locations.push(
      scripts === 1
        ? "1 script no nível do documento (Names/JavaScript)"
        : `${scripts} scripts no nível do documento (Names/JavaScript)`,
    );
  if (actionHasJs(context, doc.catalog.get(N("OpenAction"))))
    locations.push("ação ao abrir o documento (OpenAction)");
  if (aaHasJs(context, doc.catalog.get(N("AA"))))
    locations.push("ações do documento (fechar, salvar, imprimir)");
  const pages = doc.getPages();
  const pageAA: number[] = [];
  let annots = 0;
  pages.forEach((p, i) => {
    if (aaHasJs(context, p.node.get(N("AA")))) pageAA.push(i + 1);
    const arr = arrayOf(context, p.node.get(N("Annots")));
    if (!arr) return;
    for (const a of arr.asArray()) {
      const d = dictOf(context, a);
      if (d && (actionHasJs(context, d.get(N("A"))) || aaHasJs(context, d.get(N("AA"))))) annots++;
    }
  });
  if (pageAA.length > 0)
    locations.push(
      `ações ao abrir/fechar ${pageAA.length === 1 ? `a página ${pageAA[0]}` : `${pageAA.length} páginas`}`,
    );
  // campos de formulário sem widget na página (raro) e cálculos de formulário
  let fieldJs = 0;
  const acro = dictOf(context, doc.catalog.get(N("AcroForm")));
  if (acro) {
    const seen = new Set<PDFDict>();
    const walk = (obj: PDFObject | undefined, depth: number) => {
      const d = dictOf(context, obj);
      if (!d || seen.has(d) || depth > 32) return;
      seen.add(d);
      if (d.get(N("Kids")) && aaHasJs(context, d.get(N("AA")))) fieldJs++;
      const kids = arrayOf(context, d.get(N("Kids")));
      if (kids) for (const k of kids.asArray()) walk(k, depth + 1);
    };
    const fields = arrayOf(context, acro.get(N("Fields")));
    if (fields) for (const f of fields.asArray()) walk(f, 0);
  }
  if (annots + fieldJs > 0)
    locations.push(
      `${annots + fieldJs === 1 ? "1 link ou campo de formulário" : `${annots + fieldJs} links ou campos de formulário`} com ações JavaScript`,
    );
  return { present: locations.length > 0, locations };
}

// ───────────────────────────── anexos / anotações / imagens ─────────────────────────────

function inspectAttachments(doc: PDFDocument): InspectReport["attachments"] {
  const context = doc.context;
  const out: string[] = [];
  const names = dictOf(context, doc.catalog.get(N("Names")));
  if (names) {
    for (const [key, spec] of nameTreeEntries(context, names.get(N("EmbeddedFiles")))) {
      const d = dictOf(context, spec);
      out.push(
        (d && (textOf(context, d.get(N("UF"))) ?? textOf(context, d.get(N("F"))))) ||
          key ||
          "(sem nome)",
      );
    }
  }
  for (const p of doc.getPages()) {
    const arr = arrayOf(context, p.node.get(N("Annots")));
    if (!arr) continue;
    for (const a of arr.asArray()) {
      const d = dictOf(context, a);
      if (!d || nameOf(d.get(N("Subtype"))) !== "FileAttachment") continue;
      const fs = dictOf(context, d.get(N("FS")));
      out.push(
        (fs && (textOf(context, fs.get(N("UF"))) ?? textOf(context, fs.get(N("F"))))) ||
          "(anexo em comentário)",
      );
    }
  }
  return { count: out.length, names: out };
}

function inspectAnnotations(doc: PDFDocument): InspectReport["annotations"] {
  const context = doc.context;
  const bySubtype: Record<string, number> = {};
  let total = 0;
  for (const p of doc.getPages()) {
    const arr = arrayOf(context, p.node.get(N("Annots")));
    if (!arr) continue;
    for (const a of arr.asArray()) {
      const d = dictOf(context, a);
      if (!d) continue;
      const st = nameOf(d.get(N("Subtype"))) ?? "Desconhecida";
      bySubtype[st] = (bySubtype[st] ?? 0) + 1;
      total++;
    }
  }
  return { total, bySubtype };
}

function countImages(doc: PDFDocument): number {
  const context = doc.context;
  const masks = new Set<PDFRef>();
  const images: PDFRef[] = [];
  for (const [ref, obj] of context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFStream) || nameOf(obj.dict.get(N("Subtype"))) !== "Image") continue;
    images.push(ref);
    for (const k of ["SMask", "Mask"]) {
      const v = obj.dict.get(N(k));
      if (v instanceof PDFRef) masks.add(v);
    }
  }
  return images.filter((r) => !masks.has(r)).length;
}

function countOutlines(doc: PDFDocument, limit = 100_000): number {
  const context = doc.context;
  const root = dictOf(context, doc.catalog.get(N("Outlines")));
  if (!root) return 0;
  let count = 0;
  const seen = new Set<PDFDict>();
  const stack: (PDFObject | undefined)[] = [root.get(N("First"))];
  while (stack.length > 0 && count < limit) {
    let item = dictOf(context, stack.pop());
    while (item && !seen.has(item) && count < limit) {
      seen.add(item);
      count++;
      const first = item.get(N("First"));
      if (first) stack.push(first);
      item = dictOf(context, item.get(N("Next")));
    }
  }
  return count;
}

// ───────────────────────────── qpdf ─────────────────────────────

/** Método de criptografia legível a partir de `qpdf --show-encryption`. */
export function encryptionMethod(report: string): string | null {
  const m =
    /stream encryption method:\s*(\S+)/i.exec(report) ??
    /file encryption method:\s*(\S+)/i.exec(report);
  const r = Number(/^R = (\d+)/m.exec(report)?.[1] ?? 0);
  const method = m?.[1] ?? "";
  if (/AESv3/i.test(method)) return "AES-256";
  if (/AESv2/i.test(method)) return "AES-128";
  if (/RC4/i.test(method)) return r <= 2 ? "RC4 de 40 bits (fraca)" : "RC4 de 128 bits (antiga)";
  if (/none/i.test(method)) return "sem criptografia de conteúdo";
  if (r >= 5) return "AES-256";
  return r > 0 ? `revisão ${r}` : null;
}

/** Interpreta a saída de `qpdf --check`. */
export function parseCheck(code: number, stdout: string, stderr: string) {
  const lines = [stdout, stderr]
    .join("\n")
    .replace(/No syntax or stream encoding errors found;[^\n]*\n?[^\n]*cannot detect/i, "")
    .split("\n")
    .map((l) =>
      l
        .replace(/^(threads\.js|qpdf):\s*/i, "")
        .replace(/\/in\.pdf:?\s*/g, "")
        .trim(),
    )
    .filter(Boolean);
  const informational =
    /^(checking\b|PDF Version:|R = |P = |User password|Supplied password|File is (not )?(encrypted|linearized)|No syntax or stream encoding errors|.*encryption method:|.*: (not )?allowed$)/i;
  const filtered = lines.filter(
    (l) => !informational.test(l) && /WARNING|error|damaged|invalid|expected|unable|fail/i.test(l),
  );
  const linearized = /File is linearized/i.test(stdout)
    ? true
    : /File is not linearized/i.test(stdout)
      ? false
      : null;
  const verdict: IntegrityVerdict =
    code === 0 && filtered.length === 0 ? "ok" : code === 0 || code === 3 ? "warnings" : "errors";
  return { verdict, messages: filtered.slice(0, 50), linearized };
}

// ───────────────────────────── principal ─────────────────────────────

function headerVersion(bytes: Uint8Array): string | null {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  return /%PDF-(\d\.\d)/.exec(head)?.[1] ?? null;
}

const EMPTY_INFO: DocInfo = {
  title: null,
  author: null,
  subject: null,
  keywords: null,
  creator: null,
  producer: null,
  creationDate: null,
  modDate: null,
  custom: [],
};

/** Relatório mínimo de um PDF que exige senha e cuja estrutura está cifrada. */
function lockedReport(bytes: Uint8Array, encryption: EncryptionInfo): InspectReport {
  return {
    fileSize: bytes.length,
    headerVersion: headerVersion(bytes),
    catalogVersion: null,
    infoReadable: false,
    structureReadable: false,
    info: { ...EMPTY_INFO, custom: [] },
    pages: { count: 0, sizes: [], portrait: 0, landscape: 0, square: 0, rotated: 0 },
    encryption,
    forms: { fields: 0, byKind: {}, xfa: false, signatures: 0, signed: 0 },
    javascript: { present: false, locations: [] },
    attachments: { count: 0, names: [] },
    annotations: { total: 0, bySubtype: {} },
    fonts: [],
    images: 0,
    bookmarks: 0,
    xmp: { present: false, readable: false, pdfa: null, pdfua: null },
    tagged: false,
    language: null,
    linearized: null,
    integrity: {
      verdict: "unchecked",
      messages: ["A verificação completa exige a senha de abertura do arquivo."],
    },
  };
}

/** Analisa o PDF e devolve o relatório completo. Não altera o arquivo. */
export async function inspectPdf(
  bytes: Uint8Array,
  opts: InspectOptions = {},
): Promise<InspectReport> {
  if (bytes.length === 0) throw Errors.empty(opts.name);
  if (!looksLikePdf(bytes)) throw Errors.notPdf(opts.name);
  const progress = opts.onProgress ?? (() => {});
  const password = opts.password ?? "";
  const pwArgs = password ? [`--password=${password}`] : [];

  // 1) criptografia (qpdf)
  progress(0.05, "Verificando proteção…");
  const encryption: EncryptionInfo = {
    status: "unknown",
    method: null,
    permissions: null,
    unlockedWithPassword: false,
  };
  let readable: Uint8Array | null = bytes;
  const show = await runQpdf(bytes, ["--show-encryption", ...pwArgs, "@in"]);
  const invalidPassword = /invalid password/i.test(show.stderr);
  if (invalidPassword) {
    if (password) throw Errors.wrongPassword();
    encryption.status = "password";
    readable = null;
  } else if (/File is not encrypted/i.test(show.stdout)) {
    encryption.status = "none";
  } else if (/^R = \d/m.test(show.stdout)) {
    encryption.method = encryptionMethod(show.stdout);
    encryption.permissions = parsePermissions(show.stdout);
    const userPwEmpty = /^User password = $/m.test(show.stdout);
    encryption.status = password && !userPwEmpty ? "password" : "restrictions";
    encryption.unlockedWithPassword = Boolean(password) && !userPwEmpty;
    try {
      readable = await decryptPdf(bytes, password);
    } catch (e) {
      if (e instanceof UserError && e.code === "WRONG_PASSWORD") throw e;
      readable = null;
    }
  }
  throwIfAborted(opts.signal);

  // 2) estrutura (pdf-lib). Sem a senha, só a estrutura não cifrada (nomes, números) é lida.
  progress(0.25, "Lendo a estrutura…");
  let doc: PDFDocument | null = null;
  try {
    doc = await PDFDocument.load(readable ?? bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
      throwOnInvalidObject: false,
    });
    doc.getPageCount();
  } catch {
    doc = null;
    if (readable && readable !== bytes) {
      readable = null;
      try {
        doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
        doc.getPageCount();
      } catch {
        doc = null;
      }
    }
  }
  if (!doc) {
    // sem a senha, a estrutura cifrada (object streams) não pode ser lida
    if (encryption.status === "password" && !password) {
      progress(1);
      return lockedReport(bytes, encryption);
    }
    throw Errors.invalidPdf(opts.name);
  }
  const infoReadable = readable !== null;
  const context = doc.context;
  if (encryption.status === "unknown" && !doc.isEncrypted) encryption.status = "none";

  const info = infoReadable ? readDocInfo(doc) : { ...EMPTY_INFO, custom: [] };

  progress(0.4, "Analisando páginas…");
  const pageDicts = doc.getPages().map((p) => p.node);
  const sizes = new Map<string, PageSizeGroup>();
  let portrait = 0;
  let landscape = 0;
  let square = 0;
  let rotated = 0;
  for (const node of pageDicts) {
    const box = pageBox(context, node) ?? [595.28, 841.89];
    const rot = (((numOf(context, inherited(context, node, "Rotate")) ?? 0) % 360) + 360) % 360;
    if (rot !== 0) rotated++;
    const [w, h] = rot === 90 || rot === 270 ? [box[1], box[0]] : box;
    const wMm = Math.round(w * MM_PER_PT);
    const hMm = Math.round(h * MM_PER_PT);
    if (Math.abs(w - h) < 1) square++;
    else if (w > h) landscape++;
    else portrait++;
    const name = paperName(w * MM_PER_PT, h * MM_PER_PT);
    const key = name === "Personalizado" ? `${name}|${wMm}|${hMm}` : `${name}|${w > h ? "L" : "P"}`;
    const g = sizes.get(key);
    if (g) g.count++;
    else sizes.set(key, { name, widthMm: wMm, heightMm: hMm, count: 1 });
  }
  throwIfAborted(opts.signal);

  progress(0.55, "Procurando fontes, imagens e anexos…");
  let xmp: InspectReport["xmp"] = { present: false, readable: false, pdfa: null, pdfua: null };
  const x = readXmp(doc);
  if (x.present) {
    const claims = infoReadable && x.xml ? xmpClaims(x.xml) : { pdfa: null, pdfua: null };
    xmp = { present: true, readable: infoReadable && x.xml !== null, ...claims };
  }
  const markInfo = dictOf(context, doc.catalog.get(N("MarkInfo")));
  const marked = markInfo?.get(N("Marked"));
  const tagged = marked !== undefined && marked.toString() === "true";
  const catalogVersionName = nameOf(deref(context, doc.catalog.get(N("Version"))));
  const header = headerVersion(bytes);
  const catalogVersion =
    catalogVersionName && (!header || Number(catalogVersionName) > Number(header))
      ? catalogVersionName
      : null;

  const report: Omit<InspectReport, "integrity" | "linearized"> = {
    fileSize: bytes.length,
    headerVersion: header,
    catalogVersion,
    infoReadable,
    structureReadable: true,
    info,
    pages: {
      count: pageDicts.length,
      sizes: [...sizes.values()],
      portrait,
      landscape,
      square,
      rotated,
    },
    encryption,
    forms: inspectForms(doc),
    javascript: inspectJavascript(doc),
    attachments: inspectAttachments(doc),
    annotations: inspectAnnotations(doc),
    fonts: listFonts(doc),
    images: countImages(doc),
    bookmarks: countOutlines(doc),
    xmp,
    tagged,
    language: infoReadable ? textOf(context, doc.catalog.get(N("Lang"))) : null,
  };
  if (!infoReadable)
    report.attachments.names = report.attachments.names.map(() => "(nome protegido)");
  throwIfAborted(opts.signal);

  // 3) integridade (qpdf --check)
  progress(0.75, "Conferindo a integridade…");
  let integrity: InspectReport["integrity"];
  let linearized: boolean | null = null;
  if (encryption.status === "password" && !password) {
    integrity = {
      verdict: "unchecked",
      messages: ["A verificação completa exige a senha de abertura do arquivo."],
    };
  } else {
    const r = await runQpdf(bytes, ["--check", ...pwArgs, "@in"]);
    const parsed = parseCheck(r.code, r.stdout, r.stderr);
    integrity = { verdict: parsed.verdict, messages: parsed.messages };
    linearized = parsed.linearized;
  }
  progress(1);
  return { ...report, integrity, linearized };
}

// ───────────────────────────── relatório em texto ─────────────────────────────

export const FIELD_LABELS: Record<FieldKind, string> = {
  texto: "texto",
  "caixa-de-selecao": "caixa de seleção",
  "opcao-unica": "opção única (rádio)",
  botao: "botão",
  "lista-suspensa": "lista suspensa",
  lista: "lista",
  assinatura: "assinatura",
  outro: "outro",
};

export const ANNOT_LABELS: Record<string, string> = {
  Link: "Links",
  Widget: "Campos de formulário (widgets)",
  Text: "Notas",
  FreeText: "Caixas de texto",
  Highlight: "Destaques",
  Underline: "Sublinhados",
  StrikeOut: "Tachados",
  Squiggly: "Sublinhados ondulados",
  Ink: "Desenhos à mão livre",
  Stamp: "Carimbos",
  Square: "Retângulos",
  Circle: "Círculos",
  Line: "Linhas",
  Polygon: "Polígonos",
  PolyLine: "Linhas poligonais",
  Caret: "Marcas de inserção",
  Popup: "Janelas de comentário (popup)",
  FileAttachment: "Anexos em comentário",
  Redact: "Marcas de tarja (pendentes)",
  Sound: "Sons",
  Movie: "Vídeos",
  Screen: "Mídia",
  Watermark: "Marcas d'água",
};

export const VERDICT_LABELS: Record<IntegrityVerdict, string> = {
  ok: "Nenhum erro de estrutura encontrado",
  warnings: "Abre, mas com avisos de estrutura",
  errors: "Erros de estrutura encontrados",
  unchecked: "Não verificada",
};

export function encryptionLabel(e: EncryptionInfo): string {
  if (e.status === "none") return "Sem proteção";
  if (e.status === "password") return "Protegido por senha de abertura";
  if (e.status === "restrictions") return "Abre sem senha, mas tem restrições";
  return "Não foi possível determinar";
}

const yesNo = (b: boolean) => (b ? "sim" : "não");

/** Relatório em texto simples (para o arquivo .txt baixável). */
export function formatReport(
  r: InspectReport,
  meta: { fileName: string; generatedAt?: Date; brand?: string },
): string {
  const L: string[] = [];
  const line = (k: string, v: string | number | null | undefined) =>
    L.push(`  ${k}: ${v === null || v === undefined || v === "" ? "—" : v}`);
  const title = (t: string) => L.push("", t.toUpperCase(), "-".repeat(t.length));
  L.push(`Relatório de verificação de PDF${meta.brand ? ` — ${meta.brand}` : ""}`);
  L.push(`Arquivo: ${meta.fileName}`);
  if (meta.generatedAt) L.push(`Gerado em: ${meta.generatedAt.toLocaleString("pt-BR")}`);

  title("Resumo");
  line("Tamanho", `${r.fileSize.toLocaleString("pt-BR")} bytes`);
  line(
    "Versão do PDF",
    r.headerVersion
      ? `${r.headerVersion}${r.catalogVersion ? ` (catálogo declara ${r.catalogVersion})` : ""}`
      : r.catalogVersion,
  );
  line("Páginas", r.structureReadable ? r.pages.count : "— (exige a senha)");
  line("Proteção", encryptionLabel(r.encryption));
  line("Integridade", VERDICT_LABELS[r.integrity.verdict]);

  title("Propriedades");
  if (!r.infoReadable) L.push("  (protegidas pela senha de abertura)");
  else {
    line("Título", r.info.title);
    line("Autor", r.info.author);
    line("Assunto", r.info.subject);
    line("Palavras-chave", r.info.keywords);
    line("Aplicativo de criação", r.info.creator);
    line("Gerado por (Producer)", r.info.producer);
    line("Criado em", r.info.creationDate ? formatPdfDate(r.info.creationDate) : null);
    line("Modificado em", r.info.modDate ? formatPdfDate(r.info.modDate) : null);
    line("Idioma", r.language);
    for (const c of r.info.custom) line(`Campo extra "${c.key}"`, c.value);
  }

  if (r.structureReadable) {
    title("Páginas");
    for (const s of r.pages.sizes)
      line(
        `${s.count} ${s.count === 1 ? "página" : "páginas"}`,
        `${s.name} — ${s.widthMm} × ${s.heightMm} mm`,
      );
    line("Retrato", r.pages.portrait);
    line("Paisagem", r.pages.landscape);
    if (r.pages.square) line("Quadradas", r.pages.square);
    if (r.pages.rotated) line("Com rotação definida", r.pages.rotated);
  }

  title("Segurança");
  line("Situação", encryptionLabel(r.encryption));
  if (r.encryption.method) line("Criptografia", r.encryption.method);
  if (r.encryption.permissions) {
    const p = r.encryption.permissions;
    line("Imprimir", yesNo(p.print));
    line("Copiar texto e imagens", yesNo(p.copy));
    line("Alterar o documento", yesNo(p.modify));
    line("Comentar", yesNo(p.annotate));
    line("Preencher formulários", yesNo(p.fillForms));
    line("Montar (inserir, girar, excluir páginas)", yesNo(p.assemble));
  }
  line("JavaScript", r.javascript.present ? `sim — ${r.javascript.locations.join("; ")}` : "não");
  line(
    "Assinaturas digitais",
    r.forms.signatures
      ? `${r.forms.signatures} campo(s), ${r.forms.signed} assinado(s)`
      : "nenhuma",
  );

  if (!r.structureReadable) {
    title("Conteúdo");
    L.push(
      "  O conteúdo do arquivo está cifrado. Informe a senha de abertura para ver páginas, fontes, formulários e anexos.",
    );
  } else {
    title("Conteúdo");
    line(
      "Campos de formulário",
      r.forms.fields
        ? `${r.forms.fields} (${Object.entries(r.forms.byKind)
            .map(([k, n]) => `${n} ${FIELD_LABELS[k as FieldKind]}`)
            .join(", ")})`
        : "nenhum",
    );
    if (r.forms.xfa) line("Formulário XFA", "sim (pode não aparecer em todos os leitores)");
    line(
      "Anexos",
      r.attachments.count ? `${r.attachments.count}: ${r.attachments.names.join(", ")}` : "nenhum",
    );
    line(
      "Anotações",
      r.annotations.total
        ? `${r.annotations.total} (${Object.entries(r.annotations.bySubtype)
            .map(([k, n]) => `${n} ${ANNOT_LABELS[k] ?? k}`)
            .join(", ")})`
        : "nenhuma",
    );
    line("Imagens", r.images);
    line("Marcadores (sumário)", r.bookmarks);

    title(`Fontes (${r.fonts.length})`);
    if (r.fonts.length === 0) L.push("  nenhuma fonte (o PDF pode conter só imagens)");
    for (const f of r.fonts)
      L.push(
        `  - ${f.name} [${f.type}] ${f.embedded ? (f.subset ? "incorporada (subconjunto)" : "incorporada") : "NÃO incorporada"}`,
      );

    title("Padrões");
    line("Metadados XMP", r.xmp.present ? (r.xmp.readable ? "sim" : "sim (ilegíveis)") : "não");
    line("Declara PDF/A", r.xmp.pdfa ?? "não");
    if (r.xmp.pdfua) line("Declara PDF/UA", r.xmp.pdfua);
    line("PDF com tags (acessibilidade)", yesNo(r.tagged));
    line("Otimizado para web (linearizado)", r.linearized === null ? null : yesNo(r.linearized));
  }

  title("Integridade (qpdf --check)");
  line("Resultado", VERDICT_LABELS[r.integrity.verdict]);
  for (const m of r.integrity.messages) L.push(`  - ${m}`);
  L.push(
    "",
    "Observação: a declaração de PDF/A é lida dos metadados do arquivo; ela não é uma validação completa de conformidade.",
    "",
  );
  return L.join("\n");
}
