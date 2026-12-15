/**
 * Relatório visual da ferramenta Verificar PDF (resultado de engine/inspect.ts).
 * Responsivo: uma coluna no celular, duas a partir de telas médias; valores longos quebram linha.
 */
import type { ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Info,
  Lock,
  Paperclip,
  ShieldAlert,
  Type,
  XCircle,
} from "lucide-react";
import {
  ANNOT_LABELS,
  FIELD_LABELS,
  VERDICT_LABELS,
  encryptionLabel,
  formatPdfDate,
  type FieldKind,
  type InspectReport,
} from "@/engine/inspect";
import { formatBytes } from "@/lib/files";
import { cn } from "@/lib/utils";

type Tone = "good" | "warn" | "bad" | "neutral";

const TONE_CLASS: Record<Tone, string> = {
  good: "border-primary/40 bg-secondary text-foreground",
  warn: "border-warning/60 bg-muted text-foreground",
  bad: "border-destructive/50 bg-destructive/10 text-foreground",
  neutral: "border-border bg-background text-foreground",
};

function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        TONE_CLASS[tone],
      )}
    >
      {children}
    </span>
  );
}

function Section({
  title,
  icon,
  children,
  testId,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <section className="min-w-0 rounded-2xl border bg-background p-4" data-testid={testId}>
      <h3 className="mb-3 flex items-center gap-2 font-semibold">
        <span className="text-primary" aria-hidden="true">
          {icon}
        </span>
        {title}
      </h3>
      <dl className="space-y-2 text-sm">{children}</dl>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  const empty = children === null || children === undefined || children === "";
  return (
    <div className="grid grid-cols-1 gap-0.5 sm:grid-cols-[minmax(8rem,40%)_1fr] sm:gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words font-medium [overflow-wrap:anywhere]">
        {empty ? <span className="font-normal text-muted-foreground">—</span> : children}
      </dd>
    </div>
  );
}

const yesNo = (b: boolean) => (b ? "Sim" : "Não");

function verdictTone(r: InspectReport): Tone {
  return r.integrity.verdict === "ok"
    ? "good"
    : r.integrity.verdict === "errors"
      ? "bad"
      : r.integrity.verdict === "warnings"
        ? "warn"
        : "neutral";
}

export function PdfReport({ report: r }: { report: InspectReport }) {
  const enc = r.encryption;
  const perms = enc.permissions;
  const fontsMissing = r.fonts.filter((f) => !f.embedded);
  return (
    <div className="space-y-4" data-testid="inspect-report">
      <div className="flex flex-wrap gap-2" aria-label="Resumo">
        <Pill tone="neutral">
          PDF {r.headerVersion ?? "?"}
          {r.catalogVersion ? ` (declara ${r.catalogVersion})` : ""}
        </Pill>
        {r.structureReadable && (
          <Pill tone="neutral">
            {r.pages.count} {r.pages.count === 1 ? "página" : "páginas"}
          </Pill>
        )}
        <Pill tone="neutral">{formatBytes(r.fileSize)}</Pill>
        <Pill tone={enc.status === "none" ? "good" : "warn"}>
          <Lock className="h-3 w-3" aria-hidden="true" /> {encryptionLabel(enc)}
        </Pill>
        <Pill tone={verdictTone(r)}>
          {r.integrity.verdict === "ok" ? (
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          ) : r.integrity.verdict === "errors" ? (
            <XCircle className="h-3 w-3" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          )}{" "}
          {VERDICT_LABELS[r.integrity.verdict]}
        </Pill>
        {r.javascript.present && <Pill tone="warn">Contém JavaScript</Pill>}
        {r.xmp.pdfa && <Pill tone="good">Declara {r.xmp.pdfa}</Pill>}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Propriedades" icon={<Info className="h-4 w-4" />} testId="report-props">
          {!r.infoReadable ? (
            <p className="text-muted-foreground">
              Protegidas pela senha de abertura. Informe a senha nas opções para ver título, autor e
              datas.
            </p>
          ) : (
            <>
              <Row label="Título">{r.info.title}</Row>
              <Row label="Autor">{r.info.author}</Row>
              <Row label="Assunto">{r.info.subject}</Row>
              <Row label="Palavras-chave">{r.info.keywords}</Row>
              <Row label="Aplicativo de criação">{r.info.creator}</Row>
              <Row label="Gerado por">{r.info.producer}</Row>
              <Row label="Criado em">
                {r.info.creationDate ? formatPdfDate(r.info.creationDate) : null}
              </Row>
              <Row label="Modificado em">
                {r.info.modDate ? formatPdfDate(r.info.modDate) : null}
              </Row>
              <Row label="Idioma">{r.language}</Row>
              {r.info.custom.map((c) => (
                <Row key={c.key} label={`Campo extra “${c.key}”`}>
                  {c.value}
                </Row>
              ))}
            </>
          )}
        </Section>

        <Section title="Páginas" icon={<FileText className="h-4 w-4" />} testId="report-pages">
          {!r.structureReadable ? (
            <p className="text-muted-foreground">
              O conteúdo está cifrado. Informe a senha de abertura para ver as páginas.
            </p>
          ) : (
            <>
              {r.pages.sizes.map((s) => (
                <Row
                  key={`${s.name}-${s.widthMm}-${s.heightMm}`}
                  label={`${s.count} ${s.count === 1 ? "página" : "páginas"}`}
                >
                  {s.name}{" "}
                  <span className="font-normal text-muted-foreground">
                    ({s.widthMm} × {s.heightMm} mm)
                  </span>
                </Row>
              ))}
              <Row label="Orientação">
                {[
                  r.pages.portrait && `${r.pages.portrait} retrato`,
                  r.pages.landscape && `${r.pages.landscape} paisagem`,
                  r.pages.square && `${r.pages.square} quadrada${r.pages.square > 1 ? "s" : ""}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Row>
              {r.pages.rotated > 0 && <Row label="Com rotação definida">{r.pages.rotated}</Row>}
              <Row label="Marcadores (sumário)">{r.bookmarks || "Nenhum"}</Row>
            </>
          )}
        </Section>

        <Section
          title="Segurança"
          icon={<ShieldAlert className="h-4 w-4" />}
          testId="report-security"
        >
          <Row label="Proteção">{encryptionLabel(enc)}</Row>
          {enc.method && <Row label="Criptografia">{enc.method}</Row>}
          {perms && (
            <>
              <Row label="Imprimir">{yesNo(perms.print)}</Row>
              <Row label="Copiar texto e imagens">{yesNo(perms.copy)}</Row>
              <Row label="Alterar o documento">{yesNo(perms.modify)}</Row>
              <Row label="Comentar">{yesNo(perms.annotate)}</Row>
              <Row label="Preencher formulários">{yesNo(perms.fillForms)}</Row>
              <Row label="Inserir, girar ou excluir páginas">{yesNo(perms.assemble)}</Row>
            </>
          )}
          {r.structureReadable && (
            <>
              <Row label="JavaScript">
                {r.javascript.present ? (
                  <ul className="list-disc space-y-0.5 pl-4 font-normal">
                    {r.javascript.locations.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                ) : (
                  "Não"
                )}
              </Row>
              <Row label="Assinaturas digitais">
                {r.forms.signatures
                  ? `${r.forms.signatures} campo${r.forms.signatures > 1 ? "s" : ""} · ${r.forms.signed} assinado${r.forms.signed === 1 ? "" : "s"}`
                  : "Nenhuma"}
              </Row>
            </>
          )}
        </Section>

        <Section title="Conteúdo" icon={<Paperclip className="h-4 w-4" />} testId="report-content">
          {!r.structureReadable ? (
            <p className="text-muted-foreground">Disponível depois de informar a senha.</p>
          ) : (
            <>
              <Row label="Campos de formulário">
                {r.forms.fields
                  ? `${r.forms.fields} (${Object.entries(r.forms.byKind)
                      .map(([k, n]) => `${n} ${FIELD_LABELS[k as FieldKind]}`)
                      .join(", ")})`
                  : "Nenhum"}
              </Row>
              {r.forms.xfa && (
                <Row label="Formulário XFA">Sim — pode não aparecer em todos os leitores</Row>
              )}
              <Row label="Anexos">
                {r.attachments.count ? (
                  <ul className="list-disc space-y-0.5 pl-4 font-normal">
                    {r.attachments.names.map((n, i) => (
                      <li key={`${n}-${i}`}>{n}</li>
                    ))}
                  </ul>
                ) : (
                  "Nenhum"
                )}
              </Row>
              <Row label="Anotações">
                {r.annotations.total ? (
                  <ul className="list-disc space-y-0.5 pl-4 font-normal">
                    {Object.entries(r.annotations.bySubtype).map(([k, n]) => (
                      <li key={k}>
                        {n} — {ANNOT_LABELS[k] ?? k}
                      </li>
                    ))}
                  </ul>
                ) : (
                  "Nenhuma"
                )}
              </Row>
              <Row label="Imagens">{r.images}</Row>
            </>
          )}
        </Section>

        <Section
          title={`Fontes (${r.fonts.length})`}
          icon={<Type className="h-4 w-4" />}
          testId="report-fonts"
        >
          {!r.structureReadable ? (
            <p className="text-muted-foreground">Disponível depois de informar a senha.</p>
          ) : r.fonts.length === 0 ? (
            <p className="text-muted-foreground">
              Nenhuma fonte encontrada — o PDF pode conter só imagens (documento digitalizado).
            </p>
          ) : (
            <>
              {fontsMissing.length > 0 && (
                <p className="rounded-xl bg-muted p-2 text-xs">
                  {fontsMissing.length === 1
                    ? "1 fonte não está incorporada"
                    : `${fontsMissing.length} fontes não estão incorporadas`}
                  : o leitor usa uma fonte parecida do aparelho, e a aparência pode mudar. Gráficas
                  e o padrão PDF/A exigem fontes incorporadas.
                </p>
              )}
              <ul className="divide-y" aria-label="Fontes do documento">
                {r.fonts.map((f) => (
                  <li
                    key={`${f.name}-${f.type}-${f.embedded}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-1.5"
                  >
                    <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                      {f.name} <span className="text-xs text-muted-foreground">({f.type})</span>
                    </span>
                    <Pill tone={f.embedded ? "good" : "warn"}>
                      {f.embedded
                        ? f.subset
                          ? "incorporada (parcial)"
                          : "incorporada"
                        : "não incorporada"}
                    </Pill>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Section>

        <Section
          title="Padrões e integridade"
          icon={<CheckCircle2 className="h-4 w-4" />}
          testId="report-integrity"
        >
          {r.structureReadable && (
            <>
              <Row label="Metadados XMP">
                {r.xmp.present ? (r.xmp.readable ? "Sim" : "Sim (ilegíveis)") : "Não"}
              </Row>
              <Row label="Declara PDF/A">{r.xmp.pdfa ?? "Não"}</Row>
              {r.xmp.pdfua && <Row label="Declara PDF/UA">{r.xmp.pdfua}</Row>}
              <Row label="PDF com tags (acessibilidade)">{yesNo(r.tagged)}</Row>
              <Row label="Otimizado para web">
                {r.linearized === null ? null : yesNo(r.linearized)}
              </Row>
            </>
          )}
          <Row label="Verificação estrutural">
            <Pill tone={verdictTone(r)}>{VERDICT_LABELS[r.integrity.verdict]}</Pill>
          </Row>
          {r.integrity.messages.length > 0 && (
            <details className="rounded-xl bg-muted p-2 text-xs">
              <summary className="cursor-pointer py-1 font-medium">
                Detalhes técnicos ({r.integrity.messages.length})
              </summary>
              <ul className="mt-1 space-y-1 font-mono break-words [overflow-wrap:anywhere]">
                {r.integrity.messages.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </details>
          )}
          {r.xmp.pdfa && (
            <p className="text-xs text-muted-foreground">
              A declaração de PDF/A é lida dos metadados; não é uma validação completa de
              conformidade.
            </p>
          )}
        </Section>
      </div>
    </div>
  );
}
