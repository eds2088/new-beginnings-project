import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Remover metadados de PDF — apagar autor e datas grátis",
  metaDescription:
    "Apague autor, software, datas, XMP e EXIF de fotos do PDF antes de compartilhar. Opcional: anexos, JavaScript e comentários. Grátis e sem enviar o arquivo.",
  h1: "Remover metadados do PDF",
  lead: "Veja e apague as informações ocultas que o PDF carrega — nome de quem criou, programa usado, datas, dados das fotos — antes de enviar o arquivo para outras pessoas.",
  howTo: [
    "Clique em “Escolher arquivos” e selecione um ou mais PDFs (até 20).",
    "Confira o que está gravado no primeiro arquivo: autor, programa, datas e outros dados.",
    "Escolha o que mais remover: dados EXIF das fotos, anexos, JavaScript, comentários ou marcadores.",
    "Toque em “Remover metadados” e baixe o PDF limpo (vários arquivos vêm num ZIP).",
  ],
  sections: [
    {
      heading: "Que informações ocultas um PDF guarda",
      body: [
        "Todo PDF pode ter um dicionário de propriedades com título, autor, assunto, palavras-chave, o aplicativo que criou o documento (por exemplo, o Word), o programa que gerou o PDF e as datas de criação e modificação. O autor costuma ser o nome da conta do computador ou do Office de quem fez o arquivo — às vezes o nome completo da pessoa ou da empresa.",
        "Além disso, muitos programas gravam um bloco de metadados XMP com as mesmas informações (e às vezes um histórico de edições), e fotos tiradas com o celular podem levar dados EXIF: modelo do aparelho, data e até a localização GPS. Tudo isso fica invisível na página, mas qualquer pessoa pode ler nas propriedades do arquivo.",
      ],
    },
    {
      heading: "O que é removido e o que fica",
      body: [
        "Sempre removemos as propriedades do documento, todos os blocos XMP e dados privados de aplicativos. O arquivo é regravado por completo, então versões antigas desses dados deixadas por edições anteriores também saem.",
        "Os dados EXIF das fotos são retirados sem recomprimir a imagem: a qualidade continua a mesma. Anexos, JavaScript, comentários e marcadores só saem se você ativar as opções. Links e campos de formulário são mantidos.",
        "O texto que aparece nas páginas não é alterado. Se o próprio conteúdo tiver dados sensíveis, como CPF ou endereço, use a ferramenta Ocultar dados (tarjar).",
      ],
    },
  ],
  faq: [
    {
      q: "Como tirar o nome do autor de um PDF?",
      a: "Envie o PDF aqui e toque em “Remover metadados”. O campo Autor, junto com título, programa e datas, é apagado do arquivo. Antes de remover, você vê exatamente o que estava gravado.",
    },
    {
      q: "Remover metadados altera o conteúdo ou a qualidade do PDF?",
      a: "Não. As páginas, os textos e as imagens continuam iguais. Só as informações ocultas são retiradas. Comentários, anexos, scripts e marcadores só saem se você escolher.",
    },
    {
      q: "Um PDF com foto pode revelar onde a foto foi tirada?",
      a: "Pode. Algumas fotos de celular inseridas em PDFs ainda carregam os dados EXIF originais, que podem incluir a localização GPS. A opção “Dados EXIF das fotos”, ligada por padrão, remove esses dados sem perda de qualidade.",
    },
    {
      q: "Posso limpar vários PDFs de uma vez?",
      a: "Sim, até 20 arquivos. Cada um é limpo separadamente e você baixa todos juntos num arquivo ZIP.",
    },
    {
      q: "Meu arquivo é enviado para algum servidor?",
      a: "Não. A limpeza acontece no seu navegador, no computador ou no celular. O PDF não sai do seu aparelho.",
    },
    {
      q: "Remover metadados invalida a assinatura digital?",
      a: "Sim. Qualquer alteração em um PDF assinado digitalmente (como os assinados com certificado ICP-Brasil) invalida a assinatura. Remova os metadados antes de assinar.",
    },
  ],
  limitations: [
    "O texto visível nas páginas não é alterado; para esconder dados do conteúdo, use Ocultar dados (tarjar).",
    "PDFs protegidos por senha precisam ser desbloqueados antes.",
    "Assinaturas digitais deixam de ser válidas no arquivo limpo.",
    "A remoção de JavaScript pode desativar cálculos e formatação automática de formulários.",
    "Metadados dentro de formatos de imagem que não sejam JPEG (como JPEG 2000) e dentro de fontes não são removidos.",
  ],
};

export default content;
