/**
 * Criação da assinatura: desenhar no quadro, digitar o nome em fonte cursiva
 * ou enviar foto/escaneamento (com remoção do fundo branco).
 */
import { useEffect, useRef, useState } from "react";
import { Eraser, ImageUp, PenLine, Type, Undo2 } from "lucide-react";
import type { Pt } from "@/engine/overlay";
import { simplifyPoints } from "@/engine/overlay";
import {
  INK_COLORS,
  SIGNATURE_FONTS,
  drawStrokes,
  ensureFont,
  fontFamily,
  loadSignaturePhoto,
  photoSignature,
  strokesToSignature,
  typedSignature,
  type PhotoSource,
  type SignatureFontId,
  type SignatureImage,
} from "@/lib/signature";
import { toUserMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { OptionSlider, OptionSwitch } from "./opts";
import { cn } from "@/lib/utils";

export type SignatureMode = "draw" | "type" | "upload";

export interface SignatureMeta {
  mode: SignatureMode;
  color: string;
  font: SignatureFontId;
  name: string;
}

const PAD_LINE = 2.6;

function DrawPad({
  color,
  strokes,
  setStrokes,
  onSize,
}: {
  color: string;
  strokes: Pt[][];
  setStrokes: (s: Pt[][]) => void;
  onSize: (s: { width: number; height: number }) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef<Pt[] | null>(null);
  const strokesRef = useRef(strokes);
  strokesRef.current = strokes;

  const paint = () => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    const all = live.current ? [...strokesRef.current, live.current] : strokesRef.current;
    drawStrokes(ctx, all, color, PAD_LINE, dpr);
  };

  useEffect(() => {
    paint();
    const c = ref.current;
    if (!c) return;
    onSize({ width: c.clientWidth, height: c.clientHeight });
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      onSize({ width: c.clientWidth, height: c.clientHeight });
      paint();
    });
    ro.observe(c);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- repinta quando traços/cor mudam
  }, [strokes, color]);

  const pt = (e: { clientX: number; clientY: number }): Pt => {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  return (
    <canvas
      ref={ref}
      data-testid="signature-pad"
      aria-label="Quadro para desenhar a assinatura"
      role="img"
      className="block h-48 w-full cursor-crosshair rounded-2xl border-2 border-dashed bg-white sm:h-56"
      style={{ touchAction: "none" }}
      onPointerDown={(e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        live.current = [pt(e)];
        paint();
      }}
      onPointerMove={(e) => {
        if (!live.current) return;
        const native = e.nativeEvent;
        const evs =
          typeof native.getCoalescedEvents === "function" ? native.getCoalescedEvents() : [];
        for (const ev of evs.length ? evs : [native]) live.current.push(pt(ev));
        paint();
      }}
      onPointerUp={() => {
        if (!live.current) return;
        const s = simplifyPoints(live.current, 0.8);
        live.current = null;
        setStrokes([...strokesRef.current, s]);
      }}
      onPointerCancel={() => {
        live.current = null;
        paint();
      }}
    />
  );
}

export function SignatureCreator({
  initial,
  onDone,
  onCancel,
}: {
  initial?: Partial<SignatureMeta>;
  onDone: (sig: SignatureImage, meta: SignatureMeta) => void;
  onCancel?: () => void;
}) {
  const [mode, setMode] = useState<SignatureMode>(initial?.mode ?? "draw");
  const [color, setColor] = useState<string>(initial?.color ?? INK_COLORS[0].value);
  const [font, setFont] = useState<SignatureFontId>(initial?.font ?? "dancing");
  const [name, setName] = useState(initial?.name ?? "");
  const [strokes, setStrokes] = useState<Pt[][]>([]);
  const padSize = useRef({ width: 600, height: 200 });
  const [photo, setPhoto] = useState<PhotoSource | null>(null);
  const [photoName, setPhotoName] = useState("");
  const [removeBg, setRemoveBg] = useState(true);
  const [threshold, setThreshold] = useState(200);
  const [preview, setPreview] = useState<SignatureImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // pré-carrega as fontes cursivas para a prévia
  useEffect(() => {
    for (const f of SIGNATURE_FONTS) void ensureFont(f.family, name || "Assinatura");
  }, [name]);

  // prévia da foto processada
  useEffect(() => {
    if (!photo) return;
    let alive = true;
    const t = setTimeout(() => {
      void photoSignature(photo, { removeBackground: removeBg, threshold })
        .then((r) => {
          if (!alive) {
            if (r) URL.revokeObjectURL(r.url);
            return;
          }
          setPreview((old) => {
            if (old) URL.revokeObjectURL(old.url);
            return r;
          });
        })
        .catch((e) => alive && setError(toUserMessage(e)));
    }, 120);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [photo, removeBg, threshold]);

  useEffect(() => () => photo?.bitmap.close(), [photo]);

  const finish = async () => {
    setError(null);
    setBusy(true);
    try {
      let sig: SignatureImage | null = null;
      if (mode === "draw")
        sig = await strokesToSignature(strokes, padSize.current, color, PAD_LINE);
      else if (mode === "type") sig = await typedSignature(name, font, color);
      else if (preview) {
        sig = { ...preview };
        setPreview(null); // a URL passa a pertencer a quem recebeu
      }
      if (!sig) {
        setError(
          mode === "draw"
            ? "Desenhe sua assinatura no quadro antes de continuar."
            : mode === "type"
              ? "Digite seu nome para gerar a assinatura."
              : photo
                ? "Não sobrou nada da imagem: diminua a sensibilidade da remoção do fundo."
                : "Escolha uma foto ou imagem da sua assinatura.",
        );
        return;
      }
      onDone(sig, { mode, color, font, name: name.trim() });
    } catch (e) {
      setError(toUserMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: SignatureMode; label: string; short: string; icon: React.ReactNode }[] = [
    {
      id: "draw",
      label: "Desenhar",
      short: "Desenhar",
      icon: <PenLine className="hidden h-4 w-4 sm:block" aria-hidden="true" />,
    },
    {
      id: "type",
      label: "Digitar",
      short: "Digitar",
      icon: <Type className="hidden h-4 w-4 sm:block" aria-hidden="true" />,
    },
    {
      id: "upload",
      label: "Enviar imagem",
      short: "Foto",
      icon: <ImageUp className="hidden h-4 w-4 sm:block" aria-hidden="true" />,
    },
  ];

  return (
    <div
      className="space-y-4 rounded-3xl border bg-card p-4 shadow-sm sm:p-6"
      data-testid="signature-creator"
    >
      <h2 className="font-display text-lg font-bold">Crie sua assinatura</h2>
      <div
        role="tablist"
        aria-label="Como criar a assinatura"
        className="grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={mode === t.id}
            data-testid={`sig-mode-${t.id}`}
            onClick={() => {
              setMode(t.id);
              setError(null);
            }}
            className={cn(
              "flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-1 text-sm font-medium",
              mode === t.id ? "bg-background shadow-sm" : "text-muted-foreground",
            )}
          >
            {t.icon}
            <span className="truncate sm:hidden">{t.short}</span>
            <span className="hidden truncate sm:inline">{t.label}</span>
          </button>
        ))}
      </div>

      {mode !== "upload" && (
        <div role="radiogroup" aria-label="Cor da tinta" className="flex items-center gap-2">
          <span className="text-sm font-medium">Cor da tinta:</span>
          {INK_COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={color === c.value}
              data-testid={`ink-${c.label.toLowerCase()}`}
              onClick={() => setColor(c.value)}
              className={cn(
                "flex min-h-11 items-center gap-2 rounded-full border-2 px-3 text-sm",
                color === c.value ? "border-primary" : "border-transparent bg-muted",
              )}
            >
              <span
                className="h-5 w-5 rounded-full"
                style={{ background: c.value }}
                aria-hidden="true"
              />
              {c.label}
            </button>
          ))}
        </div>
      )}

      {mode === "draw" && (
        <div className="space-y-2" role="tabpanel">
          <DrawPad
            color={color}
            strokes={strokes}
            setStrokes={setStrokes}
            onSize={(s) => (padSize.current = s)}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">Assine com o dedo, a caneta ou o mouse.</p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => setStrokes((s) => s.slice(0, -1))}
                disabled={!strokes.length}
                data-testid="pad-undo"
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" /> Desfazer
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => setStrokes([])}
                disabled={!strokes.length}
                data-testid="pad-clear"
              >
                <Eraser className="h-4 w-4" aria-hidden="true" /> Limpar
              </Button>
            </div>
          </div>
        </div>
      )}

      {mode === "type" && (
        <div className="space-y-3" role="tabpanel">
          <div className="space-y-1.5">
            <label htmlFor="sig-name" className="text-sm font-medium">
              Seu nome
            </label>
            <input
              id="sig-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Maria da Conceição"
              autoComplete="name"
              maxLength={60}
              className="h-11 w-full rounded-xl border bg-background px-3 text-base outline-none focus:border-primary"
              data-testid="sig-name"
            />
          </div>
          <div role="radiogroup" aria-label="Estilo da letra" className="grid gap-2 sm:grid-cols-3">
            {SIGNATURE_FONTS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={font === f.id}
                aria-label={`Estilo ${f.label}`}
                data-testid={`sig-font-${f.id}`}
                onClick={() => setFont(f.id)}
                className={cn(
                  "min-h-16 overflow-hidden rounded-2xl border-2 bg-white px-3 py-2 text-left",
                  font === f.id ? "border-primary" : "border-transparent ring-1 ring-border",
                )}
              >
                <span
                  className="block truncate text-3xl leading-tight"
                  style={{ fontFamily: `"${fontFamily(f.id)}", cursive`, color }}
                >
                  {name.trim() || "Sua assinatura"}
                </span>
                <span className="text-[11px] text-muted-foreground">{f.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === "upload" && (
        <div className="space-y-3" role="tabpanel">
          <p className="text-sm text-muted-foreground">
            Assine em uma folha branca, fotografe de perto e com boa luz, e envie a foto.
          </p>
          <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-3 text-sm font-medium hover:border-primary">
            <ImageUp className="h-5 w-5" aria-hidden="true" />
            {photoName ? `Trocar imagem (${photoName})` : "Escolher foto da assinatura"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              data-testid="sig-photo-input"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                setError(null);
                try {
                  const p = await loadSignaturePhoto(f);
                  setPhoto(p);
                  setPhotoName(f.name);
                } catch (err) {
                  setError(toUserMessage(err));
                }
              }}
            />
          </label>
          {photo && (
            <>
              <OptionSwitch
                label="Remover fundo branco"
                description="Deixa o papel transparente para a assinatura ficar limpa sobre o documento."
                checked={removeBg}
                onChange={setRemoveBg}
              />
              {removeBg && (
                <OptionSlider
                  label="Sensibilidade"
                  value={255 - threshold}
                  min={15}
                  max={110}
                  onChange={(v) => setThreshold(255 - v)}
                  format={(v) => (v < 45 ? "Baixa" : v < 80 ? "Média" : "Alta")}
                />
              )}
              <div
                className="flex min-h-32 items-center justify-center rounded-2xl border p-3"
                style={{
                  backgroundImage:
                    "linear-gradient(45deg,#e5e7eb 25%,transparent 25%),linear-gradient(-45deg,#e5e7eb 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e5e7eb 75%),linear-gradient(-45deg,transparent 75%,#e5e7eb 75%)",
                  backgroundSize: "16px 16px",
                  backgroundPosition: "0 0,0 8px,8px -8px,-8px 0",
                }}
                data-testid="sig-photo-preview"
              >
                {preview ? (
                  <img
                    src={preview.url}
                    alt="Prévia da assinatura com fundo removido"
                    className="max-h-40 max-w-full"
                  />
                ) : (
                  <span className="text-sm text-muted-foreground">Processando…</span>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-sm"
          data-testid="sig-error"
        >
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button type="button" variant="ghost" className="min-h-11" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button
          type="button"
          className="min-h-11 rounded-full px-6"
          onClick={() => void finish()}
          disabled={busy}
          data-testid="sig-done"
        >
          Usar esta assinatura
        </Button>
      </div>
    </div>
  );
}
