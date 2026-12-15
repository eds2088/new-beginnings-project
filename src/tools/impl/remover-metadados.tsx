import { useEffect, useState } from "react";
import type { OptionsProps, OutputFile, RunStat, ToolModule } from "@/tools/types";
import {
  describeInfo,
  readMetadata,
  stripMetadata,
  type MetadataSummary,
  type StripResult,
} from "@/engine/metadata";
import { blobFrom, outputName, readBytes } from "@/lib/files";
import { UserError } from "@/lib/errors";
import { runEach } from "@/lib/batch";
import { ensureQpdfWasmPath } from "@/lib/qpdf-browser";
import { OptionGroup, OptionSwitch } from "@/components/tool/opts";

interface Options {
  attachments: boolean;
  javascript: boolean;
  comments: boolean;
  bookmarks: boolean;
  exif: boolean;
}

type Preview =
  | { state: "loading" }
  | { state: "ok"; summary: MetadataSummary }
  | { state: "error"; message: string };

function CurrentMetadata({ files }: { files: OptionsProps<Options>["files"] }) {
  const first = files[0];
  const [preview, setPreview] = useState<Preview>({ state: "loading" });
  useEffect(() => {
    let alive = true;
    if (!first) return;
    setPreview({ state: "loading" });
    readBytes(first.file)
      .then((b) => readMetadata(b, first.name))
      .then((summary) => alive && setPreview({ state: "ok", summary }))
      .catch(
        (e) =>
          alive &&
          setPreview({
            state: "error",
            message: e instanceof UserError ? e.message : "Não foi possível ler os metadados.",
          }),
      );
    return () => {
      alive = false;
    };
  }, [first]);

  if (!first) return null;
  const others = files.length - 1;
  return (
    <div className="rounded-2xl border bg-background p-4" data-testid="current-metadata">
      <p className="text-sm font-semibold">
        O que está gravado em <span className="break-all">“{first.name}”</span>
        {others > 0 && (
          <span className="font-normal text-muted-foreground">
            {" "}
            (e mais {others} {others === 1 ? "arquivo" : "arquivos"})
          </span>
        )}
      </p>
      {preview.state === "loading" && (
        <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
          Lendo os metadados…
        </p>
      )}
      {preview.state === "error" && (
        <p className="mt-2 text-sm text-muted-foreground">{preview.message}</p>
      )}
      {preview.state === "ok" && <SummaryView s={preview.summary} />}
    </div>
  );
}

function SummaryView({ s }: { s: MetadataSummary }) {
  const rows = describeInfo(s.info);
  const extras = [
    s.xmpStreams > 0 && `metadados XMP (${s.xmpStreams})`,
    s.attachments > 0 && `${s.attachments} ${s.attachments === 1 ? "anexo" : "anexos"}`,
    s.javascript && "JavaScript",
    s.comments > 0 && `${s.comments} ${s.comments === 1 ? "comentário" : "comentários"}`,
    s.bookmarks && "marcadores",
    s.jpegWithExif > 0 &&
      `${s.jpegWithExif} ${s.jpegWithExif === 1 ? "foto" : "fotos"} com dados EXIF`,
  ].filter(Boolean) as string[];
  return (
    <>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Nenhuma propriedade (título, autor, datas) gravada no dicionário de informações.
        </p>
      ) : (
        <dl className="mt-2 space-y-1.5 text-sm">
          {rows.map((r) => (
            <div
              key={r.label}
              className="grid grid-cols-1 gap-0.5 sm:grid-cols-[10rem_1fr] sm:gap-3"
            >
              <dt className="text-muted-foreground">{r.label}</dt>
              <dd className="min-w-0 break-words font-medium [overflow-wrap:anywhere]">
                {r.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {extras.length > 0 && (
        <p className="mt-3 text-sm">
          <span className="text-muted-foreground">Também encontrado: </span>
          {extras.join(" · ")}
        </p>
      )}
    </>
  );
}

function StripOptions({ files, value, onChange }: OptionsProps<Options>) {
  const set = (patch: Partial<Options>) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-6">
      <CurrentMetadata files={files} />
      <div className="text-sm">
        <p className="font-semibold">Sempre removido</p>
        <p className="mt-1 text-muted-foreground">
          Título, autor, assunto, palavras-chave, aplicativo de criação, programa gerador, datas,
          campos extras, metadados XMP e dados privados de aplicativos (como os do Illustrator).
        </p>
      </div>
      <OptionGroup title="Remover também">
        <OptionSwitch
          label="Dados EXIF das fotos"
          description="Modelo do celular ou câmera, data e localização (GPS) gravados dentro das fotos. As imagens não perdem qualidade."
          checked={value.exif}
          onChange={(exif) => set({ exif })}
        />
        <OptionSwitch
          label="Anexos"
          description="Arquivos embutidos no PDF (planilhas, XML de nota fiscal, outros documentos)."
          checked={value.attachments}
          onChange={(attachments) => set({ attachments })}
        />
        <OptionSwitch
          label="JavaScript"
          description="Scripts e ações automáticas. Atenção: cálculos e formatação automática de formulários deixam de funcionar."
          checked={value.javascript}
          onChange={(javascript) => set({ javascript })}
        />
        <OptionSwitch
          label="Anotações e comentários"
          description="Notas, destaques, desenhos e carimbos. Links e campos de formulário são mantidos."
          checked={value.comments}
          onChange={(comments) => set({ comments })}
        />
        <OptionSwitch
          label="Marcadores (sumário)"
          description="A lista de capítulos exibida na lateral do leitor de PDF."
          checked={value.bookmarks}
          onChange={(bookmarks) => set({ bookmarks })}
        />
      </OptionGroup>
    </div>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const mod: ToolModule<Options> = {
  defaultOptions: {
    attachments: false,
    javascript: false,
    comments: false,
    bookmarks: false,
    exif: true,
  },
  actionLabel: "Remover metadados",
  validate: (files) => {
    const locked = files.find((f) => f.encrypted);
    if (locked)
      return `"${locked.name}" está protegido por senha. Desbloqueie antes (ferramenta Desbloquear PDF).`;
    return null;
  },
  Options: StripOptions,
  run: async (files, o, ctx) => {
    ensureQpdfWasmPath();
    const results: { name: string; r: StripResult }[] = [];
    const outs = await runEach(files, ctx, async (f, sub): Promise<OutputFile[]> => {
      const bytes = await readBytes(f.file);
      sub.onProgress(0.2, "Removendo metadados…");
      const r = await stripMetadata(bytes, { ...o, name: f.name, signal: sub.signal });
      sub.onProgress(1);
      results.push({ name: f.name, r });
      return [
        {
          name: outputName(f.name, "sem-metadados", "pdf"),
          blob: blobFrom(r.bytes, "pdf"),
          note: plural(r.pageCount, "página", "páginas"),
        },
      ];
    });

    const sum = (k: keyof StripResult["removed"]) =>
      results.reduce((s, x) => s + Number(x.r.removed[k]), 0);
    const stats: RunStat[] = [];
    if (results.length > 1) stats.push({ label: "Arquivos", value: String(results.length) });
    stats.push({ label: "Propriedades apagadas", value: String(sum("infoFields")), tone: "good" });
    stats.push({ label: "Blocos XMP", value: String(sum("xmpStreams")) });
    if (o.exif) stats.push({ label: "Fotos sem EXIF", value: String(sum("exifImages")) });
    if (o.attachments) stats.push({ label: "Anexos removidos", value: String(sum("attachments")) });
    if (o.javascript) stats.push({ label: "Scripts removidos", value: String(sum("javascript")) });
    if (o.comments) stats.push({ label: "Comentários removidos", value: String(sum("comments")) });
    if (o.bookmarks)
      stats.push({
        label: "Marcadores",
        value: results.some((x) => x.r.removed.bookmarks) ? "removidos" : "não havia",
      });

    const warnings: string[] = [];
    const nothing = results.filter(
      (x) =>
        x.r.removed.infoFields === 0 &&
        x.r.removed.xmpStreams === 0 &&
        x.r.removed.exifImages === 0,
    );
    if (nothing.length === results.length)
      warnings.push(
        results.length === 1
          ? "Este PDF não tinha propriedades nem metadados XMP gravados. Mesmo assim, o arquivo foi regravado sem dados órfãos de edições anteriores."
          : "Nenhum dos PDFs tinha propriedades nem metadados XMP gravados.",
      );
    warnings.push(
      "O texto visível das páginas (nomes, CPF, assinaturas digitalizadas) não é alterado. Para esconder informações nas páginas, use a ferramenta Ocultar dados (tarjar).",
    );
    if (o.javascript && sum("javascript") > 0)
      warnings.push(
        "Formulários que dependiam de scripts (cálculos, formatação) podem deixar de calcular sozinhos.",
      );

    return {
      message:
        results.length === 1
          ? "Metadados removidos"
          : `Metadados removidos de ${results.length} PDFs`,
      files: outs,
      stats,
      warnings,
    };
  },
};

export default mod;
