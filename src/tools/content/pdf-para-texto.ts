import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "PDF para texto online grátis — extrair texto do PDF em .txt",
  metaDescription:
    "Extraia todo o texto do PDF para um arquivo .txt ou copie direto da tela, com acentos certinhos. Grátis, sem cadastro e sem enviar o arquivo para servidor.",
  h1: "PDF para texto",
  lead: "Tire o texto de dentro do PDF para copiar, colar e editar onde quiser — em um arquivo .txt ou direto na tela.",
  howTo: [
    "Toque em “Escolher arquivos” e selecione um ou mais PDFs (até 20 de uma vez).",
    "Escolha entre juntar as linhas em parágrafos (melhor para colar em outro documento) ou manter as linhas como no PDF.",
    "Se quiser saber de que página veio cada trecho, ligue “Marcar início de cada página”.",
    "Toque em “Extrair texto”, copie o resultado ou baixe o arquivo .txt.",
  ],
  sections: [
    {
      heading: "Parágrafos ou linhas: qual escolher",
      body: [
        "No PDF, o texto é guardado linha por linha, com a quebra no fim de cada linha da página. Ao colar isso no Word ou num e-mail, as frases ficam picotadas. A opção “Juntar linhas em parágrafos” emenda as linhas que foram quebradas só por falta de espaço e mantém separados títulos, itens de lista e fins de parágrafo.",
        "Escolha “Manter as linhas como no PDF” quando a disposição importa: endereços, poemas, listas de preços ou dados em colunas, que ficam separados por tabulação.",
      ],
    },
    {
      heading: "PDF escaneado não tem texto",
      body: [
        "Quando o PDF veio de um scanner ou de fotos do celular, cada página é uma imagem: não existe texto para extrair. A ferramenta avisa quando isso acontece e indica o OCR em PDF, que reconhece as letras da imagem (inclusive em português, com acentos).",
        "Também é comum um documento misturar páginas digitadas e páginas escaneadas; nesse caso o aviso informa quais páginas ficaram sem texto.",
      ],
    },
    {
      heading: "Acentos e caracteres especiais",
      body: [
        "O arquivo .txt é salvo em UTF-8, a codificação padrão atual, que preserva acentos, cedilha, travessões e símbolos. Ele abre corretamente no Bloco de Notas do Windows, no TextEdit do Mac e no celular.",
        "A extração acontece no seu navegador, com o pdf.js: o documento não é enviado para nenhum servidor.",
      ],
    },
  ],
  faq: [
    {
      q: "Por que o texto saiu vazio ou com poucas palavras?",
      a: "O PDF provavelmente é digitalizado (as páginas são imagens). Use a ferramenta OCR em PDF para reconhecer o texto das imagens.",
    },
    {
      q: "Por que algumas palavras saíram com letras trocadas ou símbolos estranhos?",
      a: "Alguns programas geram PDFs com fontes sem a tabela que diz qual letra corresponde a cada desenho. O texto aparece certo na tela, mas não pode ser copiado corretamente. Nesses casos, o OCR em PDF costuma dar resultado melhor.",
    },
    {
      q: "A extração mantém tabelas e formatação?",
      a: "Não. O resultado é texto puro, sem negrito, cores ou imagens. Colunas de tabelas ficam separadas por tabulação. Para manter a formatação, use PDF para Word; para tabelas, PDF para Excel.",
    },
    {
      q: "Posso extrair o texto de vários PDFs de uma vez?",
      a: "Sim, até 20 arquivos. Cada PDF gera um arquivo .txt com o mesmo nome, e você pode baixar todos juntos em um ZIP.",
    },
    {
      q: "Funciona com PDF protegido por senha?",
      a: "Se o PDF pede senha para abrir, desbloqueie-o primeiro com a ferramenta Desbloquear PDF. PDFs com restrição apenas de impressão ou edição funcionam normalmente.",
    },
  ],
  limitations: [
    "PDFs digitalizados (imagens) não têm texto: é preciso usar o OCR em PDF.",
    "Em páginas com várias colunas, caixas de texto ou layouts muito livres, a ordem das linhas pode não seguir a ordem de leitura.",
    "Textos em fontes sem mapeamento de caracteres podem sair com letras trocadas.",
    "A junção em parágrafos é uma estimativa baseada no comprimento das linhas; confira textos com formatação incomum.",
  ],
};

export default content;
