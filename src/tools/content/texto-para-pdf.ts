import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Texto para PDF online grátis — converter TXT em PDF",
  metaDescription:
    "Converta arquivos .txt ou texto colado em PDF, em A4 ou Carta, com margens ABNT, fonte e espaçamento à escolha. Acentos preservados. Grátis e no navegador.",
  h1: "Texto para PDF",
  lead: "Cole um texto ou envie arquivos .txt e receba um PDF bem formatado, com quebra de linha e de página automáticas. Nada sai do seu aparelho.",
  howTo: [
    "Cole o texto no campo ou envie um ou mais arquivos .txt (até 10).",
    "Escolha o tamanho da página (A4 ou Carta), a fonte, o tamanho da letra, o espaçamento e as margens.",
    "Toque em “Converter para PDF”.",
    "Baixe o PDF — com vários arquivos, cada um vira um PDF e você pode baixar tudo em um .zip.",
  ],
  sections: [
    {
      heading: "Acentos e arquivos antigos do Bloco de Notas",
      body: [
        "Arquivos .txt salvos em UTF-8 (o padrão atual) e em Windows-1252 (o “ANSI” de versões antigas do Bloco de Notas, muito comum em arquivos brasileiros) são reconhecidos automaticamente, então “ação”, “pão” e “você” aparecem corretamente no PDF.",
        "Textos só com letras do português e símbolos comuns usam a fonte padrão do PDF (Helvetica ou Courier), que deixa o arquivo pequeno. Se houver outros alfabetos ou símbolos, como grego e cirílico, a fonte Roboto é incorporada automaticamente.",
      ],
    },
    {
      heading: "Como o texto é organizado nas páginas",
      body: [
        "As linhas são quebradas entre palavras para caber na margem; palavras muito longas, como links e códigos, são partidas para não sair da página. Linhas em branco e o recuo no começo das linhas são mantidos, e as tabulações viram espaços (paradas a cada 4 caracteres).",
        "Quando a página enche, o texto continua na seguinte. Se o arquivo tiver o caractere de quebra de página (usado por alguns sistemas em relatórios), uma página nova começa nesse ponto.",
      ],
    },
    {
      heading: "Quando usar a fonte monoespaçada",
      body: [
        "Na fonte monoespaçada (Courier), todas as letras têm a mesma largura. É a melhor escolha para código-fonte, registros (logs) e relatórios exportados por sistemas antigos, em que as colunas são alinhadas com espaços. Para textos corridos, a fonte normal é mais agradável de ler.",
      ],
    },
  ],
  faq: [
    {
      q: "O texto do PDF fica pesquisável e dá para copiar?",
      a: "Sim. O PDF é gerado com texto de verdade (não é uma imagem), então dá para pesquisar, selecionar e copiar.",
    },
    {
      q: "Posso converter vários arquivos .txt de uma vez?",
      a: "Sim, até 10 arquivos. Cada um vira um PDF separado. Se você também colar um texto no campo, ele vira mais um PDF.",
    },
    {
      q: "Por que apareceram caracteres estranhos como “Ã§” no lugar de “ç”?",
      a: "Isso acontece quando o arquivo já foi salvo com a codificação errada antes de chegar aqui. Abra o .txt no Bloco de Notas: se os caracteres estranhos já aparecem lá, corrija o texto e salve como UTF-8.",
    },
    {
      q: "Consigo colocar negrito, títulos ou imagens?",
      a: "Não: esta ferramenta converte texto simples. Para documentos com formatação, escreva no Word ou no Google Docs e salve como PDF pelo próprio programa (no Google Docs: Arquivo > Fazer download > PDF).",
    },
    {
      q: "Qual é o tamanho máximo de texto?",
      a: "Até 5 milhões de caracteres por arquivo — o suficiente para alguns milhares de páginas. Textos muito grandes podem demorar mais no celular.",
    },
  ],
  limitations: [
    "Converte apenas texto simples: negrito, itálico, títulos e a formatação de arquivos .md (Markdown) não são interpretados.",
    "Arquivos .txt salvos em UTF-16 (opção “Unicode” do Bloco de Notas) ainda não são aceitos no envio; salve-os como UTF-8 ou cole o texto no campo.",
    "Caracteres que a fonte não tem, como emojis, são trocados por “?”.",
    "Com caracteres fora do alfabeto latino básico, a fonte monoespaçada é substituída pela Roboto, que não é monoespaçada.",
  ],
};

export default content;
