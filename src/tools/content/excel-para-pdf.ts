import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Excel para PDF grátis — converter planilha XLSX em PDF",
  metaDescription:
    "Converta planilhas do Excel (XLSX) em PDF com valores em R$, porcentagens e datas no padrão brasileiro. Escolha as abas e ajuste à página. Grátis e sem envio.",
  h1: "Excel para PDF",
  lead: "Transforme sua planilha .xlsx em um PDF organizado, uma aba por seção, com os valores formatados como no Brasil — sem enviar o arquivo para a internet.",
  howTo: [
    "Toque em “Escolher arquivos” e selecione uma ou mais planilhas .xlsx.",
    "Marque as abas que devem entrar no PDF (abas ocultas vêm desmarcadas).",
    "Escolha orientação, tamanho da página e se a tabela deve ser ajustada à largura da página.",
    "Toque em “Converter para PDF” e baixe o arquivo pronto.",
  ],
  sections: [
    {
      heading: "O que é mantido da planilha",
      body: [
        "Cada aba escolhida vira uma tabela com o nome da aba como título, começando numa página nova. Os valores aparecem como estão formatados na célula: moeda (R$ 1.234,56), porcentagem (12,5%), datas (dd/mm/aaaa) e números com separador de milhar. Fórmulas aparecem com o último resultado salvo pelo Excel.",
        "Células mescladas, negrito, itálico, cor do texto, cor de fundo e alinhamento são mantidos. Linhas e colunas ocultas ficam de fora, e as linhas e colunas vazias nas bordas da planilha são cortadas. Se a aba tiver uma área de impressão definida, só ela é convertida.",
      ],
    },
    {
      heading: "Planilhas largas: ajustar à página ou dividir",
      body: [
        "Com “Ajustar à largura da página” ligado, a fonte é reduzida o necessário para todas as colunas caberem lado a lado. A orientação automática usa paisagem só nas abas que não cabem em retrato.",
        "Com o ajuste desligado, a fonte fica no tamanho escolhido e as colunas que não couberem continuam nas páginas seguintes, com a indicação das colunas (por exemplo, “colunas G–L (continuação)”) — parecido com a impressão do próprio Excel.",
      ],
    },
    {
      heading: "Privacidade das suas planilhas",
      body: [
        "A conversão acontece no seu navegador: planilhas financeiras, folhas de pagamento e controles internos não são enviados para nenhum servidor.",
        "Arquivos .xls (Excel 97-2003) e .ods (LibreOffice) só podem ser convertidos quando a conversão em servidor estiver ativada neste site. Até lá, salve a planilha como .xlsx no Excel, no LibreOffice Calc ou no Google Planilhas.",
      ],
    },
  ],
  faq: [
    {
      q: "Dá para converter só algumas abas?",
      a: "Sim. Depois de enviar a planilha, aparece a lista de abas: desligue as que não devem entrar no PDF. Abas ocultas no Excel começam desmarcadas.",
    },
    {
      q: "As fórmulas são recalculadas?",
      a: "Não. O PDF mostra o resultado que o Excel salvou no arquivo. Se você editou a planilha em um programa que não salva os resultados das fórmulas, abra e salve no Excel antes de converter.",
    },
    {
      q: "Minha planilha tem muitas colunas. Como fica no PDF?",
      a: "Por padrão a tabela é ajustada à largura da página (a fonte diminui) e a página fica em paisagem se for preciso. Se preferir letras maiores, desligue o ajuste: as colunas que sobrarem vão para as páginas seguintes.",
    },
    {
      q: "Os gráficos da planilha aparecem no PDF?",
      a: "Não na conversão feita no navegador: ela converte os dados das células. Gráficos e imagens ficam de fora, e avisamos quando isso acontece.",
    },
    {
      q: "Existe limite de tamanho?",
      a: "A conversão no navegador aceita até 60 mil células nas abas escolhidas. Para planilhas maiores, escolha menos abas, defina uma área de impressão ou divida o arquivo.",
    },
  ],
  limitations: [
    "Gráficos, imagens, formatação condicional, bordas personalizadas, cabeçalhos/rodapés e quebras de página manuais do Excel não são reproduzidos.",
    "Cores de tema do Excel não são lidas: só cores definidas diretamente (RGB) no texto e no fundo das células.",
    "Formatos numéricos muito específicos (frações, formatos condicionais por valor) podem aparecer de forma simplificada.",
    "Fórmulas não são recalculadas: vale o último resultado salvo no arquivo.",
    "Limite de 60 mil células por arquivo na conversão local; .xls e .ods exigem a conversão em servidor.",
  ],
};

export default content;
