import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Reparar PDF online grátis — recuperar PDF corrompido",
  metaDescription:
    "PDF corrompido ou que não abre? Reconstruímos a estrutura interna do arquivo e recuperamos as páginas possíveis. Grátis, sem cadastro e sem enviar o arquivo.",
  h1: "Reparar PDF",
  lead: "Tente recuperar um PDF danificado — que dá erro ao abrir, foi baixado pela metade ou ficou com a estrutura interna quebrada.",
  howTo: [
    "Clique em “Escolher arquivos” e selecione o PDF que não abre (até 10 de uma vez).",
    "Toque em “Reparar PDF”: a estrutura interna do arquivo é analisada e reconstruída.",
    "Veja quantas páginas foram recuperadas e baixe o PDF reparado.",
    "Abra o arquivo e confira página por página antes de apagar a cópia antiga.",
  ],
  sections: [
    {
      heading: "Por que um PDF fica corrompido",
      body: [
        "Um PDF tem um índice interno (a tabela de referências cruzadas, ou “xref”) que diz onde cada parte do arquivo começa. Quando o download é interrompido, o arquivo é salvo pela metade, passa por um programa que altera bytes (alguns clientes de e-mail e conversores antigos) ou é editado de forma incorreta, esse índice deixa de bater com o conteúdo — e muitos leitores simplesmente se recusam a abrir.",
        "Na maioria desses casos as páginas continuam lá. O reparo ignora o índice danificado, lê os objetos do arquivo um a um e monta um índice novo. Se até a árvore de páginas tiver se perdido, ela é reconstruída a partir das páginas encontradas.",
      ],
    },
    {
      heading: "O que dá e o que não dá para recuperar",
      body: [
        "Dá para recuperar: arquivos com índice quebrado ou ausente, com bytes extras no começo ou no fim, com a referência final (startxref) errada e, muitas vezes, arquivos cortados no fim, desde que as páginas já estivessem gravadas.",
        "Não dá para recuperar: conteúdo que nunca chegou a ser gravado (um download que parou no meio de uma imagem deixa essa imagem incompleta), arquivos que na verdade não são PDF (um .docx renomeado, por exemplo) ou arquivos sobrescritos por zeros. Nesses casos, a melhor saída é pedir uma nova cópia a quem enviou.",
      ],
    },
  ],
  faq: [
    {
      q: "Meu PDF diz “o arquivo está danificado e não pode ser reparado”. Tem jeito?",
      a: "Muitas vezes, sim. Essa mensagem costuma aparecer quando o índice interno do PDF está quebrado. O reparo reconstrói esse índice a partir do conteúdo. Envie o arquivo e veja quantas páginas foram recuperadas.",
    },
    {
      q: "O arquivo reparado vai ficar igual ao original?",
      a: "Quando só a estrutura estava danificada, sim: o texto, as imagens e a formatação são os mesmos. Se parte do conteúdo se perdeu (arquivo cortado, por exemplo), as páginas afetadas podem aparecer em branco ou incompletas. Por isso vale conferir o resultado.",
    },
    {
      q: "Dá para reparar um PDF protegido por senha?",
      a: "É preciso desbloqueá-lo antes, com a senha correta, na ferramenta Desbloquear PDF. Sem a senha, o conteúdo cifrado não pode ser reconstruído.",
    },
    {
      q: "Meu arquivo é enviado para algum servidor?",
      a: "Não. O reparo acontece no seu navegador, no seu computador ou celular. O PDF não sai do seu aparelho.",
    },
    {
      q: "E se o resultado disser que não havia problema?",
      a: "Então a estrutura do arquivo está íntegra e o erro pode estar no aplicativo que tenta abri-lo. Tente outro leitor (o navegador, por exemplo) ou atualize o aplicativo. Para ver detalhes técnicos do arquivo, use a ferramenta Verificar PDF.",
    },
  ],
  limitations: [
    "Conteúdo que não foi gravado no arquivo (download interrompido no meio de uma página ou imagem) não pode ser recriado.",
    "Se a árvore de páginas precisar ser reconstruída, a ordem das páginas segue a ordem em que elas aparecem dentro do arquivo, que normalmente — mas nem sempre — é a ordem original.",
    "PDFs protegidos por senha precisam ser desbloqueados antes.",
    "Assinaturas digitais deixam de ser válidas no arquivo reparado, porque a estrutura é regravada.",
    "Arquivos muito grandes dependem da memória do aparelho, principalmente no celular.",
  ],
};

export default content;
