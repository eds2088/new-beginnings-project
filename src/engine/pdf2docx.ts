/**
 * PDF → Word (DOCX) local. Recebe o layout de texto extraído pelo pdf.js (ver pdf-layout.ts)
 * e reconstrói o documento: linhas → parágrafos (pelos espaços verticais e recuos),
 * títulos (fonte claramente maior que o corpo → Título 1/2/3), negrito/itálico (pelo
 * nome real da fonte), listas com marcadores, alinhamento (centralizado, à direita,
 * justificado), quebras de página entre as páginas do PDF e tamanho/margens da página.
 *
 * Isomórfico: roda no navegador e no Node (Vitest). Imagens, tabelas e cabeçalhos/rodapés
 * do PDF não são recriados (ver limitações na página da ferramenta).
 */
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  PageOrientation,
  Paragraph,
  SectionType,
  Tab,
  TextRun,
  type IStylesOptions,
} from "docx";
import { BRAND } from "@/config/brand";
import { throwIfAborted } from "@/lib/errors";
import { bodySize, buildLines, type LayoutItem, type LayoutPage, type Line } from "./pdf-layout";

export interface DocRun {
  text: string;
  bold: boolean;
  italic: boolean;
  /** pontos */
  size: number;
  family: string;
  superscript?: boolean;
  /** quebra de linha (Shift+Enter) antes deste trecho */
  lineBreakBefore?: boolean;
}

export type ParaKind = "p" | "h1" | "h2" | "h3" | "bullet";
export type ParaAlign = "left" | "center" | "right" | "justify";

export interface DocPara {
  kind: ParaKind;
  runs: DocRun[];
  align: ParaAlign;
  /** recuo à esquerda (pontos) */
  indent: number;
  /** recuo da primeira linha (pontos; negativo = deslocamento/hanging) */
  firstLine: number;
  /** espaço antes (pontos) */
  spaceBefore: number;
  /** espaçamento entre linhas (1 = simples) */
  lineSpacing: number;
  /** nível da lista (marcadores) */
  level: number;
  pageBreakBefore: boolean;
  /** página de origem (1-based) */
  page: number;
}

export interface DocSection {
  width: number;
  height: number;
  margins: { top: number; right: number; bottom: number; left: number };
  paras: DocPara[];
}

export interface DocModel {
  sections: DocSection[];
  bodySize: number;
  /** tamanho (pt) de cada nível de título encontrado: [Título 1, Título 2, Título 3] */
  headingSizes: number[];
  /** fonte mais usada no corpo do texto */
  bodyFamily: string;
  stats: { paragraphs: number; headings: number; bullets: number; pages: number };
}

// ---------------------------------------------------------------------------
// Detecção
// ---------------------------------------------------------------------------

const BULLET_RE = /^\s*([•◦▪▫●○■□►▸‣⁃∙·➢➤✓✔❖→]|[-–—*](?=\s))\s*/;
const NUMBERED_RE = /^\s*(?:\d{1,3}(?:\.\d{1,3})*[.)]|[a-zA-Z][.)]|[ivxlcdmIVXLCDM]{1,6}[.)])\s+\S/;
const SENTENCE_END_RE = /[.!?:;…"”»)]$/;

function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * q)));
  return s[i];
}

function median(values: number[]): number {
  return quantile(values, 0.5);
}

function sameStyle(a: DocRun, b: Omit<DocRun, "text">): boolean {
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.size === b.size &&
    a.family === b.family &&
    !!a.superscript === !!b.superscript
  );
}

/** Converte os trechos de uma linha em "runs" com estilo (negrito, itálico, tamanho, fonte). */
export function lineRuns(line: Line): DocRun[] {
  const runs: DocRun[] = [];
  let lastEnd: number | null = null;
  for (const it of line.items) {
    let sep = "";
    if (lastEnd !== null) {
      const gap = it.x - lastEnd;
      if (gap > it.size * 2.5) sep = "\t";
      else if (gap > it.size * 0.15) sep = " ";
    }
    const superscript = it.size < line.size * 0.85 && line.y - it.y > line.size * 0.18;
    const style = {
      bold: it.bold,
      italic: it.italic,
      size: Math.round(it.size * 2) / 2,
      family: it.family,
      superscript,
    };
    const last = runs[runs.length - 1];
    if (last) {
      if (sep === " " && (/\s$/.test(last.text) || /^\s/.test(it.str))) sep = "";
      if (sep === "\t") last.text = last.text.replace(/ +$/, "");
    }
    if (last && sameStyle(last, style)) last.text += sep + it.str;
    else if (last) {
      // o espaço entre estilos diferentes fica no trecho sem destaque ("negrito" + " e outra")
      const styledLast = last.bold || last.italic || !!last.superscript;
      const styledNext = style.bold || style.italic || style.superscript;
      if (styledLast && !styledNext) runs.push({ text: sep + it.str, ...style });
      else {
        last.text += sep;
        runs.push({ text: it.str, ...style });
      }
    } else runs.push({ text: it.str, ...style });
    lastEnd = Math.max(lastEnd ?? -Infinity, it.x + it.w);
  }
  if (runs.length) {
    runs[0].text = runs[0].text.replace(/^\s+/, "");
    const l = runs[runs.length - 1];
    l.text = l.text.replace(/\s+$/, "");
  }
  return runs.filter((r) => r.text.length > 0);
}

function runsText(runs: DocRun[]): string {
  return runs.map((r) => r.text).join("");
}

/** Remove o marcador do começo dos runs. Retorna o x aproximado onde o texto começa. */
function stripBullet(line: Line, runs: DocRun[]): { runs: DocRun[]; textX: number } | null {
  const text = runsText(runs);
  const m = BULLET_RE.exec(text);
  if (!m) return null;
  // marcador "-" só conta se vier seguido de texto (e não for um número negativo)
  const rest = text.slice(m[0].length);
  if (!rest || (/^\d/.test(rest) && /[-–—]/.test(m[1]))) return null;
  let cut = m[0].length;
  const out: DocRun[] = [];
  for (const r of runs) {
    if (cut <= 0) {
      out.push(r);
      continue;
    }
    if (r.text.length <= cut) {
      cut -= r.text.length;
      continue;
    }
    out.push({ ...r, text: r.text.slice(cut) });
    cut = 0;
  }
  // início do texto: o primeiro trecho depois do marcador, se for separado
  const first = line.items[0];
  const second = line.items[1];
  const textX =
    first.str.trim().length <= 2 && second
      ? second.x
      : first.x + first.w * (m[0].length / Math.max(1, first.str.length));
  return { runs: out, textX };
}

interface LineInfo {
  line: Line;
  runs: DocRun[];
  text: string;
  kind: ParaKind;
  bullet: boolean;
  /** x onde o texto começa (depois do marcador) */
  textX: number;
  centered: boolean;
}

interface Building {
  kind: ParaKind;
  infos: LineInfo[];
  firstX: number;
  bodyX: number | null;
  bulletX: number;
  gapBefore: number;
  pageBreakBefore: boolean;
  page: number;
}

/** Monta o modelo do documento a partir do layout das páginas. */
export interface DocModelOptions {
  signal?: AbortSignal;
  /** quebra de página no Word entre as páginas do PDF (padrão: sim) */
  pageBreaks?: boolean;
}

export function buildDocModel(pages: LayoutPage[], opts: DocModelOptions = {}): DocModel {
  const B = bodySize(pages);
  const pageLines = pages.map((p) => buildLines(p.items));

  // tamanhos de título: linhas com fonte ≥ 1,2× o corpo, agrupadas por tamanho
  const bigSizes = new Set<number>();
  for (const lines of pageLines)
    for (const l of lines)
      if (l.size >= B * 1.2 && l.size - B >= 1.5) bigSizes.add(Math.round(l.size));
  const headingSizes = [...bigSizes].sort((a, b) => b - a);
  const headingKind = (size: number): ParaKind => {
    if (size < B * 1.2 || size - B < 1.5) return "p";
    const i = headingSizes.indexOf(Math.round(size));
    return i <= 0 ? "h1" : i === 1 ? "h2" : "h3";
  };

  // distância típica entre linhas (em múltiplos do tamanho da fonte)
  const ratios: number[] = [];
  for (const lines of pageLines)
    for (let i = 1; i < lines.length; i++) {
      const a = lines[i - 1];
      const b = lines[i];
      if (Math.abs(a.size - b.size) > 0.6) continue;
      const r = (b.y - a.y) / Math.max(1, b.size);
      if (r > 0.8 && r < 2.6) ratios.push(r);
    }
  const pitch = ratios.length ? Math.min(2.2, Math.max(1, median(ratios))) : 1.2;

  // família predominante no corpo
  const famCount = new Map<string, number>();
  for (const p of pages)
    for (const it of p.items)
      if (it.family && Math.abs(it.size - B) < 1)
        famCount.set(it.family, (famCount.get(it.family) ?? 0) + it.str.length);
  const bodyFamily = [...famCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";

  // níveis de lista: posições x dos marcadores, agrupadas
  const bulletXs: number[] = [];

  const sections: DocSection[] = [];
  const stats = { paragraphs: 0, headings: 0, bullets: 0, pages: pages.length };

  // grupos de páginas consecutivas do mesmo tamanho → uma seção do Word cada
  const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
  const groups: { first: number; last: number }[] = [];
  pages.forEach((p, i) => {
    const g = groups[groups.length - 1];
    const ref = g ? pages[g.first] : null;
    if (ref && Math.abs(ref.width - p.width) < 2 && Math.abs(ref.height - p.height) < 2) g.last = i;
    else groups.push({ first: i, last: i });
  });
  const pageBounds: { L: number; R: number; sec: DocSection; breakPage: boolean }[] = [];
  for (const g of groups) {
    const all: Line[] = [];
    let top = Infinity;
    let bottom = Infinity;
    for (let i = g.first; i <= g.last; i++) {
      const ls = pageLines[i];
      all.push(...ls);
      if (ls.length) {
        top = Math.min(top, ls[0].y - ls[0].size);
        const last = ls[ls.length - 1];
        bottom = Math.min(bottom, pages[i].height - last.y - last.size * 0.5);
      }
    }
    const ref = pages[g.first];
    const xs0 = all.map((l) => l.x0);
    const xs1 = all.map((l) => l.x1);
    const L = all.length === 0 ? 72 : all.length >= 20 ? quantile(xs0, 0.05) : Math.min(...xs0);
    // com poucas linhas a margem direita real fica subestimada: supõe margens simétricas
    const R = Math.max(
      all.length === 0 ? 0 : all.length >= 20 ? quantile(xs1, 0.95) : Math.max(...xs1),
      ref.width - L,
    );
    const sec: DocSection = {
      width: ref.width,
      height: ref.height,
      margins: {
        top: clamp(Number.isFinite(top) ? top : 72, 18, 108),
        bottom: clamp(Number.isFinite(bottom) ? bottom : 72, 24, 72),
        left: clamp(L, 18, 144),
        right: clamp(ref.width - R, 18, 144),
      },
      paras: [],
    };
    sections.push(sec);
    for (let i = g.first; i <= g.last; i++)
      pageBounds[i] = {
        L: Math.max(L, sec.margins.left),
        R,
        sec,
        breakPage: i > g.first && opts.pageBreaks !== false,
      };
  }

  pages.forEach((page, pi) => {
    throwIfAborted(opts.signal);
    const lines = pageLines[pi];
    const { L, R, sec, breakPage } = pageBounds[pi];
    const mid = (L + R) / 2;
    const width = Math.max(1, R - L);

    const infos: LineInfo[] = lines.map((line) => {
      let runs = lineRuns(line);
      let textX = line.x0;
      let bullet = false;
      const stripped = stripBullet(line, runs);
      if (stripped && stripped.runs.length) {
        runs = stripped.runs;
        textX = stripped.textX;
        bullet = true;
      }
      const lw = line.x1 - line.x0;
      const lineMid = (line.x0 + line.x1) / 2;
      const centered =
        !bullet &&
        (Math.abs(lineMid - mid) < line.size * 1.5 ||
          Math.abs(lineMid - page.width / 2) < line.size * 1.5) &&
        line.x0 > L + line.size * 2 &&
        lw < width * 0.85;
      const kind = headingKind(line.size);
      return {
        line,
        runs,
        text: runsText(runs),
        kind: bullet && kind === "p" ? "bullet" : kind,
        bullet: bullet && kind === "p",
        textX,
        centered,
      };
    });

    const secLeft = sec.margins.left;

    const paras: Building[] = [];
    let cur: Building | null = null;
    let prev: LineInfo | null = null;

    const start = (info: LineInfo, gapBefore: number) => {
      cur = {
        kind: info.kind,
        infos: [info],
        firstX: info.bullet ? info.textX : info.line.x0,
        bodyX: null,
        bulletX: info.line.x0,
        gapBefore,
        pageBreakBefore: paras.length === 0 && breakPage,
        page: page.page,
      };
      paras.push(cur);
      if (info.bullet) bulletXs.push(info.line.x0);
    };

    for (const info of infos) {
      if (!prev || !cur) {
        start(info, 0);
        prev = info;
        continue;
      }
      const c: Building = cur;
      const gap = info.line.y - prev.line.y;
      const size = Math.max(info.line.size, prev.line.size);
      const normalGap = size * pitch;
      const tooFar = gap > normalGap * 1.35 + 0.5 || gap <= 0;
      const isNumbered = NUMBERED_RE.test(info.text);
      const sizeJump = Math.abs(info.line.size - prev.line.size) > 1;
      const refX = c.kind === "bullet" ? c.firstX : (c.bodyX ?? c.firstX);
      const indentedMore =
        info.line.x0 > refX + info.line.size * 1.2 &&
        !(c.kind === "bullet" && Math.abs(info.line.x0 - c.firstX) < info.line.size);
      const outdentedFromBullet =
        c.kind === "bullet" && info.line.x0 < c.firstX - info.line.size * 0.6;
      const prevShort = prev.line.x1 < R - Math.max(width * 0.25, info.line.size * 4);
      const alignFlip = prev.centered !== info.centered;
      const isHeading = c.kind !== "p" && c.kind !== "bullet";
      const newPara =
        tooFar ||
        info.bullet ||
        info.kind !== c.kind ||
        (info.kind === "p" && sizeJump) ||
        (!isHeading &&
          (isNumbered ||
            indentedMore ||
            outdentedFromBullet ||
            alignFlip ||
            (prevShort &&
              (SENTENCE_END_RE.test(prev.text) || prev.centered || c.kind === "bullet"))));
      if (newPara) {
        start(info, Math.max(0, gap - normalGap));
      } else {
        // linha curta sem pontuação no fim (endereço, assinatura…): mantém a quebra de linha
        const softBreak = prevShort && c.kind === "p";
        c.infos.push(info);
        if (c.bodyX === null) c.bodyX = info.line.x0;
        else c.bodyX = Math.min(c.bodyX, info.line.x0);
        if (softBreak && info.runs.length)
          info.runs[0] = { ...info.runs[0], lineBreakBefore: true };
      }
      prev = info;
    }

    for (const b of paras) {
      const runs: DocRun[] = [];
      b.infos.forEach((info, idx) => {
        if (idx > 0 && info.runs.length && runs.length) {
          const last = runs[runs.length - 1];
          if (!info.runs[0].lineBreakBefore) {
            if (/\u00ad$/.test(last.text)) last.text = last.text.slice(0, -1);
            else if (!/[-‐]$/.test(last.text) || !/^\p{Ll}/u.test(info.runs[0].text))
              last.text += " ";
          }
        }
        for (const r of info.runs) {
          const last = runs[runs.length - 1];
          if (last && !r.lineBreakBefore && sameStyle(last, r)) last.text += r.text;
          else runs.push({ ...r });
        }
      });
      if (!runs.length) continue;
      const ls = b.infos.map((i) => i.line);
      const sz = Math.max(...ls.map((l) => l.size));
      let align: ParaAlign = "left";
      if (b.infos.every((i) => i.centered)) align = "center";
      else if (
        b.kind !== "bullet" &&
        ls.every((l) => l.x1 >= R - sz * 0.8 && l.x0 > L + width * 0.35)
      )
        align = "right";
      else if (
        b.kind !== "h1" &&
        ls.length >= 2 &&
        ls.slice(0, -1).every((l) => l.x1 >= R - sz * 0.8) &&
        !b.infos.some((i) => i.runs[0]?.lineBreakBefore)
      )
        align = "justify";

      let indent = 0;
      let firstLine = 0;
      if (b.kind === "bullet") {
        indent = Math.max(0, b.firstX - secLeft);
        firstLine = -Math.max(9, b.firstX - b.bulletX);
      } else if (align !== "center" && align !== "right") {
        const bodyX = b.bodyX ?? b.firstX;
        indent = bodyX - secLeft > sz * 1.0 ? bodyX - secLeft : 0;
        const fl = b.firstX - (secLeft + indent);
        if (Math.abs(fl) > sz * 0.6) firstLine = fl;
      }
      let lineSpacing = 1;
      if (ls.length >= 2) {
        const avg = (ls[ls.length - 1].y - ls[0].y) / (ls.length - 1);
        const ratio = avg / (sz * 1.17);
        if (ratio > 1.12) lineSpacing = Math.min(3, Math.round(ratio * 4) / 4);
      }
      sec.paras.push({
        kind: b.kind,
        runs,
        align,
        indent: Math.round(indent),
        firstLine: Math.round(firstLine),
        spaceBefore: Math.min(48, Math.round(b.gapBefore)),
        lineSpacing,
        level: 0,
        pageBreakBefore: b.pageBreakBefore,
        page: b.page,
      });
      stats.paragraphs++;
      if (b.kind.startsWith("h")) stats.headings++;
      if (b.kind === "bullet") stats.bullets++;
    }

    // página sem texto: parágrafo vazio para manter a contagem de páginas
    if (!paras.length && breakPage)
      sec.paras.push({
        kind: "p",
        runs: [],
        align: "left",
        indent: 0,
        firstLine: 0,
        spaceBefore: 0,
        lineSpacing: 1,
        level: 0,
        pageBreakBefore: true,
        page: page.page,
      });
  });

  // níveis dos marcadores pelas posições x (agrupadas com tolerância)
  const levels: number[] = [];
  for (const x of [...bulletXs].sort((a, b) => a - b))
    if (!levels.length || x - levels[levels.length - 1] > B * 1.2) levels.push(x);
  for (const sec of sections)
    for (const p of sec.paras)
      if (p.kind === "bullet") {
        const bx = p.indent + sec.margins.left + p.firstLine;
        let lv = 0;
        for (let i = 0; i < levels.length; i++) if (bx >= levels[i] - B * 0.6) lv = i;
        p.level = Math.min(lv, 4);
      }

  return {
    sections,
    bodySize: B,
    headingSizes: headingSizes.slice(0, 3),
    bodyFamily,
    stats,
  };
}

// ---------------------------------------------------------------------------
// Escrita do DOCX
// ---------------------------------------------------------------------------

const TW = 20; // twips por ponto

const HEADING: Record<string, (typeof HeadingLevel)[keyof typeof HeadingLevel]> = {
  h1: HeadingLevel.HEADING_1,
  h2: HeadingLevel.HEADING_2,
  h3: HeadingLevel.HEADING_3,
};

const ALIGN = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED,
} as const;

function toTextRun(r: DocRun, idx: number): TextRun {
  const parts = r.text.split("\t");
  const children: (string | Tab)[] = [];
  parts.forEach((p, i) => {
    if (i > 0) children.push(new Tab());
    if (p) children.push(p);
  });
  return new TextRun({
    children,
    bold: r.bold,
    italics: r.italic,
    size: Math.max(2, Math.round(r.size * 2)),
    font: r.family || undefined,
    superScript: r.superscript || undefined,
    break: r.lineBreakBefore && idx > 0 ? 1 : undefined,
  });
}

function toParagraph(p: DocPara): Paragraph {
  const indent: { left?: number; firstLine?: number; hanging?: number } = {};
  if (p.indent) indent.left = p.indent * TW;
  if (p.firstLine > 0) indent.firstLine = p.firstLine * TW;
  if (p.firstLine < 0) indent.hanging = -p.firstLine * TW;
  return new Paragraph({
    children: p.runs.map(toTextRun),
    heading: HEADING[p.kind],
    bullet: p.kind === "bullet" ? { level: p.level } : undefined,
    alignment: ALIGN[p.align],
    indent: Object.keys(indent).length ? indent : undefined,
    spacing: {
      before: p.pageBreakBefore ? 0 : p.spaceBefore * TW,
      after: 0,
      line: Math.round(240 * p.lineSpacing),
    },
    pageBreakBefore: p.pageBreakBefore || undefined,
  });
}

export function docModelToDocument(
  model: DocModel,
  opts: { title?: string; creator?: string } = {},
): Document {
  const hs = model.headingSizes;
  const heading = (i: number) => ({
    run: { color: "000000", size: Math.round((hs[i] ?? model.bodySize * (1.6 - i * 0.2)) * 2) },
    paragraph: { spacing: { before: 0, after: 0 } },
  });
  const styles: IStylesOptions = {
    default: {
      document: {
        run: {
          size: Math.round(model.bodySize * 2),
          font: model.bodyFamily || "Arial",
        },
      },
      heading1: heading(0),
      heading2: heading(1),
      heading3: heading(2),
    },
  };
  return new Document({
    creator: opts.creator ?? BRAND.name,
    title: opts.title,
    styles,
    sections: model.sections.map((s, i) => {
      const portrait = s.height >= s.width;
      return {
        properties: {
          type: i === 0 ? undefined : SectionType.NEXT_PAGE,
          page: {
            size: {
              width: Math.round(Math.min(s.width, s.height) * TW),
              height: Math.round(Math.max(s.width, s.height) * TW),
              orientation: portrait ? PageOrientation.PORTRAIT : PageOrientation.LANDSCAPE,
            },
            margin: {
              top: Math.round(s.margins.top * TW),
              right: Math.round(s.margins.right * TW),
              bottom: Math.round(s.margins.bottom * TW),
              left: Math.round(s.margins.left * TW),
              header: 0,
              footer: 0,
            },
          },
        },
        children: s.paras.length ? s.paras.map(toParagraph) : [new Paragraph({})],
      };
    }),
  });
}

export interface DocxResult {
  bytes: Uint8Array;
  model: DocModel;
}

/** Converte o layout extraído em um arquivo .docx. */
export async function layoutToDocx(
  pages: LayoutPage[],
  opts: DocModelOptions & { title?: string; creator?: string } = {},
): Promise<DocxResult> {
  const model = buildDocModel(pages, opts);
  throwIfAborted(opts.signal);
  const doc = docModelToDocument(model, opts);
  const buf = await Packer.toArrayBuffer(doc);
  return { bytes: new Uint8Array(buf), model };
}

export type { LayoutItem };
