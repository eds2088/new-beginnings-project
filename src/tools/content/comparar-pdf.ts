import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Comparar PDF online grátis — ver diferenças entre 2 versões",
  metaDescription:
    "Compare duas versões de um contrato ou documento e veja palavra por palavra o que foi adicionado e removido. Grátis, sem cadastro e sem enviar os arquivos.",
  h1: "Comparar PDF",
  lead: "Descubra o que mudou entre duas versões de um documento: cada palavra adicionada aparece em verde e cada palavra removida em vermelho, riscada.",
  howTo: [
    "Selecione os dois PDFs: primeiro o original e depois a nova versão.",
    "Confira qual arquivo ficou como original e qual como nova versão; se estiver ao contrário, toque em “Inverter”.",
    "Toque em “Comparar PDFs” e navegue pelas mudanças página por página.",
    "Baixe o relatório em HTML (abre em qualquer navegador e pode ser impresso) ou o resumo em .txt.",
  ],
  sections: [
    {
      heading: "Como a comparação funciona",
      body: [
        "O texto das duas versões é extraído e comparado palavra por palavra, com o mesmo tipo de algoritmo usado por ferramentas de controle de versão de programadores. O resultado mostra só o que mudou, com algumas palavras de contexto antes e depois; os trechos iguais ficam recolhidos e podem ser abertos com um toque.",
        "Mudanças de pontuação, de valores (como R$ 1.500,00 para R$ 1.750,00) e de acentuação são apontadas. Diferenças só de formatação — fonte, negrito, cor, espaçamento ou posição na página — não aparecem, porque a comparação é do texto.",
      ],
    },
    {
      heading: "Útil para contratos, editais e trabalhos",
      body: [
        "Recebeu a “versão final” de um contrato de aluguel ou de prestação de serviços? Compare com a versão que você aprovou antes de assinar e confira se não entrou nenhuma cláusula nova. Também ajuda a ver o que mudou na retificação de um edital ou entre duas revisões de um TCC.",
        "A comparação é uma ajuda para revisar, não um parecer jurídico: em documentos importantes, leia com atenção os trechos marcados.",
      ],
    },
    {
      heading: "Privacidade",
      body: [
        "Os dois PDFs são lidos e comparados no seu próprio navegador. Nenhum conteúdo é enviado para servidores, e o relatório é gerado no seu aparelho.",
      ],
    },
  ],
  faq: [
    {
      q: "Dá para comparar PDF escaneado?",
      a: "Só depois de passar pelo OCR em PDF, que transforma a imagem em texto. Sem texto selecionável, não há o que comparar — a ferramenta avisa quando detecta isso.",
    },
    {
      q: "A ferramenta mostra mudanças de formatação e imagens?",
      a: "Não. São comparadas apenas as palavras. Trocas de fonte, cores, imagens, assinaturas desenhadas e mudanças de layout não são detectadas.",
    },
    {
      q: "Se uma página inteira foi inserida, o resto aparece como diferente?",
      a: "Não. O texto é alinhado pelo conteúdo, não pela posição: a página nova aparece como adicionada e o restante continua sendo reconhecido como igual, mesmo que tenha mudado de página.",
    },
    {
      q: "O número da página no rodapé conta como mudança?",
      a: "Por padrão, não: linhas com apenas o número da página (como “3” ou “Página 3 de 10”) são ignoradas. Você pode desligar essa opção.",
    },
    {
      q: "Posso guardar ou enviar o resultado?",
      a: "Sim. O relatório em HTML abre em qualquer navegador, inclusive no celular, e pode ser impresso ou salvo como PDF pelo próprio navegador. Também há um resumo em .txt com todas as mudanças.",
    },
  ],
  limitations: [
    "Compara apenas o texto: formatação, imagens, tabelas como estrutura e posição na página não entram na comparação.",
    "PDFs digitalizados precisam de OCR antes; erros de reconhecimento do OCR podem aparecer como diferenças.",
    "Em páginas com várias colunas ou caixas de texto, a ordem de leitura extraída pode variar entre as versões e gerar diferenças que não existem de fato.",
    "Documentos muito diferentes entre si podem ter trechos marcados como removidos e adicionados por inteiro, em vez de palavra por palavra.",
  ],
};

export default content;
