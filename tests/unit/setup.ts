import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { setQpdfWasmLoader } from "@/engine/qpdf";

// No Node, o binário do qpdf é lido direto de node_modules.
setQpdfWasmLoader(() =>
  readFile(
    fileURLToPath(
      new URL("../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm", import.meta.url),
    ),
  ),
);

import { setFontLoader } from "@/engine/fonts";

setFontLoader((file) =>
  readFile(
    fileURLToPath(
      new URL(`../../node_modules/pdfmake/build/fonts/Roboto/${file}`, import.meta.url),
    ),
  ),
);
