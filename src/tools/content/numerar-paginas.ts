import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Numerar páginas de PDF online grátis — sem cadastro",
  metaDescription:
    "Coloque número de página no PDF, no rodapé ou no topo, em formatos como “Página 1 de 12”. Pule a capa e comece de qualquer número. Grátis, no navegador.",
  h1: "Numerar páginas do PDF",
  lead: "Adicione números de página no rodapé ou no topo, no formato que você precisar — de “1” a “Processo 123 — fl. 41”. Tudo acontece no seu navegador.",
  howTo: [
    "Escolha um ou mais PDFs (até 20 de uma vez) ou arraste os arquivos para a área tracejada.",
    "Toque no ponto da miniatura da página onde o número deve aparecer e escolha o formato.",
    "Se precisar, pule a capa, informe as páginas a numerar e o número inicial da contagem.",
    "Toque em “Numerar páginas” e baixe o PDF numerado — vários arquivos saem juntos em um .zip.",
  ],
  sections: [
    {
      heading: "Numeração de TCC e monografia no padrão ABNT",
      body: [
        "Pela norma ABNT NBR 14724, as páginas pré-textuais (folha de rosto, resumo, sumário…) são contadas, mas não numeradas. O número aparece a partir da primeira página da parte textual (normalmente a introdução), em algarismos arábicos, no canto superior direito, a 2 cm da borda superior e da borda direita.",
        "Para fazer isso aqui: escolha a posição “Topo, à direita”, ajuste a distância da borda para 2,0 cm, em “Páginas a numerar” digite o número da página da introdução seguido de hífen (por exemplo, 8-) e em “Começar a contagem em” coloque esse mesmo número. Confira sempre as regras da sua instituição, que podem complementar a norma.",
      ],
    },
    {
      heading: "Formatos prontos e modelo personalizado",
      body: [
        "Os formatos prontos cobrem o mais comum: “1”, “1 de 12”, “1/12”, “Página 1” e “Página 1 de 12”. No modelo personalizado, escreva o texto que quiser usando {n} para o número da página e {total} para o último número — por exemplo, “Processo 0001234-56 — fl. {n}” ou “Relatório anual · {n}/{total}”.",
        "O {total} é o último número que será impresso. Se você pular a capa de um documento de 12 páginas, a numeração vai de “1 de 11” a “11 de 11”.",
      ],
    },
    {
      heading: "Páginas giradas, escaneadas ou em tamanhos diferentes",
      body: [
        "O número é posicionado como a página aparece na tela: em páginas giradas ou deitadas (paisagem), ele fica de pé e no canto certo. Em PDFs com páginas de tamanhos variados, cada página recebe o número respeitando o próprio tamanho.",
        "Funciona também em documentos escaneados, porque o número é acrescentado por cima da página. O conteúdo original não é recomprimido nem alterado.",
      ],
    },
  ],
  faq: [
    {
      q: "Como numerar o PDF a partir da terceira página?",
      a: "Em “Páginas a numerar”, digite 3- (três e hífen). Se quiser que a terceira página mostre o número 3, coloque 3 em “Começar a contagem em”; se quiser que ela mostre 1, deixe o 1.",
    },
    {
      q: "Dá para deixar a capa sem número?",
      a: "Sim. Ative “Não numerar a primeira página (capa)”: a capa fica sem número e a contagem começa na página seguinte.",
    },
    {
      q: "Numerar as páginas diminui a qualidade do PDF?",
      a: "Não. Só é acrescentado o texto do número; textos, imagens e links do documento continuam exatamente como estavam.",
    },
    {
      q: "Posso numerar vários PDFs de uma vez?",
      a: "Sim, até 20 arquivos. Cada um é numerado de forma independente, com as mesmas opções, e você baixa todos em um .zip. Para uma numeração contínua entre arquivos, junte-os antes com a ferramenta Juntar PDF.",
    },
    {
      q: "Meu PDF tem senha. Consigo numerar?",
      a: "Primeiro remova a proteção com a ferramenta Desbloquear PDF (é preciso saber a senha). Depois numere normalmente.",
    },
  ],
  limitations: [
    "O número é desenhado por cima da página: se já houver um rodapé ou cabeçalho no mesmo lugar, os dois se sobrepõem. Nesse caso, mude a posição ou a distância da borda.",
    "Assinaturas digitais (como certificados ICP-Brasil) deixam de ser válidas, porque o documento é modificado.",
    "Caracteres que a fonte não tem, como emojis, são trocados por “?”.",
    "A prévia mostra uma página A4 em pé e é aproximada; o resultado final respeita o tamanho e a rotação de cada página.",
  ],
};

export default content;
