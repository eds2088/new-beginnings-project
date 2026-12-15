import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Word para PDF grátis — converter DOCX em PDF online",
  metaDescription:
    "Converta documentos do Word (DOCX) em PDF com texto selecionável, margens ABNT e numeração de páginas. Grátis, sem cadastro e sem enviar o arquivo.",
  h1: "Word para PDF",
  lead: "Transforme seu documento .docx em PDF pronto para enviar, imprimir ou protocolar — com opção de margens ABNT e sem mandar o arquivo para a internet.",
  howTo: [
    "Toque em “Escolher arquivos” e selecione um ou mais documentos .docx (até 10 de uma vez).",
    "Escolha o tamanho da página (A4 ou Carta) e as margens — use “ABNT” para trabalhos acadêmicos.",
    "Se quiser, ajuste o tamanho base da fonte e ative a numeração de páginas no rodapé ou no canto superior direito.",
    "Toque em “Converter para PDF” e baixe o arquivo (vários documentos vêm juntos num ZIP).",
  ],
  sections: [
    {
      heading: "Como a conversão funciona",
      body: [
        "No modo padrão, o documento é lido no seu próprio navegador: títulos, parágrafos, negrito, itálico, sublinhado, listas numeradas e com marcadores, tabelas, links, imagens PNG/JPG e quebras de página são remontados em um PDF novo. O texto continua selecionável e pesquisável — não é uma “foto” do documento.",
        "Como nada é enviado para servidor, dá para converter contratos, currículos e documentos pessoais com tranquilidade.",
        "O layout é reconstruído, não copiado pixel a pixel: o espaçamento e a fonte podem ficar um pouco diferentes do Word (usamos a fonte Roboto). Se você precisa do documento idêntico ao original, o próprio Word faz isso em Arquivo → Salvar como → PDF.",
      ],
    },
    {
      heading: "Margens ABNT e numeração para TCC e trabalhos acadêmicos",
      body: [
        "A norma ABNT NBR 14724 pede margens de 3 cm em cima e à esquerda e 2 cm embaixo e à direita, em papel A4. A opção “ABNT” aplica exatamente essas medidas ao PDF, mesmo que o .docx tenha sido feito com outras margens.",
        "A numeração “Canto superior direito” coloca o número da página no alto, à direita, como a norma recomenda. Observe que a regra de não numerar capa e folhas pré-textuais não é aplicada automaticamente: todas as páginas recebem número.",
      ],
    },
    {
      heading: "E os arquivos .doc e .odt?",
      body: [
        "Arquivos .doc (Word 97-2003) e .odt (LibreOffice) usam formatos que não dá para ler com segurança dentro do navegador. Eles só podem ser convertidos quando a conversão em servidor estiver ativada neste site.",
        "Enquanto isso, abra o arquivo no Word, no LibreOffice Writer ou no Google Docs e use “Salvar como” (ou “Fazer download”) no formato .docx. Depois é só enviar o .docx aqui.",
      ],
    },
  ],
  faq: [
    {
      q: "O PDF fica com o texto selecionável?",
      a: "Sim. O texto é gravado como texto de verdade, então dá para selecionar, copiar e pesquisar (Ctrl+F) no PDF.",
    },
    {
      q: "Meu documento vai para algum servidor?",
      a: "No modo padrão, não: a conversão acontece no seu navegador e o arquivo não sai do aparelho. Só a opção “Alta fidelidade (servidor)”, quando estiver disponível, envia o arquivo — e ela aparece claramente identificada.",
    },
    {
      q: "Por que o PDF ficou diferente do Word?",
      a: "O PDF é montado a partir da estrutura do documento (títulos, parágrafos, tabelas), não de uma cópia da tela. Cabeçalhos e rodapés do Word, caixas de texto, colunas, fontes específicas e a posição exata das imagens não são reproduzidos. Para uma cópia idêntica, use “Salvar como PDF” no próprio Word.",
    },
    {
      q: "Dá para converter vários documentos de uma vez?",
      a: "Sim, até 10 arquivos por vez. Cada documento vira um PDF separado e todos vêm juntos num arquivo ZIP.",
    },
    {
      q: "Como converter um .docx protegido por senha?",
      a: "Abra o documento no Word, remova a senha em Arquivo → Informações → Proteger documento e salve. Arquivos com senha são cifrados e não podem ser lidos sem ela.",
    },
    {
      q: "Preciso criar conta ou pagar?",
      a: "Não. A conversão local de Word para PDF é gratuita e não exige cadastro.",
    },
  ],
  limitations: [
    "Cabeçalhos, rodapés, notas de rodapé posicionadas na página, caixas de texto, formas, gráficos, SmartArt e colunas do Word não são reproduzidos (notas de rodapé vão para o final do documento).",
    "A fonte do PDF é a Roboto; fontes e tamanhos específicos do documento não são mantidos, e o recuo de primeira linha dos parágrafos não é aplicado.",
    "Imagens em EMF/WMF (comuns em gráficos colados do Excel) ficam de fora; o tamanho das imagens é recalculado para caber na página.",
    "Emojis e caracteres fora do alfabeto latino, grego e cirílico podem aparecer como quadradinhos.",
    "Arquivos .doc e .odt só podem ser convertidos com a conversão em servidor ativada.",
  ],
};

export default content;
