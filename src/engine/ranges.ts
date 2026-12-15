import { UserError } from "@/lib/errors";

/**
 * Interpreta intervalos de páginas em português/inglês:
 *   "1-3, 5, 8-"  →  grupos [[1,2,3],[5],[8..total]]
 *   "ultima", "fim", "last", "-3" (3 últimas não suportado; "-3" = 1..3)
 * Páginas são 1-based na entrada e na saída.
 */
export function parseRangeGroups(input: string, total: number): number[][] {
  const text = input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\b(ultima|fim|last|end)\b/g, String(total))
    .replace(/\s*(a|ate|to)\s*/g, "-")
    .replace(/[;\n]+/g, ",")
    .trim();
  if (!text) throw new UserError("Informe as páginas (ex.: 1-3, 5, 8-10).", "RANGE_EMPTY");
  const groups: number[][] = [];
  for (const raw of text.split(",")) {
    const part = raw.trim();
    if (!part) continue;
    const m = part.match(/^(\d*)\s*-\s*(\d*)$/);
    let start: number;
    let end: number;
    if (m) {
      start = m[1] ? parseInt(m[1], 10) : 1;
      end = m[2] ? parseInt(m[2], 10) : total;
    } else if (/^\d+$/.test(part)) {
      start = end = parseInt(part, 10);
    } else {
      throw new UserError(
        `Intervalo inválido: "${raw.trim()}". Use algo como 1-3, 5, 8-10.`,
        "RANGE_INVALID",
      );
    }
    if (start < 1 || end < 1 || start > total || end > total) {
      throw new UserError(
        `A página ${Math.max(start, end)} não existe — o documento tem ${total} página(s).`,
        "RANGE_OUT",
      );
    }
    const group: number[] = [];
    if (start <= end) for (let p = start; p <= end; p++) group.push(p);
    else for (let p = start; p >= end; p--) group.push(p);
    groups.push(group);
  }
  if (groups.length === 0)
    throw new UserError("Informe as páginas (ex.: 1-3, 5, 8-10).", "RANGE_EMPTY");
  return groups;
}

/** Lista única e ordenada de páginas (1-based). */
export function parsePageList(input: string, total: number): number[] {
  return Array.from(new Set(parseRangeGroups(input, total).flat())).sort((a, b) => a - b);
}

/** Converte uma lista de páginas em texto compacto: [1,2,3,5] → "1-3, 5". */
export function formatPageList(pages: number[]): string {
  const sorted = Array.from(new Set(pages)).sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(i === j ? `${sorted[i]}` : `${sorted[i]}-${sorted[j]}`);
    i = j + 1;
  }
  return parts.join(", ");
}
