import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Juntar PDF online grátis — unir arquivos PDF em um só",
  metaDescription:
    "Junte vários PDFs em um único arquivo, na ordem que quiser. Grátis, sem cadastro e sem enviar seus arquivos: tudo acontece no seu navegador.",
  h1: "Juntar PDF",
  lead: "Una vários arquivos PDF em um só, na ordem que você escolher. Rápido, grátis e sem enviar nada para a internet.",
  howTo: [
    "Clique em “Escolher arquivos” (ou arraste os PDFs para a área tracejada).",
    "Arraste os arquivos para colocá-los na ordem certa — no celular, toque e segure para mover, ou use as setas.",
    "Se quiser, ative os marcadores com o nome de cada arquivo ou o preparo para impressão frente e verso.",
    "Toque em “Juntar PDFs” e baixe o arquivo pronto.",
  ],
  sections: [
    {
      heading: "Juntar PDF sem enviar seus documentos",
      body: [
        "A junção acontece no seu próprio navegador, com a biblioteca de código aberto pdf-lib. Seus contratos, comprovantes e documentos pessoais não são enviados para nenhum servidor — por isso funciona até sem internet depois que a página carrega.",
        "O conteúdo das páginas é copiado como está: textos continuam pesquisáveis, links e a qualidade das imagens são preservados. Nada é recomprimido.",
      ],
    },
    {
      heading: "Dicas para documentos de concurso, faculdade e trabalho",
      body: [
        "Muitos portais pedem um único PDF com todos os documentos (RG, CPF, comprovante de residência, diplomas). Junte tudo aqui e, se o portal tiver limite de tamanho, use em seguida a ferramenta Comprimir PDF — o arquivo segue direto para ela, sem precisar baixar e enviar de novo.",
        "Se algum documento for uma foto, transforme a imagem em PDF com a ferramenta JPG para PDF antes de juntar.",
      ],
    },
  ],
  faq: [
    {
      q: "Quantos PDFs posso juntar de uma vez?",
      a: "Até 50 arquivos por vez. Como o processamento é feito no seu aparelho, o limite prático depende da memória: em celulares, prefira lotes de até algumas centenas de páginas.",
    },
    {
      q: "Juntar PDF diminui a qualidade?",
      a: "Não. As páginas são copiadas sem recompressão, então textos e imagens ficam exatamente como no original.",
    },
    {
      q: "Posso juntar PDFs protegidos por senha?",
      a: "Primeiro remova a senha com a ferramenta Desbloquear PDF (você precisa saber a senha). Depois junte normalmente.",
    },
    {
      q: "Os marcadores aparecem em qualquer leitor de PDF?",
      a: "Sim, os marcadores (sumário) seguem o padrão PDF e aparecem no Adobe Reader, no leitor do navegador e na maioria dos aplicativos de celular, geralmente em um painel lateral.",
    },
    {
      q: "Preciso criar conta?",
      a: "Não. Juntar PDF é gratuito e não exige cadastro.",
    },
  ],
  limitations: [
    "Formulários com o mesmo nome de campo em arquivos diferentes podem ter os campos unificados pelo leitor de PDF.",
    "Assinaturas digitais (certificado ICP-Brasil) dos arquivos originais deixam de ser válidas no arquivo juntado, pois o documento é alterado.",
  ],
};

export default content;
