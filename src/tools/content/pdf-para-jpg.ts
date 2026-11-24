import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "PDF para JPG online grátis — converter PDF em imagem",
  metaDescription:
    "Transforme cada página do PDF em imagem JPG ou PNG em 72, 150 ou 300 DPI. Grátis, sem cadastro e direto no navegador: o arquivo não sai do aparelho.",
  h1: "PDF para JPG",
  lead: "Converta as páginas do seu PDF em imagens JPG ou PNG para postar, mandar no WhatsApp ou colar em uma apresentação.",
  howTo: [
    "Toque em “Escolher arquivos” e selecione um ou mais PDFs (até 10 de uma vez).",
    "Escolha o formato: JPG (arquivo menor) ou PNG (sem perda de qualidade).",
    "Defina a resolução — 150 DPI serve para a maioria dos usos; 300 DPI para imprimir — e, se quiser, só algumas páginas.",
    "Toque em “Converter em imagens” e baixe cada imagem ou todas juntas em um arquivo ZIP.",
  ],
  sections: [
    {
      heading: "JPG ou PNG: qual escolher?",
      body: [
        "O JPG usa compressão com perda: gera arquivos bem menores e é o formato mais aceito por aplicativos de mensagem, redes sociais e sites. Para páginas com fotos, a qualidade entre 80% e 90% costuma ser indistinguível do original.",
        "O PNG não perde nenhum detalhe e deixa letras e linhas finas mais nítidas, mas os arquivos ficam maiores. É a melhor escolha para tabelas, gráficos, plantas e páginas com muito texto que você vai ampliar.",
      ],
    },
    {
      heading: "Que resolução (DPI) usar",
      body: [
        "DPI é a quantidade de pixels por polegada da página. Uma folha A4 em 72 DPI vira uma imagem de 595 × 842 pixels; em 150 DPI, cerca de 1240 × 1754; em 300 DPI, cerca de 2480 × 3508.",
        "Para ver no celular ou postar, 150 DPI é suficiente. Para imprimir com nitidez, use 300 DPI. A resolução escolhida também é gravada nos metadados da imagem, para que editores e impressoras usem o tamanho físico correto.",
      ],
    },
    {
      heading: "Conversão no seu próprio aparelho",
      body: [
        "As páginas são desenhadas pelo pdf.js, o mesmo leitor de PDF usado pelo Firefox, diretamente no seu navegador. O PDF não é enviado para nenhum servidor, o que é importante para documentos pessoais, boletos e contratos.",
      ],
    },
  ],
  faq: [
    {
      q: "Como transformar só uma página do PDF em imagem?",
      a: "Em “Páginas”, escolha “Escolher páginas” e digite o número da página (por exemplo, 3). Também dá para informar intervalos, como 1-3, 5.",
    },
    {
      q: "Posso converter vários PDFs de uma vez?",
      a: "Sim, até 10 arquivos por vez. Cada página vira uma imagem com o nome do arquivo de origem e o número da página, e você baixa tudo junto em um ZIP.",
    },
    {
      q: "A imagem fica com a mesma qualidade do PDF?",
      a: "Depende da resolução escolhida. Textos e desenhos vetoriais ficam mais nítidos quanto maior o DPI. Fotos que já estavam no PDF em baixa resolução não ganham detalhes ao converter.",
    },
    {
      q: "Funciona com PDF protegido por senha?",
      a: "PDFs que pedem senha para abrir precisam ser desbloqueados antes, com a ferramenta Desbloquear PDF. PDFs que só têm restrição de edição ou impressão abrem normalmente.",
    },
    {
      q: "Dá para usar a imagem no story do Instagram?",
      a: "Sim. Escolha JPG em 150 DPI: a imagem de uma página A4 fica com cerca de 1240 pixels de largura, o suficiente para o story. Como a página A4 é mais estreita que a tela do story, podem sobrar bordas.",
    },
  ],
  limitations: [
    "Páginas muito grandes (como plantas em A0) em 300 DPI podem ser geradas com resolução menor por limite de memória do navegador, principalmente no celular. O aviso aparece no resultado.",
    "Cada página vira uma imagem inteira; para pegar apenas as fotos que estão dentro do PDF, use a ferramenta Extrair imagens.",
    "O fundo das imagens é sempre branco: áreas transparentes da página não ficam transparentes no PNG.",
  ],
};

export default content;
