import { cpSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { Plugin } from "vite";

/**
 * Copia assets de bibliotecas (node_modules) para public/vendor.
 * Executado no início do build e do servidor de desenvolvimento.
 * public/vendor está no .gitignore — é sempre regenerado.
 */
const ROOT = resolve(__dirname, "..");
const NM = join(ROOT, "node_modules");
const OUT = join(ROOT, "public", "vendor");

const COPIES: Array<[string, string]> = [
  // pdf.js: mapas CMap (fontes asiáticas), fontes padrão, decodificadores wasm (JPX/JBIG2)
  ["pdfjs-dist/cmaps", "pdfjs/cmaps"],
  ["pdfjs-dist/standard_fonts", "pdfjs/standard_fonts"],
  ["pdfjs-dist/wasm", "pdfjs/wasm"],
  ["pdfjs-dist/iccs", "pdfjs/iccs"],
  // tesseract.js: worker + núcleo wasm (LSTM) + dados de idioma (best_int)
  ["tesseract.js/dist/worker.min.js", "tesseract/worker.min.js"],
  ["tesseract.js-core/tesseract-core-lstm.wasm.js", "tesseract/core/tesseract-core-lstm.wasm.js"],
  [
    "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
    "tesseract/core/tesseract-core-simd-lstm.wasm.js",
  ],
  [
    "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js",
    "tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js",
  ],
  ["@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz", "tesseract/lang/por.traineddata.gz"],
  ["@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "tesseract/lang/eng.traineddata.gz"],
  ["@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz", "tesseract/lang/spa.traineddata.gz"],
  // qpdf (criptografia, reparo, compressão estrutural)
  ["@neslinesli93/qpdf-wasm/dist/qpdf.wasm", "qpdf/qpdf.wasm"],
];

export function copyVendorAssets(): number {
  let copied = 0;
  for (const [from, to] of COPIES) {
    const src = join(NM, from);
    const dst = join(OUT, to);
    if (!existsSync(src)) continue; // arquivo opcional (ex.: variante relaxedsimd)
    if (existsSync(dst) && statSync(dst).mtimeMs >= statSync(src).mtimeMs) continue;
    mkdirSync(dirname(dst), { recursive: true });
    cpSync(src, dst, { recursive: true });
    copied++;
  }
  return copied;
}

export function vendorAssets(): Plugin {
  return {
    name: "vendor-assets",
    buildStart() {
      copyVendorAssets();
    },
    configureServer() {
      copyVendorAssets();
    },
  };
}
