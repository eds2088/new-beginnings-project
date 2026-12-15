import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "PDF para Word grátis — converter PDF em DOCX editável",
  metaDescription:
    "Converta PDF em Word (DOCX) editável, com títulos, parágrafos, negrito e listas. Grátis, sem cadastro e direto no navegador, sem enviar o seu arquivo.",
  h1: "PDF para Word",
  lead: "Transforme o PDF em um documento Word que você pode editar: o texto volta em parágrafos, com títulos, negrito, itálico e listas — sem enviar o arquivo para a internet.",
  howTo: [
    "Toque em “Escolher arquivos” e selecione o PDF (pode escolher até 10 de uma vez).",
    "Decida se cada página do PDF deve começar numa nova página do Word ou se prefere um texto corrido.",
    "Toque em “Converter para Word” e aguarde a leitura das páginas.",
    "Baixe o arquivo .docx e abra no Word, no Google Docs ou no LibreOffice para editar.",
  ],
  sections: [
    {
      heading: "O que é reconstruído no documento Word",
      body: [
        "Um PDF não guarda parágrafos: guarda pedaços de texto em posições fixas na página. A conversão lê essas posições e reconstrói o texto — junta as linhas de um mesmo parágrafo (pelo espaço entre elas e pelo recuo), identifica títulos pelo tamanho da fonte (viram Título 1, 2 e 3 do Word, o que permite gerar sumário automático), recupera negrito e itálico pelo nome real da fonte usada no PDF e transforma linhas com marcadores (•, –, ▪) em listas de verdade.",
        "Também são mantidos o tamanho e a orientação da página, as margens aproximadas, o alinhamento (centralizado, à direita ou justificado) e os acentos e o “ç”. Por padrão, cada página do PDF começa numa nova página do Word.",
      ],
    },
    {
      heading: "PDF escaneado não tem texto para converter",
      body: [
        "Se o PDF veio de um scanner ou de fotos do celular, as páginas são imagens e não há texto para levar ao Word. Nesse caso a ferramenta avisa. Passe o arquivo antes pela ferramenta OCR em PDF, que reconhece o texto das imagens, e depois converta o resultado para Word.",
      ],
    },
    {
      heading: "Privacidade: a conversão acontece no seu aparelho",
      body: [
        "A leitura do PDF e a montagem do arquivo .docx são feitas pelo próprio navegador. Contratos, currículos e documentos pessoais não são enviados para nenhum servidor nesta conversão. Por isso, arquivos muito grandes podem demorar mais em celulares simples.",
      ],
    },
  ],
  faq: [
    {
      q: "O Word vai ficar igualzinho ao PDF?",
      a: "O texto e a formatação básica (títulos, negrito, itálico, listas e alinhamento) são recriados, mas o layout pode mudar: imagens, tabelas, colunas, caixas de texto, cabeçalhos e rodapés não são reconstruídos. Para documentos de texto corrido, como contratos, ofícios e trabalhos, o resultado costuma ficar bem próximo.",
    },
    {
      q: "Dá para converter PDF escaneado para Word?",
      a: "Não diretamente, porque a página é uma imagem. Use primeiro a ferramenta OCR em PDF para reconhecer o texto e depois converta o PDF resultante para Word.",
    },
    {
      q: "Funciona com PDF protegido por senha?",
      a: "Primeiro remova a proteção com a ferramenta Desbloquear PDF (é preciso saber a senha). Depois converta normalmente.",
    },
    {
      q: "O arquivo abre no Google Docs e no LibreOffice?",
      a: "Sim. O resultado é um .docx no padrão Office Open XML, que abre no Microsoft Word, no Google Docs, no LibreOffice Writer e no WPS Office.",
    },
    {
      q: "Posso converter vários PDFs de uma vez?",
      a: "Sim, até 10 arquivos por vez. Cada PDF vira um .docx separado e você baixa todos juntos em um arquivo ZIP.",
    },
    {
      q: "Preciso criar conta ou pagar?",
      a: "Não. A conversão de PDF para Word é gratuita e não exige cadastro.",
    },
  ],
  limitations: [
    "Imagens, tabelas, colunas de jornal, caixas de texto, cabeçalhos e rodapés do PDF não são recriados no Word — apenas o texto com formatação básica.",
    "Cores e fontes que não existem no seu computador são substituídas por fontes padrão.",
    "PDFs escaneados (só imagem) não têm texto: é preciso fazer OCR antes.",
    "Textos girados ou na vertical são ignorados.",
  ],
};

export default content;
