import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Extrair dados de PDF com IA — NF-e, boletos, extratos para Excel",
  metaDescription:
    "Extraia campos de notas fiscais (DANFE), boletos, extratos, contratos e currículos para Excel, CSV ou JSON com IA. Formato brasileiro preservado.",
  h1: "Extrair dados com IA",
  lead: "Transforme notas fiscais, boletos, extratos e contratos em planilhas prontas para usar.",
  howTo: [
    "Entre na sua conta (recurso do plano Pro) e envie o documento.",
    "Escolha o tipo: nota fiscal, boleto, extrato, contrato, currículo — ou liste os campos que você quer.",
    "Toque em “Extrair dados” e confira a tabela na tela.",
    "Baixe em Excel (XLSX), CSV pronto para o Excel em português ou JSON.",
  ],
  sections: [
    {
      heading: "Feito para documentos brasileiros",
      body: [
        "Os modelos de extração conhecem a estrutura de DANFE (emitente, destinatário, chave de acesso, itens e totais), boletos (linha digitável, vencimento, beneficiário), extratos bancários e contratos. Valores e datas são mantidos no formato brasileiro, como aparecem no documento.",
        "O CSV usa ponto e vírgula e codificação UTF-8 com BOM, para abrir certinho no Excel configurado em português.",
      ],
    },
    {
      heading: "Confira antes de usar",
      body: [
        "Cada campo indica, quando possível, a página de origem. Campos que não existem no documento ficam vazios e são explicados nas observações — a IA é instruída a não preencher por suposição.",
      ],
    },
  ],
  faq: [
    {
      q: "Serve para notas fiscais eletrônicas (XML)?",
      a: "Esta ferramenta lê o PDF (DANFE). Se você tem o XML da NF-e, ele já é estruturado e não precisa de IA.",
    },
    {
      q: "Funciona com várias notas em um PDF?",
      a: "Sim, a IA pode devolver os itens de várias notas em tabelas, mas para lotes grandes recomendamos um arquivo por nota para conferir com mais facilidade.",
    },
    {
      q: "E se o PDF for uma foto?",
      a: "Faça primeiro o OCR em PDF para tornar o texto legível e depois extraia os dados.",
    },
    {
      q: "Quantos créditos usa?",
      a: "1 crédito a cada 25 mil caracteres do documento (mínimo 1). A estimativa aparece antes de confirmar.",
    },
  ],
  limitations: [
    "Disponível no plano Pro; requer provedor de IA ativo no site.",
    "Tabelas muito irregulares podem sair com colunas mescladas — revise antes de importar em sistemas contábeis.",
    "Não substitui a validação oficial de documentos fiscais.",
  ],
};

export default content;
