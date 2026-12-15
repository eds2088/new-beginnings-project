import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Assinar PDF online grátis: desenhe, digite ou use foto",
  metaDescription:
    "Assine PDF pelo celular ou computador: desenhe, digite seu nome ou envie a foto da assinatura, rubrique as páginas e adicione a data. Grátis e sem cadastro.",
  h1: "Assinar PDF",
  lead: "Crie sua assinatura (desenhada, digitada em letra cursiva ou a partir de uma foto), coloque onde quiser no documento, rubrique todas as páginas e baixe o PDF assinado.",
  howTo: [
    "Escolha o PDF que você precisa assinar.",
    "Crie a assinatura: desenhe com o dedo ou o mouse, digite seu nome e escolha um estilo de letra, ou envie a foto de uma assinatura feita no papel (o fundo branco fica transparente).",
    "Toque na página onde a assinatura deve ficar; arraste para ajustar e use o canto para mudar o tamanho. Se quiser, ative “Rubricar todas as páginas” e a data abaixo da assinatura.",
    "Toque em “Salvar PDF assinado” e baixe o documento.",
  ],
  sections: [
    {
      heading: "Que tipo de assinatura é esta",
      body: [
        "Aqui você faz uma assinatura eletrônica simples: a imagem da sua assinatura é inserida nas páginas do PDF. É o equivalente digital de assinar uma folha impressa e escanear — prático para autorizações, recibos, declarações, propostas e contratos entre partes que aceitam esse formato.",
        "Ela não usa certificado digital. Isso significa que o PDF não carrega uma prova criptográfica de quem assinou nem bloqueia alterações posteriores. A Medida Provisória 2.200-2/2001 dá presunção de veracidade aos documentos assinados com certificado ICP-Brasil e também admite outros meios de comprovar a autoria, desde que aceitos pelas partes.",
        "Quando um órgão público, cartório, banco ou a outra parte exigir assinatura com certificado (assinatura qualificada), use um certificado digital ICP-Brasil. Para muitos serviços públicos, também existe o serviço gratuito Assinatura Eletrônica gov.br, disponível para quem tem conta gov.br com nível de segurança adequado.",
      ],
    },
    {
      heading: "Rubrica em todas as páginas",
      body: [
        "Em contratos, é comum rubricar cada folha para mostrar que todas foram lidas e evitar a troca de páginas. Com a opção “Rubricar todas as páginas”, a rubrica vai para a mesma posição em todas as folhas — ajuste em uma página e todas acompanham.",
        "A rubrica pode ser a sua própria assinatura em tamanho menor ou as suas iniciais em letra cursiva. Por padrão, as páginas que já recebem a assinatura completa não ganham rubrica, mas você pode mudar isso.",
      ],
    },
    {
      heading: "Dicas para a assinatura ficar bonita",
      body: [
        "No celular, desenhe com o aparelho deitado para ter mais espaço. Se não gostar, use Desfazer ou Limpar e tente de novo.",
        "Para usar a sua assinatura do papel, assine com caneta escura em folha branca, fotografe de perto e com boa luz e ajuste a sensibilidade até o papel sumir sem apagar o traço.",
        "Nada é enviado para servidores: a assinatura e o documento são processados no seu navegador.",
      ],
    },
  ],
  faq: [
    {
      q: "Assinatura feita aqui tem validade jurídica?",
      a: "É uma assinatura eletrônica simples, que pode ser aceita em muitos documentos quando as partes concordam com esse formato. Ela não tem certificado digital. Se a lei ou a outra parte exigir assinatura qualificada, use um certificado ICP-Brasil ou, quando aceito, a Assinatura Eletrônica gov.br.",
    },
    {
      q: "Como assinar um PDF pelo celular?",
      a: "Abra o PDF aqui, desenhe a assinatura com o dedo no quadro (ou digite seu nome), toque na página para posicioná-la e salve. Funciona no navegador do celular, sem instalar aplicativo.",
    },
    {
      q: "Posso usar a foto da minha assinatura no papel?",
      a: "Pode. Escolha “Enviar imagem”, mande a foto e deixe ligada a opção “Remover fundo branco”: o papel fica transparente e só o traço vai para o documento.",
    },
    {
      q: "Como rubricar todas as páginas do contrato?",
      a: "Depois de criar a assinatura, ative “Rubricar todas as páginas”. Escolha entre a assinatura reduzida ou as iniciais e arraste a rubrica em qualquer página para ajustar a posição de todas.",
    },
    {
      q: "Dá para colocar a data e o nome abaixo da assinatura?",
      a: "Sim. Ative “Adicionar a data” (formato dd/mm/aaaa, com a data de hoje) e/ou “Adicionar o nome”; o texto aparece centralizado logo abaixo de cada assinatura.",
    },
    {
      q: "Minha assinatura fica salva no site?",
      a: "Não. A imagem da assinatura existe só enquanto a página está aberta e não é enviada para servidores.",
    },
  ],
  limitations: [
    "Gera assinatura eletrônica simples (imagem); não aplica certificado digital ICP-Brasil nem assinatura gov.br.",
    "O PDF assinado não é protegido contra alterações; para isso seria necessária uma assinatura com certificado.",
    "Campos de assinatura digital existentes no PDF não são preenchidos.",
    "PDFs protegidos por senha precisam ser desbloqueados antes.",
  ],
};

export default content;
