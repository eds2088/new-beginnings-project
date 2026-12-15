/**
 * Correção de caminho do qpdf.wasm no navegador (somente navegador).
 *
 * O build do @neslinesli93/qpdf-wasm ignora a opção `wasmBinary` que src/engine/qpdf.ts
 * passa e busca o binário em "qpdf.wasm", relativo à página atual (ex.: /qpdf.wasm),
 * que não existe — o arquivo é servido em /vendor/qpdf/qpdf.wasm. Sem isto, toda
 * operação com qpdf falha no navegador (no Node os testes funcionam porque o módulo
 * lê o arquivo ao lado do .js).
 *
 * Esta função instala, uma única vez, um desvio mínimo no `fetch` que só reescreve
 * pedidos cujo caminho termina em "/qpdf.wasm" fora de /vendor/qpdf/. Nada mais é afetado.
 * TODO: remover quando src/engine/qpdf.ts passar `locateFile` ao criar o módulo.
 */
const QPDF_WASM_URL = "/vendor/qpdf/qpdf.wasm";
let installed = false;

function redirect(url: string): string | null {
  try {
    const u = new URL(url, globalThis.location?.href);
    if (u.origin !== globalThis.location?.origin) return null;
    if (u.pathname.endsWith("/qpdf.wasm") && !u.pathname.startsWith("/vendor/qpdf/"))
      return QPDF_WASM_URL;
  } catch {
    // URL inválida: deixa o fetch original tratar
  }
  return null;
}

export function ensureQpdfWasmPath(): void {
  if (installed || typeof window === "undefined" || typeof fetch !== "function") return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : null;
    const target = url ? redirect(url) : null;
    return original(target ?? input, init);
  }) as typeof fetch;
}
