import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Traduzir PDF com IA — português, inglês e espanhol",
  metaDescription:
    "Traduza o texto de PDFs e documentos Word entre português, inglês e espanhol, página por página, e baixe em Word (DOCX) ou TXT.",
  h1: "Traduzir PDF",
  lead: "Traduza documentos inteiros entre português, inglês e espanhol, mantendo parágrafos e a ordem das páginas.",
  howTo: [
    "Entre na sua conta (recurso do plano Pro) e envie o PDF, DOCX ou TXT.",
    "Escolha o idioma de destino.",
    "Toque em “Traduzir” e acompanhe o progresso.",
    "Baixe a tradução em Word (DOCX) ou TXT, com a indicação de cada página.",
  ],
  sections: [
    {
      heading: "Tradução fiel do texto",
      body: [
        "A tradução é feita página por página, preservando parágrafos, listas e quebras de linha, sem resumir nem omitir trechos. Nomes próprios, números e códigos são mantidos.",
        "O resultado sai em Word para você revisar e ajustar o layout — o visual original do PDF (colunas, imagens e posição dos elementos) não é recriado.",
      ],
    },
  ],
  faq: [
    {
      q: "A tradução tem validade de tradução juramentada?",
      a: "Não. Traduções juramentadas no Brasil são feitas por tradutor público. Use esta ferramenta para entender e revisar documentos.",
    },
    {
      q: "Quantos créditos usa?",
      a: "A tradução custa o dobro de um resumo do mesmo tamanho (2 créditos a cada 25 mil caracteres), porque o texto gerado é tão longo quanto o original.",
    },
    {
      q: "Posso traduzir um PDF escaneado?",
      a: "Faça antes o OCR em PDF para reconhecer o texto.",
    },
    { q: "Quais idiomas são suportados?", a: "Português, inglês e espanhol, em qualquer direção." },
  ],
  limitations: [
    "Disponível no plano Pro; requer provedor de IA ativo no site.",
    "O layout visual do PDF não é preservado — apenas o texto e sua estrutura de parágrafos.",
    "Termos técnicos muito específicos podem precisar de revisão humana.",
  ],
};

export default content;
