// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare (build-only),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... } }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import type { Plugin } from "vite";
import { nitro } from "nitro/vite";
import { vendorAssets } from "./scripts/vendor-assets";

/**
 * pptxgenjs importa "https" (só usado no Node). No navegador o campo "browser" do pacote
 * o anula; no bundle do Worker (SSR) redirecionamos para o módulo nativo node:https
 * (disponível com nodejs_compat). O código nunca é executado no servidor.
 */
function nodeBuiltinsForSsr(): Plugin {
  return {
    name: "node-builtins-for-ssr",
    enforce: "pre",
    resolveId(id) {
      if (this.environment?.name !== "client" && (id === "https" || id === "http")) {
        return { id: `node:${id}`, external: true };
      }
      return null;
    },
    load(id) {
      // O SDK da Anthropic reexporta namespaces do Node (internal/node.mjs) e o Rollup
      // descarta parte deles ("stream is not defined" no Worker). Esse módulo só é usado
      // na cadeia de credenciais automática; passamos a chave explicitamente, então o
      // substituímos no servidor por objetos que falham de forma clara se forem usados.
      if (
        this.environment?.name !== "client" &&
        /@anthropic-ai[\\/]sdk[\\/]internal[\\/]node\.mjs$/.test(id)
      ) {
        return [
          "const off = (m) => new Proxy({}, { get(_, k) { if (k === 'then') return undefined; throw new Error(`node:${m} indisponível no Worker (${String(k)})`); } });",
          ...["child_process", "crypto", "fs", "os", "path", "stream", "util"].map(
            (m) => `export const ${m} = off(${JSON.stringify(m)});`,
          ),
        ].join("\n");
      }
      return null;
    },
  };
}

/**
 * Alvo de deploy. Padrão: Cloudflare Workers (template Lovable).
 * Na Vercel (variável VERCEL=1, definida automaticamente no build de lá) ou com
 * DEPLOY_TARGET=vercel, o build usa o Nitro e gera .vercel/output (Build Output API).
 */
const vercel = process.env.DEPLOY_TARGET === "vercel" || !!process.env.VERCEL;

export default defineConfig({
  // Copia para public/vendor os arquivos estáticos que rodam no navegador
  // (worker do pdf.js, mapas de caracteres, motor de OCR e idiomas).
  // Assim nada é baixado de CDNs de terceiros e o OCR funciona sem enviar arquivos.
  plugins: [vendorAssets(), nodeBuiltinsForSsr(), ...(vercel ? [nitro({ preset: "vercel" })] : [])],
  ...(vercel ? { cloudflare: false as const } : {}),
  vite: {
    worker: { format: "es" },
    // permite vários servidores de dev na mesma pasta (cada um com seu cache)
    ...(process.env.VITE_CACHE_DIR ? { cacheDir: process.env.VITE_CACHE_DIR } : {}),
  },
});
