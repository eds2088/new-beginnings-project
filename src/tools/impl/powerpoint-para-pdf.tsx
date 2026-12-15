import type { ToolModule } from "@/tools/types";
import { formatBytes } from "@/lib/files";
import { runEach } from "@/lib/batch";
import { convertOnServer } from "@/lib/office-convert";

/**
 * PowerPoint → PDF só existe com conversão em servidor (LibreOffice/Gotenberg ou serviço
 * configurado): reproduzir slides com fidelidade no navegador não é viável. Sem o serviço,
 * o ToolWorkspace mostra o aviso de ativação e nada é simulado.
 */
const mod: ToolModule<Record<string, never>> = {
  defaultOptions: {},
  actionLabel: "Converter para PDF",
  run: async (files, _o, ctx) => {
    const out = await runEach(files, ctx, async (f, sub) => [await convertOnServer(f, sub)]);
    const size = out.reduce((s, f) => s + f.blob.size, 0);
    return {
      message:
        out.length === 1
          ? "Apresentação convertida em PDF"
          : `${out.length} apresentações convertidas em PDF`,
      files: out,
      stats: [
        { label: "Arquivos", value: String(out.length) },
        { label: "Tamanho", value: formatBytes(size) },
      ],
    };
  },
};

export default mod;
