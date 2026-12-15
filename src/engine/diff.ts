/**
 * Comparação de texto palavra por palavra (isomórfico, sem DOM).
 *
 * Algoritmo: diff de Myers com bissecção pelo "middle snake" (espaço linear, como no
 * diff-match-patch), com prazo máximo. Para documentos grandes há uma pré-etapa por
 * linhas: linhas idênticas são alinhadas primeiro e só os trechos diferentes são
 * comparados palavra por palavra. Depois, uma limpeza semântica junta mudanças separadas
 * por igualdades muito curtas ("o", "de"), deixando o resultado mais legível.
 */

export interface Word {
  text: string;
  /** página (1-based) no documento de origem */
  page: number;
  /** cola no token anterior, sem espaço (pontuação: "contrato" + ".") */
  glue?: boolean;
}

export interface CompareOptions {
  /** Ignora diferenças entre maiúsculas e minúsculas. */
  ignoreCase?: boolean;
  /** Ignora linhas que são só número de página ("3", "Página 3 de 10", "- 3 -"). */
  ignorePageNumbers?: boolean;
  /** Tempo máximo do diff (ms). Trechos que estourarem viram "removido + adicionado". */
  timeoutMs?: number;
}

export interface Segment {
  kind: "equal" | "change";
  aStart: number;
  aEnd: number;
  bStart: number;
  bEnd: number;
  /** só em mudanças: número sequencial (1-based) */
  id?: number;
  /** página da mudança no original e na nova versão */
  pageA?: number;
  pageB?: number;
}

export interface ComparisonStats {
  added: number;
  removed: number;
  changes: number;
  wordsA: number;
  wordsB: number;
  pagesA: number;
  pagesB: number;
  /** páginas da nova versão com mudanças (inclui o lugar de remoções) */
  changedPagesB: number[];
  /** páginas do original com mudanças */
  changedPagesA: number[];
  identical: boolean;
  /** o prazo estourou e algum trecho foi simplificado */
  timedOut: boolean;
}

export interface Comparison {
  a: Word[];
  b: Word[];
  segments: Segment[];
  stats: ComparisonStats;
}

// ───────────── diff de sequências de inteiros ─────────────

export interface RawPart {
  op: "equal" | "insert" | "delete";
  aStart: number;
  aEnd: number;
  bStart: number;
  bEnd: number;
}

interface State {
  deadline: number;
  timedOut: boolean;
}

/**
 * Bissecção de Myers: encontra o "middle snake" e devolve o ponto de corte (x, y)
 * relativo ao início dos intervalos, ou null se o prazo estourar.
 */
function bisect(
  a: Int32Array,
  aOff: number,
  n: number,
  b: Int32Array,
  bOff: number,
  m: number,
  st: State,
): [number, number] | null {
  const maxD = Math.ceil((n + m) / 2);
  const vOffset = maxD;
  const vLength = 2 * maxD + 2;
  const v1 = new Int32Array(vLength).fill(-1);
  const v2 = new Int32Array(vLength).fill(-1);
  v1[vOffset + 1] = 0;
  v2[vOffset + 1] = 0;
  const delta = n - m;
  const front = delta % 2 !== 0;
  let k1start = 0;
  let k1end = 0;
  let k2start = 0;
  let k2end = 0;
  for (let d = 0; d < maxD; d++) {
    if ((d & 15) === 0 && Date.now() > st.deadline) {
      st.timedOut = true;
      return null;
    }
    for (let k1 = -d + k1start; k1 <= d - k1end; k1 += 2) {
      const k1Offset = vOffset + k1;
      let x1 =
        k1 === -d || (k1 !== d && v1[k1Offset - 1] < v1[k1Offset + 1])
          ? v1[k1Offset + 1]
          : v1[k1Offset - 1] + 1;
      let y1 = x1 - k1;
      while (x1 < n && y1 < m && a[aOff + x1] === b[bOff + y1]) {
        x1++;
        y1++;
      }
      v1[k1Offset] = x1;
      if (x1 > n) k1end += 2;
      else if (y1 > m) k1start += 2;
      else if (front) {
        const k2Offset = vOffset + delta - k1;
        if (k2Offset >= 0 && k2Offset < vLength && v2[k2Offset] !== -1) {
          if (x1 >= n - v2[k2Offset]) return [x1, y1];
        }
      }
    }
    for (let k2 = -d + k2start; k2 <= d - k2end; k2 += 2) {
      const k2Offset = vOffset + k2;
      let x2 =
        k2 === -d || (k2 !== d && v2[k2Offset - 1] < v2[k2Offset + 1])
          ? v2[k2Offset + 1]
          : v2[k2Offset - 1] + 1;
      let y2 = x2 - k2;
      while (x2 < n && y2 < m && a[aOff + n - x2 - 1] === b[bOff + m - y2 - 1]) {
        x2++;
        y2++;
      }
      v2[k2Offset] = x2;
      if (x2 > n) k2end += 2;
      else if (y2 > m) k2start += 2;
      else if (!front) {
        const k1Offset = vOffset + delta - k2;
        if (k1Offset >= 0 && k1Offset < vLength && v1[k1Offset] !== -1) {
          const x1 = v1[k1Offset];
          const y1 = vOffset + x1 - k1Offset;
          if (x1 >= n - x2) return [x1, y1];
        }
      }
    }
  }
  return null;
}

type Task =
  | { t: "range"; aLo: number; aHi: number; bLo: number; bHi: number }
  | { t: "emit"; part: RawPart };

function pushPart(out: RawPart[], p: RawPart): void {
  if (p.aEnd === p.aStart && p.bEnd === p.bStart) return;
  const last = out[out.length - 1];
  if (last && last.op === p.op && last.aEnd === p.aStart && last.bEnd === p.bStart) {
    last.aEnd = p.aEnd;
    last.bEnd = p.bEnd;
  } else out.push({ ...p });
}

/**
 * Diff de duas sequências de inteiros (tokens já mapeados). Iterativo (pilha explícita),
 * para não estourar a pilha de chamadas em documentos grandes.
 */
export function diffInts(
  a: Int32Array,
  b: Int32Array,
  opts: { deadline?: number; offsetA?: number; offsetB?: number } = {},
  st: State = { deadline: opts.deadline ?? Date.now() + 5000, timedOut: false },
): { parts: RawPart[]; timedOut: boolean } {
  const oa = opts.offsetA ?? 0;
  const ob = opts.offsetB ?? 0;
  const out: RawPart[] = [];
  const stack: Task[] = [{ t: "range", aLo: 0, aHi: a.length, bLo: 0, bHi: b.length }];
  while (stack.length) {
    const task = stack.pop()!;
    if (task.t === "emit") {
      pushPart(out, task.part);
      continue;
    }
    let { aLo, aHi, bLo, bHi } = task;
    const p0a = aLo;
    const p0b = bLo;
    while (aLo < aHi && bLo < bHi && a[aLo] === b[bLo]) {
      aLo++;
      bLo++;
    }
    const s0a = aHi;
    const s0b = bHi;
    while (aHi > aLo && bHi > bLo && a[aHi - 1] === b[bHi - 1]) {
      aHi--;
      bHi--;
    }
    const prefix: RawPart = {
      op: "equal",
      aStart: oa + p0a,
      aEnd: oa + aLo,
      bStart: ob + p0b,
      bEnd: ob + bLo,
    };
    const suffix: RawPart = {
      op: "equal",
      aStart: oa + aHi,
      aEnd: oa + s0a,
      bStart: ob + bHi,
      bEnd: ob + s0b,
    };
    // ordem de saída: prefixo, meio, sufixo (pilha → empilha ao contrário)
    stack.push({ t: "emit", part: suffix });
    if (aLo === aHi || bLo === bHi) {
      stack.push({
        t: "emit",
        part: { op: "insert", aStart: oa + aLo, aEnd: oa + aLo, bStart: ob + bLo, bEnd: ob + bHi },
      });
      stack.push({
        t: "emit",
        part: { op: "delete", aStart: oa + aLo, aEnd: oa + aHi, bStart: ob + bLo, bEnd: ob + bLo },
      });
    } else {
      const split = st.timedOut ? null : bisect(a, aLo, aHi - aLo, b, bLo, bHi - bLo, st);
      if (split) {
        const [x, y] = split;
        stack.push({ t: "range", aLo: aLo + x, aHi, bLo: bLo + y, bHi });
        stack.push({ t: "range", aLo, aHi: aLo + x, bLo, bHi: bLo + y });
      } else {
        stack.push({
          t: "emit",
          part: {
            op: "insert",
            aStart: oa + aHi,
            aEnd: oa + aHi,
            bStart: ob + bLo,
            bEnd: ob + bHi,
          },
        });
        stack.push({
          t: "emit",
          part: {
            op: "delete",
            aStart: oa + aLo,
            aEnd: oa + aHi,
            bStart: ob + bLo,
            bEnd: ob + bLo,
          },
        });
      }
    }
    stack.push({ t: "emit", part: prefix });
  }
  return { parts: out, timedOut: st.timedOut };
}

// ───────────── tokenização ─────────────

const PAGE_NUMBER_LINE =
  /^[-–—]?\s*(?:p[áa]g(?:ina)?\.?\s*)?\d{1,4}(?:\s*(?:de|\/|of)\s*\d{1,4})?\s*[-–—]?$/i;

/**
 * Token: palavra (letras/números, com hífen, apóstrofo, ponto, vírgula ou barra internos:
 * "guarda-chuva", "d'água", "1.500,00", "10/11/2026") ou um bloco de pontuação.
 * Assim "assinatura." → "assinatura do contrato." vira só a inserção de "do contrato".
 */
const TOKEN = /[\p{L}\p{N}\p{M}]+(?:[-'’.,/][\p{L}\p{N}\p{M}]+)*|[^\s\p{L}\p{N}\p{M}]+/gu;

/** Conta só tokens com letra ou número (pontuação não é "palavra"). */
function isWord(w: Word): boolean {
  return /[\p{L}\p{N}]/u.test(w.text);
}

function countWords(words: Word[], start = 0, end = words.length): number {
  let n = 0;
  for (let i = start; i < end; i++) if (isWord(words[i])) n++;
  return n;
}

interface Tokens {
  words: Word[];
  keys: string[];
  /** intervalos [start, end) de palavras de cada linha */
  lines: { start: number; end: number; key: string }[];
}

function wordKey(w: string, ignoreCase: boolean): string {
  const k = w.normalize("NFKC");
  return ignoreCase ? k.toLocaleLowerCase("pt-BR") : k;
}

/** Divide o texto das páginas em palavras (com a página de cada uma) e linhas. */
export function tokenizePages(pages: string[], opts: CompareOptions = {}): Tokens {
  const words: Word[] = [];
  const keys: string[] = [];
  const lines: Tokens["lines"] = [];
  pages.forEach((text, i) => {
    for (const rawLine of text.normalize("NFC").split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      if (opts.ignorePageNumbers && PAGE_NUMBER_LINE.test(line)) continue;
      const start = words.length;
      for (const chunk of line.split(/\s+/)) {
        if (!chunk) continue;
        const parts = chunk.match(TOKEN) ?? [chunk];
        parts.forEach((w, j) => {
          words.push(j > 0 ? { text: w, page: i + 1, glue: true } : { text: w, page: i + 1 });
          keys.push(wordKey(w, Boolean(opts.ignoreCase)));
        });
      }
      if (words.length > start)
        lines.push({ start, end: words.length, key: keys.slice(start).join(" ") });
    }
  });
  return { words, keys, lines };
}

// ───────────── comparação de documentos ─────────────

function charLen(words: Word[], start: number, end: number): number {
  let n = 0;
  for (let i = start; i < end; i++) n += words[i].text.length + (words[i].glue ? 0 : 1);
  return n;
}

/** Compara o texto de dois documentos (páginas → texto) palavra por palavra. */
export function compareDocuments(
  pagesA: string[],
  pagesB: string[],
  opts: CompareOptions = {},
): Comparison {
  const A = tokenizePages(pagesA, opts);
  const B = tokenizePages(pagesB, opts);
  const st: State = { deadline: Date.now() + (opts.timeoutMs ?? 6000), timedOut: false };

  const wordIds = new Map<string, number>();
  const idOf = (map: Map<string, number>, k: string) => {
    let v = map.get(k);
    if (v === undefined) {
      v = map.size;
      map.set(k, v);
    }
    return v;
  };
  const aKeys = Int32Array.from(A.keys, (k) => idOf(wordIds, k));
  const bKeys = Int32Array.from(B.keys, (k) => idOf(wordIds, k));

  // 1) linhas idênticas
  const lineIds = new Map<string, number>();
  const aLines = Int32Array.from(A.lines, (l) => idOf(lineIds, l.key));
  const bLines = Int32Array.from(B.lines, (l) => idOf(lineIds, l.key));
  const lineDiff = diffInts(aLines, bLines, {}, st);

  // 2) palavra por palavra nos trechos diferentes
  const raw: RawPart[] = [];
  const wordStart = (lines: Tokens["lines"], idx: number, total: number) =>
    idx < lines.length ? lines[idx].start : total;
  let i = 0;
  const parts = lineDiff.parts;
  while (i < parts.length) {
    const p = parts[i];
    if (p.op === "equal") {
      pushPart(raw, {
        op: "equal",
        aStart: wordStart(A.lines, p.aStart, A.words.length),
        aEnd: wordStart(A.lines, p.aEnd, A.words.length),
        bStart: wordStart(B.lines, p.bStart, B.words.length),
        bEnd: wordStart(B.lines, p.bEnd, B.words.length),
      });
      i++;
      continue;
    }
    let aS = p.aStart;
    let aE = p.aEnd;
    let bS = p.bStart;
    let bE = p.bEnd;
    while (i + 1 < parts.length && parts[i + 1].op !== "equal") {
      i++;
      aE = parts[i].aEnd;
      bE = parts[i].bEnd;
      aS = Math.min(aS, parts[i].aStart);
      bS = Math.min(bS, parts[i].bStart);
    }
    i++;
    const wa0 = wordStart(A.lines, aS, A.words.length);
    const wa1 = wordStart(A.lines, aE, A.words.length);
    const wb0 = wordStart(B.lines, bS, B.words.length);
    const wb1 = wordStart(B.lines, bE, B.words.length);
    const sub = diffInts(
      aKeys.subarray(wa0, wa1),
      bKeys.subarray(wb0, wb1),
      { offsetA: wa0, offsetB: wb0 },
      st,
    );
    for (const s of sub.parts) pushPart(raw, s);
  }

  // 3) segmentos alternando igual/mudança + limpeza semântica
  const segs: Segment[] = [];
  for (const p of raw) {
    const kind = p.op === "equal" ? "equal" : "change";
    const last = segs[segs.length - 1];
    if (last && last.kind === kind && kind === "change") {
      last.aEnd = Math.max(last.aEnd, p.aEnd);
      last.bEnd = Math.max(last.bEnd, p.bEnd);
      last.aStart = Math.min(last.aStart, p.aStart);
      last.bStart = Math.min(last.bStart, p.bStart);
    } else segs.push({ kind, aStart: p.aStart, aEnd: p.aEnd, bStart: p.bStart, bEnd: p.bEnd });
  }
  const cleaned = splitAtPages(cleanupSemantic(segs, A.words, B.words), B.words);

  // 4) numeração, páginas e estatísticas
  let id = 0;
  let added = 0;
  let removed = 0;
  const pagesChangedA = new Set<number>();
  const pagesChangedB = new Set<number>();
  for (const s of cleaned) {
    if (s.kind !== "change") continue;
    s.id = ++id;
    s.pageA = pageAt(A.words, s.aStart, s.aEnd, pagesA.length);
    s.pageB = pageAt(B.words, s.bStart, s.bEnd, pagesB.length);
    added += countWords(B.words, s.bStart, s.bEnd);
    removed += countWords(A.words, s.aStart, s.aEnd);
    for (let k = s.aStart; k < s.aEnd; k++) pagesChangedA.add(A.words[k].page);
    for (let k = s.bStart; k < s.bEnd; k++) pagesChangedB.add(B.words[k].page);
    if (s.aEnd === s.aStart) pagesChangedA.add(s.pageA);
    if (s.bEnd === s.bStart) pagesChangedB.add(s.pageB);
  }
  return {
    a: A.words,
    b: B.words,
    segments: cleaned,
    stats: {
      added,
      removed,
      changes: id,
      wordsA: countWords(A.words),
      wordsB: countWords(B.words),
      pagesA: pagesA.length,
      pagesB: pagesB.length,
      changedPagesA: [...pagesChangedA].sort((x, y) => x - y),
      changedPagesB: [...pagesChangedB].sort((x, y) => x - y),
      identical: id === 0,
      timedOut: st.timedOut,
    },
  };
}

/**
 * Divide mudanças que atravessam páginas da nova versão, para que cada mudança pertença a
 * uma única página (navegação e contagem por página ficam coerentes). O texto removido fica
 * com o primeiro pedaço.
 */
function splitAtPages(segs: Segment[], b: Word[]): Segment[] {
  const out: Segment[] = [];
  for (const s of segs) {
    if (s.kind !== "change" || s.bEnd - s.bStart < 2 || b[s.bStart].page === b[s.bEnd - 1].page) {
      out.push(s);
      continue;
    }
    let start = s.bStart;
    let first = true;
    for (let k = s.bStart + 1; k <= s.bEnd; k++) {
      if (k < s.bEnd && b[k].page === b[start].page) continue;
      out.push({
        kind: "change",
        aStart: first ? s.aStart : s.aEnd,
        aEnd: s.aEnd,
        bStart: start,
        bEnd: k,
      });
      first = false;
      start = k;
    }
  }
  return out;
}

/** Página de um trecho; para trechos vazios (inserção/remoção pura), a página do ponto de corte. */
function pageAt(words: Word[], start: number, end: number, pages: number): number {
  if (end > start) return words[start].page;
  return words[start]?.page ?? words[start - 1]?.page ?? Math.max(1, Math.min(1, pages));
}

/**
 * Junta mudanças separadas por igualdades curtas: se a igualdade é menor (em caracteres)
 * que as mudanças dos dois lados, vira parte de uma única substituição.
 */
export function cleanupSemantic(segs: Segment[], a: Word[], b: Word[]): Segment[] {
  const out: Segment[] = [];
  for (const s of segs) {
    out.push({ ...s });
    // padrão [mudança, igual, mudança] no fim da lista
    while (out.length >= 3) {
      const c2 = out[out.length - 1];
      const e = out[out.length - 2];
      const c1 = out[out.length - 3];
      if (c2.kind !== "change" || e.kind !== "equal" || c1.kind !== "change") break;
      const eLen = charLen(b, e.bStart, e.bEnd);
      const c1Len = Math.max(charLen(a, c1.aStart, c1.aEnd), charLen(b, c1.bStart, c1.bEnd));
      const c2Len = Math.max(charLen(a, c2.aStart, c2.aEnd), charLen(b, c2.bStart, c2.bEnd));
      // só junta quando a igualdade é bem menor que as mudanças ao redor ("o", "de")
      if (eLen * 2 > c1Len || eLen * 2 > c2Len) break;
      out.splice(out.length - 3, 3, {
        kind: "change",
        aStart: c1.aStart,
        aEnd: c2.aEnd,
        bStart: c1.bStart,
        bEnd: c2.bEnd,
      });
    }
  }
  return out;
}

// ───────────── modelo de visualização ─────────────

/** `glue`: o trecho começa colado no anterior (pontuação), sem espaço antes. */
export type ViewItem =
  | { type: "context"; text: string; glue: boolean }
  | { type: "gap"; words: number; text: string; glue: boolean }
  | {
      type: "change";
      glue: boolean;
      id: number;
      pageA: number;
      pageB: number;
      removed: string;
      added: string;
      removedWords: number;
      addedWords: number;
    };

/** Junta tokens respeitando a pontuação colada. */
export function joinWords(words: Word[], start: number, end: number): string {
  let s = "";
  for (let i = start; i < end; i++) s += (i > start && !words[i].glue ? " " : "") + words[i].text;
  return s;
}
const join = joinWords;

/**
 * Lista para exibir o diff: cada mudança com `context` palavras inalteradas antes e
 * depois; trechos longos sem mudança viram "gap" (recolhidos, com o texto para expandir).
 */
export function buildView(cmp: Comparison, context = 12): ViewItem[] {
  const items: ViewItem[] = [];
  const segs = cmp.segments;
  if (cmp.stats.identical) return items;
  const b = cmp.b;
  segs.forEach((s, idx) => {
    if (s.kind === "change") {
      items.push({
        type: "change",
        id: s.id!,
        pageA: s.pageA!,
        pageB: s.pageB!,
        glue: Boolean(s.bEnd > s.bStart ? b[s.bStart].glue : cmp.a[s.aStart]?.glue),
        removed: join(cmp.a, s.aStart, s.aEnd),
        added: join(b, s.bStart, s.bEnd),
        removedWords: countWords(cmp.a, s.aStart, s.aEnd),
        addedWords: countWords(b, s.bStart, s.bEnd),
      });
      return;
    }
    const n = s.bEnd - s.bStart;
    if (n === 0) return;
    const first = idx === 0;
    const last = idx === segs.length - 1;
    const pushGap = (start: number, end: number) => {
      if (end > start)
        items.push({
          type: "gap",
          words: countWords(b, start, end),
          text: join(b, start, end),
          glue: Boolean(b[start].glue),
        });
    };
    const pushCtx = (start: number, end: number) => {
      if (end > start)
        items.push({ type: "context", text: join(b, start, end), glue: Boolean(b[start].glue) });
    };
    if (first) {
      if (n > context) pushGap(s.bStart, s.bEnd - context);
      pushCtx(Math.max(s.bStart, s.bEnd - context), s.bEnd);
    } else if (last) {
      pushCtx(s.bStart, Math.min(s.bEnd, s.bStart + context));
      if (n > context) pushGap(s.bStart + context, s.bEnd);
    } else if (n > context * 2 + 6) {
      pushCtx(s.bStart, s.bStart + context);
      pushGap(s.bStart + context, s.bEnd - context);
      pushCtx(s.bEnd - context, s.bEnd);
    } else pushCtx(s.bStart, s.bEnd);
  });
  return items;
}
