import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Resumir PDF com IA — resumo em português em segundos",
  metaDescription:
    "Resuma PDFs, Word e textos com inteligência artificial: resumo curto, executivo, detalhado, em tópicos ou por seção. O texto é extraído no seu aparelho.",
  h1: "Resumir PDF com IA",
  lead: "Entenda documentos longos em instantes: escolha o tipo de resumo e receba os pontos principais em português.",
  howTo: [
    "Entre na sua conta gratuita (os resumos usam créditos de IA).",
    "Envie o PDF, o arquivo Word (DOCX) ou um TXT. O texto é lido no seu aparelho.",
    "Escolha o tipo de resumo — curto, executivo, detalhado, em tópicos ou por seção — e o idioma.",
    "Confira o custo em créditos e toque em “Resumir”. Copie o resultado ou baixe em Markdown ou TXT.",
  ],
  sections: [
    {
      heading: "Como funciona por dentro",
      body: [
        "O arquivo não é enviado: o texto é extraído no navegador e só ele vai para o provedor de inteligência artificial configurado no site. Nada do conteúdo é guardado depois que o resumo é devolvido — registramos apenas o tipo de operação e o tamanho, para controle de créditos.",
        "Documentos muito longos são resumidos em etapas (cada parte vira notas e as notas viram o resumo final), o que mantém a qualidade e o custo sob controle.",
      ],
    },
    {
      heading: "Quando cada tipo de resumo ajuda",
      body: [
        "O resumo executivo é ideal para relatórios e propostas; em tópicos, para revisar matéria de estudo; por seção, para editais e apostilas longas; o detalhado, quando você precisa de tudo, mas mais curto.",
        "Para documentos escaneados (foto ou scanner), faça antes o OCR em PDF — sem texto reconhecido, a IA não tem o que ler.",
      ],
    },
  ],
  faq: [
    {
      q: "O resumo é confiável?",
      a: "A IA é instruída a usar somente o conteúdo do documento e a não inventar dados, mas pode errar. Para decisões importantes (valores, prazos, cláusulas), confira no original.",
    },
    {
      q: "Quantos créditos um resumo usa?",
      a: "1 crédito a cada 25 mil caracteres (cerca de 10 a 15 páginas de texto corrido), com mínimo de 1. O custo aparece antes de você confirmar.",
    },
    {
      q: "Meus documentos são usados para treinar a IA?",
      a: "Nós não usamos seus documentos para treinar modelos nem guardamos o conteúdo. As regras do provedor de IA contratado estão descritas na Política de Privacidade.",
    },
    {
      q: "Funciona com PDF escaneado?",
      a: "Só depois do OCR. Use a ferramenta OCR em PDF para reconhecer o texto e então resuma o arquivo pesquisável.",
    },
    {
      q: "Posso resumir em inglês ou espanhol?",
      a: "Sim. O documento pode estar em qualquer um desses idiomas e o resumo pode ser gerado em português, inglês ou espanhol.",
    },
  ],
  limitations: [
    "Requer conta e créditos de IA; o recurso só funciona quando um provedor de IA está ativo no site.",
    "Tabelas complexas e gráficos podem ser resumidos de forma incompleta, pois a IA recebe apenas o texto.",
    "O tamanho máximo por documento depende do plano (Grátis: cerca de 80 mil caracteres).",
  ],
};

export default content;
