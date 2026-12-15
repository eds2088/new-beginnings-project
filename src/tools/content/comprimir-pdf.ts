import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Comprimir PDF online grátis — diminuir o tamanho do PDF",
  metaDescription:
    "Reduza o tamanho do PDF para WhatsApp, e-mail e portais com limite de MB. Escolha o nível ou a meta de tamanho. Grátis e sem enviar o arquivo.",
  h1: "Comprimir PDF",
  lead: "Deixe seu PDF mais leve para anexar, enviar ou subir em portais com limite de tamanho — escolhendo o nível de compressão ou um tamanho máximo, como 1 MB ou 2 MB.",
  howTo: [
    "Clique em “Escolher arquivos” ou arraste até 20 PDFs para a área tracejada.",
    "Escolha um nível (Recomendado serve para a maioria dos casos) ou a opção “Ficar abaixo de um tamanho” e o limite exigido pelo site.",
    "Toque em “Comprimir PDF” e acompanhe o progresso.",
    "Confira o tamanho antes e depois e baixe o PDF comprimido (vários arquivos vêm num ZIP).",
  ],
  sections: [
    {
      heading: "Por que alguns PDFs diminuem muito e outros quase nada",
      body: [
        "Na grande maioria dos PDFs pesados, quem ocupa espaço são as imagens: fotos de documentos tiradas com o celular, páginas digitalizadas em alta resolução e ilustrações. A compressão recodifica essas imagens em JPEG e reduz a resolução das que são maiores do que o necessário para leitura e impressão comum. Textos, tabelas e desenhos vetoriais não são tocados, por isso continuam nítidos e selecionáveis.",
        "Um PDF gerado no Word ou no Google Docs só com texto costuma já ser pequeno, e nele há pouco o que tirar. Quando o resultado não fica pelo menos um pouco menor, devolvemos o seu arquivo original sem alterações e avisamos — em vez de entregar um arquivo “comprimido” do mesmo tamanho.",
      ],
    },
    {
      heading: "Qual nível escolher",
      body: [
        "Leve (sem perda): reorganiza a estrutura interna do arquivo e recomprime os dados sem perda. Nada muda visualmente; a redução costuma ser modesta.",
        "Recomendado: recomprime as imagens e limita o maior lado delas a 2000 pixels, o suficiente para ler e imprimir uma página A4 com boa qualidade. Forte: limita a 1400 pixels e comprime mais — ótimo para comprovantes e documentos escaneados que só precisam ser legíveis.",
        "Extremo: cada página vira uma imagem de cerca de 100 DPI. É o que mais reduz PDFs com muitas imagens ou elementos complexos, mas o texto deixa de ser selecionável e pesquisável, e links e campos de formulário são perdidos. Use apenas quando o tamanho for o mais importante.",
      ],
    },
    {
      heading: "Meta de tamanho para portais, concursos e e-mail",
      body: [
        "Muitos sites de inscrição, matrícula e envio de documentos aceitam arquivos só até 1, 2 ou 5 MB. Na opção “Ficar abaixo de um tamanho”, tentamos do nível mais leve ao mais forte e paramos no primeiro que couber, para preservar o máximo de qualidade. Consideramos 1 MB = 1.000.000 bytes, o critério mais rigoroso, para o arquivo ser aceito em qualquer site.",
        "Se nem a compressão mais forte permitida alcançar a meta, mostramos o menor tamanho conseguido, sem esconder o resultado. Nesse caso, você pode permitir a transformação das páginas em imagem ou dividir o documento em partes com a ferramenta Dividir PDF. Para e-mail, lembre que o Gmail aceita anexos de até 25 MB.",
      ],
    },
  ],
  faq: [
    {
      q: "Comprimir PDF diminui a qualidade?",
      a: "No nível Leve, não: nada muda visualmente. Nos níveis Recomendado e Forte, só as imagens perdem um pouco de definição; o texto continua nítido. No Extremo, a página inteira vira imagem, então a perda é maior e o texto deixa de ser selecionável.",
    },
    {
      q: "Por que meu PDF não ficou menor?",
      a: "Provavelmente ele já estava otimizado — por exemplo, um PDF só com texto ou com imagens já bem comprimidas. Nesse caso devolvemos o arquivo original e avisamos. Imagens com transparência, em CMYK, em JPEG 2000 ou digitalizações em preto e branco (JBIG2/CCITT) também são mantidas como estão.",
    },
    {
      q: "Como deixar o PDF com menos de 1 MB ou 2 MB para enviar num portal?",
      a: "Escolha “Ficar abaixo de um tamanho” e marque o limite exigido. Se o arquivo tiver muitas páginas digitalizadas, ative “Se necessário, transformar páginas em imagem” para aumentar a chance de caber. Se mesmo assim não couber, divida o PDF em partes.",
    },
    {
      q: "Meu arquivo é enviado para algum servidor?",
      a: "Não. A compressão acontece no seu próprio navegador, no computador ou no celular. O PDF não sai do seu aparelho.",
    },
    {
      q: "O texto continua pesquisável depois de comprimir?",
      a: "Sim, nos níveis Leve, Recomendado e Forte o texto, os links, os marcadores e os formulários são mantidos. Só o nível Extremo transforma as páginas em imagem.",
    },
    {
      q: "Posso comprimir vários PDFs de uma vez?",
      a: "Sim, até 20 arquivos por vez. Cada um é comprimido separadamente e você baixa todos juntos num arquivo ZIP.",
    },
  ],
  limitations: [
    "Imagens com transparência ou máscara, em CMYK, com paleta indexada, em JPEG 2000, JBIG2 ou CCITT não são recomprimidas (permanecem como estão).",
    "Imagens gravadas diretamente no conteúdo da página (imagens “inline”, raras e pequenas) e fontes incorporadas não são reduzidas.",
    "O nível Extremo transforma as páginas em imagem: o texto deixa de ser selecionável e pesquisável, e links, marcadores e campos de formulário são perdidos.",
    "Assinaturas digitais (como as do certificado ICP-Brasil) deixam de ser válidas quando o arquivo é alterado.",
    "PDFs protegidos por senha precisam ser desbloqueados antes. Arquivos muito grandes dependem da memória do aparelho, principalmente no celular.",
  ],
};

export default content;
