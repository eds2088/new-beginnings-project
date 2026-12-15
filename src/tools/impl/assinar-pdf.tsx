import { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, PenLine, RotateCcw, Scale, Trash2 } from "lucide-react";
import type { ToolModule, WorkspaceProps } from "@/tools/types";
import {
  applyOverlay,
  type ImageObj,
  type OverlayImage,
  type OverlayObject,
  type Pt,
  type TextObj,
} from "@/engine/overlay";
import {
  captionLines,
  captionObject,
  clampRelative,
  defaultRubricaPlacement,
  initialsFromName,
  rubricaObjects,
  type PageSize,
  type RelativePlacement,
} from "@/engine/sign";
import {
  ObjectShape,
  OverlayStage,
  PageNav,
  useElementWidth,
  usePageSize,
  usePdfDoc,
} from "@/components/tool/OverlayStage";
import { SignatureCreator, type SignatureMeta } from "@/components/tool/SignatureCreator";
import { OptionChoices, OptionSwitch, OptionText } from "@/components/tool/opts";
import { ProgressPanel } from "@/components/tool/ProgressPanel";
import { Button } from "@/components/ui/button";
import { typedSignature, type SignatureImage } from "@/lib/signature";
import { blobFrom, formatBytes, outputName, readBytes } from "@/lib/files";
import { toUserMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

const SIG = "assinatura";
const RUB = "rubrica";
const CAPTION_COLOR = "#111827";

let seq = 0;
const newId = () => `sig${++seq}`;

const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

function LegalNotice() {
  return (
    <div
      className="flex gap-3 rounded-2xl border bg-secondary/60 p-3 text-sm"
      data-testid="legal-notice"
    >
      <Scale className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
      <p>
        Esta é uma <strong>assinatura eletrônica simples</strong>: a imagem da sua assinatura é
        colocada no PDF, sem certificado digital. Ela atende a muitos documentos do dia a dia, mas
        quando a lei ou a outra parte exigir mais garantias, use um{" "}
        <strong>certificado digital ICP-Brasil</strong> (assinatura qualificada, com presunção de
        validade jurídica) ou o serviço gratuito <strong>Assinatura Eletrônica gov.br</strong>.
      </p>
    </div>
  );
}

function SignWorkspace({ files, reset, complete }: WorkspaceProps) {
  const input = files[0];
  const { doc, error: docError } = usePdfDoc(input);
  const numPages = doc?.numPages ?? input.pageCount ?? 1;
  const [pageIndex, setPageIndex] = useState(0);
  const size = usePageSize(doc, pageIndex);
  const [pageSizes, setPageSizes] = useState<PageSize[] | null>(null);
  const [viewerRef, viewerWidth] = useElementWidth<HTMLDivElement>();

  const [sig, setSig] = useState<SignatureImage | null>(null);
  const [meta, setMeta] = useState<SignatureMeta | null>(null);
  const [creating, setCreating] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [placements, setPlacements] = useState<ImageObj[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [showName, setShowName] = useState(false);
  const [showDate, setShowDate] = useState(false);
  const [name, setName] = useState("");

  const [rubricar, setRubricar] = useState(false);
  const [rubSource, setRubSource] = useState<"assinatura" | "iniciais">("assinatura");
  const [initials, setInitials] = useState("");
  const [initialsImg, setInitialsImg] = useState<SignatureImage | null>(null);
  const [rel, setRel] = useState<RelativePlacement | null>(null);
  const [skipSigned, setSkipSigned] = useState(true);

  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // tamanho visual de todas as páginas (para a rubrica na mesma posição relativa)
  useEffect(() => {
    if (!doc) return;
    let alive = true;
    void (async () => {
      const out: PageSize[] = [];
      for (let i = 1; i <= doc.numPages; i++) {
        const v = (await doc.getPage(i)).getViewport({ scale: 1 });
        out.push({ width: v.width, height: v.height });
      }
      if (alive) setPageSizes(out);
    })();
    return () => {
      alive = false;
    };
  }, [doc]);

  // iniciais renderizadas na mesma fonte/cor da assinatura
  useEffect(() => {
    if (!rubricar || rubSource !== "iniciais" || !initials.trim()) {
      setInitialsImg(null);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      void typedSignature(initials, meta?.font ?? "dancing", meta?.color ?? "#1e3a8a").then(
        (img) => {
          if (!alive) {
            if (img) URL.revokeObjectURL(img.url);
            return;
          }
          setInitialsImg((old) => {
            if (old) URL.revokeObjectURL(old.url);
            return img;
          });
        },
      );
    }, 150);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [rubricar, rubSource, initials, meta?.font, meta?.color]);

  const sigRef = useRef(sig);
  sigRef.current = sig;
  useEffect(
    () => () => {
      if (sigRef.current) URL.revokeObjectURL(sigRef.current.url);
    },
    [],
  );

  const rubImg = rubSource === "iniciais" ? initialsImg : sig;
  const sigAspect = sig ? sig.width / Math.max(1, sig.height) : 3;
  const rubAspect = rubImg ? rubImg.width / Math.max(1, rubImg.height) : 2;
  const effectiveRel = useMemo(() => {
    if (!pageSizes?.length) return null;
    const base = rel ?? defaultRubricaPlacement(rubAspect, pageSizes[0]);
    return clampRelative(base, rubAspect, pageSizes[0]);
  }, [rel, rubAspect, pageSizes]);

  const signedPages = useMemo(() => new Set(placements.map((p) => p.page)), [placements]);
  const rubricas = useMemo(() => {
    if (!rubricar || !rubImg || !pageSizes || !effectiveRel) return [];
    return rubricaObjects(
      pageSizes,
      effectiveRel,
      rubAspect,
      RUB,
      skipSigned ? signedPages : new Set(),
    );
  }, [rubricar, rubImg, pageSizes, effectiveRel, rubAspect, skipSigned, signedPages]);

  const lines = captionLines({ name, showName, showDate });
  const captions = useMemo(
    () =>
      placements
        .map((p) => captionObject(p, lines, CAPTION_COLOR))
        .filter((c): c is TextObj => !!c),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- linhas derivadas de name/showName/showDate
    [placements, name, showName, showDate],
  );

  const images = useMemo(() => {
    const m: Record<string, { url: string } | undefined> = {};
    if (sig) m[SIG] = { url: sig.url };
    if (rubImg) m[RUB] = { url: rubImg.url };
    return m;
  }, [sig, rubImg]);

  const pageObjects: OverlayObject[] = [
    ...placements.filter((p) => p.page === pageIndex),
    ...rubricas.filter((r) => r.page === pageIndex),
  ];
  const pageCaptions = captions.filter((c) => c.page === pageIndex);
  const badges = useMemo(() => {
    const m = new Map<number, number>();
    for (const o of [...placements, ...rubricas]) m.set(o.page, (m.get(o.page) ?? 0) + 1);
    return m;
  }, [placements, rubricas]);

  const scale = size && viewerWidth > 0 ? Math.min(viewerWidth, 900) / size.width : 0;

  const onSignatureReady = (img: SignatureImage, m: SignatureMeta) => {
    setSig((old) => {
      if (old) URL.revokeObjectURL(old.url);
      return img;
    });
    setMeta(m);
    if (m.name && !name) setName(m.name);
    if (m.name && !initials) setInitials(initialsFromName(m.name));
    // assinaturas já posicionadas mantêm a largura e ganham a nova proporção
    const aspect = img.width / Math.max(1, img.height);
    setPlacements((ps) => ps.map((p) => ({ ...p, h: p.w / aspect })));
    setCreating(false);
    setPlacing(true);
  };

  const placeAt = (pt: Pt) => {
    if (!sig || !size) return;
    const w = Math.min(size.width * 0.32, 190);
    const h = w / sigAspect;
    const obj: ImageObj = {
      id: newId(),
      type: "image",
      page: pageIndex,
      imageId: SIG,
      x: clamp(pt.x - w / 2, 0, size.width - w),
      y: clamp(pt.y - h / 2, 0, size.height - h),
      w,
      h,
    };
    setPlacements((ps) => [...ps, obj]);
    setSelectedId(obj.id);
    setPlacing(false);
  };

  const onObjectChange = (next: OverlayObject) => {
    if (next.type !== "image") return;
    if (next.imageId === RUB) {
      const ps = pageSizes?.[next.page];
      if (!ps) return;
      setRel({ rx: next.x / ps.width, ry: next.y / ps.height, rw: next.w / ps.width });
      return;
    }
    setPlacements((list) => list.map((p) => (p.id === next.id ? next : p)));
  };

  const removeSelected = () => {
    if (!selectedId) return;
    if (selectedId.startsWith("rubrica-")) setRubricar(false);
    else setPlacements((ps) => ps.filter((p) => p.id !== selectedId));
    setSelectedId(null);
  };

  const save = async () => {
    if (!sig) return;
    if (placements.length === 0 && rubricas.length === 0) {
      setError(
        "Toque na página para colocar sua assinatura (ou ative “Rubricar todas as páginas”).",
      );
      return;
    }
    if (showName && !name.trim()) {
      setError("Digite o nome que deve aparecer abaixo da assinatura (ou desligue essa opção).");
      return;
    }
    const ac = new AbortController();
    abortRef.current = ac;
    setError(null);
    setSaving(0.05);
    try {
      const imgs: Record<string, OverlayImage> = { [SIG]: { bytes: sig.bytes, format: "png" } };
      if (rubImg && rubricas.length) imgs[RUB] = { bytes: rubImg.bytes, format: "png" };
      const r = await applyOverlay(
        await readBytes(input.file),
        [...placements, ...captions, ...rubricas],
        imgs,
        { name: input.name, signal: ac.signal, onProgress: (f) => setSaving(0.1 + f * 0.85) },
      );
      if (ac.signal.aborted) return;
      const signedCount = new Set(placements.map((p) => p.page)).size;
      complete({
        message: "PDF assinado",
        files: [
          {
            name: outputName(input.name, "assinado", "pdf"),
            blob: blobFrom(r.bytes, "pdf"),
            note: `${placements.length} ${placements.length === 1 ? "assinatura" : "assinaturas"}${rubricas.length ? ` · ${rubricas.length} rubricas` : ""}`,
          },
        ],
        stats: [
          { label: "Assinaturas", value: String(placements.length), tone: "good" },
          { label: "Páginas rubricadas", value: String(rubricas.length) },
          { label: "Páginas com assinatura", value: `${signedCount} de ${numPages}` },
          { label: "Tamanho", value: formatBytes(r.bytes.length) },
        ],
        warnings: [
          "Assinatura eletrônica simples (imagem). Para assinatura com certificado digital, use ICP-Brasil ou a Assinatura Eletrônica gov.br.",
        ],
      });
    } catch (e) {
      if (ac.signal.aborted) return;
      console.error(e);
      setError(toUserMessage(e));
    } finally {
      setSaving(null);
    }
  };

  if (input.encrypted)
    return (
      <Notice
        title="PDF protegido por senha"
        text="Remova a senha com a ferramenta Desbloquear PDF (você precisa saber a senha) e depois assine."
        onReset={reset}
      />
    );
  if (docError)
    return <Notice title="Não foi possível abrir o PDF" text={docError} onReset={reset} />;
  if (saving !== null)
    return (
      <ProgressPanel
        fraction={saving}
        label="Assinando o PDF…"
        onCancel={() => {
          abortRef.current?.abort();
          setSaving(null);
        }}
      />
    );

  const selected = pageObjects.find((o) => o.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      <LegalNotice />

      {creating || !sig ? (
        <SignatureCreator
          initial={meta ?? undefined}
          onDone={onSignatureReady}
          onCancel={sig ? () => setCreating(false) : undefined}
        />
      ) : (
        <div
          className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-3"
          data-testid="signature-ready"
        >
          <div className="flex h-14 w-36 items-center justify-center rounded-xl border bg-white p-1">
            <img
              src={sig.url}
              alt="Sua assinatura"
              className="max-h-full max-w-full"
              data-testid="signature-thumb"
            />
          </div>
          <div className="flex flex-1 flex-wrap gap-2">
            <Button
              type="button"
              variant={placing ? "default" : "outline"}
              className="min-h-11"
              onClick={() => {
                setPlacing((p) => !p);
                setSelectedId(null);
              }}
              aria-pressed={placing}
              data-testid="place-mode"
            >
              <MapPin className="h-4 w-4" aria-hidden="true" />{" "}
              {placing ? "Toque na página…" : "Colocar com toque"}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => size && placeAt({ x: size.width * 0.7, y: size.height * 0.82 })}
              data-testid="place-here"
            >
              Colocar nesta página
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="min-h-11"
              onClick={() => setCreating(true)}
              data-testid="redo-signature"
            >
              <PenLine className="h-4 w-4" aria-hidden="true" /> Refazer assinatura
            </Button>
          </div>
        </div>
      )}

      {sig && !creating && (
        <p className="text-sm text-muted-foreground" aria-live="polite" data-testid="sign-hint">
          {placing
            ? "Toque no lugar da página onde a assinatura deve ficar."
            : "Arraste a assinatura para ajustar e use o canto para mudar o tamanho."}
        </p>
      )}

      <div ref={viewerRef} className="w-full">
        <div className="rounded-2xl bg-muted/60 p-0 sm:p-3">
          {doc && size && scale > 0 ? (
            <OverlayStage
              doc={doc}
              pageIndex={pageIndex}
              size={size}
              scale={scale}
              objects={pageObjects}
              images={images}
              selectedId={selectedId}
              interactive={!placing}
              drawing={placing && !!sig}
              onSelect={setSelectedId}
              onChange={onObjectChange}
              onDrawStart={() => undefined}
              onDrawEnd={placeAt}
              lockAspect={() => true}
              label={`Página ${pageIndex + 1} de ${numPages}`}
            >
              {pageCaptions.length > 0 && (
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                  viewBox={`0 0 ${size.width} ${size.height}`}
                  aria-hidden="true"
                >
                  {pageCaptions.map((c) => (
                    <ObjectShape key={c.id} o={c} images={{}} />
                  ))}
                </svg>
              )}
            </OverlayStage>
          ) : (
            <div
              className="mx-auto aspect-[1/1.414] w-full max-w-[900px] animate-pulse rounded bg-muted"
              aria-label="Carregando página"
            />
          )}
        </div>
      </div>
      <PageNav
        file={input}
        count={numPages}
        index={pageIndex}
        onChange={(i) => {
          setSelectedId(null);
          setPageIndex(clamp(i, 0, numPages - 1));
        }}
        badges={badges}
      />
      {selected && (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={removeSelected}
            data-testid="remove-signature"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {selected.id.startsWith("rubrica-") ? "Remover rubricas" : "Remover esta assinatura"}
          </Button>
        </div>
      )}

      {sig && (
        <div
          className="space-y-4 rounded-3xl border bg-card p-4 shadow-sm sm:p-6"
          data-testid="options"
        >
          <OptionSwitch
            label="Rubricar todas as páginas"
            description="Coloca a rubrica na mesma posição em todas as páginas, como se faz em contratos. Arraste-a em qualquer página para ajustar a posição de todas."
            checked={rubricar}
            onChange={(v) => {
              setRubricar(v);
              setSelectedId(null);
            }}
          />
          {rubricar && (
            <div className="space-y-3 border-l-2 pl-3">
              <OptionChoices
                label="Rubrica"
                value={rubSource}
                onChange={setRubSource}
                choices={[
                  { value: "assinatura", label: "Minha assinatura (menor)" },
                  { value: "iniciais", label: "Iniciais", description: "Ex.: MCS" },
                ]}
              />
              {rubSource === "iniciais" && (
                <OptionText
                  label="Iniciais da rubrica"
                  value={initials}
                  onChange={(v) => setInitials(v.slice(0, 6))}
                  placeholder="Ex.: MCS"
                />
              )}
              <OptionSwitch
                label="Não rubricar páginas que já têm a assinatura completa"
                checked={skipSigned}
                onChange={setSkipSigned}
              />
              <p className="text-xs text-muted-foreground" data-testid="rubrica-count">
                {rubricas.length} {rubricas.length === 1 ? "página receberá" : "páginas receberão"}{" "}
                rubrica.
              </p>
            </div>
          )}
          <OptionSwitch
            label="Adicionar a data abaixo da assinatura"
            description="Data de hoje no formato dd/mm/aaaa."
            checked={showDate}
            onChange={setShowDate}
          />
          <OptionSwitch
            label="Adicionar o nome abaixo da assinatura"
            checked={showName}
            onChange={setShowName}
          />
          {showName && (
            <OptionText
              label="Nome abaixo da assinatura"
              value={name}
              onChange={setName}
              placeholder="Ex.: Maria da Conceição"
              autoComplete="name"
            />
          )}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm"
          data-testid="error"
        >
          {error}
        </p>
      )}
      <div
        className={cn(
          "sticky bottom-3 z-20 flex flex-col items-center gap-2 sm:static",
          !sig && "hidden",
        )}
      >
        <Button
          type="button"
          size="lg"
          className="h-14 w-full max-w-md rounded-full text-lg font-semibold shadow-[var(--shadow-pop)] sm:shadow-[var(--shadow-card)]"
          onClick={() => void save()}
          disabled={!sig}
          data-testid="run"
        >
          Salvar PDF assinado
        </Button>
      </div>
      <div className="flex justify-center">
        <Button type="button" variant="ghost" size="sm" onClick={reset}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Escolher outro PDF
        </Button>
      </div>
    </div>
  );
}

function Notice({ title, text, onReset }: { title: string; text: string; onReset: () => void }) {
  return (
    <div
      className="rounded-3xl border border-dashed bg-card p-6 text-center sm:p-10"
      data-testid="error"
    >
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <p className="mx-auto mt-2 max-w-lg text-muted-foreground">{text}</p>
      <Button className="mt-5" variant="outline" onClick={onReset}>
        Escolher outro PDF
      </Button>
    </div>
  );
}

const mod: ToolModule<Record<string, never>> = {
  defaultOptions: {},
  actionLabel: "Salvar PDF assinado",
  Workspace: SignWorkspace,
};

export default mod;
