/**
 * Passa arquivos entre ferramentas sem enviá-los a lugar nenhum
 * (ex.: "Juntar PDF" → "Comprimir PDF"). Vive só na memória da aba.
 */
let pending: { target: string; files: File[]; from?: string } | null = null;

export function handoffFiles(target: string, files: File[], from?: string): void {
  pending = { target, files, from };
}

export function takeHandoff(target: string): { files: File[]; from?: string } | null {
  if (!pending || pending.target !== target) return null;
  const p = pending;
  pending = null;
  return { files: p.files, from: p.from };
}

export function peekHandoff(): { target: string; count: number } | null {
  return pending ? { target: pending.target, count: pending.files.length } : null;
}
