import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Dividir PDF online grátis — separar páginas em vários arquivos",
  metaDescription:
    "Divida um PDF por intervalos, a cada N páginas, página por página ou ao meio. Grátis, sem cadastro e sem enviar o arquivo: tudo acontece no navegador.",
  h1: "Dividir PDF",
  lead: "Separe um PDF em vários arquivos: por intervalos de páginas, em blocos do mesmo tamanho, uma página por arquivo ou ao meio. Sem perder qualidade e sem enviar nada para a internet.",
  howTo: [
    "Clique em “Escolher arquivo” (ou arraste o PDF para a área tracejada).",
    "Escolha como dividir: por intervalos, a cada N páginas, cada página em um arquivo ou ao meio.",
    "No modo por intervalos, digite um intervalo para cada arquivo, separados por vírgula — por exemplo, 1-3, 4-8, 9-. A prévia mostra quantos arquivos serão criados.",
    "Toque em “Dividir PDF” e baixe os arquivos um a um ou todos juntos em um .zip.",
  ],
  sections: [
    {
      heading: "Quatro jeitos de dividir um PDF",
      body: [
        "Por intervalos: cada intervalo vira um arquivo. “1-3, 4-8, 9-” gera três PDFs — páginas 1 a 3, 4 a 8 e da 9 até o fim. Um número sozinho, como “5”, gera um arquivo só com aquela página, e “8-5” gera as páginas 8 a 5 em ordem inversa.",
        "A cada N páginas: útil para arquivos com documentos do mesmo tamanho em sequência, como um lote de boletos, holerites ou provas digitalizadas com duas páginas cada. O último arquivo pode ficar menor se a conta não fechar.",
        "Cada página em um arquivo separa tudo de uma vez, e “Ao meio” cria duas partes — com número ímpar de páginas, a primeira fica com uma página a mais.",
      ],
    },
    {
      heading: "Sem perda de qualidade e sem enviar o documento",
      body: [
        "As páginas são copiadas como estão, com a biblioteca de código aberto pdf-lib: o texto continua pesquisável e as imagens não são recomprimidas. Título e autor do documento original são mantidos em cada parte.",
        "Todo o processamento acontece no seu navegador. O PDF não é enviado para nenhum servidor, o que faz diferença para extratos, contratos e documentos pessoais.",
      ],
    },
    {
      heading: "Dica para portais com limite de tamanho",
      body: [
        "Muitos sistemas de envio de documentos — de inscrições, matrículas e processos eletrônicos — limitam o tamanho de cada arquivo. Dividir o PDF em partes menores costuma resolver; se uma parte ainda ficar grande, use em seguida a ferramenta Comprimir PDF, que recebe o resultado direto, sem novo upload.",
      ],
    },
  ],
  faq: [
    {
      q: "Como separar só uma página do PDF?",
      a: "No modo “Por intervalos”, digite apenas o número da página (por exemplo, 5). Se quiser escolher várias páginas olhando as miniaturas, use a ferramenta Extrair páginas.",
    },
    {
      q: "Os arquivos divididos perdem qualidade?",
      a: "Não. As páginas são copiadas sem recompressão, então textos, imagens e assinaturas visuais ficam exatamente como no original.",
    },
    {
      q: "Como baixo todos os arquivos de uma vez?",
      a: "Quando a divisão gera mais de um arquivo, aparece o botão “Baixar tudo (.zip)”. Você também pode baixar ou renomear cada arquivo individualmente na lista.",
    },
    {
      q: "O que significa “9-” nos intervalos?",
      a: "Um intervalo sem o número final vai até a última página. Também dá para escrever “9 a 12” ou “9-fim”.",
    },
    {
      q: "Posso dividir um PDF protegido por senha?",
      a: "Primeiro remova a senha com a ferramenta Desbloquear PDF (você precisa saber a senha). Depois divida normalmente.",
    },
    {
      q: "Existe limite de tamanho ou de páginas?",
      a: "Aceitamos arquivos de até 500 MB. Como tudo é processado no seu aparelho, PDFs muito grandes podem ficar lentos no celular — nesse caso, prefira um computador.",
    },
  ],
  limitations: [
    "Marcadores (sumário lateral) do PDF original não são copiados para as partes.",
    "Campos de formulário podem deixar de ser editáveis nas partes, e links internos que apontam para páginas que ficaram em outro arquivo deixam de funcionar.",
    "Assinaturas digitais (certificado ICP-Brasil) deixam de ser válidas nos arquivos divididos, pois o documento é alterado.",
    "Um PDF por vez.",
  ],
};

export default content;
