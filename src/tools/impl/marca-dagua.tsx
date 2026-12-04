import { useEffect, useId, useMemo, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import type { InputFile, OptionsProps, ToolModule } from "@/tools/types";
import { addWatermark, type WatermarkPlacement } from "@/engine/stamp";
import { parsePageList } from "@/engine/ranges";
import { isJpeg, isPdfCompatibleJpeg, isPng, jpegInfo, orientedSize, pngInfo } from "@/engine/exif";
import { blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { toUserMessage } from "@/lib/errors";
import { runEach } from "@/lib/batch";
import { canvasBytes, decodeImage, drawToCanvas } from "@/lib/image";
import { Button } from "@/components/ui/button";
import {
  OptionChoices,
  OptionGroup,
  OptionSlider,
  OptionSwitch,
  OptionText,
} from "@/components/tool/opts";
import { WatermarkPreview } from "@/components/tool/StampPreview";
import { isLocked, useLockedFiles } from "@/components/tool/PagePicker";
import { LockedNotice } from "@/components/tool/LockedNotice";

type Rotation = "0" | "45" | "-45" | "90";

interface WatermarkImage {
  name: string;
  bytes: Uint8Array;
  /** largura ÷ altura como a imagem aparece (já com a orientação EXIF) */
  aspect: number;
  mime: "image/png" | "image/jpeg";
}

interface Options {
  kind: "texto" | "imagem";
  text: string;
  fontSize: number;
  bold: boolean;
  color: string;
  /** porcentagem 5–100 */
  opacity: number;
  rotation: Rotation;
  placement: WatermarkPlacement;
  /** largura da imagem em % da largura da página */
  imageScale: number;
  pages: string;
  image: WatermarkImage | null;
}

const MARGIN = 28; // ≈ 1 cm das bordas nos cantos

const PRESETS = ["CONFIDENCIAL", "CÓPIA", "RASCUNHO", "CÓPIA NÃO CONTROLADA", "AMOSTRA"];

const PLACEMENTS: { value: WatermarkPlacement; label: string; description?: string }[] = [
  { value: "centro", label: "Centro" },
  { value: "mosaico", label: "Mosaico", description: "Repete por toda a página" },
  { value: "superior-esquerdo", label: "Canto superior esquerdo" },
  { value: "superior-direito", label: "Canto superior direito" },
  { value: "inferior-esquerdo", label: "Canto inferior esquerdo" },
  { value: "inferior-direito", label: "Canto inferior direito" },
];

const ROTATIONS: { value: Rotation; label: string }[] = [
  { value: "0", label: "0° (reto)" },
  { value: "45", label: "45° (diagonal)" },
  { value: "-45", label: "−45°" },
  { value: "90", label: "90° (vertical)" },
];

/** Lê a imagem escolhida; PNG/JPEG comuns ficam como estão, o resto vira PNG. */
async function readWatermarkImage(file: File): Promise<WatermarkImage> {
  const bytes = await readBytes(file);
  if (isPng(bytes)) {
    const info = pngInfo(bytes);
    if (info)
      return { name: file.name, bytes, aspect: info.width / info.height, mime: "image/png" };
  }
  if (isJpeg(bytes)) {
    const info = jpegInfo(bytes);
    if (info && isPdfCompatibleJpeg(info)) {
      const s = orientedSize(info.orientation, info.width, info.height);
      return { name: file.name, bytes, aspect: s.width / s.height, mime: "image/jpeg" };
    }
  }
  // outro formato (ou JPEG incomum): converte no navegador para PNG
  const decoded = await decodeImage(file, file.name);
  const canvas = drawToCanvas(decoded.bitmap, { maxSide: 3000, background: null });
  decoded.bitmap.close();
  try {
    const png = await canvasBytes(canvas, "image/png");
    return { name: file.name, bytes: png, aspect: canvas.width / canvas.height, mime: "image/png" };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

function rangeError(files: InputFile[], pages: string): string | null {
  const text = pages.trim();
  if (!text) return null;
  for (const f of files) {
    if (!f.pageCount) continue;
    try {
      parsePageList(text, f.pageCount);
    } catch (e) {
      return files.length > 1 ? `${f.name}: ${toUserMessage(e)}` : toUserMessage(e);
    }
  }
  return null;
}

function useObjectUrl(img: WatermarkImage | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!img) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(new Blob([img.bytes.slice().buffer], { type: img.mime }));
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [img]);
  return url;
}

function WatermarkOptions({ files, value, onChange, disabled }: OptionsProps<Options>) {
  const set = <K extends keyof Options>(k: K, v: Options[K]) => onChange({ ...value, [k]: v });
  const inputId = useId();
  const [loading, setLoading] = useState(false);
  const url = useObjectUrl(value.image);
  const rErr = rangeError(files, value.pages);
  const locked = useLockedFiles(files);

  const onPick = async (file: File | undefined) => {
    if (!file) return;
    setLoading(true);
    try {
      const image = await readWatermarkImage(file);
      onChange({ ...value, kind: "imagem", image });
    } catch (e) {
      toast.error(toUserMessage(e));
    } finally {
      setLoading(false);
    }
  };

  const preview = useMemo(
    () => ({
      placement: value.placement,
      rotation: Number(value.rotation),
      opacity: value.opacity / 100,
      margin: MARGIN,
      text:
        value.kind === "texto"
          ? { value: value.text, fontSize: value.fontSize, color: value.color, bold: value.bold }
          : undefined,
      image:
        value.kind === "imagem" && value.image && url
          ? { url, aspect: value.image.aspect, scale: value.imageScale / 100 }
          : undefined,
    }),
    [value, url],
  );

  return (
    <div className="space-y-6">
      <LockedNotice names={locked.map((f) => f.name)} />
      <OptionChoices
        label="Tipo de marca d'água"
        value={value.kind}
        onChange={(v) => set("kind", v)}
        choices={[
          { value: "texto", label: "Texto", description: "Ex.: CONFIDENCIAL, CÓPIA, seu nome" },
          { value: "imagem", label: "Imagem", description: "Logotipo ou carimbo em PNG ou JPG" },
        ]}
      />

      <div className="grid gap-6 sm:grid-cols-[auto_1fr] sm:items-start">
        <div className="space-y-2">
          <p className="text-sm font-semibold">Prévia</p>
          <WatermarkPreview {...preview} />
          <p className="text-center text-xs text-muted-foreground">Página A4 · prévia aproximada</p>
        </div>

        <div className="space-y-4">
          {value.kind === "texto" ? (
            <>
              <OptionText
                label="Texto da marca d'água"
                value={value.text}
                onChange={(v) => set("text", v)}
                placeholder="CONFIDENCIAL"
              />
              <div className="flex flex-wrap gap-2" aria-label="Sugestões de texto">
                {PRESETS.map((p) => (
                  <Button
                    key={p}
                    type="button"
                    variant={value.text === p ? "secondary" : "outline"}
                    size="sm"
                    className="h-11 rounded-full"
                    onClick={() => set("text", p)}
                    disabled={disabled}
                  >
                    {p}
                  </Button>
                ))}
              </div>
              <OptionSlider
                label="Tamanho da fonte"
                value={value.fontSize}
                onChange={(v) => set("fontSize", v)}
                min={10}
                max={160}
                format={(v) => `${v} pt`}
              />
              <OptionSwitch
                label="Negrito"
                checked={value.bold}
                onChange={(v) => set("bold", v)}
                disabled={disabled}
              />
              <OptionText
                label="Cor"
                type="color"
                value={value.color}
                onChange={(v) => set("color", v)}
              />
            </>
          ) : (
            <div className="space-y-3">
              <label htmlFor={inputId} className="block text-sm font-medium">
                Imagem da marca d'água (PNG ou JPG)
              </label>
              <input
                id={inputId}
                type="file"
                accept="image/png,image/jpeg"
                disabled={disabled || loading}
                onChange={(e) => {
                  void onPick(e.target.files?.[0]);
                  e.target.value = "";
                }}
                className="block min-h-11 w-full text-sm file:mr-3 file:h-11 file:cursor-pointer file:rounded-full file:border-0 file:bg-secondary file:px-4 file:font-medium"
                data-testid="watermark-image-input"
              />
              {value.image ? (
                <div className="flex items-center gap-3 rounded-xl border p-2">
                  {url && (
                    <img
                      src={url}
                      alt=""
                      className="h-11 w-11 rounded border bg-[repeating-conic-gradient(#eee_0_25%,#fff_0_50%)] bg-[length:12px_12px] object-contain"
                    />
                  )}
                  <span
                    className="min-w-0 flex-1 truncate text-sm"
                    data-testid="watermark-image-name"
                  >
                    {value.image.name}
                    <span className="ml-2 text-muted-foreground">
                      {formatBytes(value.image.bytes.length)}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11"
                    aria-label="Remover imagem da marca d'água"
                    onClick={() => set("image", null)}
                  >
                    <X className="h-5 w-5" />
                  </Button>
                </div>
              ) : (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  {loading
                    ? "Lendo a imagem…"
                    : "PNG com fundo transparente fica melhor para logotipos."}
                </p>
              )}
              <OptionSlider
                label="Largura da imagem"
                value={value.imageScale}
                onChange={(v) => set("imageScale", v)}
                min={5}
                max={100}
                format={(v) => `${v}% da página`}
              />
            </div>
          )}
          <OptionSlider
            label="Opacidade"
            value={value.opacity}
            onChange={(v) => set("opacity", v)}
            min={5}
            max={100}
            step={5}
            format={(v) => `${v}%`}
          />
        </div>
      </div>

      <OptionChoices
        label="Inclinação"
        value={value.rotation}
        onChange={(v) => set("rotation", v)}
        choices={ROTATIONS}
        columns={4}
      />
      <OptionChoices
        label="Posição"
        value={value.placement}
        onChange={(v) => set("placement", v)}
        choices={PLACEMENTS}
        columns={2}
      />
      <OptionGroup title="Páginas">
        <OptionText
          label="Aplicar nas páginas"
          value={value.pages}
          onChange={(v) => set("pages", v)}
          placeholder="Todas (ou ex.: 1-3, 8)"
          hint="Deixe vazio para aplicar em todas as páginas."
        />
        {rErr && (
          <p role="alert" className="text-sm text-destructive">
            {rErr}
          </p>
        )}
      </OptionGroup>
    </div>
  );
}

const mod: ToolModule<Options> = {
  defaultOptions: {
    kind: "texto",
    text: "CONFIDENCIAL",
    fontSize: 60,
    bold: true,
    color: "#c62828",
    opacity: 30,
    rotation: "45",
    placement: "centro",
    imageScale: 40,
    pages: "",
    image: null,
  },
  actionLabel: "Aplicar marca d'água",
  validate: (files, o) => {
    const locked = files.find(isLocked);
    if (locked) return `"${locked.name}" está protegido por senha. Desbloqueie antes de continuar.`;
    if (o.kind === "texto" && !o.text.trim()) return "Digite o texto da marca d'água.";
    if (o.kind === "imagem" && !o.image) return "Escolha a imagem (PNG ou JPG) da marca d'água.";
    return rangeError(files, o.pages);
  },
  Options: WatermarkOptions,
  run: async (files, o, ctx) => {
    const warnings = new Set<string>();
    let stamped = 0;
    const out = await runEach(files, ctx, async (f, sub) => {
      sub.onProgress(0.05, "Lendo o PDF…");
      const r = await addWatermark(await readBytes(f.file), {
        name: f.name,
        ...(o.kind === "imagem" && o.image
          ? { image: o.image.bytes, imageScale: o.imageScale / 100 }
          : { text: o.text, fontSize: o.fontSize, bold: o.bold, color: o.color }),
        opacity: o.opacity / 100,
        rotation: Number(o.rotation),
        placement: o.placement,
        margin: MARGIN,
        pages: o.pages,
        signal: sub.signal,
        onProgress: (x) => sub.onProgress(0.1 + x * 0.9, "Aplicando a marca d'água…"),
      });
      stamped += r.stamped;
      r.warnings.forEach((w) => warnings.add(w));
      return [
        {
          name: outputName(f.name, "marca-dagua", "pdf"),
          blob: blobFrom(r.bytes, "pdf"),
          note: `${r.stamped} de ${r.pageCount} páginas`,
        },
      ];
    });
    const size = out.reduce((s, f) => s + f.blob.size, 0);
    return {
      message:
        files.length === 1
          ? "Marca d'água aplicada"
          : `Marca d'água aplicada em ${files.length} PDFs`,
      files: out,
      warnings: Array.from(warnings),
      stats: [
        { label: "Páginas com marca", value: String(stamped) },
        { label: "Tamanho", value: formatBytes(size) },
      ],
    };
  },
};

export default mod;
