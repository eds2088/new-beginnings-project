import { describe, expect, it } from "vitest";
import { buildView, compareDocuments } from "@/engine/diff";
import {
  buildHtmlReport,
  buildTextReport,
  changesByPage,
  escapeHtml,
  summarySentence,
} from "@/engine/diff-report";
import { BRAND } from "@/config/brand";

const date = new Date(2026, 10, 24, 15, 30);

describe("diff reports", () => {
  const a = ["Cláusula 1: o aluguel é R$ 1.500,00.", "Cláusula 2: prazo de 12 meses.", "Fim."];
  const b = [
    "Cláusula 1: o aluguel é R$ 1.750,00.",
    "Cláusula 2: prazo de 30 meses, renovável.",
    "Fim.",
  ];
  const cmp = compareDocuments(a, b);
  const view = buildView(cmp);

  it("summarizes counts and pages", () => {
    expect(summarySentence(cmp)).toBe(
      "3 trechos alterados: 3 palavras adicionadas e 2 palavras removidas, em 2 páginas da nova versão.",
    );
    expect(changesByPage(view)).toEqual([
      { page: 1, count: 1, firstId: 1 },
      { page: 2, count: 2, firstId: 2 },
    ]);
    expect(summarySentence(compareDocuments(["x"], ["x"]))).toMatch(/mesmo texto/);
  });

  it("text report lists every change with pages", () => {
    const t = buildTextReport(cmp, view, {
      nameA: "contrato v1.pdf",
      nameB: "contrato v2.pdf",
      date,
    });
    expect(t).toContain("Original:     contrato v1.pdf (3 páginas, ");
    expect(t).toContain(`por ${BRAND.name}`);
    expect(t).toContain(
      "#1 — página 1 da nova versão (página 1 do original)\n  [- 1.500,00 -]\n  {+ 1.750,00 +}",
    );
    expect(t).toContain(
      "#2 — página 2 da nova versão (página 2 do original)\n  [- 12 -]\n  {+ 30 +}",
    );
    expect(t).toContain("#3 — página 2 da nova versão (página 2 do original)\n  {+ , renovável +}");
    expect(t).toContain("Páginas com mudanças (nova versão): 1, 2");
  });

  it("HTML report is self-contained, navigable and escapes document text (no XSS)", () => {
    const evil = compareDocuments(
      ['Texto <script>alert("x")</script> & "aspas"'],
      ["Texto <img src=x onerror=alert(1)> & 'aspas'"],
    );
    const html = buildHtmlReport(evil, buildView(evil), {
      nameA: '<b onmouseover="x">a.pdf',
      nameB: "b.pdf",
      date,
    });
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b onmouseover");
    // nenhum atributo de evento dentro de uma tag de verdade
    expect(html).not.toMatch(/<[^>]*\bon(error|mouseover)=/);
    expect(html).toContain("&lt;");
    expect(html).toContain("&quot;");
    expect(html).toContain("&lt;b onmouseover=&quot;x&quot;&gt;a.pdf");
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/<link|src=["']http/);

    const ok = buildHtmlReport(cmp, view, { nameA: "v1.pdf", nameB: "v2.pdf", date });
    expect(ok).toContain('<a href="#mudanca-1">Pág. 1 (1)</a><a href="#mudanca-2">Pág. 2 (2)</a>');
    expect(ok).toContain(
      '<del title="Removido do original">1.500,00</del> <ins title="Adicionado na nova versão">1.750,00</ins>',
    );
    expect(ok).toContain('id="mudanca-2"');
    expect(ok).toContain(BRAND.name);
  });

  it("escapeHtml covers all special characters", () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;",
    );
  });

  it("identical documents produce a report without a diff body", () => {
    const same = compareDocuments(["igual"], ["igual"]);
    const html = buildHtmlReport(same, buildView(same), { nameA: "a", nameB: "b", date });
    expect(html).toContain("exatamente o mesmo texto");
    expect(html).not.toContain('class="diff"');
    expect(buildTextReport(same, [], { nameA: "a", nameB: "b", date })).not.toContain("#1");
  });
});
