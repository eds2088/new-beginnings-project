import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Organizar PDF online grátis — reordenar, girar e excluir páginas",
  metaDescription:
    "Mude a ordem das páginas do PDF arrastando miniaturas, gire, duplique, exclua e insira páginas em branco. Junte até 10 PDFs. Grátis e sem enviar nada.",
  h1: "Organizar PDF",
  lead: "Veja todas as páginas em miniatura e arrume o documento do seu jeito: mude a ordem, gire, duplique, exclua, insira páginas em branco e misture páginas de vários PDFs.",
  howTo: [
    "Clique em “Escolher arquivos” e envie um ou mais PDFs (até 10). Todas as páginas aparecem em miniatura.",
    "Arraste as miniaturas para mudar a ordem — no celular, toque e segure antes de arrastar — ou use as setas de cada página.",
    "No botão ⋮ de cada página, gire, duplique, exclua ou insira uma página em branco depois dela. Para várias de uma vez, toque nas miniaturas para selecioná-las e use a barra de ações.",
    "Errou? Toque em “Desfazer”. Precisa de mais páginas? Use “Adicionar outro PDF”.",
    "Toque em “Salvar PDF” e baixe o documento organizado.",
  ],
  sections: [
    {
      heading: "Tudo o que dá para fazer com as páginas",
      body: [
        "Reordenar arrastando ou com as setas, girar 90° para a esquerda ou para a direita, duplicar (a cópia entra logo depois da original), excluir e inserir páginas em branco — úteis para separar seções ou para deixar o verso livre na impressão frente e verso. A página em branco tem o mesmo tamanho da página anterior.",
        "Selecione várias páginas tocando nas miniaturas e gire, duplique ou exclua todas de uma vez. No computador, Shift + clique seleciona um intervalo e Ctrl + Z desfaz a última ação.",
      ],
    },
    {
      heading: "Misturar páginas de vários PDFs",
      body: [
        "Envie até 10 PDFs e intercale as páginas como quiser — por exemplo, colocar a página de assinatura de um arquivo no meio de outro. Cada arquivo recebe uma letra (A, B, C…) para você saber de onde veio cada página.",
        "As páginas são copiadas sem recompressão e o processamento acontece no seu navegador: os documentos não são enviados para nenhum servidor.",
      ],
    },
  ],
  faq: [
    {
      q: "Como mudar a ordem das páginas de um PDF?",
      a: "Envie o PDF, arraste as miniaturas até a posição desejada (no celular, toque e segure antes de arrastar) ou use as setas ← e → de cada página. Depois toque em “Salvar PDF”.",
    },
    {
      q: "Como inserir uma página em branco no PDF?",
      a: "No menu ⋮ da página, escolha “Inserir página em branco depois”. Para colocar uma página em branco antes da primeira, use o botão “Branco no início”.",
    },
    {
      q: "Excluí uma página sem querer. E agora?",
      a: "Toque em “Desfazer” — dá para voltar várias ações. O arquivo original também nunca é alterado: só o novo PDF salvo tem as mudanças.",
    },
    {
      q: "Qual a diferença entre Organizar PDF e Juntar PDF?",
      a: "Juntar PDF une arquivos inteiros, um depois do outro. Organizar PDF permite mexer em cada página: misturar páginas de arquivos diferentes, girar, duplicar, excluir e inserir páginas em branco.",
    },
    {
      q: "Funciona no celular?",
      a: "Sim. Toque para selecionar, toque e segure para arrastar, e use as setas e o menu ⋮ de cada página, que têm tamanho pensado para o toque.",
    },
  ],
  limitations: [
    "Até 10 PDFs por vez. Documentos com centenas de páginas podem ficar lentos no celular, pois as miniaturas são geradas no aparelho.",
    "PDFs protegidos por senha ficam de fora até serem desbloqueados com a ferramenta Desbloquear PDF.",
    "O novo PDF mantém título e autor do primeiro arquivo usado, mas não copia marcadores (sumário lateral); campos de formulário podem deixar de ser editáveis.",
    "Assinaturas digitais dos originais deixam de ser válidas no arquivo organizado.",
  ],
};

export default content;
