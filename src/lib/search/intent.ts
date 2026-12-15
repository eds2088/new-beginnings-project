import { TOOLS } from "@/tools/registry";
import type { ToolDef } from "@/tools/types";

/**
 * Busca por intenção 100% local (sem IA paga): normalização, sinônimos,
 * correspondência por prefixo e frases típicas em português.
 * Ex.: "meu pdf está muito grande para mandar no whatsapp" → Comprimir PDF.
 */

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOPWORDS = new Set(
  "a o as os um uma uns umas de do da dos das em no na nos nas para pra pro por com sem e ou que eu meu minha meus minhas seu sua quero preciso queria gostaria como fazer faz tem ter esta estao ta to e um isso esse essa este esta muito mais menos so arquivo arquivos documento documentos online gratis gratuito".split(
    " ",
  ),
);

/** Grupos de sinônimos → termo canônico presente nas keywords das ferramentas. */
const SYNONYMS: Record<string, string[]> = {
  comprimir: [
    "grande",
    "pesado",
    "pesada",
    "gigante",
    "enorme",
    "diminuir",
    "reduzir",
    "encolher",
    "compactar",
    "leve",
    "mb",
    "kb",
    "tamanho",
    "limite",
    "otimizar",
    "whatsapp",
    "zap",
    "wpp",
    "email",
    "anexo",
    "anexar",
    "upload",
  ],
  juntar: [
    "unir",
    "combinar",
    "mesclar",
    "agrupar",
    "emendar",
    "concatenar",
    "merge",
    "juntos",
    "junto",
    "varios",
    "tres",
    "dois",
  ],
  dividir: ["separar", "partir", "cortar", "split", "quebrar", "fatiar", "desmembrar"],
  remover: ["apagar", "excluir", "deletar", "tirar", "eliminar"],
  girar: ["virar", "rotacionar", "rodar", "deitado", "lado", "cabeca", "baixo", "torto"],
  word: ["docx", "doc", "editavel", "editar texto"],
  excel: ["planilha", "xlsx", "tabela", "tabelas", "csv"],
  jpg: [
    "foto",
    "fotos",
    "imagem",
    "imagens",
    "jpeg",
    "png",
    "print",
    "prints",
    "screenshot",
    "figura",
  ],
  assinar: ["assinatura", "rubrica", "rubricar", "firmar"],
  proteger: ["senha", "criptografar", "bloquear", "trancar", "seguranca"],
  desbloquear: ["destravar", "liberar", "abrir protegido", "esqueci"],
  ocr: [
    "escaneado",
    "escaneada",
    "digitalizado",
    "digitalizada",
    "scanner",
    "scan",
    "copiar texto",
    "ler",
  ],
  resumir: ["resumo", "sintese", "principais", "ler rapido", "resenha", "fichamento"],
  traduzir: ["traducao", "ingles", "espanhol", "idioma", "translate"],
  ocultar: ["tarjar", "tarja", "censurar", "anonimizar", "lgpd", "cpf", "cnpj", "esconder"],
  numerar: ["numeracao", "numero", "numeros", "paginacao"],
  editar: ["escrever", "anotar", "desenhar", "grifar", "destacar", "marcar"],
  comparar: ["diferenca", "diferencas", "mudou", "versoes", "versao", "alteracoes"],
  organizar: ["ordem", "reordenar", "ordenar", "mover", "posicao"],
};

const CANON: Record<string, string> = {};
for (const [canon, list] of Object.entries(SYNONYMS)) {
  CANON[canon] = canon;
  for (const w of list) CANON[normalize(w)] = canon;
}

function tokens(s: string): string[] {
  return normalize(s)
    .split(" ")
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

interface Indexed {
  tool: ToolDef;
  name: string;
  terms: Set<string>;
  phrases: string[];
}

const INDEX: Indexed[] = TOOLS.map((tool) => {
  const terms = new Set<string>();
  const add = (s: string) => tokens(s).forEach((t) => terms.add(CANON[t] ?? t));
  add(tool.name);
  add(tool.description);
  tool.keywords.forEach(add);
  tool.intents.forEach(add);
  return {
    tool,
    name: normalize(tool.name),
    terms,
    phrases: [...tool.keywords, ...tool.intents].map(normalize),
  };
});

export interface SearchHit {
  tool: ToolDef;
  score: number;
}

export function searchTools(query: string, limit = 8): SearchHit[] {
  const q = normalize(query);
  if (!q) return [];
  const qTokens = tokens(q);
  const canon = qTokens.map((t) => CANON[t] ?? t);
  const hits: SearchHit[] = [];
  for (const it of INDEX) {
    let score = 0;
    if (it.name === q) score += 100;
    else if (it.name.startsWith(q)) score += 60;
    else if (it.name.includes(q)) score += 40;
    for (const p of it.phrases) {
      if (p === q) score += 50;
      else if (q.length > 4 && (p.includes(q) || q.includes(p))) score += 18;
    }
    for (let i = 0; i < canon.length; i++) {
      const t = canon[i];
      if (it.terms.has(t)) score += 10;
      else if (t.length >= 3) {
        // prefixo (digitação incompleta: "compr" → comprimir)
        for (const term of it.terms) {
          if (term.startsWith(t) || (t.length >= 5 && t.startsWith(term))) {
            score += 5;
            break;
          }
        }
      }
    }
    // conversões "x para y": favorece a direção correta
    const m = q.match(/(\w+) (?:para|pra|em|pro|to) (\w+)/);
    if (m) {
      const [, a, b] = m;
      const ca = CANON[a] ?? a;
      const cb = CANON[b] ?? b;
      const id = it.tool.id;
      if (id === `${ca}-para-${cb}` || id === `${a}-para-${b}`) score += 80;
      else if (id.startsWith(`${ca}-para`) || id.endsWith(`para-${cb}`)) score += 8;
    }
    if (it.tool.popular) score += 1;
    if (score > 0) hits.push({ tool: it.tool, score });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
