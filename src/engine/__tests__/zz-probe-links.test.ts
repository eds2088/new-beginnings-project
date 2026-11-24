import { it, expect } from "vitest";
import {
  PDFDocument,
  PDFName,
  PDFArray,
  PDFDict,
  PDFRef,
  PDFPageLeaf,
  StandardFonts,
  PDFRawStream,
  decodePDFRawStream,
} from "pdf-lib";
import { removePages, extractPages, splitByGroups } from "@/engine/organize";

async function linked(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) {
    const p = doc.addPage([595, 842]);
    p.drawText(i === 3 ? "SEGREDO CPF 123" : `Pagina ${i}`, { x: 72, y: 700, size: 24, font });
  }
  const pages = doc.getPages();
  // link on page 1 -> page 3
  const annot = doc.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [72, 690, 300, 720],
    Border: [0, 0, 0],
    P: pages[0].ref,
    Dest: [pages[2].ref, PDFName.of("XYZ"), null, null, null],
  });
  pages[0].node.set(PDFName.of("Annots"), doc.context.obj([doc.context.register(annot)]));
  return doc.save();
}

function dump(doc: PDFDocument) {
  const treeRefs = new Set(doc.getPages().map((p) => p.ref.toString()));
  let orphanPages = 0;
  let secret = false;
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (
      obj instanceof PDFPageLeaf ||
      (obj instanceof PDFDict && obj.get(PDFName.of("Type"))?.toString() === "/Page")
    ) {
      if (!treeRefs.has(ref.toString())) orphanPages++;
    }
    if (obj instanceof PDFRawStream) {
      try {
        const txt = new TextDecoder("latin1").decode(decodePDFRawStream(obj).decode());
        if (/5345475245444F/i.test(txt) || txt.includes("SEGREDO")) secret = true;
      } catch {}
    }
  }
  return { orphanPages, secret };
}

it("probe", async () => {
  const src = await linked();
  const r = await removePages(src, [3]);
  const d = await PDFDocument.load(r.bytes);
  console.log("remove p3:", dump(d), "pages", d.getPageCount());
  const e = await extractPages(src, [1]);
  console.log("extract p1:", dump(await PDFDocument.load(e)));
  const e2 = await extractPages(src, [1, 3]);
  const d2 = await PDFDocument.load(e2);
  const annots = d2.getPages()[0].node.lookup(PDFName.of("Annots"), PDFArray);
  const a0 = d2.context.lookup(annots.get(0), PDFDict);
  const dest = a0.lookup(PDFName.of("Dest"), PDFArray);
  console.log(
    "extract 1,3: dest points to page in tree?",
    d2
      .getPages()
      .map((p) => p.ref.toString())
      .includes((dest.get(0) as PDFRef).toString()),
    dump(d2),
  );
  expect(true).toBe(true);
});
