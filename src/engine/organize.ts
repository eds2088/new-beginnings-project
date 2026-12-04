import { PDFDocument, PDFHexString, PDFName, PDFString, degrees, type PDFPage } from "pdf-lib";
import { loadPdf, savePdf } from "./pdf";
import { parseRangeGroups } from "./ranges";
import { Errors, UserError, throwIfAborted } from "@/lib/errors";

/**
 * Organização de páginas (dividir, extrair, remover, girar, montar documento).
 * Isomórfico: só pdf-lib, sem DOM — testado no Node (Vitest).
 * Páginas são sempre 1-based na API pública.
 */

export interface OrganizeOptions {
  /** Nome do arquivo (para mensagens de erro). */
  name?: string;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

const A4: [number, number] = [595.28, 841.89];

/** Cede a vez ao laço de eventos (mantém a interface responsiva em laços longos). */
const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** Normaliza qualquer ângulo para 0, 90, 180 ou 270 (arredonda para o múltiplo de 90 mais próximo). */
export function normalizeAngle(angle: number): 0 | 90 | 180 | 270 {
  if (!Number.isFinite(angle)) return 0;
  const q = Math.round(angle / 90);
  return ((((q % 4) + 4) % 4) * 90) as 0 | 90 | 180 | 270;
}

function assertPages(pages: number[], total: number, name?: string): void {
  for (const p of pages) {
    if (!Number.isInteger(p) || p < 1 || p > total) {
      throw new UserError(
        `A página ${p} não existe${name ? ` em "${name}"` : ""} — o documento tem ${total} página(s).`,
        "RANGE_OUT",
      );
    }
  }
}

/** Copia metadados básicos (título, autor, assunto, palavras-chave, criador, idioma). */
export function copyDocumentInfo(src: PDFDocument, out: PDFDocument): void {
  try {
    const title = src.getTitle();
    const author = src.getAuthor();
    const subject = src.getSubject();
    const keywords = src.getKeywords();
    const creator = src.getCreator();
    const created = src.getCreationDate();
    if (title) out.setTitle(title);
    if (author) out.setAuthor(author);
    if (subject) out.setSubject(subject);
    if (keywords) out.setKeywords([keywords]);
    if (creator) out.setCreator(creator);
    if (created) out.setCreationDate(created);
  } catch {
    // metadados malformados não impedem a operação
  }
  try {
    const lang = src.catalog.lookup(PDFName.of("Lang"));
    if (lang instanceof PDFString || lang instanceof PDFHexString)
      out.catalog.set(PDFName.of("Lang"), lang.clone());
  } catch {
    // ignora
  }
}

/** Cria um documento novo com as páginas (1-based) na ordem dada, preservando o conteúdo. */
async function subset(src: PDFDocument, pages: number[]): Promise<PDFDocument> {
  const out = await PDFDocument.create();
  copyDocumentInfo(src, out);
  const copied = await out.copyPages(
    src,
    pages.map((p) => p - 1),
  );
  for (const p of copied) out.addPage(p);
  return out;
}

// ───────────────────────────── grupos (puro) ─────────────────────────────

/** Grupos de N em N páginas: total=7, n=3 → [[1,2,3],[4,5,6],[7]]. */
export function groupsEvery(total: number, n: number): number[][] {
  if (!Number.isInteger(n) || n < 1)
    throw new UserError("Informe um número inteiro de páginas maior que zero.", "SPLIT_N");
  const groups: number[][] = [];
  for (let start = 1; start <= total; start += n) {
    const g: number[] = [];
    for (let p = start; p <= Math.min(total, start + n - 1); p++) g.push(p);
    groups.push(g);
  }
  return groups;
}

/** Duas metades; com nº ímpar, a primeira metade fica com a página a mais. */
export function groupsHalves(total: number): number[][] {
  if (total < 2)
    throw new UserError("O PDF tem só 1 página — não dá para dividir ao meio.", "SPLIT_ONE");
  const mid = Math.ceil(total / 2);
  return [groupsEvery(mid, mid)[0], groupsEvery(total, 1).slice(mid).flat()];
}

/** Rótulo de um grupo para nomes de arquivo: [1,2,3] → "1-3"; [5] → "5"; [5,4,3] → "5-3". */
export function groupLabel(group: number[]): string {
  if (group.length === 0) return "";
  if (group.length === 1) return String(group[0]);
  const step = group[1] - group[0];
  const contiguous =
    Math.abs(step) === 1 && group.every((p, i) => i === 0 || p - group[i - 1] === step);
  if (contiguous) return `${group[0]}-${group[group.length - 1]}`;
  return group.join("_");
}

export type SplitPlan =
  | { mode: "ranges"; ranges: string }
  | { mode: "every"; n: number }
  | { mode: "single" }
  | { mode: "half" };

/** Calcula os grupos de páginas de um plano de divisão (puro). */
export function planGroups(plan: SplitPlan, total: number): number[][] {
  switch (plan.mode) {
    case "ranges":
      return parseRangeGroups(plan.ranges, total);
    case "every":
      if (!Number.isInteger(plan.n) || plan.n < 1)
        throw new UserError("Informe um número inteiro de páginas maior que zero.", "SPLIT_N");
      if (plan.n >= total)
        throw new UserError(
          `O PDF tem ${total} página(s): escolha um número menor que ${total} para gerar mais de um arquivo.`,
          "SPLIT_N",
        );
      return groupsEvery(total, plan.n);
    case "single":
      if (total < 2)
        throw new UserError("O PDF tem só 1 página — não há o que separar.", "SPLIT_ONE");
      return groupsEvery(total, 1);
    case "half":
      return groupsHalves(total);
  }
}

// ───────────────────────────── dividir ─────────────────────────────

export interface SplitPart {
  pages: number[];
  bytes: Uint8Array;
}

/** Gera um PDF por grupo de páginas (1-based). */
export async function splitByGroups(
  bytes: Uint8Array,
  groups: number[][],
  opts: OrganizeOptions = {},
): Promise<Uint8Array[]> {
  const src = await loadPdf(bytes, { name: opts.name });
  return (await splitDoc(src, groups, opts)).map((p) => p.bytes);
}

/** Divide a cada N páginas. */
export async function splitEvery(
  bytes: Uint8Array,
  n: number,
  opts: OrganizeOptions = {},
): Promise<Uint8Array[]> {
  const src = await loadPdf(bytes, { name: opts.name });
  return (await splitDoc(src, groupsEvery(src.getPageCount(), n), opts)).map((p) => p.bytes);
}

/** Divide de acordo com um plano (intervalos, a cada N, página a página, ao meio). */
export async function splitPdf(
  bytes: Uint8Array,
  plan: SplitPlan,
  opts: OrganizeOptions = {},
): Promise<{ parts: SplitPart[]; total: number }> {
  const src = await loadPdf(bytes, { name: opts.name });
  const total = src.getPageCount();
  const groups = planGroups(plan, total);
  return { parts: await splitDoc(src, groups, opts), total };
}

async function splitDoc(
  src: PDFDocument,
  groups: number[][],
  opts: OrganizeOptions,
): Promise<SplitPart[]> {
  const total = src.getPageCount();
  if (groups.length === 0 || groups.some((g) => g.length === 0)) throw Errors.noPages();
  for (const g of groups) assertPages(g, total, opts.name);
  const parts: SplitPart[] = [];
  for (let i = 0; i < groups.length; i++) {
    throwIfAborted(opts.signal);
    const out = await subset(src, groups[i]);
    parts.push({ pages: groups[i], bytes: await savePdf(out) });
    opts.onProgress?.((i + 1) / groups.length);
    if (groups.length > 20 && i % 10 === 9) await tick();
  }
  return parts;
}

// ───────────────────────────── extrair / remover ─────────────────────────────

/** Novo PDF só com as páginas indicadas (na ordem dada). */
export async function extractPages(
  bytes: Uint8Array,
  pages: number[],
  opts: OrganizeOptions = {},
): Promise<Uint8Array> {
  if (pages.length === 0) throw Errors.noPages();
  const src = await loadPdf(bytes, { name: opts.name });
  assertPages(pages, src.getPageCount(), opts.name);
  throwIfAborted(opts.signal);
  const out = await subset(src, pages);
  opts.onProgress?.(0.7);
  const result = await savePdf(out);
  opts.onProgress?.(1);
  return result;
}

export interface RemoveResult {
  bytes: Uint8Array;
  /** páginas removidas (1-based, ordenadas, sem repetição) */
  removed: number[];
  /** páginas mantidas (1-based, na ordem original) */
  kept: number[];
  /** total de páginas do original */
  total: number;
}

/** Remove páginas (1-based). Não permite remover todas. */
export async function removePages(
  bytes: Uint8Array,
  pages: number[],
  opts: OrganizeOptions = {},
): Promise<RemoveResult> {
  if (pages.length === 0)
    throw new UserError("Selecione pelo menos uma página para remover.", "NO_PAGES");
  const src = await loadPdf(bytes, { name: opts.name });
  const total = src.getPageCount();
  assertPages(pages, total, opts.name);
  const removed = Array.from(new Set(pages)).sort((a, b) => a - b);
  const drop = new Set(removed);
  const kept: number[] = [];
  for (let p = 1; p <= total; p++) if (!drop.has(p)) kept.push(p);
  if (kept.length === 0)
    throw new UserError(
      "Não é possível remover todas as páginas: o PDF precisa ficar com pelo menos uma.",
      "REMOVE_ALL",
    );
  throwIfAborted(opts.signal);
  const out = await subset(src, kept);
  opts.onProgress?.(0.7);
  const result = await savePdf(out);
  opts.onProgress?.(1);
  return { bytes: result, removed, kept, total };
}

// ───────────────────────────── girar ─────────────────────────────

export interface PageInfo {
  /** largura e altura exibidas (já considerando o /Rotate atual) */
  width: number;
  height: number;
  /** /Rotate atual normalizado */
  rotation: 0 | 90 | 180 | 270;
}

function infoOf(page: PDFPage): PageInfo {
  const box = page.getCropBox();
  const rotation = normalizeAngle(page.getRotation().angle);
  const swap = rotation === 90 || rotation === 270;
  return {
    width: swap ? box.height : box.width,
    height: swap ? box.width : box.height,
    rotation,
  };
}

/** Paisagem = mais larga que alta, como aparece na tela. Quadradas contam como retrato. */
export function isLandscape(info: Pick<PageInfo, "width" | "height">): boolean {
  return info.width > info.height;
}

/** Tamanho exibido e rotação atual de cada página (para prévias e filtros). */
export async function pageInfos(bytes: Uint8Array, opts: { name?: string } = {}) {
  const doc = await loadPdf(bytes, { name: opts.name, ignoreEncryption: true });
  return doc.getPages().map(infoOf);
}

export type RotateAngle = 90 | 180 | 270;

export interface RotateSpec {
  /** Ângulo no sentido horário (90 = horário, 270 = anti-horário). */
  angle: RotateAngle;
  /** Páginas (1-based) às quais aplicar o ângulo; padrão: todas. */
  pages?: number[];
  /** Só páginas atualmente em retrato ou em paisagem. */
  only?: "portrait" | "landscape";
  /** Ajustes extras por página (1-based → graus horários), somados ao ângulo. */
  perPage?: Record<number, number>;
}

/** Quanto girar cada página (graus horários, 0..270), sem tocar no arquivo. */
export function rotationDeltas(infos: Pick<PageInfo, "width" | "height">[], spec: RotateSpec) {
  const scope = spec.pages ? new Set(spec.pages) : null;
  return infos.map((info, i) => {
    const p = i + 1;
    let inScope = scope ? scope.has(p) : true;
    if (inScope && spec.only === "portrait") inScope = !isLandscape(info);
    if (inScope && spec.only === "landscape") inScope = isLandscape(info);
    return normalizeAngle((inScope ? spec.angle : 0) + (spec.perPage?.[p] ?? 0));
  });
}

export interface RotateResult {
  bytes: Uint8Array;
  /** páginas efetivamente giradas (1-based) */
  rotated: number[];
  total: number;
}

/**
 * Gira páginas somando ao /Rotate existente e normalizando para 0/90/180/270.
 * Altera o documento original (preserva marcadores, formulários e metadados).
 * Se nenhuma página mudar, devolve os bytes originais.
 */
export async function rotatePages(
  bytes: Uint8Array,
  spec: RotateSpec,
  opts: OrganizeOptions = {},
): Promise<RotateResult> {
  if (![90, 180, 270].includes(spec.angle))
    throw new UserError("Ângulo inválido: use 90°, 180° ou 270°.", "ROTATE_ANGLE");
  const doc = await loadPdf(bytes, { name: opts.name });
  const pages = doc.getPages();
  const total = pages.length;
  if (spec.pages) assertPages(spec.pages, total, opts.name);
  if (spec.perPage)
    assertPages(
      Object.keys(spec.perPage).map((k) => Number(k)),
      total,
      opts.name,
    );
  const deltas = rotationDeltas(pages.map(infoOf), spec);
  const rotated: number[] = [];
  for (let i = 0; i < total; i++) {
    if (i % 200 === 199) throwIfAborted(opts.signal);
    const page = pages[i];
    const current = page.getRotation().angle;
    const next = normalizeAngle(current + deltas[i]);
    if (deltas[i] !== 0) rotated.push(i + 1);
    if (next !== current) page.setRotation(degrees(next));
  }
  throwIfAborted(opts.signal);
  opts.onProgress?.(0.6);
  if (rotated.length === 0) return { bytes, rotated, total };
  const out = await savePdf(doc);
  opts.onProgress?.(1);
  return { bytes: out, rotated, total };
}

// ───────────────────────────── montar (organizar) ─────────────────────────────

export interface PlanItem {
  /** índice da origem em `sources` */
  src: number;
  /** página na origem (1-based); null = página em branco do tamanho da anterior */
  page: number | null;
  /** rotação extra no sentido horário, somada à rotação atual da página */
  rotation: number;
}

/**
 * Monta um novo PDF a partir de páginas de vários PDFs, na ordem do plano.
 * Permite repetir páginas (duplicar), girar e inserir páginas em branco.
 */
export async function buildDocument(
  sources: Uint8Array[],
  plan: PlanItem[],
  opts: OrganizeOptions & { names?: string[] } = {},
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (plan.length === 0)
    throw new UserError("O documento precisa ter pelo menos uma página.", "NO_PAGES");
  const used = Array.from(new Set(plan.filter((p) => p.page !== null).map((p) => p.src)));
  for (const s of used)
    if (!Number.isInteger(s) || s < 0 || s >= sources.length)
      throw new UserError("Arquivo de origem inválido.", "BAD_PLAN");

  const out = await PDFDocument.create();
  /** cópias por item do plano (índice do plano → página copiada) */
  const copies = new Map<number, PDFPage>();
  for (let u = 0; u < used.length; u++) {
    throwIfAborted(opts.signal);
    const s = used[u];
    const src = await loadPdf(sources[s], { name: opts.names?.[s] });
    if (u === 0) copyDocumentInfo(src, out);
    const total = src.getPageCount();
    const idx: number[] = [];
    const planIdx: number[] = [];
    plan.forEach((item, i) => {
      if (item.src === s && item.page !== null) {
        idx.push(item.page);
        planIdx.push(i);
      }
    });
    assertPages(idx, total, opts.names?.[s]);
    // uma única cópia por origem: fontes e imagens compartilhadas são copiadas uma vez
    const pages = await out.copyPages(
      src,
      idx.map((p) => p - 1),
    );
    pages.forEach((pg, k) => copies.set(planIdx[k], pg));
    opts.onProgress?.(((u + 1) / Math.max(1, used.length)) * 0.8);
  }

  let prevSize: [number, number] | null = null;
  const firstReal = plan.findIndex((p) => p.page !== null);
  for (let i = 0; i < plan.length; i++) {
    const item = plan[i];
    let page: PDFPage;
    if (item.page === null) {
      let size = prevSize;
      if (!size && firstReal >= 0) {
        const info = infoOf(copies.get(firstReal)!);
        const extra = normalizeAngle(plan[firstReal].rotation);
        const swap = extra === 90 || extra === 270;
        size = swap ? [info.height, info.width] : [info.width, info.height];
      }
      page = out.addPage(size ?? A4);
      const r = normalizeAngle(item.rotation);
      if (r) page.setRotation(degrees(r));
    } else {
      page = out.addPage(copies.get(i)!);
      const r = normalizeAngle(page.getRotation().angle + item.rotation);
      if (r !== page.getRotation().angle) page.setRotation(degrees(r));
    }
    const info = infoOf(page);
    prevSize = [info.width, info.height];
  }
  throwIfAborted(opts.signal);
  const bytes = await savePdf(out);
  opts.onProgress?.(1);
  return { bytes, pageCount: out.getPageCount() };
}
