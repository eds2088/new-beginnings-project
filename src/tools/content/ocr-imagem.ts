import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "OCR de imagem online grátis — copiar texto de foto e print",
  metaDescription:
    "Extraia o texto de fotos, prints e imagens JPG ou PNG com OCR em português e gere PDF pesquisável. Grátis, sem cadastro e sem enviar a imagem para servidor.",
  h1: "OCR de imagem: copiar texto de foto",
  lead: "Tire o texto de fotos de documentos, prints de tela e imagens escaneadas para copiar, colar e editar — sem digitar tudo de novo.",
  howTo: [
    "Toque em “Escolher arquivos” e selecione uma ou mais imagens (JPG, PNG, WEBP; até 20 de uma vez). No celular, dá para escolher direto da galeria.",
    "Confira o idioma do texto: Português já vem marcado; adicione Inglês ou Espanhol se precisar.",
    "Se quiser um documento para arquivar ou enviar, ligue “Gerar também PDF pesquisável”.",
    "Toque em “Reconhecer texto (OCR)”, copie o texto da tela ou baixe o .txt (e o PDF, se pediu).",
  ],
  sections: [
    {
      heading: "Para que serve o OCR de imagem",
      body: [
        "OCR (reconhecimento óptico de caracteres) transforma as letras de uma imagem em texto de verdade. É útil para copiar o texto de um print de conversa, de uma foto de contrato, de um cartaz, de uma página de livro ou de um comprovante.",
        "Com a opção de PDF pesquisável, cada imagem vira uma página de PDF com o texto reconhecido escondido por cima: a aparência fica igual à foto, mas dá para pesquisar e selecionar o texto.",
      ],
    },
    {
      heading: "Privacidade: a imagem fica no seu aparelho",
      body: [
        "O reconhecimento é feito no seu navegador, com o motor de código aberto Tesseract. A imagem não é enviada para nenhum servidor — por isso dá para usar com documentos pessoais, RG, CNH e comprovantes.",
        "Fotos tiradas com o celular na vertical são endireitadas automaticamente pela informação de orientação gravada na própria foto (EXIF).",
      ],
    },
    {
      heading: "Como tirar uma foto que o OCR lê bem",
      body: [
        "Fotografe o documento de frente (sem inclinação), com boa luz e sem sombra da mão ou do celular. Aproxime até o texto ocupar a maior parte da foto e confira se as letras estão nítidas.",
        "Prints de tela costumam dar ótimo resultado, porque o texto já é nítido. Em fotos de telas (monitor ou TV), reflexos e o padrão de pixels atrapalham o reconhecimento.",
      ],
    },
  ],
  faq: [
    {
      q: "Como copiar o texto de uma foto no celular?",
      a: "Abra esta página no navegador do celular, escolha a foto na galeria, toque em “Reconhecer texto (OCR)” e depois em copiar. O texto vai para a área de transferência, pronto para colar no WhatsApp, e-mail ou documento.",
    },
    {
      q: "O OCR reconhece letra de mão?",
      a: "Geralmente não. O motor foi treinado para texto impresso; letra manuscrita costuma sair com muitos erros ou não ser reconhecida.",
    },
    {
      q: "Quais formatos de imagem são aceitos?",
      a: "JPG, PNG, WEBP, GIF (primeiro quadro) e BMP. Fotos no formato HEIC do iPhone precisam ser convertidas para JPG antes — em geral, compartilhar a foto pelo app Arquivos ou ajustar a câmera para “Mais compatível” resolve.",
    },
    {
      q: "Posso reconhecer várias imagens de uma vez?",
      a: "Sim, até 20 imagens. O texto de todas sai junto, separado pelo nome de cada arquivo, e o PDF pesquisável (se ativado) tem uma página por imagem, na ordem da lista.",
    },
    {
      q: "O texto sai com a formatação original?",
      a: "Sai com as quebras de linha e parágrafos reconhecidos, mas sem negrito, tamanhos de letra ou tabelas. Revise o texto antes de usar, principalmente números e nomes próprios.",
    },
  ],
  limitations: [
    "Texto manuscrito, fontes muito decorativas, fotos borradas, inclinadas, com sombra ou com pouca luz geram erros de reconhecimento.",
    "Imagens muito grandes (acima de 3500 pixels no lado maior) são reduzidas para o reconhecimento, para não esgotar a memória do aparelho.",
    "Fotos em HEIC/HEIF (padrão do iPhone) não são aceitas; converta para JPG antes.",
    "Tabelas e colunas viram texto corrido; a estrutura não é recriada.",
    "No PDF pesquisável, as fotos são regravadas (JPG de alta qualidade ou PNG) já na orientação correta, então o arquivo pode ficar com tamanho diferente do original.",
  ],
};

export default content;
