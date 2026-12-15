import { describe, expect, it } from "vitest";
import { buildView, compareDocuments, diffInts, tokenizePages } from "@/engine/diff";

function changes(pagesA: string[], pagesB: string[], opts = {}) {
  const cmp = compareDocuments(pagesA, pagesB, opts);
  return buildView(cmp).filter((v) => v.type === "change") as Extract<
    ReturnType<typeof buildView>[number],
    { type: "change" }
  >[];
}

describe("diffInts", () => {
  it("finds the minimal edit script on small integer sequences", () => {
    const a = Int32Array.from([1, 2, 3, 4, 5]);
    const b = Int32Array.from([1, 3, 4, 9, 5]);
    const { parts } = diffInts(a, b);
    const ops = parts.map((p) => `${p.op}:${p.aEnd - p.aStart}/${p.bEnd - p.bStart}`);
    expect(ops).toEqual(["equal:1/1", "delete:1/0", "equal:2/2", "insert:0/1", "equal:1/1"]);
  });

  it("handles empty inputs", () => {
    expect(diffInts(new Int32Array(), new Int32Array()).parts).toEqual([]);
    const ins = diffInts(new Int32Array(), Int32Array.from([1, 2])).parts;
    expect(ins).toEqual([{ op: "insert", aStart: 0, aEnd: 0, bStart: 0, bEnd: 2 }]);
    const del = diffInts(Int32Array.from([1, 2]), new Int32Array()).parts;
    expect(del).toEqual([{ op: "delete", aStart: 0, aEnd: 2, bStart: 0, bEnd: 0 }]);
  });
});

describe("compareDocuments", () => {
  it("reports identical documents", () => {
    const cmp = compareDocuments(["Olá mundo", "Página dois"], ["Olá mundo", "Página dois"]);
    expect(cmp.stats.identical).toBe(true);
    expect(cmp.stats.added).toBe(0);
    expect(cmp.stats.removed).toBe(0);
    expect(cmp.stats.changedPagesB).toEqual([]);
    expect(buildView(cmp)).toEqual([]);
  });

  it("detects insertions, deletions and replacements at word level", () => {
    const a = ["O prazo de entrega é de 30 dias corridos após a assinatura."];
    const b = ["O prazo de entrega é de 45 dias úteis após a assinatura do contrato."];
    const ch = changes(a, b);
    const cmp = compareDocuments(a, b);
    expect(ch.map((c) => [c.removed, c.added])).toEqual([
      ["30", "45"],
      ["corridos", "úteis"],
      ["", "do contrato"],
    ]);
    // pontuação fica colada: "assinatura." → "assinatura do contrato." é só uma inserção
    expect(cmp.stats.added).toBe(4);
    expect(cmp.stats.removed).toBe(2);
    expect(cmp.stats.changedPagesB).toEqual([1]);
  });

  it("pure insertion and pure deletion", () => {
    const ins = changes(["Cláusula primeira."], ["Cláusula primeira. Cláusula segunda nova."]);
    expect(ins).toHaveLength(1);
    expect(ins[0].removed).toBe("");
    expect(ins[0].added).toBe("Cláusula segunda nova.");
    const del = changes(["Texto com multa de 2% ao mês."], ["Texto ao mês."]);
    expect(del).toHaveLength(1);
    expect(del[0].removed).toBe("com multa de 2%");
    expect(del[0].removedWords).toBe(4);
    const money = changes(
      ["Valor: R$ 1.500,00 em 10/11/2026."],
      ["Valor: R$ 1.750,00 em 10/11/2026."],
    );
    expect(money.map((c) => [c.removed, c.added])).toEqual([["1.500,00", "1.750,00"]]);
    expect(del[0].added).toBe("");
  });

  it("treats accents and ç as real differences and normalizes Unicode forms", () => {
    const nfd = "ação".normalize("NFD");
    const same = compareDocuments([`Contratação ${nfd}`], ["Contratação ação"]);
    expect(same.stats.identical).toBe(true);
    const ch = changes(["A cessão do crédito"], ["A sessão do crédito"]);
    expect(ch.map((c) => [c.removed, c.added])).toEqual([["cessão", "sessão"]]);
  });

  it("can ignore case and page-number lines", () => {
    expect(
      compareDocuments(["Termo DE Acordo"], ["termo de acordo"], { ignoreCase: true }).stats
        .identical,
    ).toBe(true);
    expect(compareDocuments(["Termo de acordo"], ["termo de acordo"]).stats.identical).toBe(false);
    const cmp = compareDocuments(
      ["Texto A\n1", "Texto B\nPágina 2 de 9"],
      ["Texto A\n- 1 -", "Texto B\n2"],
      {
        ignorePageNumbers: true,
      },
    );
    expect(cmp.stats.identical).toBe(true);
  });

  it("tracks the page of each change in both documents", () => {
    const a = ["intro igual", "parágrafo antigo aqui", "final igual"];
    const b = ["intro igual", "final igual", "parágrafo novo aqui"];
    const cmp = compareDocuments(a, b);
    expect(cmp.stats.changedPagesA).toContain(2);
    expect(cmp.stats.changedPagesB).toContain(3);
    const tok = tokenizePages(["um dois", "três"]);
    expect(tok.words.map((w) => w.page)).toEqual([1, 1, 2]);
  });

  it("splits a change that spans pages of the new version, one per page", () => {
    const cmp = compareDocuments(["Assinaturas antigas"], ["Assinaturas novas", "Anexo I novo"]);
    const ch = buildView(cmp).filter((v) => v.type === "change") as {
      pageB: number;
      removed: string;
      added: string;
    }[];
    expect(ch.map((c) => [c.pageB, c.removed, c.added])).toEqual([
      [1, "antigas", "novas"],
      [2, "", "Anexo I novo"],
    ]);
    expect(cmp.stats.changedPagesB).toEqual([1, 2]);
    expect(cmp.stats.changes).toBe(2);
  });

  it("collapses long unchanged context into gaps", () => {
    const filler = Array.from({ length: 200 }, (_, i) => `palavra${i}`).join(" ");
    const cmp = compareDocuments([`${filler} antigo ${filler}`], [`${filler} novo ${filler}`]);
    const view = buildView(cmp, 5);
    const types = view.map((v) => v.type);
    expect(types).toEqual(["gap", "context", "change", "context", "gap"]);
    const gap = view[0] as { type: "gap"; words: number };
    expect(gap.words).toBe(195);
  });

  it("handles empty documents on either side", () => {
    const cmp = compareDocuments([""], ["agora tem texto"]);
    expect(cmp.stats.added).toBe(3);
    expect(cmp.stats.removed).toBe(0);
    const cmp2 = compareDocuments(["tinha texto"], ["", ""]);
    expect(cmp2.stats.removed).toBe(2);
    expect(cmp2.stats.pagesB).toBe(2);
  });

  it("compares ~50k-word documents with scattered edits in under 2 seconds", () => {
    const vocab = [
      "contrato",
      "cláusula",
      "prestação",
      "serviço",
      "pagamento",
      "ação",
      "prazo",
      "multa",
      "rescisão",
      "foro",
    ];
    let seed = 7;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed;
    };
    const pagesA: string[] = [];
    for (let p = 0; p < 150; p++) {
      const lines: string[] = [];
      for (let l = 0; l < 30; l++) {
        const words: string[] = [];
        for (let w = 0; w < 11; w++) words.push(`${vocab[rnd() % vocab.length]}${rnd() % 50}`);
        lines.push(words.join(" "));
      }
      pagesA.push(lines.join("\n"));
    }
    // 60 edições espalhadas
    const pagesB = pagesA.map((t, i) =>
      i % 5 === 0 ? t.replace(/\n/, " INSERIDO agora\n").replace(/prazo\d+/, "PRAZO-NOVO") : t,
    );
    pagesB.splice(40, 1); // página inteira removida
    const t0 = performance.now();
    const cmp = compareDocuments(pagesA, pagesB);
    const ms = performance.now() - t0;
    expect(cmp.stats.wordsA).toBeGreaterThan(49_000);
    expect(ms).toBeLessThan(2000);
    expect(cmp.stats.timedOut).toBe(false);
    expect(cmp.stats.removed).toBeGreaterThanOrEqual(330);
    expect(cmp.stats.added).toBeGreaterThanOrEqual(60);
  });

  it("completely different large documents finish quickly (timeout fallback)", () => {
    const a = [Array.from({ length: 20_000 }, (_, i) => `a${i}`).join(" ")];
    const b = [Array.from({ length: 20_000 }, (_, i) => `b${i}`).join(" ")];
    const t0 = performance.now();
    const cmp = compareDocuments(a, b, { timeoutMs: 1500 });
    expect(performance.now() - t0).toBeLessThan(4000);
    expect(cmp.stats.added).toBe(20_000);
    expect(cmp.stats.removed).toBe(20_000);
  });
});
