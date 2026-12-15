import { groupLabel } from "@/engine/organize";
import { formatPageList } from "@/engine/ranges";

/**
 * Sufixos de nome de arquivo para resultados por páginas:
 *   [5] → "pagina-5"; [1,2,3] → "paginas-1-3"; [1,2,3,5] → "paginas-1-3_5".
 * Listas longas viram `fallback` (nomes muito compridos quebram em alguns sistemas).
 */
export function pagesSuffix(pages: number[], fallback = "paginas-extraidas"): string {
  if (pages.length === 1) return `pagina-${pages[0]}`;
  const compact = formatPageList(pages).replace(/, /g, "_");
  return compact.length <= 40 ? `paginas-${compact}` : fallback;
}

/** Sufixo para um grupo na ordem em que foi pedido (ex.: "5-3" para páginas em ordem inversa). */
export function groupSuffix(group: number[]): string {
  if (group.length === 1) return `pagina-${group[0]}`;
  const label = groupLabel(group);
  return label.length <= 40 ? `paginas-${label}` : "paginas-selecionadas";
}
