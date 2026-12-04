import type { OutputFile, RunStat, ToolModule } from "@/tools/types";
import { repairDocument, type RepairResult } from "@/engine/repair";
import { blobFrom, outputName, readBytes } from "@/lib/files";
import { Errors, UserError, throwIfAborted } from "@/lib/errors";
import { runEach } from "@/lib/batch";
import { ensureQpdfWasmPath } from "@/lib/qpdf-browser";

type Options = Record<string, never>;

const METHOD_LABEL: Record<RepairResult["method"], string> = {
  qpdf: "estrutura reescrita",
  reparse: "índice interno recriado",
  rebuild: "árvore de páginas reconstruída",
};

const mod: ToolModule<Options> = {
  defaultOptions: {},
  actionLabel: "Reparar PDF",
  validate: (files) => {
    const locked = files.find((f) => f.encrypted);
    if (locked)
      return `"${locked.name}" está protegido por senha. Desbloqueie antes de reparar (ferramenta Desbloquear PDF).`;
    return null;
  },
  run: async (files, _o, ctx) => {
    ensureQpdfWasmPath();
    const results: { name: string; r: RepairResult }[] = [];
    const outs = await runEach(files, ctx, async (f, sub): Promise<OutputFile[]> => {
      const bytes = await readBytes(f.file);
      sub.onProgress(0.15, "Analisando e reconstruindo a estrutura…");
      let r: RepairResult;
      try {
        r = await repairDocument(bytes);
      } catch (e) {
        if (e instanceof UserError) {
          if (e.code === "WRONG_PASSWORD" || e.code === "ENCRYPTED_PDF")
            throw Errors.encrypted(f.name);
          if (e.code === "EMPTY_FILE") throw Errors.empty(f.name);
          if (e.code === "NOT_PDF") throw Errors.notPdf(f.name);
          if (e.code === "UNREPAIRABLE")
            throw new UserError(
              `${files.length > 1 ? `${f.name}: ` : ""}${e.message} Se tiver outra cópia do arquivo (no e-mail, na nuvem ou com quem enviou), tente com ela.`,
              e.code,
            );
        }
        throw e;
      }
      throwIfAborted(sub.signal);
      sub.onProgress(1);
      results.push({ name: f.name, r });
      return [
        {
          name: outputName(f.name, "reparado", "pdf"),
          blob: blobFrom(r.bytes, "pdf"),
          note: `${r.pages} ${r.pages === 1 ? "página" : "páginas"} · ${METHOD_LABEL[r.method]}`,
        },
      ];
    });

    const single = results.length === 1 ? results[0] : null;
    const clean = (r: RepairResult) => r.method === "qpdf" && r.notes.length === 0;
    const warnings: string[] = [];
    for (const { name, r } of results) {
      const prefix = results.length > 1 ? `${name}: ` : "";
      if (clean(r))
        warnings.push(
          `${prefix}nenhum problema de estrutura foi encontrado. O arquivo foi apenas reescrito; se ele não abre, o problema pode estar no programa de leitura ou no conteúdo das páginas.`,
        );
      for (const n of r.notes) warnings.push(prefix + n);
    }
    warnings.push(
      "Confira o resultado: o reparo recupera a estrutura do arquivo, mas não consegue recriar conteúdo que foi perdido (páginas ou imagens truncadas podem aparecer em branco ou incompletas).",
    );

    const stats: RunStat[] = [];
    if (results.length > 1) stats.push({ label: "Arquivos", value: String(results.length) });
    stats.push({
      label: "Páginas recuperadas",
      value: String(results.reduce((s, x) => s + x.r.pages, 0)),
      tone: "good",
    });
    if (single) stats.push({ label: "Método", value: METHOD_LABEL[single.r.method] });

    const message = single
      ? clean(single.r)
        ? "O PDF não tinha problemas de estrutura"
        : `PDF reparado: ${single.r.pages} ${single.r.pages === 1 ? "página recuperada" : "páginas recuperadas"}`
      : `${results.length} PDFs processados`;
    return { message, files: outs, stats, warnings };
  },
};

export default mod;
