import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Verificar PDF online — propriedades, fontes, senha e integridade",
  metaDescription:
    "Veja autor, datas, versão, tamanho das páginas, fontes, senha, permissões, formulários, JavaScript, anexos e integridade do PDF. Grátis e sem enviar o arquivo.",
  h1: "Verificar PDF",
  lead: "Descubra tudo o que está dentro de um PDF antes de enviar, assinar ou publicar: propriedades, formato das páginas, fontes, proteção, conteúdo oculto e se a estrutura está íntegra.",
  howTo: [
    "Clique em “Escolher arquivo” e selecione o PDF.",
    "Se o arquivo pedir senha para abrir, digite-a no campo que aparece (é opcional).",
    "Toque em “Verificar PDF” e leia o relatório na tela.",
    "Se quiser guardar ou enviar o resultado, baixe o relatório em texto (.txt).",
  ],
  sections: [
    {
      heading: "O que o relatório mostra",
      body: [
        "Propriedades: título, autor, assunto, palavras-chave, o aplicativo que criou o arquivo e as datas de criação e modificação, exatamente como estão gravadas (com o fuso horário). Também aparecem campos extras que alguns programas acrescentam, como o nome da empresa.",
        "Páginas: quantas são, o formato de cada grupo (A4, Carta, Ofício ou tamanho personalizado, em milímetros) e quantas estão em retrato ou paisagem — útil para conferir se um documento vai imprimir certo.",
        "Segurança e conteúdo: se há senha de abertura ou restrições (imprimir, copiar, alterar), o tipo de criptografia, campos de formulário por tipo, assinaturas digitais, JavaScript, arquivos anexados, comentários, imagens e marcadores.",
      ],
    },
    {
      heading: "Fontes incorporadas, PDF/A e integridade",
      body: [
        "Uma fonte “não incorporada” não está dentro do arquivo: quem abrir o PDF verá uma fonte parecida do próprio aparelho, e o texto pode mudar de aparência ou de quebra de linha. Gráficas e o padrão de arquivamento PDF/A exigem fontes incorporadas.",
        "O relatório indica se o arquivo declara ser PDF/A (comum em sistemas de processo eletrônico e arquivamento). Essa declaração é lida dos metadados do arquivo — não é uma validação completa de conformidade, que exige um validador especializado.",
        "A integridade é conferida com o qpdf, uma ferramenta de código aberto que lê toda a estrutura do arquivo e aponta índices quebrados, objetos inválidos e streams corrompidos. Se aparecerem erros, a ferramenta Reparar PDF pode ajudar.",
      ],
    },
  ],
  faq: [
    {
      q: "Como saber quem criou um PDF e quando?",
      a: "Verifique o arquivo e veja a seção Propriedades: autor, aplicativo de criação e datas de criação e modificação. Lembre que esses dados podem ser alterados ou apagados por quem gerou o arquivo, então não servem como prova de autoria.",
    },
    {
      q: "Como saber se um PDF tem senha ou restrições?",
      a: "A seção Segurança informa se o arquivo pede senha para abrir, se tem só restrições (como impedir impressão ou cópia) e qual criptografia usa. Para tirar a proteção, com a senha correta, use a ferramenta Desbloquear PDF.",
    },
    {
      q: "O relatório verifica a assinatura digital do documento?",
      a: "Não. Ele mostra quantos campos de assinatura existem e quantos estão assinados, mas não valida o certificado. Para validar uma assinatura ICP-Brasil, use o verificador oficial do ITI (validar.iti.gov.br).",
    },
    {
      q: "Um PDF com JavaScript é perigoso?",
      a: "Não necessariamente: formulários usam JavaScript para calcular totais e formatar campos. Mas código que roda ao abrir o arquivo, vindo de quem você não conhece, merece cuidado. Se quiser, remova os scripts com a ferramenta Remover metadados.",
    },
    {
      q: "Meu arquivo é enviado para algum servidor?",
      a: "Não. A análise acontece no seu navegador e o arquivo não sai do seu aparelho. A senha, se você digitar, também fica só no aparelho.",
    },
  ],
  limitations: [
    "A declaração de PDF/A e PDF/UA é lida dos metadados; o relatório não faz a validação completa de conformidade.",
    "Assinaturas digitais são contadas, mas o certificado e a validade da assinatura não são verificados.",
    "Sem a senha de abertura, só a proteção do arquivo pode ser analisada: páginas, propriedades e conteúdo ficam cifrados.",
    "A verificação de integridade encontra problemas de estrutura do arquivo; ela não detecta conteúdo visualmente errado ou páginas em branco.",
    "Formulários XFA são detectados, mas os campos internos deles não são contados.",
  ],
};

export default content;
