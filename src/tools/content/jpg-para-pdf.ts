import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "JPG para PDF online grátis — juntar fotos em um PDF",
  metaDescription:
    "Transforme fotos JPG, PNG, WEBP, GIF ou BMP em PDF, na ordem que quiser, em A4, Carta ou no tamanho da imagem. Sem perder qualidade e sem enviar nada.",
  h1: "JPG para PDF",
  lead: "Junte fotos e imagens em um PDF, uma por página, na ordem que você escolher. A conversão acontece no seu aparelho — nada é enviado para a internet.",
  howTo: [
    "Escolha as imagens (até 100) ou arraste-as para a área tracejada.",
    "Arraste os itens da lista (ou use as setas) para deixar as páginas na ordem certa.",
    "Escolha o tamanho da página, a orientação e a margem — e se quer um PDF só ou um PDF por imagem.",
    "Toque em “Converter para PDF” e baixe o arquivo.",
  ],
  sections: [
    {
      heading: "Foto de documento (RG, CNH, comprovante) em PDF",
      body: [
        "Fotografe o documento sobre uma superfície lisa e escura, com boa luz e sem flash, enquadrando só o documento. Envie a frente e o verso juntos para gerar um único PDF com as duas páginas, na ordem certa.",
        "Se o portal (de concurso, banco ou faculdade) tiver limite de tamanho, ative “Reduzir tamanho de fotos de celular”. Se ainda ficar grande, use em seguida a ferramenta Comprimir PDF — o arquivo segue direto para ela.",
      ],
    },
    {
      heading: "Qualidade e tamanho do arquivo",
      body: [
        "Fotos JPG entram no PDF exatamente como estão, sem recompressão: a qualidade é a mesma da foto original. Imagens PNG mantêm a transparência. Imagens WEBP são convertidas para JPG em alta qualidade (92%) — ou para PNG, se tiverem partes transparentes —, e GIF e BMP são convertidos para PNG, sem perdas.",
        "Com a opção de reduzir ativada, fotos (JPG e WEBP) com mais de 2.000 pixels no lado maior são redimensionadas para 2.000 pixels e salvas em JPG com qualidade de 85% — o suficiente para leitura e impressão em A4, com arquivos bem menores. Imagens PNG e GIF grandes também são redimensionadas, mas continuam em PNG para não perder a transparência nem a nitidez de textos e prints.",
      ],
    },
    {
      heading: "Fotos de celular na posição certa e sem localização",
      body: [
        "Os celulares gravam a rotação da foto em um campo separado (EXIF), e muitos conversores ignoram isso, deixando a foto de lado. Aqui essa informação é respeitada e cada foto aparece em pé, como na galeria.",
        "Os dados EXIF, que podem incluir a localização GPS de onde a foto foi tirada e o modelo do aparelho, não são copiados para o PDF.",
      ],
    },
  ],
  faq: [
    {
      q: "Quantas fotos posso juntar em um PDF?",
      a: "Até 100 imagens por vez. Como tudo é feito no seu aparelho, em celulares mais simples prefira lotes menores se as fotos forem muito grandes.",
    },
    {
      q: "Como mudar a ordem das páginas?",
      a: "Na lista de arquivos, arraste cada item para a posição desejada (no celular, toque e segure) ou use as setas para cima e para baixo. A ordem da lista é a ordem das páginas.",
    },
    {
      q: "Transformar JPG em PDF perde qualidade?",
      a: "Não. As fotos JPG são colocadas no PDF sem recompressão. A qualidade só muda se você ativar a opção de reduzir o tamanho das fotos.",
    },
    {
      q: "Dá para criar um PDF separado para cada foto?",
      a: "Sim. Em “Resultado”, escolha “Um PDF para cada imagem”. Você pode baixar cada PDF ou todos juntos em um .zip.",
    },
    {
      q: "Consigo copiar o texto que aparece na foto?",
      a: "Não direto: o PDF guarda a foto como imagem. Para deixar o texto selecionável e pesquisável, use em seguida a ferramenta OCR em PDF.",
    },
  ],
  limitations: [
    "Fotos no formato HEIC (padrão de alguns iPhones) não são aceitas. No iPhone, você pode mudar para JPG em Ajustes > Câmera > Formatos > “Mais Compatível”.",
    "Em GIFs animados, só o primeiro quadro entra no PDF.",
    "Imagens WEBP, GIF e BMP precisam ser decodificadas no aparelho; imagens enormes (dezenas de megapixels) podem esgotar a memória de celulares mais simples.",
    "No modo “Ajustar à imagem”, a página usa 96 pixels por polegada: uma foto de 4.000 pixels de largura gera uma página de cerca de 1 metro, que o leitor de PDF mostra reduzida.",
  ],
};

export default content;
