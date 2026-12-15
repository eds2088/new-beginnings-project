import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Extrair imagens de PDF online grátis — salvar fotos do PDF",
  metaDescription:
    "Salve as fotos e imagens que estão dentro do PDF na qualidade original, sem recompressão. Grátis, sem cadastro e direto no navegador, sem enviar o arquivo.",
  h1: "Extrair imagens de PDF",
  lead: "Pegue as fotos, logotipos e ilustrações que estão dentro de um PDF e baixe cada uma como arquivo de imagem, na qualidade em que foram incorporadas.",
  howTo: [
    "Toque em “Escolher arquivos” e selecione o PDF (até 5 de uma vez).",
    "Deixe ligada a opção “Ignorar imagens pequenas” para não trazer ícones e linhas decorativas.",
    "Toque em “Extrair imagens” e confira a prévia das imagens encontradas.",
    "Baixe todas em um ZIP ou cada imagem separadamente.",
  ],
  sections: [
    {
      heading: "Qualidade original, sem recompressão",
      body: [
        "Fotos guardadas no PDF em JPG são copiadas byte a byte, exatamente como estão dentro do arquivo: nenhuma perda de qualidade e o mesmo tamanho em pixels da imagem incorporada.",
        "Imagens guardadas em outros formatos (por exemplo, compressão sem perdas usada para logotipos, prints de tela e imagens com transparência) são convertidas para PNG, que também não perde qualidade. A transparência é mantida quando existe.",
      ],
    },
    {
      heading: "Extrair imagens x converter página em imagem",
      body: [
        "Esta ferramenta pega só as imagens que foram inseridas no documento. Textos, tabelas e gráficos desenhados pelo programa que gerou o PDF não são imagens e não aparecem aqui.",
        "Se você quer a página inteira como foto — para mandar no WhatsApp, por exemplo — use PDF para JPG. Em PDFs escaneados, cada página costuma ser uma única imagem grande, e as duas ferramentas dão resultados parecidos.",
      ],
    },
    {
      heading: "Repetidas e minúsculas ficam de fora",
      body: [
        "Um logotipo que aparece em todas as páginas é salvo uma vez só: imagens idênticas são detectadas e ignoradas. Imagens com menos de 32 pixels de largura ou altura (ícones, marcadores, linhas) também são deixadas de fora, a menos que você desligue essa opção.",
        "Tudo acontece no seu navegador: o PDF não é enviado para nenhum servidor.",
      ],
    },
  ],
  faq: [
    {
      q: "Por que a imagem extraída tem tamanho diferente do que vejo no PDF?",
      a: "O PDF pode exibir a imagem ampliada, reduzida ou recortada. A ferramenta salva a imagem como ela foi incorporada, com todos os pixels originais — inclusive partes que estavam recortadas na página.",
    },
    {
      q: "O PDF tem imagens, mas a ferramenta não encontrou nenhuma. Por quê?",
      a: "Provavelmente o que parece imagem é um desenho vetorial (gráficos, ícones e logotipos feitos de linhas e formas). Nesse caso, use PDF para JPG para transformar a página em imagem.",
    },
    {
      q: "Consigo extrair imagens de um PDF protegido por senha?",
      a: "Se o PDF pede senha para abrir, desbloqueie-o antes com a ferramenta Desbloquear PDF. PDFs que só têm restrições de impressão ou cópia abrem normalmente.",
    },
    {
      q: "As imagens perdem qualidade?",
      a: "Não. JPGs são copiados sem alteração e os demais formatos são salvos em PNG, que não tem perdas.",
    },
    {
      q: "Em que formato as imagens são salvas?",
      a: "JPG quando a imagem já estava em JPG dentro do PDF; PNG nos demais casos. Os arquivos recebem o nome do PDF seguido de “imagem-01”, “imagem-02” e assim por diante.",
    },
  ],
  limitations: [
    "Imagens embutidas diretamente no conteúdo da página (imagens “inline”, comuns em PDFs muito antigos) não são extraídas.",
    "Imagens em CMYK sem perfil de cor são convertidas para RGB de forma aproximada; as cores podem ficar um pouco diferentes da impressão.",
    "Fotos em JPG com transparência separada (máscara) são salvas sem a transparência, para manter o arquivo original intacto.",
  ],
};

export default content;
