import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Marca d'água em PDF online grátis — texto ou logotipo",
  metaDescription:
    "Coloque marca d'água no PDF: um texto como CONFIDENCIAL ou o seu logotipo, com transparência, inclinação e posição à escolha. Grátis e no seu navegador.",
  h1: "Colocar marca d'água em PDF",
  lead: "Carimbe um texto ou uma imagem em todas as páginas (ou só em algumas), com transparência, inclinação e posição ajustáveis. Sem cadastro e sem enviar o arquivo.",
  howTo: [
    "Escolha um ou mais PDFs (até 20 de uma vez).",
    "Digite o texto da marca d'água ou envie uma imagem PNG ou JPG, como o seu logotipo.",
    "Ajuste tamanho, cor, opacidade, inclinação e posição — a prévia mostra o resultado numa página A4.",
    "Toque em “Aplicar marca d'água” e baixe o PDF — vários arquivos saem juntos em um .zip.",
  ],
  sections: [
    {
      heading: "Proteja cópias de documentos pessoais",
      body: [
        "Ao enviar cópia de RG, CNH ou comprovante de residência para um cadastro, uma marca d'água com a finalidade e a data (por exemplo, “Cópia exclusiva para cadastro na imobiliária — nov/2026”) deixa claro para que aquela cópia serve e dificulta o reaproveitamento do documento em outro lugar.",
        "Para esse uso, prefira o mosaico: o texto se repete pela página inteira e não dá para simplesmente recortar a marca.",
      ],
    },
    {
      heading: "Texto, imagem e posições",
      body: [
        "Com texto, você escolhe tamanho, cor, negrito, opacidade e inclinação (reto, 45°, −45° ou vertical). Acentos e “ç” funcionam normalmente. Com imagem, use de preferência um PNG com fundo transparente; JPGs de celular são exibidos na posição certa.",
        "A marca pode ficar no centro, em qualquer um dos quatro cantos ou repetida em mosaico. Ela é posicionada como a página aparece na tela, inclusive em páginas giradas ou deitadas.",
      ],
    },
    {
      heading: "O que a marca d'água não faz",
      body: [
        "A marca d'água é uma camada acrescentada por cima do conteúdo. Ela inibe cópias e identifica o documento, mas quem tem um editor de PDF pode tentar removê-la. Se o objetivo é impedir a abertura do arquivo, use também a ferramenta Proteger PDF, que adiciona uma senha.",
      ],
    },
  ],
  faq: [
    {
      q: "Qual opacidade usar para a marca d'água não atrapalhar a leitura?",
      a: "Entre 20% e 35% costuma deixar a marca bem visível sem esconder o texto. Para logotipos discretos em um canto, valores maiores (60% a 100%) funcionam bem.",
    },
    {
      q: "A marca d'água fica atrás ou na frente do texto?",
      a: "Nesta ferramenta ela fica na frente, por cima do conteúdo, com a transparência que você escolher. Com opacidade baixa, o texto por baixo continua legível.",
    },
    {
      q: "Posso usar o logotipo da minha empresa?",
      a: "Sim. Escolha “Imagem” e envie o logotipo em PNG ou JPG. Você define a largura (em porcentagem da página), a posição e a opacidade.",
    },
    {
      q: "Dá para colocar a marca d'água só em algumas páginas?",
      a: "Sim. Em “Aplicar nas páginas”, informe as páginas, como 1-3, 8 ou 5- (da 5ª até a última). Deixe vazio para aplicar em todas.",
    },
    {
      q: "Consigo aplicar em vários PDFs de uma vez?",
      a: "Sim, até 20 arquivos por vez, todos com as mesmas opções. O download sai em um .zip.",
    },
  ],
  limitations: [
    "A marca d'água é acrescentada por cima do conteúdo e pode ser removida por quem tiver um editor de PDF.",
    "Assinaturas digitais (como certificados ICP-Brasil) deixam de ser válidas, porque o documento é modificado.",
    "Caracteres que a fonte não tem, como emojis, são trocados por “?”.",
    "PDFs protegidos por senha precisam ser desbloqueados antes (com a senha).",
  ],
};

export default content;
