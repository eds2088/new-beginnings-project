import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "HTML para PDF grátis — converter código ou arquivo HTML",
  metaDescription:
    "Cole um código HTML ou envie arquivos .html e gere um PDF com texto selecionável, tabelas e imagens embutidas. Seguro: scripts não são executados. Grátis.",
  h1: "HTML para PDF",
  lead: "Transforme código HTML ou páginas salvas (.html) em PDF com texto de verdade — direto no navegador, sem executar scripts e sem enviar nada.",
  howTo: [
    "Cole o código HTML na caixa de texto ou envie um ou mais arquivos .html.",
    "Escolha tamanho da página, orientação, margens e o tamanho base da fonte.",
    "Se quiser, ative a numeração de páginas no rodapé ou no canto superior direito.",
    "Toque em “Converter para PDF” e baixe o resultado.",
  ],
  sections: [
    {
      heading: "O que é convertido",
      body: [
        "Títulos (h1 a h6), parágrafos, negrito, itálico, sublinhado, listas, tabelas (com células mescladas), links, citações, blocos de código e linhas horizontais viram um PDF com texto selecionável e pesquisável.",
        'Estilos inline básicos são respeitados: cor do texto e do fundo, alinhamento, tamanho da fonte, margens e bordas. Folhas de estilo em <style> ou arquivos CSS externos não são aplicadas — o PDF usa uma formatação limpa e legível. Para forçar uma nova página, use style="page-break-before: always" no elemento.',
      ],
    },
    {
      heading: "Segurança: nada do HTML é executado",
      body: [
        "Antes da conversão, o HTML passa pelo DOMPurify, uma biblioteca de código aberto usada para limpar HTML: scripts, iframes, formulários, links javascript: e atributos de evento (como onclick e onerror) são removidos e nunca chegam a rodar. A conversão também não insere o HTML na página que você está vendo.",
        "Imagens só entram quando estão embutidas no próprio HTML (endereços que começam com data:image). Imagens com endereço de outro site não são baixadas: isso revelaria ao site que você abriu o documento e normalmente é bloqueado pelo navegador por segurança (CORS). O resultado avisa quantas imagens ficaram de fora.",
      ],
    },
    {
      heading: "E para salvar um site inteiro como PDF?",
      body: [
        "Converter um endereço (URL) exige abrir a página num navegador em servidor, recurso que ainda não está ativado neste site. Enquanto isso, a forma mais fiel é abrir a página e usar Imprimir → “Salvar como PDF” no seu navegador — funciona no computador e no celular.",
      ],
    },
  ],
  faq: [
    {
      q: "O CSS da minha página vai aparecer no PDF?",
      a: "Só os estilos inline (atributo style) mais comuns: cor, fundo, alinhamento, negrito, tamanho de fonte, margens e bordas. Regras em <style>, arquivos .css, layouts com flexbox/grid e fontes da web não são aplicados.",
    },
    {
      q: "Por que minhas imagens não apareceram?",
      a: "Imagens com endereço externo (http://…) ou caminho relativo não são baixadas, por privacidade e segurança. Para incluir uma imagem, embuta-a no HTML como data URI (data:image/png;base64,…). Imagens SVG também ficam de fora.",
    },
    {
      q: "É seguro colar HTML de origem desconhecida?",
      a: "Sim, para a conversão: scripts, iframes e eventos são removidos antes de qualquer processamento e nada é executado. O conteúdo é tratado no seu navegador e não é enviado para nenhum servidor.",
    },
    {
      q: "Posso converter vários arquivos HTML de uma vez?",
      a: "Sim, até 5 arquivos. Cada um vira um PDF separado, e o código colado na caixa de texto, se houver, gera mais um PDF. Todos vêm juntos num ZIP.",
    },
    {
      q: "O texto do PDF fica pesquisável?",
      a: "Sim. O PDF é gerado com texto de verdade, então dá para selecionar, copiar e buscar palavras.",
    },
  ],
  limitations: [
    "Folhas de estilo (<style>, CSS externo), flexbox/grid, posicionamento absoluto, fontes da web e JavaScript não são aplicados; o layout é simplificado.",
    "Imagens externas, relativas e SVG ficam de fora; só entram imagens PNG/JPG embutidas (data:) — GIF, WEBP e BMP embutidos são convertidos para PNG quando o navegador consegue lê-los.",
    "A conversão de URL de site exige um serviço em servidor que ainda não foi ativado.",
    "Emojis e alguns alfabetos (como chinês e árabe) podem aparecer como quadradinhos, pois a fonte usada é a Roboto.",
  ],
};

export default content;
