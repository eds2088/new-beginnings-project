import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "PowerPoint para PDF — converter PPTX em PDF",
  metaDescription:
    "Converta apresentações PPTX, PPT e ODP em PDF mantendo o layout dos slides. Conversão feita em servidor, com o arquivo apagado logo após o resultado.",
  h1: "PowerPoint para PDF",
  lead: "Transforme sua apresentação em PDF para enviar, imprimir ou projetar em qualquer computador, com cada slide numa página.",
  howTo: [
    "Toque em “Escolher arquivos” e selecione a apresentação (.pptx, .ppt ou .odp) — até 5 por vez.",
    "Toque em “Converter para PDF”: o arquivo é enviado para o serviço de conversão.",
    "Baixe o PDF (várias apresentações vêm juntas num ZIP).",
  ],
  sections: [
    {
      heading: "Por que esta conversão é feita em servidor",
      body: [
        "Slides misturam fontes, imagens, formas, gráficos e posicionamento livre. Para o PDF sair igual ao que você vê no PowerPoint, a apresentação precisa ser desenhada por um programa de escritório completo (como o LibreOffice), o que não dá para fazer com fidelidade dentro do navegador.",
        "Por isso esta ferramenta depende de um serviço de conversão em servidor. Enquanto ele não estiver ativado neste site, a ferramenta fica indisponível — não oferecemos uma versão improvisada que entregue slides desconfigurados.",
      ],
    },
    {
      heading: "Alternativas enquanto isso",
      body: [
        "No PowerPoint (Windows ou Mac): Arquivo → Salvar como (ou Exportar) → PDF. No Google Apresentações: Arquivo → Fazer download → Documento PDF. No LibreOffice Impress: Arquivo → Exportar como PDF. No celular, o app do PowerPoint também permite compartilhar a apresentação como PDF.",
        "Depois de gerar o PDF, você pode usar as outras ferramentas daqui — como Comprimir PDF para reduzir o tamanho antes de enviar por e-mail ou WhatsApp.",
      ],
    },
  ],
  faq: [
    {
      q: "Meu arquivo fica guardado no servidor?",
      a: "Não. Quando a conversão estiver ativa, o arquivo é enviado apenas para gerar o PDF e não é guardado depois do resultado.",
    },
    {
      q: "As animações e transições aparecem no PDF?",
      a: "Não. O PDF é estático: cada slide vira uma página com o estado final, sem animações, transições, vídeos ou áudio.",
    },
    {
      q: "Por que a ferramenta aparece como “ainda não ativa”?",
      a: "Porque o serviço de conversão em servidor ainda não foi configurado neste site. Assim que for ativado, a ferramenta passa a funcionar nesta mesma página.",
    },
    {
      q: "As anotações do apresentador entram no PDF?",
      a: "Não: o PDF traz os slides. Para imprimir com anotações, use no PowerPoint a opção de exportar com o layout “Anotações”.",
    },
  ],
  limitations: [
    "Depende de um serviço de conversão em servidor; enquanto ele não estiver ativado, a ferramenta não funciona.",
    "Animações, transições, vídeos e áudios não fazem parte do PDF.",
    "Fontes que não estiverem instaladas no servidor de conversão podem ser substituídas por fontes parecidas.",
  ],
};

export default content;
