/**
 * OCR no navegador com tesseract.js (somente navegador).
 *
 * Tudo é servido pelo próprio site (public/vendor/tesseract): worker, núcleo WebAssembly
 * e dados de idioma. Nenhuma imagem ou texto sai do aparelho e nada é buscado em CDN.
 * O worker é reaproveitado entre páginas/arquivos e trocado de idioma com reinitialize().
 */
import type { Worker as TesseractWorker, LoggerMessage, Page, Bbox } from "tesseract.js";
import type { OcrPageWords, OcrWordBox } from "@/engine/ocr-layer";
import { Errors, UserError } from "./errors";

export type OcrLang = "por" | "eng" | "spa";

export const OCR_LANGS: { value: OcrLang; label: string }[] = [
  { value: "por", label: "Português" },
  { value: "eng", label: "Inglês" },
  { value: "spa", label: "Espanhol" },
];

const ASSETS = "/vendor/tesseract";

/** Bytes de um módulo wasm mínimo com instruções SIMD (mesmo teste do wasm-feature-detect). */
const SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15,
  253, 98, 11,
]);

/**
 * Escolhemos o arquivo do núcleo explicitamente: se passarmos só a pasta, o tesseract.js
 * pode pedir a variante "relaxed SIMD", que não é publicada em /vendor (geraria 404).
 */
export function corePathFor(simd: boolean): string {
  return `${ASSETS}/core/${simd ? "tesseract-core-simd-lstm.wasm.js" : "tesseract-core-lstm.wasm.js"}`;
}

function supportsSimd(): boolean {
  try {
    return typeof WebAssembly === "object" && WebAssembly.validate(SIMD_PROBE);
  } catch {
    return false;
  }
}

type ProgressFn = (fraction: number, label?: string) => void;

interface WorkerState {
  worker: TesseractWorker;
  langs: string;
}

let state: Promise<WorkerState> | null = null;
/** Destino atual das mensagens de progresso do worker (o logger é fixado na criação). */
let currentProgress: ProgressFn | null = null;

const STATUS_LABELS: Record<string, string> = {
  "loading tesseract core": "Carregando o motor de OCR…",
  "initializing tesseract": "Iniciando o motor de OCR…",
  "loading language traineddata": "Carregando o idioma (só demora na primeira vez)…",
  "loading language traineddata (from cache)": "Carregando o idioma…",
  "initializing api": "Preparando o reconhecimento…",
  "recognizing text": "Reconhecendo o texto…",
};

function onLog(m: LoggerMessage): void {
  if (!currentProgress) return;
  const label = STATUS_LABELS[m.status];
  if (m.status === "recognizing text") currentProgress(m.progress, label);
  else if (label) currentProgress(-1, label);
}

function langKey(langs: OcrLang[]): string {
  const valid = OCR_LANGS.map((l) => l.value).filter((v) => langs.includes(v));
  if (!valid.length) throw new UserError("Escolha pelo menos um idioma.", "OCR_NO_LANG");
  return valid.join("+");
}

async function createOcrWorker(langs: string): Promise<WorkerState> {
  const { createWorker, OEM } = await import("tesseract.js");
  const worker = await createWorker(langs.split("+"), OEM.LSTM_ONLY, {
    workerPath: `${ASSETS}/worker.min.js`,
    corePath: corePathFor(supportsSimd()),
    langPath: `${ASSETS}/lang`,
    gzip: true,
    // o worker é carregado do mesmo domínio (sem blob), o que também satisfaz CSPs restritivas
    workerBlobURL: false,
    logger: onLog,
    errorHandler: (e: unknown) => console.error("[ocr]", e),
  });
  return { worker, langs };
}

/** Obtém (ou cria) o worker com os idiomas pedidos. */
async function getWorker(langs: OcrLang[]): Promise<WorkerState> {
  const key = langKey(langs);
  if (!state) {
    state = createOcrWorker(key);
    state.catch(() => (state = null));
    return state;
  }
  const s = await state;
  if (s.langs !== key) {
    await s.worker.reinitialize(key, 1);
    s.langs = key;
  }
  return s;
}

/** Encerra o worker (libera memória; o próximo uso cria outro). */
export async function terminateOcr(): Promise<void> {
  const s = state;
  state = null;
  if (!s) return;
  try {
    await (await s).worker.terminate();
  } catch {
    // já encerrado
  }
}

export interface OcrResult extends OcrPageWords {
  text: string;
  /** confiança média do Tesseract (0–100) */
  confidence: number;
}

export interface RecognizeOptions {
  langs: OcrLang[];
  /** resolução da imagem, quando conhecida (páginas de PDF renderizadas) */
  dpi?: number;
  signal?: AbortSignal;
  onProgress?: ProgressFn;
}

function words(page: Page): OcrWordBox[] {
  const out: OcrWordBox[] = [];
  let lineNo = 0;
  for (const block of page.blocks ?? [])
    for (const par of block.paragraphs)
      for (const line of par.lines) {
        const bl = line.baseline;
        const slope = bl && bl.x1 !== bl.x0 ? (bl.y1 - bl.y0) / (bl.x1 - bl.x0) : 0;
        for (const w of line.words) {
          const text = w.text.trim();
          if (!text) continue;
          const b: Bbox = w.bbox;
          const baseline = bl ? bl.y0 + slope * (b.x0 - bl.x0) : undefined;
          out.push({
            text,
            bbox: { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 },
            line: lineNo,
            baseline,
          });
        }
        lineNo++;
      }
  return out;
}

/**
 * Reconhece o texto de uma imagem (canvas ou arquivo). Respeita `signal`: ao cancelar,
 * o worker é encerrado na hora (o Tesseract não tem cancelamento parcial).
 */
export async function recognizeImage(
  image: HTMLCanvasElement | Blob,
  width: number,
  height: number,
  opts: RecognizeOptions,
): Promise<OcrResult> {
  if (opts.signal?.aborted) throw Errors.aborted();
  currentProgress = (f, label) => {
    if (f >= 0) opts.onProgress?.(f, label);
    else opts.onProgress?.(0, label);
  };
  let onAbort: (() => void) | null = null;
  try {
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => {
        void terminateOcr();
        reject(Errors.aborted());
      };
      opts.signal?.addEventListener("abort", onAbort, { once: true });
    });
    const work = (async () => {
      const { worker } = await getWorker(opts.langs);
      await worker.setParameters({ user_defined_dpi: String(opts.dpi ?? 0) });
      return worker.recognize(image, {}, { text: true, blocks: true });
    })();
    const res = await Promise.race([work, aborted]);
    const page = res.data;
    return {
      text: (page.text ?? "").replace(/\n{3,}/g, "\n\n").trim(),
      confidence: page.confidence ?? 0,
      imageWidth: width,
      imageHeight: height,
      words: words(page),
    };
  } catch (e) {
    if (opts.signal?.aborted) throw Errors.aborted();
    if (e instanceof UserError) throw e;
    const msg = e instanceof Error ? e.message : String(e);
    if (/fetch|network|traineddata/i.test(msg))
      throw new UserError(
        "Não foi possível carregar os arquivos do OCR. Verifique a conexão e recarregue a página.",
        "OCR_ASSETS",
      );
    throw e;
  } finally {
    if (onAbort) opts.signal?.removeEventListener("abort", onAbort);
    currentProgress = null;
  }
}
