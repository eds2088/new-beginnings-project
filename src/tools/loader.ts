import type { ToolContent, ToolModule } from "./types";

/**
 * Módulos e conteúdos das ferramentas são descobertos por convenção de arquivo:
 *   src/tools/impl/<id>.tsx     → export default ToolModule
 *   src/tools/content/<id>.ts   → export default ToolContent
 * Cada um vira um chunk separado (carregado só na página da ferramenta).
 */
// Módulos das ferramentas só rodam no navegador (área de trabalho é ClientOnly):
// ficam fora do bundle do servidor (algumas bibliotecas, ex.: pptxgenjs, importam módulos do Node).
const MODULES: Record<string, () => Promise<{ default: ToolModule }>> = import.meta.env.SSR
  ? {}
  : import.meta.glob<{ default: ToolModule }>("./impl/*.tsx");
const CONTENT = import.meta.glob<{ default: ToolContent }>("./content/*.ts");

export function hasToolModule(id: string): boolean {
  return `./impl/${id}.tsx` in MODULES;
}

export async function loadToolModule(id: string): Promise<ToolModule | null> {
  const loader = MODULES[`./impl/${id}.tsx`];
  if (!loader) return null;
  return (await loader()).default;
}

export async function loadToolContent(id: string): Promise<ToolContent | null> {
  const loader = CONTENT[`./content/${id}.ts`];
  if (!loader) return null;
  return (await loader()).default;
}
