import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "OCR em PDF online grátis — PDF escaneado pesquisável",
  metaDescription:
    "Transforme PDF escaneado em PDF pesquisável e copiável com OCR em português. Grátis, sem cadastro e sem enviar o arquivo: o reconhecimento roda no navegador.",
  h1: "Fazer OCR em PDF",
  lead: "Reconheça o texto de PDFs digitalizados para pesquisar, selecionar e copiar — a aparência das páginas continua exatamente a mesma.",
  howTo: [
    "Toque em “Escolher arquivos” e selecione o PDF escaneado (até 5 de uma vez).",
    "Marque o idioma do documento — Português já vem selecionado; adicione Inglês ou Espanhol se o texto misturar idiomas.",
    "Escolha a qualidade (Alta, 300 DPI, é a mais precisa) e, se quiser, apenas algumas páginas.",
    "Toque em “Reconhecer texto (OCR)” e aguarde: cada página leva alguns segundos.",
    "Baixe o PDF pesquisável e o arquivo .txt com o texto, ou copie o texto direto da tela.",
  ],
  sections: [
    {
      heading: "Como funciona o PDF pesquisável",
      body: [
        "Cada página é desenhada em alta resolução e passa pelo Tesseract, um motor de OCR de código aberto. As palavras reconhecidas são gravadas no PDF como uma camada de texto invisível, posicionada em cima de cada palavra da imagem.",
        "A imagem escaneada não é recomprimida nem substituída: o documento continua com a mesma aparência, mas agora dá para usar Ctrl+F, selecionar trechos, copiar e colar, e o texto passa a ser encontrado pela busca do computador ou do Google Drive.",
      ],
    },
    {
      heading: "Seu documento não sai do aparelho",
      body: [
        "O OCR roda inteiro no seu navegador, com o motor e os idiomas servidos pelo próprio site. O PDF não é enviado para nenhum servidor — importante para contratos, exames, documentos pessoais e processos.",
        "Na primeira vez o navegador baixa o motor de OCR e o idioma escolhido (alguns megabytes); depois eles ficam guardados e o início é mais rápido.",
      ],
    },
    {
      heading: "Dicas para um reconhecimento melhor",
      body: [
        "Digitalizações retas, nítidas e com bom contraste dão os melhores resultados. Em documentos com letra pequena (notas fiscais, contratos com cláusulas miúdas), use a qualidade Alta.",
        "Se o PDF mistura páginas digitadas e escaneadas, deixe ligada a opção “Pular páginas que já têm texto”: o OCR é feito só onde falta texto, o que economiza tempo e evita duplicar o conteúdo.",
      ],
    },
  ],
  faq: [
    {
      q: "O OCR reconhece acentos e cedilha?",
      a: "Sim. Com o idioma Português selecionado, o reconhecimento usa o dicionário e os caracteres do português, incluindo á, ã, ç, é, ô e símbolos como nº.",
    },
    {
      q: "Quanto tempo demora?",
      a: "Depende do aparelho e do tamanho das páginas: em um computador comum, cada página leva de poucos segundos a algumas dezenas de segundos na qualidade Alta. Em celulares é mais lento; para documentos grandes, prefira um computador.",
    },
    {
      q: "O OCR funciona com texto escrito à mão?",
      a: "Em geral, não. O Tesseract foi feito para texto impresso; letra cursiva ou manuscrita costuma sair com muitos erros ou nem ser reconhecida.",
    },
    {
      q: "A qualidade do PDF piora depois do OCR?",
      a: "Não. As imagens originais das páginas são mantidas sem recompressão; só é acrescentada a camada de texto invisível. O tamanho do arquivo aumenta pouco.",
    },
    {
      q: "Posso fazer OCR em PDF com senha?",
      a: "Primeiro remova a proteção com a ferramenta Desbloquear PDF (é preciso saber a senha). Depois faça o OCR normalmente.",
    },
    {
      q: "Dá para transformar o PDF escaneado em Word?",
      a: "O OCR deixa o texto copiável e gera um .txt com o conteúdo. Para editar no Word, você pode colar esse texto em um documento novo; a formatação original (colunas, tabelas, fontes) não é reconstruída.",
    },
  ],
  limitations: [
    "Texto manuscrito, carimbos, fontes muito decorativas e digitalizações tortas, borradas ou de baixa resolução geram erros de reconhecimento — revise o texto antes de usar.",
    "Tabelas e colunas são reconhecidas como texto corrido; a estrutura de tabela não é recriada.",
    "Páginas giradas de lado na imagem (escaneadas de cabeça para baixo ou deitadas) não são endireitadas automaticamente; gire o PDF antes, com a ferramenta Girar PDF.",
    "O processamento usa bastante memória e processador do aparelho: em celulares, documentos com muitas páginas podem ficar lentos ou ser interrompidos pelo navegador.",
    "Assinaturas digitais do documento original deixam de ser válidas, porque o arquivo é modificado.",
  ],
};

export default content;
