// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { vendorAssets } from "./scripts/vendor-assets";

export default defineConfig({
  // Copia para public/vendor os arquivos estáticos que rodam no navegador
  // (worker do pdf.js, mapas de caracteres, motor de OCR e idiomas).
  // Assim nada é baixado de CDNs de terceiros e o OCR funciona sem enviar arquivos.
  plugins: [vendorAssets()],
  vite: {
    worker: { format: "es" },
  },
});
