import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Girar PDF online grátis — endireitar páginas de lado",
  metaDescription:
    "Gire as páginas do PDF em 90° ou 180°: todas, só as deitadas, só as em pé ou páginas específicas. Até 20 arquivos de uma vez, grátis e sem enviar nada.",
  h1: "Girar PDF",
  lead: "Endireite páginas que ficaram de lado ou de cabeça para baixo — todas de uma vez, só as que precisam ou página por página.",
  howTo: [
    "Clique em “Escolher arquivos” (ou arraste até 20 PDFs para a área tracejada).",
    "Escolha o ângulo: 90° horário, 180° ou 90° anti-horário.",
    "Escolha quais páginas girar: todas, só as em pé (retrato), só as deitadas (paisagem) ou páginas específicas, como 1, 3-5.",
    "Com um único arquivo, confira a prévia e toque nas miniaturas para ajustar páginas individualmente.",
    "Toque em “Girar PDF” e baixe o resultado (vários arquivos vêm em um .zip).",
  ],
  sections: [
    {
      heading: "Girar só as páginas que estão erradas",
      body: [
        "Em digitalizações e documentos com tabelas largas, é comum só algumas páginas estarem deitadas. Em vez de girar tudo, escolha “Só as deitadas (paisagem)” ou “Só as em pé (retrato)”: a ferramenta olha como cada página aparece hoje na tela e gira apenas as que combinam com a escolha.",
        "Com um único PDF, a prévia mostra cada página já com o giro aplicado. Toque numa miniatura para girá-la mais 90° no sentido horário ou use o botão ↺ para o sentido contrário.",
      ],
    },
    {
      heading: "O giro é permanente e sem perda de qualidade",
      body: [
        "O PDF tem uma informação de rotação para cada página. A ferramenta soma o giro escolhido a essa rotação — o conteúdo da página não é redesenhado nem recomprimido, então textos e imagens ficam intactos.",
        "O giro segue o padrão do formato PDF, então o arquivo abre girado nos leitores de PDF do computador e do celular. Marcadores, links e campos de formulário do original são preservados, e tudo acontece no seu navegador, sem enviar o arquivo para nenhum servidor.",
      ],
    },
  ],
  faq: [
    {
      q: "Como girar só uma página do PDF?",
      a: "Escolha “Páginas específicas” e digite o número da página (por exemplo, 3). Com um único arquivo, você também pode tocar na miniatura da página na prévia.",
    },
    {
      q: "Girar no leitor de PDF não resolve?",
      a: "Em muitos leitores, como o do navegador, o botão de girar só muda a visualização naquele momento e não salva no arquivo. Aqui o giro fica gravado no PDF, para quem receber o arquivo também ver a página na posição certa.",
    },
    {
      q: "Posso girar vários PDFs de uma vez?",
      a: "Sim, até 20 arquivos. As mesmas opções valem para todos, e você baixa os resultados juntos em um .zip.",
    },
    {
      q: "Qual a diferença entre 90° horário e anti-horário?",
      a: "Horário vira a página para a direita (como os ponteiros do relógio); anti-horário vira para a esquerda. Para uma página de cabeça para baixo, use 180°.",
    },
    {
      q: "Dá para girar um PDF protegido por senha?",
      a: "Primeiro remova a senha com a ferramenta Desbloquear PDF (é preciso saber a senha). Depois gire normalmente.",
    },
  ],
  limitations: [
    "Gira apenas em múltiplos de 90°. Não corrige digitalizações levemente tortas (por exemplo, 3° de inclinação).",
    "No lote, o campo “Páginas específicas” vale igualmente para todos os arquivos; o ajuste página por página só aparece com um único arquivo.",
    "Assinaturas digitais do original deixam de ser válidas, pois o documento é alterado.",
  ],
};

export default content;
