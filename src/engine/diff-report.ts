/**
 * Relatórios da comparação de PDFs (isomórfico, sem DOM): HTML autocontido e resumo .txt.
 * Todo texto vindo dos documentos é escapado — o HTML não executa nada do PDF.
 */
import { BRAND } from "@/config/brand";
import type { Comparison, ViewItem } from "./diff";

export interface ReportMeta {
  /** nome do arquivo original (versão antiga) */
  nameA: string;
  /** nome da nova versão */
  nameB: string;
  /** data de geração (padrão: agora) */
  date?: Date;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const nf = (n: number) => n.toLocaleString("pt-BR");

function plural(n: number, one: string, many: string): string {
  return `${nf(n)} ${n === 1 ? one : many}`;
}

/** Mudanças por página da nova versão (para navegação). */
export function changesByPage(
  view: ViewItem[],
): { page: number; count: number; firstId: number }[] {
  const map = new Map<number, { page: number; count: number; firstId: number }>();
  for (const v of view) {
    if (v.type !== "change") continue;
    const e = map.get(v.pageB);
    if (e) e.count++;
    else map.set(v.pageB, { page: v.pageB, count: 1, firstId: v.id });
  }
  return [...map.values()].sort((a, b) => a.page - b.page);
}

/** Frase de resumo, usada na tela, no .txt e no HTML. */
export function summarySentence(cmp: Comparison): string {
  const s = cmp.stats;
  if (s.identical) return "Os dois documentos têm exatamente o mesmo texto.";
  return `${plural(s.changes, "trecho alterado", "trechos alterados")}: ${plural(s.added, "palavra adicionada", "palavras adicionadas")} e ${plural(s.removed, "palavra removida", "palavras removidas")}, em ${plural(s.changedPagesB.length, "página", "páginas")} da nova versão.`;
}

function dateText(d: Date): string {
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

/** Resumo em texto puro (.txt, UTF-8). */
export function buildTextReport(cmp: Comparison, view: ViewItem[], meta: ReportMeta): string {
  const s = cmp.stats;
  const lines: string[] = [
    "COMPARAÇÃO DE PDF",
    "",
    `Original:     ${meta.nameA} (${plural(s.pagesA, "página", "páginas")}, ${plural(s.wordsA, "palavra", "palavras")})`,
    `Nova versão:  ${meta.nameB} (${plural(s.pagesB, "página", "páginas")}, ${plural(s.wordsB, "palavra", "palavras")})`,
    `Gerado em:    ${dateText(meta.date ?? new Date())} por ${BRAND.name}`,
    "",
    summarySentence(cmp),
  ];
  if (!s.identical) {
    lines.push(
      `Páginas com mudanças (nova versão): ${s.changedPagesB.join(", ") || "—"}`,
      "",
      "Legenda: [- texto removido -] {+ texto adicionado +}",
    );
    for (const v of view) {
      if (v.type !== "change") continue;
      lines.push("", `#${v.id} — página ${v.pageB} da nova versão (página ${v.pageA} do original)`);
      if (v.removed) lines.push(`  [- ${v.removed} -]`);
      if (v.added) lines.push(`  {+ ${v.added} +}`);
    }
  }
  if (s.timedOut)
    lines.push(
      "",
      "Aviso: os documentos são muito diferentes; alguns trechos foram marcados como removidos e adicionados por inteiro.",
    );
  return `${lines.join("\n")}\n`;
}

const CSS = `
*{box-sizing:border-box}body{margin:0;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0f1b2d;background:#fffdf7}
main{max-width:860px;margin:0 auto;padding:24px 16px 64px}h1{font-size:1.6rem;margin:0 0 4px}
.meta{color:#4b5563;font-size:.9rem;margin:0 0 16px}.meta b{color:#0f1b2d}
.stats{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}.stat{border:1px solid #d1d5db;border-radius:12px;padding:8px 12px;background:#fff}
.stat small{display:block;color:#6b7280;font-size:.75rem}.stat strong{font-size:1.1rem}
.add strong{color:#0b7a55}.rem strong{color:#b42318}
nav{margin:16px 0;font-size:.9rem}nav a{display:inline-block;margin:0 6px 6px 0;padding:6px 12px;border:1px solid #d1d5db;border-radius:999px;color:#0b7a55;text-decoration:none;background:#fff}
.diff{background:#fff;border:1px solid #e5e7eb;border-radius:16px;padding:16px;word-wrap:break-word;overflow-wrap:anywhere}
.ctx{color:#374151}ins{background:#d1fadf;color:#05603a;text-decoration:none;border-radius:3px;padding:0 2px}
del{background:#fee4e2;color:#b42318;text-decoration:line-through;border-radius:3px;padding:0 2px}
.chg{scroll-margin-top:16px}.tag{display:inline-block;font-size:.7rem;color:#6b7280;border:1px solid #e5e7eb;border-radius:999px;padding:0 6px;margin-right:4px;vertical-align:middle}
details{display:inline}summary{display:inline;cursor:pointer;color:#6b7280;font-style:italic;list-style:none}summary::-webkit-details-marker{display:none}
details[open] summary{display:none}.gap{color:#6b7280}
.legend{font-size:.9rem;color:#4b5563}.note{background:#fff7e6;border:1px solid #f5c46b;border-radius:12px;padding:10px 12px;font-size:.9rem}
footer{margin-top:32px;color:#6b7280;font-size:.8rem}
@media print{nav,summary{display:none}details{display:inline}details>*{display:inline}}
`;

/** Relatório HTML autocontido (sem scripts, sem recursos externos). */
export function buildHtmlReport(cmp: Comparison, view: ViewItem[], meta: ReportMeta): string {
  const s = cmp.stats;
  const e = escapeHtml;
  const pages = changesByPage(view);
  const parts: string[] = [];
  for (const v of view) {
    const sp = v.glue ? "" : " ";
    if (v.type === "context") parts.push(`${sp}<span class="ctx">${e(v.text)}</span>`);
    else if (v.type === "gap")
      parts.push(
        `${sp}<details class="gap"><summary>[… ${e(plural(v.words, "palavra sem mudança", "palavras sem mudança"))} …]</summary>${e(v.text)}</details>`,
      );
    else {
      const del = v.removed ? `<del title="Removido do original">${e(v.removed)}</del>` : "";
      const ins = v.added ? `<ins title="Adicionado na nova versão">${e(v.added)}</ins>` : "";
      parts.push(
        `${sp}<span class="chg" id="mudanca-${v.id}"><span class="tag">#${v.id} · pág. ${v.pageB}</span>${del}${del && ins ? " " : ""}${ins}</span>`,
      );
    }
  }
  const title = `Comparação: ${meta.nameA} × ${meta.nameB}`;
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${e(title)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
<h1>Comparação de PDF</h1>
<p class="meta">Original: <b>${e(meta.nameA)}</b> (${e(plural(s.pagesA, "página", "páginas"))})<br>Nova versão: <b>${e(meta.nameB)}</b> (${e(plural(s.pagesB, "página", "páginas"))})<br>Gerado em ${e(dateText(meta.date ?? new Date()))}</p>
<p>${e(summarySentence(cmp))}</p>
<div class="stats">
<div class="stat add"><small>Palavras adicionadas</small><strong>${nf(s.added)}</strong></div>
<div class="stat rem"><small>Palavras removidas</small><strong>${nf(s.removed)}</strong></div>
<div class="stat"><small>Trechos alterados</small><strong>${nf(s.changes)}</strong></div>
<div class="stat"><small>Páginas com mudanças</small><strong>${nf(s.changedPagesB.length)}</strong></div>
</div>
${
  s.identical
    ? ""
    : `<nav aria-label="Páginas com mudanças">${pages
        .map((p) => `<a href="#mudanca-${p.firstId}">Pág. ${p.page} (${p.count})</a>`)
        .join("")}</nav>
<p class="legend"><del>texto removido</del> <ins>texto adicionado</ins> — trechos sem mudança aparecem recolhidos; clique para expandir.</p>
${s.timedOut ? `<p class="note">Os documentos são muito diferentes: alguns trechos foram marcados como removidos e adicionados por inteiro.</p>` : ""}
<div class="diff">${parts.join("").trim()}</div>`
}
<footer>Relatório gerado por ${e(BRAND.name)} (${e(BRAND.primaryDomain)}). A comparação considera apenas o texto selecionável dos PDFs, sem formatação ou imagens.</footer>
</main>
</body>
</html>
`;
}
