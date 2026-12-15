import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "PDF para PowerPoint grátis — cada página vira um slide",
  metaDescription:
    "Converta PDF em apresentação PowerPoint (PPTX): cada página vira um slide do mesmo tamanho, com o texto nas anotações. Grátis e sem enviar o arquivo.",
  h1: "PDF para PowerPoint",
  lead: "Transforme cada página do PDF em um slide de PowerPoint com visual idêntico ao original — ótimo para apresentar um PDF em reunião, aula ou defesa de TCC.",
  howTo: [
    "Toque em “Escolher arquivos” e selecione o PDF (até 5 de uma vez).",
    "Escolha a qualidade das imagens e se quer o texto de cada página nas anotações do slide.",
    "Toque em “Converter para PowerPoint”.",
    "Baixe o arquivo .pptx e abra no PowerPoint, no Google Apresentações ou no LibreOffice Impress.",
  ],
  sections: [
    {
      heading: "Como fica a apresentação",
      body: [
        "Cada página do PDF é desenhada como uma imagem nítida e colocada em um slide com a mesma proporção da página — um PDF em A4 retrato gera slides em A4 retrato, e um PDF de slides em 16:9 gera slides 16:9. Assim nada sai do lugar: fontes, gráficos e cores ficam exatamente como no original.",
        "Importante: como a página vira imagem, o texto dentro do slide não é editável. Você pode adicionar caixas de texto, setas e animações por cima normalmente. Se precisa editar o texto, use a ferramenta PDF para Word.",
      ],
    },
    {
      heading: "Texto nas anotações do orador",
      body: [
        "Com a opção de anotações ligada, o texto de cada página vai para o painel de anotações do slide. Isso ajuda a apresentar (o texto aparece no modo apresentador), permite buscar palavras no PowerPoint e copiar trechos.",
        "Se o PDF for escaneado, não há texto selecionável e as anotações ficam vazias — a ferramenta avisa quando isso acontece.",
      ],
    },
    {
      heading: "Conversão no seu navegador",
      body: [
        "As páginas são renderizadas e a apresentação é montada no seu próprio aparelho: o PDF não é enviado para nenhum servidor nesta conversão. Em PDFs com muitas páginas, a qualidade padrão (150 DPI) gera arquivos menores e mais rápidos de abrir.",
      ],
    },
  ],
  faq: [
    {
      q: "Consigo editar o texto dos slides?",
      a: "Não diretamente: cada slide mostra a página como imagem, para manter o visual idêntico. O texto fica nas anotações do slide, de onde dá para copiar. Para editar o conteúdo, converta para Word ou edite o PDF antes.",
    },
    {
      q: "Qual qualidade escolher?",
      a: "A padrão (150 DPI) fica nítida em telas e projetores e gera um arquivo menor. A alta (200 DPI) deixa letras pequenas mais definidas, mas o arquivo fica maior.",
    },
    {
      q: "O tamanho do slide fica igual ao da página?",
      a: "Sim, o slide segue a proporção da página do PDF. Se o PDF misturar páginas de tamanhos diferentes, o slide usa o tamanho mais comum e as outras páginas são encaixadas no centro, sem distorcer.",
    },
    {
      q: "Funciona no Google Apresentações?",
      a: "Sim. O .pptx abre no PowerPoint, no Google Apresentações, no Keynote e no LibreOffice Impress.",
    },
    {
      q: "Preciso pagar ou fazer cadastro?",
      a: "Não. A conversão é gratuita e sem cadastro.",
    },
  ],
  limitations: [
    "Os slides contêm a página como imagem: o texto, as tabelas e os gráficos não são editáveis no PowerPoint.",
    "Links, vídeos e animações do PDF não funcionam nos slides.",
    "PDFs com muitas páginas geram apresentações grandes; em celulares, prefira a qualidade padrão.",
  ],
};

export default content;
