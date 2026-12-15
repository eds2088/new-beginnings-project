import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Conversar com PDF — pergunte ao documento com IA",
  metaDescription:
    "Faça perguntas sobre contratos, editais e relatórios em PDF e receba respostas com a página de referência. Em português, com controle de privacidade.",
  h1: "Conversar com PDF",
  lead: "Pergunte o que quiser ao documento e receba respostas diretas, com a página de onde a informação foi tirada.",
  howTo: [
    "Entre na sua conta e envie o PDF (ou DOCX/TXT).",
    "Escreva sua pergunta — ou toque em uma das sugestões, como “Quais são os prazos?”.",
    "Leia a resposta e confira a página indicada no documento original.",
    "Continue perguntando; no fim, baixe a conversa em TXT se quiser.",
  ],
  sections: [
    {
      heading: "Respostas com referência, sem invenção",
      body: [
        "O documento é dividido em trechos no seu aparelho e, a cada pergunta, só os trechos mais relevantes (com o número da página) são enviados à IA. A resposta precisa indicar as páginas usadas; páginas que não estavam nos trechos enviados são descartadas automaticamente.",
        "Quando a informação não está no documento, a resposta diz isso — em vez de inventar.",
      ],
    },
    {
      heading: "Ideias de uso",
      body: [
        "Editais de concurso (requisitos, datas, documentos exigidos), contratos (multas, reajuste, rescisão), manuais e relatórios técnicos. Para uma visão geral, comece pelo Resumir PDF; para uma lista de cláusulas, use Analisar documento.",
      ],
    },
  ],
  faq: [
    {
      q: "Quanto custa cada pergunta?",
      a: "1 crédito por pergunta, independentemente do tamanho do documento — só os trechos relevantes são enviados.",
    },
    {
      q: "A IA lê o documento inteiro?",
      a: "A cada pergunta, ela recebe os trechos mais relacionados (busca feita no seu aparelho). Perguntas muito amplas podem precisar ser divididas em perguntas mais específicas.",
    },
    {
      q: "Posso confiar na página indicada?",
      a: "A página vem do trecho realmente enviado, o que facilita conferir. Ainda assim, confirme a informação no original antes de decisões importantes.",
    },
    {
      q: "A conversa fica salva?",
      a: "Não guardamos o conteúdo da conversa no servidor. Ela fica na sua tela até você sair; baixe o TXT se quiser guardar.",
    },
  ],
  limitations: [
    "Requer conta, créditos e um provedor de IA ativo no site.",
    "PDFs escaneados precisam de OCR antes.",
    "A busca dos trechos é por palavras (com tolerância a acentos e plurais); sinônimos muito diferentes podem não ser encontrados — reformule a pergunta.",
  ],
};

export default content;
