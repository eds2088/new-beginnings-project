/**
 * Fixtures para os testes de Verificar PDF e Remover metadados (Node: Vitest e Playwright).
 * Sem aliases "@/": este arquivo também é importado pelos testes E2E.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import fontkit from "@pdf-lib/fontkit";
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFString,
  StandardFonts,
  rgb,
} from "pdf-lib";

const ROBOTO = fileURLToPath(
  new URL("../../../node_modules/pdfmake/build/fonts/Roboto/Roboto-Regular.ttf", import.meta.url),
);

/** PNG 1×1 vermelho (RGB). */
const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
  "base64",
);

export const RICH = {
  title: "Relatório de Ação — Março",
  author: "João Ñandú da Conceição",
  subject: "Prestação de contas",
  keywords: ["orçamento", "ação"],
  creator: "Microsoft® Word para Microsoft 365",
  producer: "Gerador Interno 2.0",
  company: "Empresa Fictícia Ltda.",
  creation: new Date(Date.UTC(2024, 2, 12, 17, 5, 9)),
  attachment: "nota fiscal ção.txt",
};

const XMP = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" pdfaid:part="2" pdfaid:conformance="B"/>
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator><rdf:Seq><rdf:li>João Ñandú</rdf:li></rdf:Seq></dc:creator></rdf:Description>
</rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;

/**
 * PDF "completo": metadados com acentos + campo extra, 6 páginas de formatos variados
 * (A4 retrato, A4 paisagem, A4 girada, Carta, Ofício, 100 × 100 mm), formulário com
 * todos os tipos de campo, JavaScript (Names + OpenAction), anexo, notas, links,
 * fonte padrão + fonte incorporada, imagem, marcadores, XMP declarando PDF/A-2b.
 */
export async function richPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.registerFontkit(fontkit);
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const roboto = await doc.embedFont(readFileSync(ROBOTO), { subset: true });
  doc.setTitle(RICH.title);
  doc.setAuthor(RICH.author);
  doc.setSubject(RICH.subject);
  doc.setKeywords(RICH.keywords);
  doc.setCreator(RICH.creator);
  doc.setProducer(RICH.producer);
  doc.setCreationDate(RICH.creation);
  doc.setModificationDate(RICH.creation);
  // getInfoDict é privado na tipagem do pdf-lib, mas é a forma de gravar um campo extra
  (doc as unknown as { getInfoDict(): PDFDict })
    .getInfoDict()
    .set(PDFName.of("Company"), PDFHexString.fromText(RICH.company));
  doc.setLanguage("pt-BR");

  const sizes: [number, number][] = [
    [595.28, 841.89],
    [841.89, 595.28],
    [595.28, 841.89],
    [612, 792],
    [612.28, 935.43],
    [283.46, 283.46],
  ];
  sizes.forEach(([w, h], i) => {
    const p = doc.addPage([w, h]);
    p.drawText(`Pagina ${i + 1}`, { x: 30, y: h - 60, size: 18, font: helv, color: rgb(0, 0, 0) });
    p.drawText("Ação e emoção", { x: 30, y: h - 90, size: 14, font: roboto });
  });
  doc.getPage(2).setRotation({ type: "degrees", angle: 90 } as never);

  const img = await doc.embedPng(PNG_1PX);
  doc.getPage(0).drawImage(img, { x: 300, y: 300, width: 50, height: 50 });

  const form = doc.getForm();
  const page = doc.getPage(0);
  form.createTextField("nome").addToPage(page, { x: 50, y: 600, width: 200, height: 20 });
  form.createTextField("cpf").addToPage(page, { x: 50, y: 570, width: 200, height: 20 });
  form.createCheckBox("aceito").addToPage(page, { x: 50, y: 540, width: 15, height: 15 });
  const radio = form.createRadioGroup("estado-civil");
  radio.addOptionToPage("solteiro", page, { x: 50, y: 510, width: 15, height: 15 });
  radio.addOptionToPage("casado", page, { x: 80, y: 510, width: 15, height: 15 });
  const dd = form.createDropdown("uf");
  dd.addOptions(["SP", "RJ", "MG"]);
  dd.addToPage(page, { x: 50, y: 480, width: 100, height: 20 });
  const ol = form.createOptionList("interesses");
  ol.addOptions(["A", "B"]);
  ol.addToPage(page, { x: 50, y: 420, width: 100, height: 50 });
  form.createButton("enviar").addToPage("Enviar", page, { x: 50, y: 380, width: 80, height: 20 });
  // campo de assinatura vazio (pdf-lib não cria; montado à mão)
  const ctx = doc.context;
  const sigWidget = ctx.register(
    ctx.obj({
      Type: "Annot",
      Subtype: "Widget",
      FT: "Sig",
      T: PDFString.of("assinatura"),
      Rect: [300, 50, 500, 100],
      F: 4,
      P: page.ref,
    }),
  );
  page.node.addAnnot(sigWidget);
  form.acroForm.addField(sigWidget);

  doc.addJavaScript("boasVindas", 'app.alert("Olá");');
  doc.catalog.set(
    PDFName.of("OpenAction"),
    ctx.obj({ Type: "Action", S: "JavaScript", JS: PDFString.of("this.print();") }),
  );

  await doc.attach(Buffer.from("conteúdo do anexo", "utf8"), RICH.attachment, {
    mimeType: "text/plain",
    description: "Anexo de teste",
  });

  // anotações: 2 notas, 1 destaque, 1 link
  const p2 = doc.getPage(1);
  const annots = [
    ctx.obj({
      Type: "Annot",
      Subtype: "Text",
      Rect: [10, 10, 30, 30],
      Contents: PDFHexString.fromText("Revisar cláusula"),
      T: PDFHexString.fromText(RICH.author),
    }),
    ctx.obj({
      Type: "Annot",
      Subtype: "Text",
      Rect: [40, 10, 60, 30],
      Contents: PDFString.of("ok"),
    }),
    ctx.obj({
      Type: "Annot",
      Subtype: "Highlight",
      Rect: [10, 100, 200, 120],
      QuadPoints: [10, 120, 200, 120, 10, 100, 200, 100],
    }),
    ctx.obj({
      Type: "Annot",
      Subtype: "Link",
      Rect: [10, 200, 200, 220],
      Border: [0, 0, 0],
      A: { S: "URI", URI: PDFString.of("https://example.org") },
    }),
  ].map((a) => ctx.register(a));
  for (const a of annots) p2.node.addAnnot(a);

  // marcadores: 2 itens
  const outlinesRef = ctx.nextRef();
  const o1 = ctx.nextRef();
  const o2 = ctx.nextRef();
  ctx.assign(
    o1,
    ctx.obj({
      Title: PDFHexString.fromText("Introdução"),
      Parent: outlinesRef,
      Next: o2,
      Dest: [doc.getPage(0).ref, "Fit"],
    }),
  );
  ctx.assign(
    o2,
    ctx.obj({
      Title: PDFHexString.fromText("Conclusão"),
      Parent: outlinesRef,
      Prev: o1,
      Dest: [doc.getPage(5).ref, "Fit"],
    }),
  );
  ctx.assign(outlinesRef, ctx.obj({ Type: "Outlines", First: o1, Last: o2, Count: 2 }));
  doc.catalog.set(PDFName.of("Outlines"), outlinesRef);

  const xmp = ctx.register(
    ctx.stream(new TextEncoder().encode(XMP), { Type: "Metadata", Subtype: "XML" }),
  );
  doc.catalog.set(PDFName.of("Metadata"), xmp);
  doc.catalog.set(PDFName.of("MarkInfo"), ctx.obj({ Marked: true }));
  // XMP também numa página (alguns geradores fazem isso)
  doc
    .getPage(3)
    .node.set(
      PDFName.of("Metadata"),
      ctx.register(ctx.stream(new TextEncoder().encode(XMP), { Type: "Metadata", Subtype: "XML" })),
    );
  // dados privados de aplicativo
  doc.catalog.set(
    PDFName.of("PieceInfo"),
    ctx.obj({ Illustrator: { Private: PDFString.of("x") } }),
  );

  return doc.save({ useObjectStreams: false });
}

/** PDF simples com N páginas A4 e metadados básicos (título/autor/producer). */
export async function simplePdf(pages: number, title = "Contrato de locação"): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const p = doc.addPage([595.28, 841.89]);
    p.drawText(`Pagina ${i}`, { x: 72, y: 760, size: 18, font });
  }
  doc.setTitle(title);
  doc.setAuthor("Maria José");
  return doc.save();
}

/** Lista as chaves do dicionário Info e do catálogo de um PDF salvo. */
export async function infoAndCatalogKeys(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
  const infoRef = doc.context.trailerInfo.Info;
  const info = infoRef ? doc.context.lookup(infoRef) : undefined;
  const infoKeys =
    info && "keys" in info ? (info as { keys(): PDFName[] }).keys().map((k) => k.decodeText()) : [];
  const catalogKeys = doc.catalog.keys().map((k) => k.decodeText());
  const annots = doc.getPages().map((p) => {
    const a = p.node.lookup(PDFName.of("Annots"));
    if (!(a instanceof PDFArray)) return [] as string[];
    return a.asArray().map((r) => {
      const d = doc.context.lookup(r);
      return d && "get" in d
        ? String((d as { get(k: PDFName): unknown }).get(PDFName.of("Subtype"))).replace("/", "")
        : "?";
    });
  });
  return { doc, infoKeys, catalogKeys, annots };
}

/** JPEG mínimo válido (8×8 cinza) com um bloco APP1 "Exif" falso contendo "GPS". */
export function jpegWithExif(): Uint8Array {
  // JPEG baseline 8x8 gerado previamente (sem EXIF)
  const base = Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAAIAAgBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==",
    "base64",
  );
  const payload = Buffer.from("Exif\0\0GPS -23.5505,-46.6333 Câmera XYZ", "latin1");
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0, payload.length + 2]), payload]);
  return new Uint8Array(Buffer.concat([base.subarray(0, 2), app1, base.subarray(2)]));
}

/** PDF com uma foto JPEG que carrega EXIF (com coordenadas GPS fictícias). */
export async function exifPhotoPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Foto da obra");
  const img = await doc.embedJpg(jpegWithExif());
  doc.addPage([200, 200]).drawImage(img, { x: 0, y: 0, width: 200, height: 200 });
  return doc.save();
}
