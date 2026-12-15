import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Remover páginas de PDF online grátis — apagar páginas",
  metaDescription:
    "Apague páginas em branco, repetidas ou desnecessárias do seu PDF tocando nas miniaturas. Grátis, sem cadastro e sem enviar o arquivo para a internet.",
  h1: "Remover páginas de PDF",
  lead: "Marque as páginas que não quer mais — em branco, repetidas, de propaganda — e baixe o PDF sem elas.",
  howTo: [
    "Clique em “Escolher arquivo” (ou arraste o PDF para a área tracejada).",
    "Toque nas miniaturas das páginas que quer apagar; elas ficam marcadas em vermelho. Ou digite os números na caixa, como 2, 5-7.",
    "Confira o resumo de quantas páginas serão removidas e quantas ficam.",
    "Toque em “Remover páginas” e baixe o novo PDF.",
  ],
  sections: [
    {
      heading: "Casos comuns",
      body: [
        "Digitalizações costumam trazer páginas em branco (o verso de folhas impressas só de um lado). Faturas e extratos às vezes têm páginas de propaganda ou termos que você não precisa enviar. E arquivos juntados às pressas podem ter páginas repetidas.",
        "Para remover várias páginas seguidas, digite o intervalo na caixa (por exemplo, 10-25). Os atalhos “Ímpares” e “Pares” ajudam a tirar os versos de uma digitalização frente e verso; “Inverter seleção” marca todas as páginas que não estavam marcadas.",
      ],
    },
    {
      heading: "O que acontece com o arquivo",
      body: [
        "Um novo PDF é montado só com as páginas que ficam, na ordem original. Como as páginas removidas não vão para o novo arquivo, ele costuma ficar menor que o original.",
        "O PDF precisa ficar com pelo menos uma página — por isso a ferramenta não deixa marcar todas. Tudo é feito no seu navegador: o documento não é enviado para nenhum servidor.",
      ],
    },
  ],
  faq: [
    {
      q: "Como apagar uma página do PDF?",
      a: "Envie o arquivo, toque na miniatura da página que quer apagar e depois em “Remover páginas”. O novo PDF é gerado na hora, sem aquela página.",
    },
    {
      q: "Dá para desfazer depois de baixar?",
      a: "O seu arquivo original não é alterado — a ferramenta cria uma cópia sem as páginas removidas. Se se arrepender, é só processar o original de novo.",
    },
    {
      q: "Posso remover páginas pelo celular?",
      a: "Sim. Toque nas miniaturas para marcar as páginas; a seleção também pode ser feita digitando os números na caixa.",
    },
    {
      q: "A ferramenta encontra páginas em branco sozinha?",
      a: "Não. Você escolhe as páginas olhando as miniaturas, que mostram claramente quais estão em branco.",
    },
    {
      q: "Posso remover páginas de um PDF protegido por senha?",
      a: "Primeiro remova a senha com a ferramenta Desbloquear PDF (é preciso saber a senha). Depois remova as páginas normalmente.",
    },
  ],
  limitations: [
    "Não detecta páginas em branco automaticamente: a escolha é sua, pelas miniaturas.",
    "Marcadores (sumário lateral) não são mantidos, e campos de formulário podem deixar de ser editáveis no novo arquivo.",
    "Assinaturas digitais do original deixam de ser válidas, pois o documento é alterado.",
  ],
};

export default content;
