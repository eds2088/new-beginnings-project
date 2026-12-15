import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Editar PDF online grátis: escrever, desenhar e marcar",
  metaDescription:
    "Escreva, desenhe, destaque, insira imagens, datas e ✓ sobre o PDF pelo celular ou computador. Grátis, sem cadastro e sem enviar o arquivo para servidores.",
  h1: "Editar PDF: escrever e desenhar sobre o documento",
  lead: "Adicione textos, traços à mão livre, marca-texto, formas, setas, imagens, a data de hoje e marcações ✓ ou ✗ por cima de qualquer página — e ajuste tudo antes de salvar.",
  howTo: [
    "Escolha o PDF e navegue até a página que quer editar (use as miniaturas ou as setas).",
    "Selecione uma ferramenta na barra — Texto, Caneta, Marca-texto, Retângulo, Seta, Corretivo, Imagem, Data ou ✓/✗ — e toque ou arraste sobre a página.",
    "Com “Selecionar”, toque em um item para mover, redimensionar pelo canto, trocar a cor ou excluir. Errou? Use Desfazer.",
    "Toque em “Salvar PDF editado” e baixe o arquivo com as edições aplicadas.",
  ],
  sections: [
    {
      heading: "O que este editor faz (e o que não faz)",
      body: [
        "Tudo o que você cria aqui é ADICIONADO por cima das páginas: textos, desenhos, formas e imagens viram uma nova camada de conteúdo, gravada no próprio PDF. Assim dá para completar um documento que só existe para impressão, anotar uma revisão, marcar opções com ✓ ou destacar trechos.",
        "O editor não altera o texto original no lugar. Se você precisa trocar uma palavra do documento, a saída prática é cobrir o trecho com o Corretivo (um retângulo branco) e escrever o novo texto por cima.",
        "Atenção: o Corretivo só cobre visualmente. O texto que estava embaixo continua dentro do arquivo e pode ser copiado ou encontrado pela busca do leitor de PDF. Para apagar de verdade CPF, endereço ou outros dados sensíveis, use a ferramenta Ocultar dados (tarjar).",
      ],
    },
    {
      heading: "Dicas para um resultado caprichado",
      body: [
        "Use o zoom para posicionar textos com precisão em campos pequenos, como linhas de data ou quadradinhos de múltipla escolha. A ferramenta Data insere a data de hoje no formato dd/mm/aaaa.",
        "O Marca-texto funciona como um destaque translúcido: em traço livre para seguir a linha com o dedo ou em retângulo para cobrir um parágrafo inteiro com uniformidade.",
        "Páginas giradas ou com margens recortadas são tratadas corretamente: o item fica no PDF salvo exatamente onde aparece na tela.",
        "Se o PDF tem campos de formulário (você clica no espaço e consegue digitar em um leitor de PDF), a ferramenta Preencher formulário costuma dar um resultado mais limpo. Para assinar, use Assinar PDF.",
      ],
    },
    {
      heading: "Privacidade",
      body: [
        "A edição acontece inteira no seu navegador: o PDF e as imagens que você insere não são enviados para nenhum servidor.",
      ],
    },
  ],
  faq: [
    {
      q: "Consigo editar o texto que já está escrito no PDF?",
      a: "Não diretamente. O editor adiciona conteúdo por cima da página. Para corrigir uma palavra, cubra-a com o Corretivo e escreva o texto novo em cima. Lembre que o texto antigo continua no arquivo, só fica escondido.",
    },
    {
      q: "Dá para editar PDF pelo celular?",
      a: "Sim. A barra de ferramentas rola para o lado, os botões são grandes para o toque e você desenha com o dedo. Enquanto uma ferramenta de desenho está ativa, a página não rola com o toque; volte para “Selecionar” para rolar normalmente.",
    },
    {
      q: "Posso usar acentos e ç no texto?",
      a: "Pode. Textos com caracteres fora do conjunto básico recebem uma fonte com suporte completo ao português, incorporada ao PDF.",
    },
    {
      q: "Como coloco uma imagem ou logotipo no PDF?",
      a: "Toque em “Imagem”, escolha um arquivo PNG ou JPG e depois arraste e redimensione pelo canto. PNG com fundo transparente mantém a transparência no PDF salvo.",
    },
    {
      q: "Depois de salvar, ainda consigo mover o que adicionei?",
      a: "Não: ao salvar, os itens passam a fazer parte do conteúdo da página. Antes de salvar, tudo pode ser selecionado, movido, redimensionado, recolorido ou excluído, com desfazer e refazer.",
    },
    {
      q: "O corretivo apaga a informação de forma segura?",
      a: "Não. Ele só coloca um retângulo branco por cima. Para remover dados sensíveis do arquivo, use Ocultar dados (tarjar), que retira o conteúdo coberto.",
    },
  ],
  limitations: [
    "Não edita o texto original do PDF no lugar: as edições são adicionadas por cima das páginas.",
    "O corretivo apenas cobre; o conteúdo original continua no arquivo.",
    "O texto inserido usa Helvetica (ou Roboto quando há caracteres especiais); não é possível escolher outras fontes.",
    "Os itens são gravados como conteúdo da página, não como anotações editáveis em outros programas.",
    "PDFs protegidos por senha precisam ser desbloqueados antes.",
  ],
};

export default content;
