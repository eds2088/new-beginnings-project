import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Coins, FileText, Loader2, LogIn, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FileDropzone } from "./FileDropzone";
import { useAuth } from "@/lib/auth";
import { ACCOUNTS_ENABLED } from "@/lib/env";
import { extractDocumentText } from "@/lib/ai/extract-text";
import { creditCost, totalChars, type AiTask, type PageText } from "@/lib/ai/contract";
import { toInputFile, formatBytes } from "@/lib/files";
import { toUserMessage } from "@/lib/errors";
import type { InputFile, WorkspaceProps } from "@/tools/types";

/**
 * Base das ferramentas de IA: exige conta, extrai o texto NO NAVEGADOR,
 * mostra tamanho e custo em créditos antes de enviar e delega a interação à ferramenta.
 */
export interface AiDoc {
  file: InputFile | null;
  pages: PageText[];
  realPages: boolean;
  chars: number;
}

export function AiWorkspace({
  props,
  task,
  allowPaste = false,
  children,
}: {
  props: WorkspaceProps;
  task: AiTask;
  allowPaste?: boolean;
  children: (doc: AiDoc, helpers: { cost: number }) => ReactNode;
}) {
  const { user, loading } = useAuth();
  const [doc, setDoc] = useState<AiDoc | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [pasted, setPasted] = useState("");
  const file = props.files[0] ?? null;

  useEffect(() => {
    if (!file) return;
    let alive = true;
    setExtracting(true);
    extractDocumentText(file)
      .then(({ pages, realPages }) => {
        if (!alive) return;
        const chars = totalChars(pages);
        if (chars < 20)
          toast.warning(
            "Quase nenhum texto encontrado. Se o documento for escaneado, use primeiro o OCR em PDF.",
          );
        setDoc({ file, pages, realPages, chars });
      })
      .catch((e) => alive && toast.error(toUserMessage(e)))
      .finally(() => alive && setExtracting(false));
    return () => {
      alive = false;
    };
  }, [file]);

  const cost = useMemo(() => (doc ? creditCost(task, doc.chars) : 0), [doc, task]);

  if (!ACCOUNTS_ENABLED) {
    return (
      <div className="rounded-3xl border border-dashed bg-card p-8 text-center">
        <p className="text-muted-foreground">
          As contas de usuário ainda não foram ativadas neste site, por isso os recursos de IA estão
          indisponíveis.
        </p>
      </div>
    );
  }
  if (loading) return <div className="h-48 animate-pulse rounded-3xl bg-muted" />;
  if (!user) {
    return (
      <div className="rounded-3xl border bg-card p-8 text-center shadow-[var(--shadow-card)]">
        <Sparkles className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
        <h2 className="mt-3 font-display text-xl font-bold">Entre para usar a IA</h2>
        <p className="mx-auto mt-2 max-w-md text-muted-foreground">
          A conta é gratuita e inclui créditos diários. O texto do documento é extraído no seu
          aparelho; só o texto vai para a IA, e não guardamos o conteúdo.
        </p>
        <Button asChild size="lg" className="mt-5 rounded-full">
          <Link to="/conta" search={{ voltar: `/${props.def.id}` }}>
            <LogIn className="h-4 w-4" aria-hidden="true" /> Entrar ou criar conta
          </Link>
        </Button>
      </div>
    );
  }

  if (!file && !doc) {
    return (
      <div className="space-y-4">
        <FileDropzone
          accepts={props.def.accepts}
          multiple={false}
          onFiles={async (fs) => props.setFiles([await toInputFile(fs[0])])}
          hint="PDF, Word (DOCX) ou texto (TXT)"
        />
        {allowPaste && (
          <div className="rounded-3xl border bg-card p-5">
            <label htmlFor="ai-paste" className="text-sm font-semibold">
              Ou cole o texto
            </label>
            <textarea
              id="ai-paste"
              rows={8}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              className="mt-2 w-full rounded-xl border bg-background p-3 text-base"
              placeholder="Cole aqui o texto que você quer revisar…"
            />
            <Button
              className="mt-3 rounded-full"
              disabled={pasted.trim().length < 5}
              onClick={() => {
                const pages = [{ page: 1, text: pasted.trim() }];
                setDoc({ file: null, pages, realPages: false, chars: totalChars(pages) });
              }}
            >
              Usar este texto
            </Button>
          </div>
        )}
      </div>
    );
  }

  if (extracting || !doc) {
    return (
      <div
        className="flex items-center justify-center gap-3 rounded-3xl border bg-card p-10"
        role="status"
      >
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden="true" /> Lendo o texto
        do documento no seu aparelho…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border bg-card p-4 text-sm">
        <span className="flex items-center gap-2 font-medium">
          <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
          {doc.file ? doc.file.name : "Texto colado"}
        </span>
        {doc.file && <span className="text-muted-foreground">{formatBytes(doc.file.size)}</span>}
        <span className="text-muted-foreground">
          {doc.chars.toLocaleString("pt-BR")} caracteres
          {doc.realPages ? ` · ${doc.pages.length} páginas` : ""}
        </span>
        <span
          className="ml-auto flex items-center gap-1.5 font-medium"
          title="Custo estimado em créditos de IA"
        >
          <Coins className="h-4 w-4 text-warning" aria-hidden="true" /> {cost} crédito
          {cost === 1 ? "" : "s"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setDoc(null);
            props.reset();
          }}
        >
          Trocar
        </Button>
      </div>
      {children(doc, { cost })}
    </div>
  );
}
