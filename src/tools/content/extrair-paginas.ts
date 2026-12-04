import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Extrair páginas de PDF online grátis — salvar só as que quiser",
  metaDescription:
    "Escolha páginas do PDF pelas miniaturas ou digitando intervalos e salve só elas em um novo arquivo. Grátis, sem cadastro e sem enviar nada para a internet.",
  h1: "Extrair páginas de PDF",
  lead: "Toque nas miniaturas das páginas que você quer e salve só elas em um novo PDF — juntas em um arquivo ou cada uma separada.",
  howTo: [
    "Clique em “Escolher arquivo” (ou arraste o PDF para a área tracejada).",
    "Toque nas miniaturas das páginas que quer extrair, ou digite os números na caixa (por exemplo, 1-3, 7, 10-12). A caixa e as miniaturas ficam sempre sincronizadas.",
    "Use os atalhos “Selecionar todas”, “Ímpares”, “Pares” ou “Limpar” se ajudar.",
    "Se preferir um arquivo por página, ative “Salvar cada página selecionada em um arquivo separado”.",
    "Toque em “Extrair páginas” e baixe o resultado.",
  ],
  sections: [
    {
      heading: "Quando extrair páginas é útil",
      body: [
        "Para mandar só a parte que interessa: a página do contrato com a cláusula combinada, o comprovante dentro de um extrato longo, o capítulo de uma apostila ou a folha de rosto de um TCC.",
        "Também serve para separar documentos que foram digitalizados juntos, como RG, CPF e comprovante de residência escaneados em um único PDF.",
      ],
    },
    {
      heading: "Como a seleção funciona",
      body: [
        "As páginas extraídas saem na ordem em que aparecem no documento original, não na ordem em que você tocou nelas. Para mudar a ordem, girar ou duplicar páginas, use a ferramenta Organizar PDF.",
        "No computador, segure Shift e clique em duas miniaturas para selecionar todas as páginas entre elas. Na caixa de texto, “8-” significa da página 8 até a última.",
        "As páginas são copiadas sem recompressão e o processamento acontece no seu navegador: o arquivo não é enviado para nenhum servidor.",
      ],
    },
  ],
  faq: [
    {
      q: "Qual a diferença entre Extrair páginas e Dividir PDF?",
      a: "Em Extrair páginas você escolhe as páginas visualmente e recebe um PDF só com elas (ou um por página). Em Dividir PDF o documento inteiro é cortado em vários arquivos por intervalos, a cada N páginas ou ao meio.",
    },
    {
      q: "O PDF original é alterado?",
      a: "Não. Um novo arquivo é criado com as páginas escolhidas; o seu original continua intacto no aparelho.",
    },
    {
      q: "Dá para extrair páginas pelo celular?",
      a: "Sim. Toque nas miniaturas para marcar ou desmarcar cada página; os botões têm tamanho pensado para toque.",
    },
    {
      q: "A página extraída perde qualidade?",
      a: "Não. O conteúdo da página é copiado como está, então textos continuam pesquisáveis e imagens mantêm a resolução original.",
    },
    {
      q: "Posso extrair páginas de um PDF com senha?",
      a: "Primeiro remova a senha com a ferramenta Desbloquear PDF (é preciso saber a senha). Depois extraia normalmente.",
    },
  ],
  limitations: [
    "As páginas saem na ordem do documento original; para reordenar, use Organizar PDF.",
    "Marcadores (sumário lateral) não são copiados, e campos de formulário podem deixar de ser editáveis no novo arquivo.",
    "Assinaturas digitais do original deixam de ser válidas no arquivo extraído.",
  ],
};

export default content;
