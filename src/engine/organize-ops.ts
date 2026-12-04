import { normalizeAngle, type PlanItem } from "./organize";

/**
 * Operações puras sobre a lista de páginas do organizador (sem DOM, sem pdf-lib).
 * Cada função devolve uma lista nova — o componente guarda as anteriores para "Desfazer".
 */

export interface OrgItem {
  /** chave única e estável (também usada pelo arrastar e soltar) */
  key: string;
  /** id do arquivo de origem; null = página em branco inserida */
  fileId: string | null;
  /** página na origem (1-based); null = página em branco */
  page: number | null;
  /** giro extra no sentido horário (somado ao giro que a página já tem) */
  rotation: 0 | 90 | 180 | 270;
}

export type KeyFactory = () => string;

/** Páginas 1..count de um arquivo, na ordem original. */
export function itemsForFile(fileId: string, count: number, makeKey: KeyFactory): OrgItem[] {
  return Array.from({ length: count }, (_, i) => ({
    key: makeKey(),
    fileId,
    page: i + 1,
    rotation: 0 as const,
  }));
}

/** Move o item da posição `from` para a posição `to` (índices 0-based). */
export function moveTo(items: OrgItem[], from: number, to: number): OrgItem[] {
  if (from === to || from < 0 || from >= items.length) return items;
  const target = Math.max(0, Math.min(items.length - 1, to));
  const next = items.slice();
  const [it] = next.splice(from, 1);
  next.splice(target, 0, it);
  return next;
}

/** Troca o item com o vizinho (delta -1 = para a esquerda/antes, +1 = para a direita/depois). */
export function moveBy(items: OrgItem[], key: string, delta: -1 | 1): OrgItem[] {
  const i = items.findIndex((it) => it.key === key);
  if (i < 0) return items;
  const j = i + delta;
  if (j < 0 || j >= items.length) return items;
  return moveTo(items, i, j);
}

/** Gira os itens indicados (graus horários; -90 ou 270 = anti-horário). */
export function rotateKeys(items: OrgItem[], keys: Iterable<string>, delta: number): OrgItem[] {
  const set = new Set(keys);
  if (set.size === 0) return items;
  return items.map((it) =>
    set.has(it.key) ? { ...it, rotation: normalizeAngle(it.rotation + delta) } : it,
  );
}

/** Insere uma cópia (mesma página e giro) logo depois do item. */
export function duplicateKey(items: OrgItem[], key: string, makeKey: KeyFactory): OrgItem[] {
  const i = items.findIndex((it) => it.key === key);
  if (i < 0) return items;
  const next = items.slice();
  next.splice(i + 1, 0, { ...items[i], key: makeKey() });
  return next;
}

/** Duplica vários itens: cada cópia entra logo depois do seu original. */
export function duplicateKeys(
  items: OrgItem[],
  keys: Iterable<string>,
  makeKey: KeyFactory,
): OrgItem[] {
  const set = new Set(keys);
  if (set.size === 0) return items;
  return items.flatMap((it) => (set.has(it.key) ? [it, { ...it, key: makeKey() }] : [it]));
}

/** Insere uma página em branco depois do item (ou no início, se `key` for null). */
export function insertBlankAfter(
  items: OrgItem[],
  key: string | null,
  makeKey: KeyFactory,
): OrgItem[] {
  const blank: OrgItem = { key: makeKey(), fileId: null, page: null, rotation: 0 };
  if (key === null) return [blank, ...items];
  const i = items.findIndex((it) => it.key === key);
  if (i < 0) return items;
  const next = items.slice();
  next.splice(i + 1, 0, blank);
  return next;
}

/** Remove os itens indicados. */
export function removeKeys(items: OrgItem[], keys: Iterable<string>): OrgItem[] {
  const set = new Set(keys);
  if (set.size === 0) return items;
  return items.filter((it) => !set.has(it.key));
}

/** Remove todas as páginas de um arquivo. */
export function removeFile(items: OrgItem[], fileId: string): OrgItem[] {
  return items.filter((it) => it.fileId !== fileId);
}

/** Itens selecionados que continuam existindo (após excluir ou desfazer). */
export function pruneSelection(items: OrgItem[], selected: Set<string>): Set<string> {
  if (selected.size === 0) return selected;
  const keys = new Set(items.map((i) => i.key));
  const next = new Set([...selected].filter((k) => keys.has(k)));
  return next.size === selected.size ? selected : next;
}

export interface BuildPlan {
  /** ids dos arquivos usados, na ordem dos índices `src` do plano */
  sources: string[];
  plan: PlanItem[];
}

/** Converte a lista do organizador no plano de `buildDocument`. */
export function toBuildPlan(items: OrgItem[]): BuildPlan {
  const sources: string[] = [];
  const index = new Map<string, number>();
  const plan = items.map((it): PlanItem => {
    if (it.fileId === null || it.page === null)
      return { src: 0, page: null, rotation: it.rotation };
    let s = index.get(it.fileId);
    if (s === undefined) {
      s = sources.length;
      sources.push(it.fileId);
      index.set(it.fileId, s);
    }
    return { src: s, page: it.page, rotation: it.rotation };
  });
  return { sources, plan };
}

export interface OrgSummary {
  pages: number;
  blanks: number;
  rotated: number;
  /** arquivos com pelo menos uma página no resultado */
  files: number;
}

export function summarize(items: OrgItem[]): OrgSummary {
  const files = new Set<string>();
  let blanks = 0;
  let rotated = 0;
  for (const it of items) {
    if (it.fileId === null) blanks++;
    else files.add(it.fileId);
    if (it.rotation !== 0) rotated++;
  }
  return { pages: items.length, blanks, rotated, files: files.size };
}

/** Verdadeiro se a lista é exatamente o documento original, sem nenhuma mudança. */
export function isUnchanged(items: OrgItem[], fileId: string, total: number): boolean {
  return (
    items.length === total &&
    items.every((it, i) => it.fileId === fileId && it.page === i + 1 && it.rotation === 0)
  );
}
