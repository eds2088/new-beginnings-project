import { zip, type Zippable } from "fflate";
import { uniqueNames } from "@/lib/files";

/** Cria um ZIP (sem recomprimir PDFs/JPGs, que já são comprimidos). */
export function makeZip(entries: { name: string; data: Uint8Array }[]): Promise<Uint8Array> {
  const names = uniqueNames(entries.map((e) => e.name));
  const files: Zippable = {};
  entries.forEach((e, i) => {
    const already = /\.(pdf|jpe?g|png|webp|zip|docx|xlsx|pptx|gz)$/i.test(names[i]);
    files[names[i]] = [e.data, { level: already ? 0 : 6 }];
  });
  return new Promise((resolve, reject) => {
    zip(files, (err, data) => (err ? reject(err) : resolve(data)));
  });
}
