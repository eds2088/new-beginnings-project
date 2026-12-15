import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Analisar contrato e documentos com IA — cláusulas e lacunas",
  metaDescription:
    "Identifique cláusulas importantes, informações ausentes e tópicos de contratos e documentos, ou gere perguntas e respostas para estudar. Com páginas de referência.",
  h1: "Analisar documento",
  lead: "Encontre as cláusulas que importam, o que está faltando e os principais tópicos — com a página de cada item.",
  howTo: [
    "Entre na sua conta (recurso do plano Pro) e envie o documento.",
    "Escolha a análise: cláusulas, informações faltantes, tópicos ou perguntas e respostas.",
    "Toque em “Analisar” e veja os itens com as páginas de referência.",
    "Baixe a análise em Markdown para compartilhar ou anotar.",
  ],
  sections: [
    {
      heading: "Para que serve cada análise",
      body: [
        "Cláusulas: obrigações, prazos, valores, multas, renovação automática e foro, explicados em linguagem simples. O que está faltando: datas, valores, partes ou assinaturas ausentes ou ambíguas. Tópicos: o índice do assunto. Perguntas e respostas: um roteiro de estudo a partir de apostilas e editais.",
        "A análise é informativa e não é aconselhamento jurídico: para contratos importantes, consulte um advogado.",
      ],
    },
  ],
  faq: [
    {
      q: "Substitui um advogado?",
      a: "Não. A ferramenta ajuda a ler e organizar o documento, mas não avalia riscos jurídicos do seu caso concreto.",
    },
    {
      q: "As páginas citadas são confiáveis?",
      a: "Só são mantidas páginas que existem no documento enviado; confira cada item no original.",
    },
    { q: "Quantos créditos usa?", a: "1 crédito a cada 25 mil caracteres (mínimo 1)." },
  ],
  limitations: [
    "Disponível no plano Pro; requer provedor de IA ativo no site.",
    "Documentos escaneados precisam de OCR antes.",
  ],
};

export default content;
