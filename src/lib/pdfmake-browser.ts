/**
 * pdfmake no navegador (só carrega quando uma conversão Office/HTML → PDF é usada).
 *
 * As fontes Roboto vêm do próprio site (/vendor/fonts) por URL absoluta: o pdfmake 0.3
 * baixa com fetch as fontes cujo caminho começa com http(s):// e as guarda em cache.
 * A política de acesso bloqueia qualquer outra URL — imagens externas nunca são baixadas.
 */
import type { PdfMakeLike } from "@/engine/pdfmake-doc";
import { UserError } from "./errors";

let cached: Promise<PdfMakeLike> | null = null;

export function fontBaseUrl(): string {
  return `${window.location.origin}/vendor/fonts/`;
}

export function loadPdfMake(): Promise<PdfMakeLike> {
  if (!cached) {
    cached = (async () => {
      const mod = await import("pdfmake/build/pdfmake");
      const pdfMake = mod.default ?? mod;
      const base = fontBaseUrl();
      pdfMake.setFonts({
        Roboto: {
          normal: `${base}Roboto-Regular.ttf`,
          bold: `${base}Roboto-Medium.ttf`,
          italics: `${base}Roboto-Italic.ttf`,
          bolditalics: `${base}Roboto-MediumItalic.ttf`,
        },
      });
      pdfMake.setUrlAccessPolicy((url: string) => url.startsWith(base));
      // baixa as fontes uma vez por sessão, não a cada documento
      pdfMake.setUrlResourceCaching(true);
      return pdfMake as PdfMakeLike;
    })().catch((e) => {
      cached = null;
      console.error(e);
      throw new UserError(
        "Não foi possível carregar o gerador de PDF. Verifique sua conexão e recarregue a página.",
        "PDFMAKE_LOAD",
      );
    });
  }
  return cached;
}

/**
 * Converte imagens que o PDF não aceita diretamente (GIF, BMP, WEBP, TIFF em alguns
 * navegadores) em PNG, com canvas. Devolve null se o navegador não souber decodificar.
 */
export async function convertImageToPng(
  mime: string,
  bytes: Uint8Array,
): Promise<Uint8Array | null> {
  if (!/^image\/(gif|bmp|x-bmp|webp|tiff|x-icon|vnd\.microsoft\.icon|avif)$/i.test(mime))
    return null;
  let bitmap: ImageBitmap | null = null;
  const canvas = document.createElement("canvas");
  try {
    bitmap = await createImageBitmap(new Blob([bytes.slice().buffer], { type: mime }));
    const max = 2400;
    const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * k));
    canvas.height = Math.max(1, Math.round(bitmap.height * k));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  } catch {
    return null;
  } finally {
    bitmap?.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}
