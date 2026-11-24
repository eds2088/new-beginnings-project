/**
 * Word (.docx) → HTML semântico com mammoth (títulos, listas, tabelas, negrito/itálico,
 * imagens embutidas e alinhamento de parágrafos), pronto para o pipeline de html-pdf.ts.
 * Isomórfico (Node e navegador).
 */
import mammothLib from "mammoth";
import { UserError, throwIfAborted } from "@/lib/errors";

interface MammothImage {
  contentType: string;
  readAsBase64String(): Promise<string>;
}

/** Parte da API do mammoth usada aqui (os tipos publicados não incluem `transforms`). */
interface MammothApi {
  convertToHtml(
    input: { arrayBuffer: ArrayBuffer; buffer?: ArrayBuffer },
    options: Record<string, unknown>,
  ): Promise<{ value: string; messages: { type: string; message: string }[] }>;
  images: { imgElement(fn: (image: MammothImage) => Promise<{ src: string }>): unknown };
  transforms: { paragraph(fn: (p: MammothParagraph) => MammothParagraph): unknown };
}

const mammoth = mammothLib as unknown as MammothApi;

/** Alinhamentos do Word que viram classes (convertidas em text-align no HTML). */
const ALIGN_CLASS: Record<string, string> = {
  center: "al-center",
  right: "al-right",
  end: "al-right",
  both: "al-justify",
  distribute: "al-justify",
};

/** Estilos conhecidos → elemento HTML. Nomes comparados sem diferenciar maiúsculas. */
const BASE_STYLES: [string, string][] = [
  ["", "p"],
  ["Normal", "p"],
  ["Body Text", "p"],
  ["Corpo de texto", "p"],
  ["Normal (Web)", "p"],
  ["Title", "h1"],
  ["Título", "h1"],
  ["Subtitle", "h2"],
  ["Subtítulo", "h2"],
  ["Heading 1", "h1"],
  ["Heading 2", "h2"],
  ["Heading 3", "h3"],
  ["Heading 4", "h4"],
  ["Heading 5", "h5"],
  ["Heading 6", "h6"],
  ["Título 1", "h1"],
  ["Título 2", "h2"],
  ["Título 3", "h3"],
  ["Título 4", "h4"],
  ["Título 5", "h5"],
  ["Título 6", "h6"],
  ["Quote", "blockquote"],
  ["Intense Quote", "blockquote"],
  ["Citação", "blockquote"],
];

const SEP = "§";

function q(name: string): string {
  return name.replace(/'/g, "\\'");
}

/** Mapa de estilos do mammoth (inclui as variantes com alinhamento). */
export function buildStyleMap(): string[] {
  const out: string[] = ["br[type='page'] => hr.quebra-de-pagina", "u => u", "strike => s"];
  for (const [name, tag] of BASE_STYLES) {
    for (const cls of new Set(Object.values(ALIGN_CLASS)))
      out.push(`p[style-name='${q(name)}${SEP}${cls}'] => ${tag}.${cls}:fresh`);
    if (name && tag !== "p") out.push(`p[style-name='${q(name)}'] => ${tag}:fresh`);
  }
  return out;
}

const KNOWN = new Set(BASE_STYLES.map(([n]) => n.toLowerCase()));

interface MammothParagraph {
  type: string;
  styleName?: string | null;
  styleId?: string | null;
  alignment?: string | null;
  numbering?: unknown;
  children?: unknown[];
}

/** Codifica o alinhamento no nome do estilo (o mammoth não exporta text-align). */
export function encodeAlignment(p: MammothParagraph): MammothParagraph {
  const cls = p.alignment ? ALIGN_CLASS[p.alignment] : undefined;
  if (!cls || p.numbering) return p;
  const name = p.styleName ?? "";
  if (!KNOWN.has(name.toLowerCase())) return p;
  return { ...p, styleName: `${name}${SEP}${cls}`, styleId: null };
}

export interface DocxHtml {
  html: string;
  /** Avisos do mammoth já traduzidos/resumidos. */
  warnings: string[];
  images: number;
}

function isZip(b: Uint8Array): boolean {
  return b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
}

/** Contêiner OLE2: .doc antigo ou .docx protegido por senha (o Word cifra o pacote inteiro). */
function isOle(b: Uint8Array): boolean {
  const sig = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  return b.length > 8 && sig.every((v, i) => b[i] === v);
}

/** Converte um .docx em HTML. */
export async function docxToHtml(
  bytes: Uint8Array,
  opts: { name?: string; signal?: AbortSignal } = {},
): Promise<DocxHtml> {
  const label = opts.name ? `"${opts.name}"` : "O arquivo";
  if (bytes.length === 0) throw new UserError(`${label} está vazio (0 bytes).`, "EMPTY_FILE");
  if (isOle(bytes))
    throw new UserError(
      `${label} está protegido por senha ou é um .doc antigo. Remova a senha (ou use “Salvar como” .docx) no Word ou no LibreOffice e tente de novo.`,
      "ENCRYPTED_OR_DOC",
    );
  if (!isZip(bytes))
    throw new UserError(
      `${label} não é um documento .docx válido. Se for um .doc antigo, abra no Word ou no LibreOffice e use “Salvar como” .docx.`,
      "NOT_DOCX",
    );
  throwIfAborted(opts.signal);
  const ab = bytes.slice().buffer;
  let images = 0;
  let result: Awaited<ReturnType<MammothApi["convertToHtml"]>>;
  try {
    result = await mammoth.convertToHtml(
      // Node lê `buffer`, o navegador lê `arrayBuffer`
      { buffer: ab, arrayBuffer: ab },
      {
        styleMap: buildStyleMap(),
        includeDefaultStyleMap: true,
        ignoreEmptyParagraphs: false,
        idPrefix: "doc-",
        transformDocument: mammoth.transforms.paragraph(encodeAlignment),
        convertImage: mammoth.images.imgElement(async (image: MammothImage) => {
          images++;
          const b64 = await image.readAsBase64String();
          return { src: `data:${image.contentType || "application/octet-stream"};base64,${b64}` };
        }),
      },
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (/password|encrypt/i.test(msg))
      throw new UserError(
        `${label} está protegido por senha. Remova a senha no Word e tente de novo.`,
        "ENCRYPTED_DOCX",
      );
    throw new UserError(
      `Não foi possível ler ${opts.name ? `"${opts.name}"` : "o documento"}: o arquivo .docx parece estar corrompido ou não é um documento do Word.`,
      "INVALID_DOCX",
    );
  }
  throwIfAborted(opts.signal);
  const warnings: string[] = [];
  const msgs = result.messages.map((m) => m.message);
  if (msgs.some((m) => /unrecognised|unrecognized/i.test(m) && /style/i.test(m)))
    warnings.push("Alguns estilos personalizados do Word viraram texto normal.");
  if (msgs.some((m) => /text ?box|wps:|v:shape|drawing/i.test(m)))
    warnings.push("Caixas de texto e formas desenhadas podem não aparecer.");
  // parágrafos vazios: mantém o espaço, mas sem empilhar <p></p> sem conteúdo
  const html = result.value.replace(/<p(?: class="[^"]*")?><\/p>/g, "<p>&nbsp;</p>");
  return { html, warnings, images };
}
