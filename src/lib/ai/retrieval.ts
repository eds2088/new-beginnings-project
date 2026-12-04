/**
 * Recuperação de trechos 100% local (BM25) para "Conversar com PDF":
 * só os trechos mais relevantes vão para a IA, com o número da página — menos custo
 * e respostas com referência verificável.
 */
import type { PageText } from "./contract";

export interface Chunk {
  id: number;
  page: number;
  text: string;
}

const STOP = new Set(
  "a o e de da do das dos em no na nos nas um uma uns umas para por com sem que se ao aos as os ou mais menos como qual quais quando onde quem sobre entre este esta isso esse essa seu sua seus suas meu minha ja nao sim ser foi sao era tem ter ha the of and to in is for on it".split(
    " ",
  ),
);

export function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map((t) => (t.length > 5 ? t.replace(/(oes|aes|ais|eis|es|s)$/, "") : t)); // radical simples (plural)
}

/** Divide as páginas em trechos de ~maxChars respeitando parágrafos. */
export function chunkDocument(pages: PageText[], maxChars = 1200): Chunk[] {
  const chunks: Chunk[] = [];
  let id = 0;
  for (const p of pages) {
    const paras = p.text
      .split(/\n\s*\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    let cur = "";
    for (const para of paras) {
      if ((cur + "\n\n" + para).length > maxChars && cur) {
        chunks.push({ id: id++, page: p.page, text: cur });
        cur = "";
      }
      if (para.length > maxChars) {
        for (let i = 0; i < para.length; i += maxChars)
          chunks.push({ id: id++, page: p.page, text: para.slice(i, i + maxChars) });
      } else cur = cur ? `${cur}\n\n${para}` : para;
    }
    if (cur) chunks.push({ id: id++, page: p.page, text: cur });
  }
  return chunks;
}

export interface Index {
  chunks: Chunk[];
  tf: Map<string, number>[];
  df: Map<string, number>;
  avgLen: number;
  lens: number[];
}

export function buildIndex(chunks: Chunk[]): Index {
  const tf: Map<string, number>[] = [];
  const df = new Map<string, number>();
  const lens: number[] = [];
  for (const c of chunks) {
    const m = new Map<string, number>();
    const toks = tokenize(c.text);
    for (const t of toks) m.set(t, (m.get(t) ?? 0) + 1);
    for (const t of m.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    tf.push(m);
    lens.push(toks.length);
  }
  return {
    chunks,
    tf,
    df,
    lens,
    avgLen: lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length),
  };
}

/** Os trechos mais relevantes para a pergunta (BM25, k1=1.2, b=0.75), limitados por caracteres. */
export function retrieve(
  index: Index,
  question: string,
  opts: { topK?: number; maxChars?: number } = {},
): Chunk[] {
  const q = Array.from(new Set(tokenize(question)));
  const N = index.chunks.length;
  const scored = index.chunks.map((c, i) => {
    let s = 0;
    for (const t of q) {
      const f = index.tf[i].get(t) ?? 0;
      if (!f) continue;
      const n = index.df.get(t) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      s +=
        idf * ((f * 2.2) / (f + 1.2 * (1 - 0.75 + (0.75 * index.lens[i]) / (index.avgLen || 1))));
    }
    return { c, s };
  });
  const topK = opts.topK ?? 8;
  const maxChars = opts.maxChars ?? 12_000;
  const picked: Chunk[] = [];
  let size = 0;
  const ranked = scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  // sem termos em comum: usa o início do documento (perguntas genéricas, ex.: "do que se trata?")
  const pool = ranked.length ? ranked.map((x) => x.c) : index.chunks.slice(0, topK);
  for (const c of pool) {
    if (picked.length >= topK || size + c.text.length > maxChars) break;
    picked.push(c);
    size += c.text.length;
  }
  return picked.sort((a, b) => a.id - b.id);
}

/** Converte trechos em "páginas" para o contrato da API (mantém o número real da página). */
export function chunksAsPages(chunks: Chunk[]): PageText[] {
  return chunks.map((c) => ({ page: c.page, text: c.text }));
}
