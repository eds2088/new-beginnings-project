import { useMemo, useRef, useState } from "react";
import { Send, User, Bot, Download } from "lucide-react";
import type { ToolModule, WorkspaceProps } from "@/tools/types";
import { AiWorkspace, type AiDoc } from "@/components/tool/AiWorkspace";
import { AiError, AI_DISCLAIMER, PageRefs, useAiRun } from "@/components/tool/ai-common";
import { Button } from "@/components/ui/button";
import { buildIndex, chunkDocument, chunksAsPages, retrieve } from "@/lib/ai/retrieval";
import { blobFrom, downloadBlob, outputName } from "@/lib/files";

interface Msg {
  role: "user" | "assistant";
  content: string;
  pages?: number[];
  found?: boolean;
}

const SUGGESTIONS = [
  "Do que trata este documento?",
  "Quais são os prazos e datas importantes?",
  "Quais valores aparecem no documento?",
  "Há multas ou penalidades?",
];

function Chat({ doc }: { doc: AiDoc }) {
  const index = useMemo(() => buildIndex(chunkDocument(doc.pages)), [doc.pages]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const ai = useAiRun("chat");
  const endRef = useRef<HTMLDivElement>(null);

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || ai.busy) return;
    setQ("");
    const history = msgs.slice(-6).map((m) => ({ role: m.role, content: m.content }));
    setMsgs((m) => [...m, { role: "user", content: text }]);
    const chunks = retrieve(
      index,
      `${text} ${msgs
        .filter((m) => m.role === "user")
        .slice(-1)
        .map((m) => m.content)
        .join(" ")}`,
    );
    const r = await ai.run({
      pages: chunksAsPages(chunks),
      question: text,
      history,
      fileName: doc.file?.name,
    });
    if (r)
      setMsgs((m) => [
        ...m,
        {
          role: "assistant",
          content: r.result.resposta,
          pages: r.result.paginas,
          found: r.result.encontrado,
        },
      ]);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);
  };

  return (
    <div className="rounded-3xl border bg-card">
      <div
        className="max-h-[60vh] min-h-64 space-y-4 overflow-y-auto p-4 sm:p-6"
        aria-live="polite"
        data-testid="chat-log"
      >
        {msgs.length === 0 && (
          <div>
            <p className="text-sm text-muted-foreground">
              Pergunte qualquer coisa sobre o documento. As respostas indicam a página de onde a
              informação foi tirada.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void ask(s)}
                  className="rounded-full border px-3 py-2 text-sm hover:bg-muted"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex"}>
            <div
              className={
                m.role === "user"
                  ? "max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-primary-foreground"
                  : "max-w-[90%] rounded-2xl rounded-bl-sm bg-muted px-4 py-2.5"
              }
            >
              <span className="sr-only">{m.role === "user" ? "Você:" : "Assistente:"}</span>
              {m.role === "user" ? (
                <User className="mb-1 h-3.5 w-3.5 opacity-70" aria-hidden="true" />
              ) : (
                <Bot className="mb-1 h-3.5 w-3.5 text-primary" aria-hidden="true" />
              )}
              <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
              {m.role === "assistant" &&
                (m.pages?.length ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Fonte:
                    <PageRefs pages={m.pages} />
                  </p>
                ) : m.found === false ? (
                  <p className="mt-1 text-xs text-muted-foreground">Não encontrado no documento.</p>
                ) : null)}
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <div className="border-t p-3 sm:p-4">
        <AiError error={ai.error} />
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(q);
          }}
        >
          <label htmlFor="chat-q" className="sr-only">
            Sua pergunta
          </label>
          <input
            id="chat-q"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Escreva sua pergunta…"
            className="h-12 min-w-0 flex-1 rounded-full border bg-background px-4 text-base"
            maxLength={2000}
            enterKeyHint="send"
          />
          <Button
            type="submit"
            size="icon"
            className="h-12 w-12 shrink-0 rounded-full"
            disabled={ai.busy || !q.trim()}
            aria-label="Enviar pergunta"
          >
            <Send className="h-5 w-5" />
          </Button>
        </form>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>1 crédito por pergunta · {AI_DISCLAIMER}</span>
          {msgs.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const txt = msgs
                  .map(
                    (m) =>
                      `${m.role === "user" ? "Você" : "Assistente"}: ${m.content}${m.pages?.length ? ` (p. ${m.pages.join(", ")})` : ""}`,
                  )
                  .join("\n\n");
                downloadBlob(
                  blobFrom(txt, "txt"),
                  outputName(doc.file?.name ?? "conversa", "conversa", "txt"),
                );
              }}
            >
              <Download className="h-4 w-4" aria-hidden="true" /> Baixar conversa
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function Workspace(props: WorkspaceProps) {
  return (
    <AiWorkspace props={props} task="chat">
      {(doc) => <Chat doc={doc} />}
    </AiWorkspace>
  );
}

const mod: ToolModule<Record<string, never>> = { defaultOptions: {}, Workspace };
export default mod;
