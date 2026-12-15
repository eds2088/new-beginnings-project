import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "PDF para Excel grátis — tabelas e extratos em planilha",
  metaDescription:
    "Converta tabelas e extratos bancários em PDF para Excel (XLSX), com valores em reais e datas prontos para somar. Grátis e sem enviar o arquivo.",
  h1: "PDF para Excel",
  lead: "Leve as tabelas do PDF para uma planilha: linhas e colunas são reconstruídas, e valores como “R$ 1.234,56” e datas como 31/10/2026 viram números e datas de verdade.",
  howTo: [
    "Toque em “Escolher arquivos” e selecione o PDF com a tabela (extrato, fatura, relatório).",
    "Escolha se quer converter números e datas e se prefere todas as páginas em uma só aba.",
    "Toque em “Converter para Excel”.",
    "Baixe o arquivo .xlsx e confira os totais no Excel, Google Planilhas ou LibreOffice Calc.",
  ],
  sections: [
    {
      heading: "Como a tabela é reconstruída",
      body: [
        "A ferramenta agrupa os textos da página em linhas, pela altura em que aparecem, e descobre as colunas pelos espaços vazios que se repetem de cima a baixo. Isso funciona tanto para colunas alinhadas à esquerda (como “Descrição”) quanto à direita (como “Valor”), que é o caso da maioria dos extratos bancários e faturas.",
        "A primeira linha da tabela vira cabeçalho em negrito, a largura de cada coluna é ajustada ao conteúdo e descrições longas que quebram em duas linhas são juntadas na mesma célula quando o espaçamento deixa isso claro.",
      ],
    },
    {
      heading: "Números e datas no padrão brasileiro",
      body: [
        "No Brasil a vírgula é o separador decimal e o ponto separa os milhares. Com a opção “Converter números” ligada, “1.234,56”, “R$ 10,00”, “-R$ 19,90”, “(1.200,00)” e “-3,5%” viram células numéricas com o formato certo (moeda, porcentagem), então dá para usar SOMA, filtros e gráficos na hora.",
        "Códigos que só parecem números — CPF, CNPJ, CEP, telefone, códigos com zero à esquerda e linhas digitáveis de boleto — continuam como texto, para não perder dígitos. Datas no formato dd/mm/aaaa viram datas do Excel quando a opção “Converter datas” está ligada.",
      ],
    },
    {
      heading: "Seu extrato não sai do aparelho",
      body: [
        "A leitura do PDF e a criação da planilha acontecem no seu navegador. Extratos, faturas e relatórios financeiros não são enviados para nenhum servidor nesta conversão.",
      ],
    },
  ],
  faq: [
    {
      q: "Dá para converter extrato bancário em PDF para Excel?",
      a: "Sim, esse é o uso mais comum. Extratos gerados pelo internet banking têm texto selecionável e colunas alinhadas, o que permite separar data, descrição e valor em colunas, com os valores já como números.",
    },
    {
      q: "Por que os valores vieram como texto?",
      a: "Verifique se a opção “Converter números” está ligada. Valores em formatos incomuns (por exemplo, com “D” e “C” para débito e crédito) ficam como texto para não serem interpretados errado.",
    },
    {
      q: "Cada página vira uma aba?",
      a: "Por padrão, sim. Ligue “Todas as páginas em uma só planilha” para juntar tudo numa aba só — o cabeçalho repetido no topo de cada página continua em negrito para você filtrar depois.",
    },
    {
      q: "Funciona com PDF escaneado ou foto de nota fiscal?",
      a: "Não, porque nesses arquivos a tabela é uma imagem. Faça antes o OCR com a ferramenta OCR em PDF e converta o resultado, revisando os números com atenção.",
    },
    {
      q: "O arquivo abre no Google Planilhas?",
      a: "Sim. O .xlsx abre no Excel, no Google Planilhas, no LibreOffice Calc e no Numbers.",
    },
  ],
  limitations: [
    "Células mescladas, tabelas sem alinhamento claro e tabelas lado a lado podem sair com colunas deslocadas — confira os totais.",
    "Bordas, cores e fórmulas do documento original não existem no PDF e não são recriadas.",
    "PDFs escaneados (só imagem) não têm texto: é preciso fazer OCR antes.",
    "Datas sem ano (como 03/10) e valores com “D”/“C” ficam como texto.",
  ],
};

export default content;
