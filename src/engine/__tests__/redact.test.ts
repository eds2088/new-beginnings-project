import { describe, expect, it } from "vitest";
import { PDFDocument, PDFName, StandardFonts, degrees, rgb } from "pdf-lib";
import { zlibSync } from "fflate";
import {
  DEFAULT_DETECT,
  applyRedaction,
  boxToPixels,
  buildPageLayout,
  clampBox,
  detectSensitive,
  findMatches,
  fold,
  isValidCnpj,
  isValidCpf,
  itemSubRect,
  luhnValid,
  parseTerms,
  rectToView,
  rectsForRange,
  toTextItems,
  verificationKey,
  verifyRedaction,
  type DetectOptions,
  type PageTextLike,
  type RawTextItem,
  type TextItemLike,
} from "@/engine/redact";
import { encryptPdf } from "@/engine/qpdf";
import { STD_FONTS } from "../../../tests/unit/helpers";

const ALL: DetectOptions = { ...DEFAULT_DETECT, cep: true, rg: true, cpfOnlyValid: true };
const kinds = (text: string, o: DetectOptions = ALL) =>
  detectSensitive(text, o).map((d) => [d.kind, d.value]);

// ───────────────────────── fixtures ─────────────────────────

async function pdfjsPages(bytes: Uint8Array) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: bytes.slice(), standardFontDataUrl: STD_FONTS });
  const doc = await task.promise;
  const pages: (PageTextLike & { view: number[]; size: [number, number] })[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const raw = tc.items.filter((it): it is RawTextItem & (typeof tc.items)[number] => "str" in it);
    pages.push({
      page: i,
      items: toTextItems(raw as RawTextItem[]),
      view: vp.transform,
      size: [vp.width, vp.height],
    });
  }
  await task.destroy();
  return pages;
}

const pageText = (p: PageTextLike) => buildPageLayout(p.items).text;

/** PNG RGB sólido (codificador mínimo para os testes). */
function solidPng(w: number, h: number, [r, g, b]: [number, number, number]): Uint8Array {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Uint8Array) => {
    let c = 0xffffffff;
    for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    out.set(new TextEncoder().encode(type), 4);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc(out.subarray(4, 8 + data.length)));
    return out;
  };
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const raw = new Uint8Array((w * 3 + 1) * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) raw.set([r, g, b], y * (w * 3 + 1) + 1 + x * 3);
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlibSync(raw)),
    chunk("IEND", new Uint8Array()),
  ];
  const total = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    total.set(p, o);
    o += p.length;
  }
  return total;
}

/** 2 páginas: a 1ª com CPF/e-mail/telefone; a 2ª só com texto comum. Metadados, anexo, JS e link. */
async function sensitivePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.setTitle("Ficha cadastral de João");
  doc.setAuthor("Maria Conceição");
  doc.setSubject("CPF 529.982.247-25");
  const p1 = doc.addPage([595, 842]);
  p1.drawText("Nome: Joao da Silva", { x: 72, y: 760, size: 14, font });
  p1.drawText("CPF: 529.982.247-25", { x: 72, y: 730, size: 14, font });
  p1.drawText("E-mail: joao.silva@exemplo.com.br", { x: 72, y: 700, size: 14, font });
  p1.drawText("Telefone: (11) 98765-4321", { x: 72, y: 670, size: 14, font });
  p1.drawText("Texto comum que tambem some", { x: 72, y: 600, size: 14, font });
  const p2 = doc.addPage([595, 842]);
  p2.drawText("Clausula segunda: sem dados pessoais.", { x: 72, y: 760, size: 14, font });
  // link da página 2 para a página 1 (deve continuar funcionando)
  const link = doc.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [72, 740, 300, 780],
    Border: [0, 0, 0],
    Dest: [p1.ref, PDFName.of("Fit")],
  });
  p2.node.set(PDFName.of("Annots"), doc.context.obj([doc.context.register(link)]));
  // anotação na página 1 (com o CPF no comentário)
  const note = doc.context.obj({
    Type: "Annot",
    Subtype: "Text",
    Rect: [400, 700, 420, 720],
    Contents: "CPF do cliente 529.982.247-25",
  });
  p1.node.set(PDFName.of("Annots"), doc.context.obj([doc.context.register(note)]));
  await doc.attach(new TextEncoder().encode("cpf;529.982.247-25"), "dados.csv", {
    mimeType: "text/csv",
  });
  doc.addJavaScript("hello", "app.alert('oi');");
  return doc.save();
}

// ───────────────────────── validadores ─────────────────────────

describe("validadores", () => {
  it("CPF: dígitos verificadores", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("52998224725")).toBe(true);
    expect(isValidCpf("111.444.777-35")).toBe(true);
    expect(isValidCpf("529.982.247-24")).toBe(false);
    expect(isValidCpf("123.456.789-00")).toBe(false);
    expect(isValidCpf("111.111.111-11")).toBe(false); // sequência repetida
    expect(isValidCpf("5299822472")).toBe(false);
    expect(isValidCpf("")).toBe(false);
  });

  it("CNPJ: numérico e alfanumérico", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11222333000181")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-82")).toBe(false);
    expect(isValidCnpj("00.000.000/0000-00")).toBe(false);
    expect(isValidCnpj("12.ABC.345/01DE-35")).toBe(true);
    expect(isValidCnpj("12.ABC.345/01DE-36")).toBe(false);
    expect(isValidCnpj("1122233300018")).toBe(false);
  });

  it("Luhn", () => {
    expect(luhnValid("4111 1111 1111 1111")).toBe(true);
    expect(luhnValid("5500-0000-0000-0004")).toBe(true);
    expect(luhnValid("378282246310005")).toBe(true);
    expect(luhnValid("4111 1111 1111 1112")).toBe(false);
    expect(luhnValid("1")).toBe(false);
  });
});

// ───────────────────────── detecção ─────────────────────────

describe("detectSensitive", () => {
  it("CPF formatado e cru; opção apenas válidos", () => {
    const t = "CPF 529.982.247-25, cru 52998224725, errado 123.456.789-00";
    expect(kinds(t)).toEqual([
      ["cpf", "529.982.247-25"],
      ["cpf", "52998224725"],
    ]);
    const all = detectSensitive(t, { ...ALL, cpfOnlyValid: false });
    expect(all.map((d) => [d.value, d.valid])).toEqual([
      ["529.982.247-25", true],
      ["52998224725", true],
      ["123.456.789-00", false],
    ]);
    // não pega parte de um número maior
    expect(kinds("protocolo 152998224725999", { ...ALL, card: false })).toEqual([]);
  });

  it("CNPJ válido (inclusive alfanumérico) e inválido", () => {
    expect(kinds("CNPJ 11.222.333/0001-81 e 11.222.333/0001-82")).toEqual([
      ["cnpj", "11.222.333/0001-81"],
    ]);
    expect(kinds("novo CNPJ 12.ABC.345/01DE-35")).toEqual([["cnpj", "12.ABC.345/01DE-35"]]);
    // palavras em maiúsculas não viram CNPJ alfanumérico
    expect(kinds("CONTRATANTEABC12", { ...ALL })).toEqual([]);
  });

  it("e-mails (inclusive com acento) sem engolir pontuação", () => {
    expect(kinds("Contato: joão.silva@empresa.com.br, ou suporte+nf@site.io.")).toEqual([
      ["email", "joão.silva@empresa.com.br"],
      ["email", "suporte+nf@site.io"],
    ]);
    expect(kinds("arroba solta @ e nome@semdominio")).toEqual([]);
  });

  it("telefones BR: fixo, celular, com/sem DDD, +55", () => {
    const t =
      "(11) 98765-4321; 11 3456-7890; +55 11 91234-5678; +55 (21) 2345-6789; 98765-4321; (11)987654321; 0xx";
    expect(kinds(t, { ...ALL, cpf: false }).map(([, v]) => v)).toEqual([
      "(11) 98765-4321",
      "11 3456-7890",
      "+55 11 91234-5678",
      "+55 (21) 2345-6789",
      "98765-4321",
      "(11)987654321",
    ]);
  });

  it("evita falsos positivos comuns: anos, valores, datas, número de cartão inválido", () => {
    expect(
      kinds("Vigência 2024-2025, valor R$ 1.234,56, data 12/03/2024, pedido 12345678"),
    ).toEqual([]);
    expect(kinds("cartão 1234 5678 9012 3456")).toEqual([]);
  });

  it("cartão de crédito com Luhn", () => {
    expect(kinds("Cartão 4111 1111 1111 1111 e 5500-0000-0000-0004")).toEqual([
      ["card", "4111 1111 1111 1111"],
      ["card", "5500-0000-0000-0004"],
    ]);
  });

  it("CEP e RG (formatos comuns)", () => {
    expect(kinds("CEP 01310-100, CEP: 04538133 e 01.310-100", { ...ALL, phone: false })).toEqual([
      ["cep", "01310-100"],
      ["cep", "04538133"],
      ["cep", "01.310-100"],
    ]);
    expect(kinds("RG: 12.345.678-9; RG nº MG-12.345.678", { ...ALL, phone: false })).toEqual([
      ["rg", "12.345.678-9"],
      ["rg", "MG-12.345.678"],
    ]);
    // desligados: nada
    expect(kinds("CEP 01310-100", { ...ALL, cep: false })).toEqual([]);
  });

  it("termos personalizados sem diferenciar acentos e maiúsculas", () => {
    const o = { ...ALL, terms: parseTerms("João da Silva, Rua Açaí,  , joao da silva") };
    expect(o.terms).toEqual(["João da Silva", "Rua Açaí"]);
    expect(kinds("Contrato com JOAO DA  SILVA, rua acai 10 e Joãozinho", o)).toEqual([
      ["custom", "JOAO DA  SILVA"],
      ["custom", "rua acai"],
    ]);
  });

  it("texto vazio e opções desligadas", () => {
    expect(detectSensitive("", ALL)).toEqual([]);
    const none: DetectOptions = {
      cpf: false,
      cpfOnlyValid: true,
      cnpj: false,
      email: false,
      phone: false,
      cep: false,
      rg: false,
      card: false,
      terms: [],
    };
    expect(detectSensitive("529.982.247-25 a@b.com", none)).toEqual([]);
  });

  it("fold mantém o mapa de índices", () => {
    const f = fold("Ação  Ç");
    expect(f.text).toBe("acao c");
    expect(f.start[5]).toBe(6);
  });
});

// ───────────────────────── caixas ─────────────────────────

describe("caixas e layout", () => {
  const item = (str: string, x: number, y = 700, size = 10): TextItemLike => ({
    str,
    x,
    y,
    width: str.length * size * 0.5,
    height: size,
  });

  it("junta itens quebrados e mapeia índices", () => {
    const items = [
      item("CPF: 529.982.", 72),
      item("247-25", 72 + 13 * 5),
      item("Linha 2", 72, 680),
    ];
    const layout = buildPageLayout(items);
    expect(layout.text).toBe("CPF: 529.982.247-25\nLinha 2");
    const [d] = detectSensitive(layout.text, ALL);
    expect(d.value).toBe("529.982.247-25");
    const rects = rectsForRange(items, layout, d.start, d.end);
    expect(rects).toHaveLength(2); // atravessa dois itens
    // 1º retângulo começa perto do "5" (índice 5 do item) e vai até o fim do item
    expect(rects[0].x0).toBeLessThan(72 + 5 * 5);
    expect(rects[0].x0).toBeGreaterThan(72 + 4 * 5 - 5);
    expect(rects[0].x1).toBeGreaterThanOrEqual(72 + 13 * 5);
    expect(rects[1].x1).toBeGreaterThanOrEqual(72 + 13 * 5 + 6 * 5);
    // altura: da descendente até acima do topo da letra
    expect(rects[0].y0).toBeLessThan(700 - 2);
    expect(rects[0].y1).toBeGreaterThan(710);
  });

  it("subtrecho proporcional com folga e texto girado 90°", () => {
    const it = item("abcdefghij", 100, 100);
    const r = itemSubRect(it, 2, 4, { pad: 0 });
    // 5 pt por caractere: [10, 20] + meio caractere de cada lado
    expect(r.x0).toBeCloseTo(100 + 7.5);
    expect(r.x1).toBeCloseTo(100 + 22.5);
    const rotated = itemSubRect({ ...it, dir: [0, 1] }, 0, 10, { pad: 0 });
    expect(rotated.y1 - rotated.y0).toBeGreaterThan(rotated.x1 - rotated.x0);
    expect(rotated.y0).toBeCloseTo(100);
  });

  it("converte para pontos visuais (viewport) e para pixels", () => {
    // página 595x842 sem rotação: viewport [1,0,0,-1,0,842]
    const v = rectToView({ x0: 72, y0: 700, x1: 172, y1: 714 }, [1, 0, 0, -1, 0, 842]);
    expect(v).toEqual({ x: 72, y: 128, w: 100, h: 14 });
    // página girada 90°: viewport [0,1,1,0,0,0]
    const r = rectToView({ x0: 10, y0: 20, x1: 30, y1: 25 }, [0, 1, 1, 0, 0, 0]);
    expect(r).toEqual({ x: 20, y: 10, w: 5, h: 20 });
    expect(clampBox({ x: -5, y: 10, w: 20, h: -5 }, 100, 100)).toEqual({ x: 0, y: 5, w: 15, h: 5 });
    expect(clampBox({ x: 200, y: 10, w: 20, h: 5 }, 100, 100)).toBeNull();
    const px = boxToPixels({ x: 10.2, y: 10.7, w: 5, h: 5 }, 200 / 72, 200 / 72);
    expect(px.x).toBe(28);
    expect(px.x + px.w).toBeGreaterThanOrEqual(Math.ceil(15.2 * (200 / 72)));
  });

  it("toTextItems lê a direção da matriz do pdf.js", () => {
    const [a, b] = toTextItems([
      { str: "x", transform: [12, 0, 0, 12, 50, 60], width: 6, height: 12 },
      { str: "y", transform: [0, 12, -12, 0, 50, 60], width: 6, height: 0 },
    ]);
    expect(a).toMatchObject({ x: 50, y: 60, dir: [1, 0], height: 12 });
    expect(b.dir![0]).toBeCloseTo(0);
    expect(b.dir![1]).toBeCloseTo(1);
    expect(b.height).toBe(12);
  });
});

// ───────────────────────── verificação ─────────────────────────

describe("verifyRedaction", () => {
  it("passa quando nada sobra e falha quando sobra", () => {
    const redacted = [
      { kind: "cpf" as const, value: "529.982.247-25" },
      { kind: "email" as const, value: "Joao@Exemplo.com" },
    ];
    const ok = verifyRedaction({
      pageTexts: ["", "Texto normal"],
      redactedPages: [1],
      redacted,
    });
    expect(ok).toMatchObject({ ok: true, checked: 2, leftovers: [], pagesWithText: [] });

    // o CPF reaparece sem pontuação e o e-mail em maiúsculas na página 2
    const bad = verifyRedaction({
      pageTexts: ["", "cpf 529 982 247 25 e JOAO@EXEMPLO.COM"],
      redactedPages: [1],
      redacted,
    });
    expect(bad.ok).toBe(false);
    expect(bad.leftovers.map((l) => [l.kind, l.pages])).toEqual([
      ["cpf", [2]],
      ["email", [2]],
    ]);

    // página tarjada ainda com texto
    const txt = verifyRedaction({ pageTexts: ["sobrou"], redactedPages: [1], redacted: [] });
    expect(txt).toMatchObject({ ok: false, pagesWithText: [1] });
  });

  it("aceita ocorrências que o usuário decidiu manter", () => {
    const r = verifyRedaction({
      pageTexts: ["", "Suporte: contato@empresa.com"],
      redactedPages: [1],
      redacted: [{ kind: "email", value: "contato@empresa.com" }],
      kept: [{ kind: "email", value: "contato@empresa.com" }],
    });
    expect(r.ok).toBe(true);
    expect(verificationKey("phone", "(11) 98765-4321")).toBe("11987654321");
  });
});

// ───────────────────────── aplicar no PDF ─────────────────────────

describe("applyRedaction (de ponta a ponta no Node)", () => {
  it("detecta, troca a página tarjada por imagem, limpa o documento e passa na verificação", async () => {
    const bytes = await sensitivePdf();
    const pages = await pdfjsPages(bytes);
    const matches = findMatches(pages, { ...DEFAULT_DETECT, terms: ["João da Silva"] });
    expect(matches.map((m) => [m.page, m.kind, m.value])).toEqual([
      [1, "custom", "Joao da Silva"],
      [1, "cpf", "529.982.247-25"],
      [1, "email", "joao.silva@exemplo.com.br"],
      [1, "phone", "(11) 98765-4321"],
    ]);
    // a caixa do CPF fica na linha y=730 e começa depois de "CPF: "
    const cpf = matches.find((m) => m.kind === "cpf")!;
    const view = rectToView(cpf.rects[0], pages[0].view);
    expect(view.y).toBeLessThan(842 - 730);
    expect(view.y + view.h).toBeGreaterThan(842 - 730);
    expect(view.x).toBeGreaterThan(72 + 20);

    const [w, h] = pages[0].size;
    const out = await applyRedaction(bytes, [
      { index: 0, image: solidPng(60, 85, [0, 0, 0]), format: "png", width: w, height: h },
    ]);
    expect(out.pages).toBe(2);
    expect(out.redactedPages).toEqual([1]);
    expect(out.removed).toMatchObject({ metadata: true, attachments: 1, annotations: 1 });
    expect(out.removed.javascript).toBeGreaterThanOrEqual(1);

    const after = await pdfjsPages(out.bytes);
    expect(after.map(pageText)).toEqual(["", "Clausula segunda: sem dados pessoais."]);
    const report = verifyRedaction({
      pageTexts: after.map(pageText),
      redactedPages: out.redactedPages,
      redacted: matches,
    });
    expect(report.ok).toBe(true);

    // os bytes não guardam nada do conteúdo removido (nem em metadados, anexos ou JS)
    const raw = Buffer.from(out.bytes).toString("latin1");
    expect(raw).not.toMatch(/529\.982|52998224725|exemplo\.com|Concei|JavaScript|EmbeddedFile/);
    const doc = await PDFDocument.load(out.bytes, { updateMetadata: false });
    expect(doc.getTitle()).toBeUndefined();
    expect(doc.getAuthor()).toBeUndefined();
    expect(doc.catalog.get(PDFName.of("Metadata"))).toBeUndefined();
    expect(doc.catalog.get(PDFName.of("Names"))).toBeUndefined();
    // página 1 virou só uma imagem do mesmo tamanho; página 2 mantém o link para a página 1
    expect(doc.getPage(0).getSize()).toEqual({ width: 595, height: 842 });
    const annots = doc.getPage(1).node.Annots();
    expect(annots?.size()).toBe(1);
    const link = doc.context.lookup(annots!.get(0)) as import("pdf-lib").PDFDict;
    const dest = doc.context.lookup(link.get(PDFName.of("Dest"))) as import("pdf-lib").PDFArray;
    expect(dest.get(0).toString()).toBe(doc.getPage(0).ref.toString());
    expect(doc.getPage(0).node.Annots()?.size() ?? 0).toBe(0);
  });

  it("acentos e ç no texto, página girada e 200 páginas", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (let i = 1; i <= 200; i++) {
      const p = doc.addPage([400, 300]);
      p.drawText(i % 50 === 0 ? `Ação nº ${i}: CPF 111.444.777-35` : `Página ${i} – coração`, {
        x: 20,
        y: 250,
        size: 12,
        font,
        color: rgb(0, 0, 0),
      });
      if (i === 100) p.setRotation(degrees(90));
    }
    const bytes = await doc.save();
    const pages = await pdfjsPages(bytes);
    const m = findMatches(pages, { ...DEFAULT_DETECT, terms: ["coracao"] });
    expect(m.filter((x) => x.kind === "cpf").map((x) => x.page)).toEqual([50, 100, 150, 200]);
    expect(m.filter((x) => x.kind === "custom")).toHaveLength(196);
    // a caixa da página girada continua dentro da página visual (300x400)
    const rot = m.find((x) => x.page === 100)!;
    const p100 = pages[99];
    expect(p100.size).toEqual([300, 400]);
    const v = rectToView(rot.rects[0], p100.view);
    expect(v.x).toBeGreaterThanOrEqual(0);
    expect(v.x + v.w).toBeLessThanOrEqual(300);
    expect(v.h).toBeGreaterThan(v.w); // texto vertical na tela

    const cpfPages = [49, 99, 149, 199];
    const out = await applyRedaction(
      bytes,
      cpfPages.map((index) => ({
        index,
        image: solidPng(10, 10, [0, 0, 0]),
        format: "png" as const,
        width: pages[index].size[0],
        height: pages[index].size[1],
      })),
    );
    const outDoc = await PDFDocument.load(out.bytes);
    expect(outDoc.getPageCount()).toBe(200);
    expect(outDoc.getPage(99).getRotation().angle).toBe(0);
    expect(outDoc.getPage(99).getSize()).toEqual({ width: 300, height: 400 });
    const after = await pdfjsPages(out.bytes);
    expect(pageText(after[0])).toBe("Página 1 – coração");
    const report = verifyRedaction({
      pageTexts: after.map(pageText),
      redactedPages: out.redactedPages,
      redacted: m.filter((x) => x.kind === "cpf"),
    });
    expect(report).toMatchObject({ ok: true, checked: 1 });
  }, 120_000);

  it("recusa PDF criptografado, vazio, inválido e página fora do documento", async () => {
    const bytes = await sensitivePdf();
    const enc = await encryptPdf(bytes, { userPassword: "1234" });
    await expect(applyRedaction(enc, [])).rejects.toMatchObject({ code: "ENCRYPTED_PDF" });
    await expect(applyRedaction(new Uint8Array(), [])).rejects.toMatchObject({
      code: "EMPTY_FILE",
    });
    await expect(applyRedaction(new TextEncoder().encode("oi"), [])).rejects.toMatchObject({
      code: "NOT_PDF",
    });
    await expect(
      applyRedaction(bytes, [
        { index: 5, image: solidPng(2, 2, [0, 0, 0]), format: "png", width: 10, height: 10 },
      ]),
    ).rejects.toMatchObject({ code: "BAD_PAGE" });
  });
});
