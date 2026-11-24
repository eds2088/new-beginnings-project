import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Preencher formulário PDF online grátis — sem imprimir",
  metaDescription:
    "Preencha formulários PDF com campos (fichas, requerimentos, cadastros) pelo celular ou computador e, se quiser, trave as respostas. Grátis e sem enviar o arquivo.",
  h1: "Preencher formulário PDF",
  lead: "Abra o PDF, responda os campos em um formulário fácil de usar no celular e baixe o documento preenchido — sem imprimir, sem escanear e sem cadastro.",
  howTo: [
    "Escolha o PDF do formulário (ficha de inscrição, requerimento, cadastro…).",
    "Responda os campos que aparecem na tela: textos, caixas de marcar, opções e listas. O limite de caracteres de cada campo é mostrado abaixo dele.",
    "Se for a versão final, ative “Travar respostas (achatar formulário)” para que ninguém altere as respostas.",
    "Toque em “Salvar PDF preenchido” e baixe o arquivo.",
  ],
  sections: [
    {
      heading: "Quais formulários funcionam",
      body: [
        "Funciona com PDFs que têm campos de formulário de verdade (o padrão AcroForm): ao abrir no leitor de PDF, você consegue clicar no espaço e digitar. São comuns em fichas de matrícula, requerimentos de órgãos públicos, formulários de RH e cadastros de bancos e planos de saúde.",
        "Os campos são lidos do próprio arquivo: caixas de texto (de uma ou várias linhas), caixas de marcar, botões de opção, listas suspensas e listas de múltipla escolha. O nome que aparece em cada campo vem da dica gravada pelo autor do formulário ou, quando não existe, do nome técnico do campo.",
        "Se o PDF for só uma folha para imprimir, com linhas em branco desenhadas, ele não tem campos. Nesse caso use a ferramenta Editar PDF, que permite escrever por cima de qualquer página.",
      ],
    },
    {
      heading: "Travar as respostas: quando usar",
      body: [
        "Achatar o formulário transforma as respostas em parte do desenho da página e remove os campos. O documento continua com a mesma aparência, mas ninguém consegue mais editar as respostas em um leitor de PDF comum — bom para enviar a versão definitiva a uma empresa ou faculdade.",
        "Se ainda for revisar ou se outra pessoa precisar completar o formulário depois, deixe essa opção desligada: os campos continuam editáveis no arquivo baixado.",
      ],
    },
    {
      heading: "Privacidade dos seus dados",
      body: [
        "Formulários costumam ter CPF, endereço e dados de saúde. Aqui o preenchimento acontece no seu próprio navegador: o PDF e as respostas não são enviados para nenhum servidor.",
      ],
    },
  ],
  faq: [
    {
      q: "Como saber se meu PDF tem campos para preencher?",
      a: "Basta abrir aqui: se houver campos, eles aparecem como um formulário na tela. Se não houver, mostramos um aviso e um atalho para o Editar PDF, onde você escreve por cima da página.",
    },
    {
      q: "Dá para preencher formulário PDF pelo celular?",
      a: "Sim. Os campos aparecem em uma lista com tamanho de toque confortável, e o teclado do celular abre normalmente para digitar. Depois é só baixar o PDF preenchido.",
    },
    {
      q: "Posso usar acentos e ç nas respostas?",
      a: "Pode. Quando a resposta tem caracteres que a fonte padrão do formulário não cobre, uma fonte com suporte completo ao português é incorporada para desenhar o campo.",
    },
    {
      q: "O formulário preenchido pode ser alterado depois?",
      a: "Se você não travar as respostas, sim: os campos continuam editáveis em qualquer leitor de PDF. Se ativar “Travar respostas”, as respostas passam a fazer parte da página e não podem mais ser editadas como campo.",
    },
    {
      q: "Por que alguns campos aparecem como somente leitura?",
      a: "O autor do formulário marcou esses campos como somente leitura (por exemplo, um número de protocolo). Eles são mostrados para referência, mas não são alterados.",
    },
    {
      q: "Posso assinar o formulário depois de preencher?",
      a: "Sim. No resultado, siga para a ferramenta Assinar PDF e coloque sua assinatura desenhada, digitada ou a foto dela, sem baixar e enviar o arquivo de novo.",
    },
  ],
  limitations: [
    "Formulários XFA (formato dinâmico antigo da Adobe) não são suportados; quando o arquivo tem também campos padrão, só esses são preenchidos.",
    "Campos de assinatura digital e botões não são preenchidos.",
    "Cálculos automáticos e validações em JavaScript do formulário não são executados; os valores ficam exatamente como você digitou.",
    "PDFs protegidos por senha precisam ser desbloqueados antes.",
  ],
};

export default content;
