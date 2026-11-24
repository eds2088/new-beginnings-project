import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRef,
  PDFString,
  PDFHexString,
  degrees,
  type PDFObject,
} from "pdf-lib";
import { loadPdf } from "./pdf";
import { throwIfAborted, UserError } from "@/lib/errors";

/**
 * Tarja (redação) definitiva — partes puras e isomórficas (sem DOM):
 * validadores (CPF, CNPJ, Luhn), detecção de dados sensíveis, montagem do texto da
 * página a partir dos itens do pdf.js, cálculo aproximado das caixas, verificação do
 * resultado e a troca das páginas tarjadas por imagens (pdf-lib).
 *
 * A renderização das páginas (pdf.js + canvas) fica em src/lib/redact-browser.ts.
 */

// ───────────────────────── validadores ─────────────────────────

const onlyDigits = (s: string) => s.replace(/\D/g, "");

/** CPF com dígitos verificadores corretos (rejeita sequências repetidas como 111.111.111-11). */
export function isValidCpf(input: string): boolean {
  const d = onlyDigits(input);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const n = [...d].map(Number);
  for (const len of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += n[i] * (len + 1 - i);
    const dv = ((sum * 10) % 11) % 10;
    if (dv !== n[len]) return false;
  }
  return true;
}

/**
 * CNPJ com dígitos verificadores corretos. Aceita também o CNPJ alfanumérico
 * (Receita Federal, a partir de 2026): 12 caracteres A–Z/0–9 + 2 dígitos verificadores,
 * em que cada caractere vale (código ASCII − 48).
 */
export function isValidCnpj(input: string): boolean {
  const c = input.toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (c.length !== 14 || !/^[0-9A-Z]{12}\d{2}$/.test(c)) return false;
  if (/^(\d)\1{13}$/.test(c)) return false;
  const v = [...c].map((ch) => ch.charCodeAt(0) - 48);
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, ...w1];
  const dv = (len: number, w: number[]) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += v[i] * w[i];
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12, w1) === v[12] && dv(13, w2) === v[13];
}

/** Algoritmo de Luhn (cartões de crédito/débito). */
export function luhnValid(input: string): boolean {
  const d = onlyDigits(input);
  if (d.length < 2) return false;
  let sum = 0;
  let double = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let x = d.charCodeAt(i) - 48;
    if (double) {
      x *= 2;
      if (x > 9) x -= 9;
    }
    sum += x;
    double = !double;
  }
  return sum % 10 === 0;
}

// ───────────────────────── normalização ─────────────────────────

export interface Folded {
  /** texto minúsculo, sem acentos, espaços colapsados */
  text: string;
  /** para cada caractere de `text`: índice inicial no original */
  start: number[];
  /** para cada caractere de `text`: índice final (exclusivo) no original */
  end: number[];
}

/** Minúsculas, sem acentos (ç→c, á→a), ligaduras expandidas e espaços colapsados, com mapa de índices. */
export function fold(s: string): Folded {
  const out: string[] = [];
  const start: number[] = [];
  const end: number[] = [];
  let i = 0;
  for (const ch of s) {
    const len = ch.length;
    let f = ch.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
    if (/^\s+$/u.test(f) || /\s/u.test(ch)) f = " ";
    for (const c of f) {
      if (c === " " && (out.length === 0 || out[out.length - 1] === " ")) continue;
      out.push(c);
      start.push(i);
      end.push(i + len);
    }
    i += len;
  }
  return { text: out.join(""), start, end };
}

/** Separa termos digitados ("João Silva, Rua X") — sem vazios e sem repetidos. */
export function parseTerms(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input.split(/[,;\n]/)) {
    const t = raw.trim().replace(/\s+/g, " ");
    const key = fold(t).text.trim();
    if (key.length < 2 || seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

// ───────────────────────── detecção ─────────────────────────

export type SensitiveKind = "cpf" | "cnpj" | "email" | "phone" | "cep" | "rg" | "card" | "custom";

export const KIND_LABEL: Record<SensitiveKind, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  email: "E-mail",
  phone: "Telefone",
  cep: "CEP",
  rg: "RG",
  card: "Cartão",
  custom: "Termo",
};

export interface DetectOptions {
  cpf: boolean;
  /** só CPFs com dígitos verificadores corretos */
  cpfOnlyValid: boolean;
  cnpj: boolean;
  email: boolean;
  phone: boolean;
  cep: boolean;
  rg: boolean;
  card: boolean;
  /** termos personalizados (comparação sem acento e sem diferenciar maiúsculas) */
  terms: string[];
}

export const DEFAULT_DETECT: DetectOptions = {
  cpf: true,
  cpfOnlyValid: true,
  cnpj: true,
  email: true,
  phone: true,
  cep: false,
  rg: false,
  card: true,
  terms: [],
};

export interface Detection {
  kind: SensitiveKind;
  start: number;
  end: number;
  value: string;
  /** dígitos verificadores conferem (CPF/CNPJ/cartão) */
  valid?: boolean;
}

/** prioridade para resolver sobreposições (menor = vence) */
const PRIORITY: Record<SensitiveKind, number> = {
  cnpj: 0,
  cpf: 1,
  card: 2,
  phone: 3,
  rg: 4,
  cep: 5,
  email: 6,
  custom: 7,
};

const B = "(?<![0-9A-Za-zÀ-ÿ])"; // início sem letra/dígito colado
const E = "(?![0-9A-Za-zÀ-ÿ])"; // fim sem letra/dígito colado

const RE = {
  cpf: new RegExp(`${B}\\d{3}([. ]?)\\d{3}\\1\\d{3}[-. ]?\\d{2}${E}`, "g"),
  cnpj: new RegExp(`${B}[0-9A-Z]{2}\\.?[0-9A-Z]{3}\\.?[0-9A-Z]{3}\\/?[0-9A-Z]{4}-?\\d{2}${E}`, "g"),
  email:
    /(?<![\p{L}\p{N}._%+-])[\p{L}\p{N}][\p{L}\p{N}._%+-]*@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.[A-Za-z]{2,}(?![\p{L}\p{N}-])/gu,
  phone: new RegExp(
    `(?<![0-9A-Za-z+])(?<!\\d[ .-])(?:(\\+ ?55)[ .-]?)?(?:\\( ?(0?[1-9]{2}) ?\\)|(0?[1-9]{2}))?[ .-]?(9[ .]?\\d{4}|[2-5]\\d{3})([ .-]?)(\\d{4})${E}(?![ .-]\\d)`,
    "g",
  ),
  cep: new RegExp(`${B}\\d{2}\\.?\\d{3}-\\d{3}${E}`, "g"),
  cepLabeled: /\bCEP\b\s*(?:n[º°o.]?\s*)?:?\s*(\d{8})(?!\d)/gi,
  rg: new RegExp(`(?<![0-9A-Za-z.])\\d{1,2}\\.\\d{3}\\.\\d{3}-[\\dXx]${E}`, "g"),
  rgLabeled:
    /\bRG\b\s*(?:n[º°o.]?\s*)?[:-]?\s*((?:[A-Z]{2}[- ]?)?[\dXx](?:[\d.\-Xx ]{3,13})[\dXx])(?![0-9A-Za-z])/gi,
  card: /(?<![\d+.,])(?:\d[ -]?){12,18}\d(?![\d.,])/g,
};

function* matches(re: RegExp, text: string): Generator<RegExpExecArray> {
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    yield m;
    if (m[0].length === 0) re.lastIndex++;
  }
}

const YEARISH = /^(19|20)\d\d$/;

/** Detecta dados sensíveis em um texto. Sobreposições são resolvidas pela prioridade do tipo. */
export function detectSensitive(text: string, o: DetectOptions): Detection[] {
  const found: Detection[] = [];
  const add = (kind: SensitiveKind, start: number, value: string, valid?: boolean) =>
    found.push({ kind, start, end: start + value.length, value, valid });

  if (o.cnpj)
    for (const m of matches(RE.cnpj, text)) {
      const v = m[0];
      const hasLetters = /[A-Z]/.test(v);
      // alfanumérico só formatado (evita palavras em maiúsculas)
      if (hasLetters && !/^.{2}\..{3}\..{3}\/.{4}-\d{2}$/.test(v)) continue;
      if (isValidCnpj(v)) add("cnpj", m.index, v, true);
    }
  if (o.cpf)
    for (const m of matches(RE.cpf, text)) {
      const v = m[0];
      const valid = isValidCpf(v);
      if (valid || !o.cpfOnlyValid) add("cpf", m.index, v, valid);
    }
  if (o.card)
    for (const m of matches(RE.card, text)) {
      const v = m[0];
      const d = onlyDigits(v);
      if (d.length < 13 || d.length > 19 || !/^[2-6]/.test(d) || !luhnValid(d)) continue;
      add("card", m.index, v, true);
    }
  if (o.phone)
    for (const m of matches(RE.phone, text)) {
      let v = m[0];
      let start = m.index;
      const lead = v.match(/^[ .-]+/)?.[0].length ?? 0;
      v = v.slice(lead);
      start += lead;
      const ddd = m[2] ?? m[3];
      const country = m[1];
      const sep = m[5];
      if (country && !ddd) continue;
      if (!ddd) {
        // sem DDD: exige separador ("98765-4321") e descarta faixas de anos ("2024-2025")
        if (!sep) continue;
        const [a, b] = v.split(/[ .-]/).filter(Boolean);
        if (YEARISH.test(a ?? "") && YEARISH.test(b ?? "")) continue;
      }
      add("phone", start, v);
    }
  if (o.rg) {
    for (const m of matches(RE.rg, text)) add("rg", m.index, m[0]);
    for (const m of matches(RE.rgLabeled, text)) {
      const g = m[1].trimEnd();
      if (onlyDigits(g).length < 5) continue;
      add("rg", m.index + m[0].indexOf(m[1]), g);
    }
  }
  if (o.cep) {
    for (const m of matches(RE.cep, text)) add("cep", m.index, m[0]);
    for (const m of matches(RE.cepLabeled, text)) add("cep", m.index + m[0].indexOf(m[1]), m[1]);
  }
  if (o.email) for (const m of matches(RE.email, text)) add("email", m.index, m[0]);
  if (o.terms.length) {
    const f = fold(text);
    for (const term of o.terms) {
      const t = fold(term).text.trim();
      if (t.length < 2) continue;
      let i = f.text.indexOf(t);
      while (i >= 0) {
        const s = f.start[i];
        const e = f.end[i + t.length - 1];
        add("custom", s, text.slice(s, e));
        i = f.text.indexOf(t, i + t.length);
      }
    }
  }

  found.sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind] || a.start - b.start);
  const accepted: Detection[] = [];
  for (const d of found) {
    if (accepted.some((a) => d.start < a.end && a.start < d.end)) continue;
    accepted.push(d);
  }
  return accepted.sort((a, b) => a.start - b.start);
}

// ───────────────────────── texto posicionado e caixas ─────────────────────────

/** Item de texto (coordenadas em pontos PDF do espaço do usuário, origem embaixo à esquerda). */
export interface TextItemLike {
  str: string;
  /** origem da linha de base */
  x: number;
  y: number;
  /** avanço ao longo da linha de base */
  width: number;
  /** ~tamanho da fonte */
  height: number;
  hasEOL?: boolean;
  /** direção da linha de base (unitária). Padrão: [1, 0] (horizontal) */
  dir?: [number, number];
}

export interface PageTextLike {
  /** número da página (1-based) */
  page: number;
  items: TextItemLike[];
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PageLayout {
  text: string;
  /** para cada caractere de `text`: índice do item de origem, ou -1 (separador inserido) */
  item: Int32Array;
  /** para cada caractere: posição dentro de item.str */
  offset: Int32Array;
}

const dirOf = (it: TextItemLike): [number, number] => it.dir ?? [1, 0];

/**
 * Monta o texto corrido da página a partir dos itens (na ordem do conteúdo), inserindo
 * espaço ou quebra de linha entre itens quando há distância — e colando itens adjacentes
 * (o pdf.js costuma quebrar "529.982." e "247-25" em pedaços).
 */
export function buildPageLayout(items: TextItemLike[]): PageLayout {
  const chars: string[] = [];
  const item: number[] = [];
  const offset: number[] = [];
  let prev: TextItemLike | null = null;
  const push = (c: string, i: number, o: number) => {
    chars.push(c);
    item.push(i);
    offset.push(o);
  };
  items.forEach((it, idx) => {
    if (prev && chars.length) {
      let sep = "";
      const [ux, uy] = dirOf(prev);
      const h = Math.max(1, prev.height, it.height);
      // posição relativa ao fim do item anterior, no referencial da linha de base
      const ex = prev.x + ux * prev.width;
      const ey = prev.y + uy * prev.width;
      const along = (it.x - ex) * ux + (it.y - ey) * uy;
      const across = -(it.x - prev.x) * uy + (it.y - prev.y) * ux;
      const sameLine = Math.abs(across) < h * 0.5;
      if (prev.hasEOL || !sameLine) sep = "\n";
      else if (along > h * 0.15 || along < -h * 0.5) sep = " ";
      const last = chars[chars.length - 1];
      if (sep === " " && (last === " " || it.str.startsWith(" "))) sep = "";
      if (sep === "\n" && last === "\n") sep = "";
      if (sep) push(sep, -1, 0);
    } else if (prev && prev.hasEOL) {
      push("\n", -1, 0);
    }
    for (let k = 0; k < it.str.length; k++) push(it.str[k], idx, k);
    if (it.str.length || it.hasEOL) prev = it;
  });
  return {
    text: chars.join(""),
    item: Int32Array.from(item),
    offset: Int32Array.from(offset),
  };
}

export interface BoxPadding {
  /** folga em pontos ao redor da caixa (padrão 1,5) */
  pad?: number;
}

/**
 * Caixa aproximada de um trecho [a, b) de um item: proporcional ao número de caracteres
 * (o pdf.js não dá a largura de cada letra), com folga de meio caractere nas laterais
 * para cobrir letras largas, e da descendente até o topo das maiúsculas.
 */
export function itemSubRect(it: TextItemLike, a: number, b: number, opts: BoxPadding = {}): Rect {
  const pad = opts.pad ?? 1.5;
  const len = Math.max(1, it.str.length);
  const cw = it.width / len;
  const h = Math.max(1, it.height);
  const s0 = Math.max(0, cw * a - cw * 0.5) - pad;
  const s1 = Math.min(it.width, cw * b + cw * 0.5) + pad;
  const t0 = -0.3 * h - pad;
  const t1 = 1.0 * h + pad;
  const [ux, uy] = dirOf(it);
  const vx = -uy;
  const vy = ux;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const s of [s0, s1])
    for (const t of [t0, t1]) {
      xs.push(it.x + ux * s + vx * t);
      ys.push(it.y + uy * s + vy * t);
    }
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** Caixas (uma por item atravessado) que cobrem o trecho [start, end) do texto da página. */
export function rectsForRange(
  items: TextItemLike[],
  layout: PageLayout,
  start: number,
  end: number,
  opts: BoxPadding = {},
): Rect[] {
  const spans = new Map<number, [number, number]>();
  for (let i = start; i < end && i < layout.text.length; i++) {
    const idx = layout.item[i];
    if (idx < 0) continue;
    const o = layout.offset[i];
    const s = spans.get(idx);
    if (s) {
      s[0] = Math.min(s[0], o);
      s[1] = Math.max(s[1], o + 1);
    } else spans.set(idx, [o, o + 1]);
  }
  return [...spans.entries()].map(([idx, [a, b]]) => itemSubRect(items[idx], a, b, opts));
}

export interface RedactionMatch {
  /** estável enquanto o texto não muda: "<página>:<início>" */
  id: string;
  kind: SensitiveKind;
  page: number;
  value: string;
  valid?: boolean;
  rects: Rect[];
}

/** Procura dados sensíveis em todas as páginas e calcula as caixas de cada ocorrência. */
export function findMatches(pages: PageTextLike[], o: DetectOptions): RedactionMatch[] {
  const out: RedactionMatch[] = [];
  for (const p of pages) {
    const layout = buildPageLayout(p.items);
    for (const d of detectSensitive(layout.text, o)) {
      const rects = rectsForRange(p.items, layout, d.start, d.end);
      if (!rects.length) continue;
      out.push({
        id: `${p.page}:${d.start}`,
        kind: d.kind,
        page: p.page,
        value: d.value,
        valid: d.valid,
        rects,
      });
    }
  }
  return out;
}

export function normalizeRect(r: Rect): Rect {
  return {
    x0: Math.min(r.x0, r.x1),
    y0: Math.min(r.y0, r.y1),
    x1: Math.max(r.x0, r.x1),
    y1: Math.max(r.y0, r.y1),
  };
}

/** Item bruto do pdf.js (`page.getTextContent().items`), só com o que usamos. */
export interface RawTextItem {
  str: string;
  /** matriz [a, b, c, d, e, f] no espaço do usuário do PDF */
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

/** Converte itens do pdf.js em itens posicionados (com a direção da linha de base). */
export function toTextItems(raw: RawTextItem[]): TextItemLike[] {
  return raw.map((it) => {
    const [a, b, c, d, e, f] = it.transform;
    const n = Math.hypot(a, b);
    const dir: [number, number] = n > 1e-6 ? [a / n, b / n] : [1, 0];
    const h = it.height || Math.hypot(c, d) || n;
    return { str: it.str, x: e, y: f, width: it.width, height: h, hasEOL: it.hasEOL, dir };
  });
}

/**
 * Caixa na tela (pontos "visuais", origem no canto superior esquerdo, já considerando
 * /Rotate e CropBox) — o mesmo sistema do viewport do pdf.js com escala 1.
 */
export interface ViewBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Converte um retângulo do espaço do usuário do PDF para pontos visuais, usando a matriz
 * do viewport do pdf.js em escala 1 (`page.getViewport({ scale: 1 }).transform`).
 */
export function rectToView(r: Rect, viewTransform: number[]): ViewBox {
  const [a, b, c, d, e, f] = viewTransform;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const x of [r.x0, r.x1])
    for (const y of [r.y0, r.y1]) {
      xs.push(a * x + c * y + e);
      ys.push(b * x + d * y + f);
    }
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 };
}

/** Limita a caixa à página e descarta caixas vazias (menores que `min` pontos). */
export function clampBox(b: ViewBox, pageW: number, pageH: number, min = 1): ViewBox | null {
  const x0 = Math.max(0, Math.min(b.x, b.x + b.w));
  const y0 = Math.max(0, Math.min(b.y, b.y + b.h));
  const x1 = Math.min(pageW, Math.max(b.x, b.x + b.w));
  const y1 = Math.min(pageH, Math.max(b.y, b.y + b.h));
  if (x1 - x0 < min || y1 - y0 < min) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Caixa em pixels de uma imagem da página (arredondada para fora: nunca cobre menos). */
export function boxToPixels(
  b: ViewBox,
  scaleX: number,
  scaleY: number,
): { x: number; y: number; w: number; h: number } {
  const x = Math.floor(b.x * scaleX);
  const y = Math.floor(b.y * scaleY);
  return { x, y, w: Math.ceil((b.x + b.w) * scaleX) - x, h: Math.ceil((b.y + b.h) * scaleY) - y };
}

// ───────────────────────── verificação ─────────────────────────

const NUMERIC_KINDS: SensitiveKind[] = ["cpf", "cnpj", "phone", "cep", "rg", "card"];

/** Chave usada para procurar um valor no texto final, robusta a espaços e pontuação. */
export function verificationKey(kind: SensitiveKind, value: string): string {
  const f = fold(value).text;
  if (NUMERIC_KINDS.includes(kind)) return f.replace(/[\s.\-/()+]/g, "");
  return f.trim();
}

function haystack(kind: SensitiveKind, pageText: string): string {
  const f = fold(pageText).text;
  return NUMERIC_KINDS.includes(kind) ? f.replace(/[\s.\-/()+]/g, "") : f;
}

function countOccurrences(hay: string, needle: string): number {
  if (!needle) return 0;
  let n = 0;
  let i = hay.indexOf(needle);
  while (i >= 0) {
    n++;
    i = hay.indexOf(needle, i + needle.length);
  }
  return n;
}

export interface VerifyInput {
  /** texto de cada página do PDF final (índice 0 = página 1) */
  pageTexts: string[];
  /** páginas (1-based) que viraram imagem e não podem ter texto */
  redactedPages: number[];
  /** ocorrências tarjadas */
  redacted: { kind: SensitiveKind; value: string }[];
  /** ocorrências que o usuário decidiu manter (podem continuar no arquivo) */
  kept?: { kind: SensitiveKind; value: string }[];
}

export interface VerifyReport {
  ok: boolean;
  /** valores tarjados que ainda aparecem no texto */
  leftovers: { kind: SensitiveKind; value: string; pages: number[] }[];
  /** páginas tarjadas que ainda têm texto extraível */
  pagesWithText: number[];
  /** quantos valores distintos foram conferidos */
  checked: number;
}

/** Confere o PDF final: nenhum valor tarjado pode sobrar (além das ocorrências mantidas). */
export function verifyRedaction(input: VerifyInput): VerifyReport {
  const allowed = new Map<string, number>();
  for (const k of input.kept ?? []) {
    const key = `${k.kind}|${verificationKey(k.kind, k.value)}`;
    allowed.set(key, (allowed.get(key) ?? 0) + 1);
  }
  const distinct = new Map<string, { kind: SensitiveKind; value: string; needle: string }>();
  for (const r of input.redacted) {
    const needle = verificationKey(r.kind, r.value);
    if (needle.length < 2) continue;
    distinct.set(`${r.kind}|${needle}`, { kind: r.kind, value: r.value, needle });
  }
  const leftovers: VerifyReport["leftovers"] = [];
  for (const [key, d] of distinct) {
    let total = 0;
    const pages: number[] = [];
    input.pageTexts.forEach((t, i) => {
      const n = countOccurrences(haystack(d.kind, t), d.needle);
      if (n) pages.push(i + 1);
      total += n;
    });
    if (total > (allowed.get(key) ?? 0)) leftovers.push({ kind: d.kind, value: d.value, pages });
  }
  const pagesWithText = input.redactedPages.filter(
    (p) => (input.pageTexts[p - 1] ?? "").replace(/\s+/g, "").length > 0,
  );
  return {
    ok: leftovers.length === 0 && pagesWithText.length === 0,
    leftovers,
    pagesWithText,
    checked: distinct.size,
  };
}

// ───────────────────────── aplicar no PDF ─────────────────────────

export interface RasterPage {
  /** índice 0-based da página no PDF original */
  index: number;
  /** imagem da página já com as tarjas pintadas */
  image: Uint8Array;
  format: "jpeg" | "png";
  /** tamanho da página de saída em pontos (orientação já aplicada) */
  width: number;
  height: number;
}

export interface ApplyReport {
  bytes: Uint8Array;
  pages: number;
  redactedPages: number[];
  removed: {
    metadata: boolean;
    annotations: number;
    attachments: number;
    javascript: number;
    formFields: boolean;
    outline: boolean;
  };
}

const N = (s: string) => PDFName.of(s);

function asDict(doc: PDFDocument, o: PDFObject | undefined): PDFDict | undefined {
  const v = o instanceof PDFRef ? doc.context.lookup(o) : o;
  return v instanceof PDFDict ? v : undefined;
}
function asArray(doc: PDFDocument, o: PDFObject | undefined): PDFArray | undefined {
  const v = o instanceof PDFRef ? doc.context.lookup(o) : o;
  return v instanceof PDFArray ? v : undefined;
}

function isJsAction(doc: PDFDocument, a: PDFDict | undefined): boolean {
  if (!a) return false;
  const s = a.get(N("S"));
  if (
    s instanceof PDFName &&
    ["JavaScript", "Launch", "ImportData", "Rendition"].includes(s.decodeText())
  )
    return true;
  // cadeia /Next
  const next = a.get(N("Next"));
  const nd = asDict(doc, next);
  if (nd) return isJsAction(doc, nd);
  const na = asArray(doc, next);
  if (na)
    for (let i = 0; i < na.size(); i++) if (isJsAction(doc, asDict(doc, na.get(i)))) return true;
  return false;
}

const PAGE_MARK = "__TarjaPagina_";

/**
 * Substitui as páginas indicadas por imagens (o conteúdo original — texto, vetores,
 * imagens, anotações e campos — dessas páginas deixa de existir no arquivo) e limpa o
 * documento: sem metadados (Info e XMP), anexos, JavaScript, marcadores e formulário.
 * As demais páginas são copiadas com o conteúdo vetorial original.
 *
 * O documento final é montado do zero (cópia das páginas), então objetos órfãos do
 * original — como o fluxo de conteúdo antigo das páginas tarjadas — não são gravados.
 */
export async function applyRedaction(
  bytes: Uint8Array,
  raster: RasterPage[],
  opts: { name?: string; signal?: AbortSignal; onProgress?: (f: number) => void } = {},
): Promise<ApplyReport> {
  const src = await loadPdf(bytes, { name: opts.name });
  const count = src.getPageCount();
  const byIndex = new Map<number, RasterPage>();
  for (const r of raster) {
    if (r.index < 0 || r.index >= count)
      throw new UserError("Página para tarjar fora do documento.", "BAD_PAGE");
    byIndex.set(r.index, r);
  }
  const removed = {
    metadata: false,
    annotations: 0,
    attachments: 0,
    javascript: 0,
    formFields: false,
    outline: false,
  };
  const cat = src.catalog;
  removed.metadata = !!src.context.trailerInfo.Info || !!cat.get(N("Metadata"));
  removed.formFields = !!cat.get(N("AcroForm"));
  removed.outline = !!cat.get(N("Outlines"));
  const names = asDict(src, cat.get(N("Names")));
  const countNameTree = (key: string) => {
    const tree = asDict(src, names?.get(N(key)));
    if (!tree) return 0;
    let n = 0;
    const walk = (d: PDFDict | undefined, depth: number) => {
      if (!d || depth > 32) return;
      const arr = asArray(src, d.get(N("Names")));
      if (arr) n += Math.floor(arr.size() / 2);
      const kids = asArray(src, d.get(N("Kids")));
      if (kids) for (let i = 0; i < kids.size(); i++) walk(asDict(src, kids.get(i)), depth + 1);
    };
    walk(tree, 0);
    return n;
  };
  removed.attachments += countNameTree("EmbeddedFiles");
  removed.javascript += countNameTree("JavaScript");
  if (isJsAction(src, asDict(src, cat.get(N("OpenAction"))))) removed.javascript++;
  if (cat.get(N("AA"))) removed.javascript++;

  const srcPages = src.getPages();
  const pageRefIndex = new Map<string, number>();
  srcPages.forEach((p, i) => pageRefIndex.set(p.ref.toString(), i));

  // 1) limpa o original na memória antes de copiar
  srcPages.forEach((page, i) => {
    const node = page.node;
    if (node.get(N("AA"))) {
      node.delete(N("AA"));
      removed.javascript++;
    }
    if (byIndex.has(i)) {
      const annots = asArray(src, node.get(N("Annots")));
      removed.annotations += annots?.size() ?? 0;
      for (const k of [
        "Contents",
        "Annots",
        "Metadata",
        "PieceInfo",
        "Thumb",
        "B",
        "StructParents",
        "Group",
        "SeparationInfo",
        "VP",
      ])
        node.delete(N(k));
      node.set(N("Resources"), src.context.obj({}));
      return;
    }
    const annots = asArray(src, node.get(N("Annots")));
    if (!annots) return;
    const keep: PDFObject[] = [];
    for (let k = 0; k < annots.size(); k++) {
      const ref = annots.get(k);
      const a = asDict(src, ref);
      if (!a) continue;
      const sub = a.get(N("Subtype"));
      const subtype = sub instanceof PDFName ? sub.decodeText() : "";
      if (subtype === "FileAttachment") {
        removed.attachments++;
        continue;
      }
      if (subtype === "Popup") continue; // depende do /Parent removido abaixo
      if (isJsAction(src, asDict(src, a.get(N("A"))))) {
        a.delete(N("A"));
        removed.javascript++;
      }
      if (a.get(N("AA"))) {
        a.delete(N("AA"));
        removed.javascript++;
      }
      // referências que poderiam puxar objetos de outras páginas/do formulário
      for (const key of ["P", "Parent", "Popup", "IRT", "StructParent"]) a.delete(N(key));
      // destinos explícitos para páginas: marca para religar depois da cópia
      const remapDest = (arr: PDFArray | undefined) => {
        const first = arr?.get(0);
        if (arr && first instanceof PDFRef) {
          const target = pageRefIndex.get(first.toString());
          arr.set(0, target === undefined ? src.context.obj(null) : N(`${PAGE_MARK}${target}`));
        }
      };
      remapDest(asArray(src, a.get(N("Dest"))));
      const act = asDict(src, a.get(N("A")));
      if (act) remapDest(asArray(src, act.get(N("D"))));
      keep.push(ref);
    }
    node.set(N("Annots"), src.context.obj(keep));
  });
  throwIfAborted(opts.signal);

  // 2) documento novo só com as páginas
  const out = await PDFDocument.create({ updateMetadata: false });
  const copied = await out.copyPages(
    src,
    srcPages.map((_, i) => i),
  );
  copied.forEach((p) => out.addPage(p));

  // 3) desenha as imagens das páginas tarjadas
  let done = 0;
  for (const [i, r] of byIndex) {
    throwIfAborted(opts.signal);
    const page = out.getPage(i);
    for (const k of ["CropBox", "BleedBox", "TrimBox", "ArtBox", "UserUnit"])
      page.node.delete(N(k));
    page.node.set(N("MediaBox"), out.context.obj([0, 0, r.width, r.height]));
    page.setRotation(degrees(0));
    const img = r.format === "png" ? await out.embedPng(r.image) : await out.embedJpg(r.image);
    page.drawImage(img, { x: 0, y: 0, width: r.width, height: r.height });
    opts.onProgress?.(++done / byIndex.size);
  }

  // 4) religa links internos para as páginas novas
  const outPages = out.getPages();
  for (const p of outPages) {
    const annots = asArray(out, p.node.get(N("Annots")));
    if (!annots) continue;
    for (let k = 0; k < annots.size(); k++) {
      const a = asDict(out, annots.get(k));
      if (!a) continue;
      const fix = (arr: PDFArray | undefined) => {
        const first = arr?.get(0);
        if (arr && first instanceof PDFName && first.decodeText().startsWith(PAGE_MARK)) {
          const idx = Number(first.decodeText().slice(PAGE_MARK.length));
          arr.set(0, outPages[idx]?.ref ?? out.context.obj(null));
        }
      };
      fix(asArray(out, a.get(N("Dest"))));
      const act = asDict(out, a.get(N("A")));
      if (act) fix(asArray(out, act.get(N("D"))));
    }
  }

  // sem Info: nada de autor, título, programa, datas
  out.context.trailerInfo.Info = undefined;
  const saved = await out.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes: saved,
    pages: outPages.length,
    redactedPages: [...byIndex.keys()].sort((a, b) => a - b).map((i) => i + 1),
    removed,
  };
}

/** Usado nos testes: decodifica strings PDF de um dicionário. */
export function pdfText(o: PDFObject | undefined): string | undefined {
  if (o instanceof PDFString || o instanceof PDFHexString) return o.decodeText();
  return undefined;
}
