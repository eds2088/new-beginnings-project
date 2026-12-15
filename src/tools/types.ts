import type { ComponentType, ReactNode } from "react";

/** Categorias exibidas no catálogo. */
export type ToolCategory =
  | "organizar"
  | "converter"
  | "otimizar"
  | "editar"
  | "seguranca"
  | "ocr"
  | "ia";

/**
 * Onde o processamento acontece:
 * - local: 100% no navegador do usuário (arquivo não sai do aparelho).
 * - server: precisa de um serviço de conversão externo configurado (adaptador).
 * - ai: precisa de provedor de IA configurado + conta (créditos).
 * - hybrid: funciona localmente; um modo de maior fidelidade usa servidor quando ativado.
 */
export type ProcessingMode = "local" | "server" | "ai" | "hybrid";

/** Tipos de arquivo reconhecidos por assinatura (magic bytes) e extensão. */
export type FileKind =
  | "pdf"
  | "jpg"
  | "png"
  | "webp"
  | "gif"
  | "bmp"
  | "docx"
  | "xlsx"
  | "pptx"
  | "doc"
  | "xls"
  | "ppt"
  | "odt"
  | "ods"
  | "odp"
  | "html"
  | "txt"
  | "unknown";

export interface ToolFaq {
  q: string;
  a: string;
}

/** Metadados leves de uma ferramenta (sem imports pesados). */
export interface ToolDef {
  /** Identificador estável e slug da URL (ex.: "juntar-pdf"). Não alterar após publicado. */
  id: string;
  /** Nome curto exibido em cards e menus. */
  name: string;
  /** Uma frase descrevendo o que a ferramenta faz. */
  description: string;
  category: ToolCategory;
  /** Nome de um ícone lucide-react (ver components/tool/ToolIcon.tsx). */
  icon: string;
  mode: ProcessingMode;
  /** Tipos de entrada aceitos. */
  accepts: FileKind[];
  /** Quantidade de arquivos. */
  minFiles: number;
  maxFiles: number;
  /** Se verdadeiro, cada arquivo é processado de forma independente (lote) e o resultado vira ZIP. */
  batch?: boolean;
  /** Tipos de saída típicos (para sugerir encadeamento). */
  outputs: (FileKind | "zip" | "json" | "csv")[];
  /** Palavras e sinônimos para a busca por intenção (sem acento, minúsculas). */
  keywords: string[];
  /** Frases de intenção típicas ("meu pdf está muito grande"). */
  intents: string[];
  popular?: boolean;
  /** Ferramentas relacionadas (ids). */
  related: string[];
  /** Plano mínimo. Ferramentas locais são sempre gratuitas. */
  plan: "free" | "pro";
  /** Exige login (somente IA/servidor). */
  requiresAccount?: boolean;
  /** Pode ser usada como etapa em um fluxo encadeado. */
  pipeline?: boolean;
  /** Recurso de servidor que precisa estar ativo (ver /api/capabilities). */
  capability?: "ai" | "office" | "html-url";
  /** Novo / beta. */
  badge?: "novo" | "beta";
}

/** Conteúdo editorial de SEO de cada ferramenta (carregado só na página da ferramenta). */
export interface ToolContent {
  /** <title> (até ~60 caracteres). */
  title: string;
  /** meta description (até ~155 caracteres). */
  metaDescription: string;
  /** H1 visível. */
  h1: string;
  /** Subtítulo abaixo do H1. */
  lead: string;
  /** Passo a passo (3 a 5 passos). */
  howTo: string[];
  /** Blocos explicativos (título + parágrafos) com conteúdo útil e verdadeiro. */
  sections: { heading: string; body: string[] }[];
  faq: ToolFaq[];
  /** Limitações reais (exibidas com transparência). */
  limitations?: string[];
}

/** Arquivo de entrada já identificado. */
export interface InputFile {
  id: string;
  file: File;
  name: string;
  size: number;
  kind: FileKind;
  /** Número de páginas (PDF), quando conhecido. */
  pageCount?: number;
  /** PDF protegido por senha (detectado ao abrir). */
  encrypted?: boolean;
}

export interface OutputFile {
  name: string;
  blob: Blob;
  /** Observação exibida junto ao arquivo (ex.: "12 páginas"). */
  note?: string;
}

export interface RunStat {
  label: string;
  value: string;
  tone?: "default" | "good" | "warn";
}

export interface RunResult {
  files: OutputFile[];
  /** Mensagem principal do resultado. */
  message?: string;
  stats?: RunStat[];
  /** Texto para exibir/copiar inline (OCR, PDF para texto, IA). */
  text?: string;
  /** Conteúdo rico opcional (ex.: diff de comparação, tabela extraída). */
  extra?: ReactNode;
  /** Avisos honestos (ex.: "o arquivo já estava otimizado"). */
  warnings?: string[];
}

export interface RunContext {
  /** progresso 0..1 e rótulo opcional. */
  onProgress: (fraction: number, label?: string) => void;
  signal: AbortSignal;
}

export interface OptionsProps<O> {
  files: InputFile[];
  value: O;
  onChange: (next: O) => void;
  disabled?: boolean;
}

export interface WorkspaceProps {
  def: ToolDef;
  files: InputFile[];
  /** Substitui a lista de arquivos (ex.: adicionar outro PDF). */
  setFiles: (files: InputFile[]) => void;
  /** Volta para a seleção de arquivos. */
  reset: () => void;
  /** Conclui com um resultado (mostra painel de download e sugestões). */
  complete: (result: RunResult) => void;
}

/**
 * Módulo de uma ferramenta (carregado sob demanda).
 * Ferramentas simples definem `run` (+ `Options`). Ferramentas interativas
 * (editor, organizar, assinar, redigir, chat) definem `Workspace`.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- módulos têm opções heterogêneas
export interface ToolModule<O = any> {
  defaultOptions: O;
  Options?: ComponentType<OptionsProps<O>>;
  /** Retorna mensagem de erro amigável ou null. */
  validate?: (files: InputFile[], options: O) => string | null;
  run?: (files: InputFile[], options: O, ctx: RunContext) => Promise<RunResult>;
  Workspace?: ComponentType<WorkspaceProps>;
  /** Rótulo do botão principal (padrão: nome da ferramenta). */
  actionLabel?: string;
}

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  organizar: "Organizar PDF",
  converter: "Converter",
  otimizar: "Otimizar",
  editar: "Editar e assinar",
  seguranca: "Segurança",
  ocr: "OCR",
  ia: "Inteligência artificial",
};

export const CATEGORY_ORDER: ToolCategory[] = [
  "organizar",
  "otimizar",
  "converter",
  "editar",
  "seguranca",
  "ocr",
  "ia",
];

export const KIND_LABELS: Record<FileKind, string> = {
  pdf: "PDF",
  jpg: "JPG",
  png: "PNG",
  webp: "WEBP",
  gif: "GIF",
  bmp: "BMP",
  docx: "Word (DOCX)",
  xlsx: "Excel (XLSX)",
  pptx: "PowerPoint (PPTX)",
  doc: "Word 97-2003 (DOC)",
  xls: "Excel 97-2003 (XLS)",
  ppt: "PowerPoint 97-2003 (PPT)",
  odt: "OpenDocument Texto",
  ods: "OpenDocument Planilha",
  odp: "OpenDocument Apresentação",
  html: "HTML",
  txt: "Texto",
  unknown: "Desconhecido",
};
