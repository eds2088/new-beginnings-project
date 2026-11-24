import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Tarjar PDF online grátis — ocultar CPF e dados pessoais",
  metaDescription:
    "Tarje de verdade CPF, CNPJ, e-mails, telefones e outras áreas do PDF: o conteúdo é removido do arquivo, não só coberto. Grátis e feito no seu navegador.",
  h1: "Ocultar dados do PDF (tarjar)",
  lead: "Encontre CPF, CNPJ, e-mails, telefones e outros dados pessoais automaticamente ou desenhe tarjas sobre qualquer área. O que fica sob a tarja é apagado do arquivo, e o resultado é conferido antes do download.",
  howTo: [
    "Escolha o PDF. O texto de todas as páginas é lido no seu aparelho.",
    "Na detecção automática, marque os tipos de dado (CPF, CNPJ, e-mail, telefone, CEP, RG, cartão) e, se quiser, digite outros termos, como nomes e endereços.",
    "Revise a lista do que foi encontrado: desmarque o que deve continuar visível e desenhe tarjas extras sobre assinaturas, fotos ou carimbos.",
    "Escolha a resolução e toque em “Tarjar”. Conferimos o texto do arquivo final e só então liberamos o download.",
  ],
  sections: [
    {
      heading: "Por que uma tarja preta comum não basta",
      body: [
        "Desenhar um retângulo preto por cima do texto num editor de PDF não apaga nada: o texto continua no arquivo e pode ser selecionado, copiado ou extraído por qualquer programa. Já houve vazamentos de documentos públicos e processos justamente por isso.",
        "Aqui, cada página com tarja é redesenhada como imagem, com as áreas pintadas de preto, e substitui a página original. O texto, as imagens e os desenhos daquela página deixam de existir no arquivo — não há nada por baixo da tarja para recuperar. Páginas sem tarja continuam exatamente como estavam, com texto selecionável.",
        "Depois de gerar o arquivo, lemos de novo o texto do PDF final e conferimos que nenhum dos dados tarjados aparece mais. Se algo sobrar, o arquivo não é liberado e mostramos o que precisa ser marcado.",
      ],
    },
    {
      heading: "O que a detecção automática encontra",
      body: [
        "CPF e CNPJ são conferidos pelos dígitos verificadores, o que evita marcar números aleatórios no mesmo formato (para CPF, você pode desligar a opção “apenas CPFs válidos” se o documento tiver números digitados errado). O CNPJ alfanumérico, adotado pela Receita Federal a partir de 2026, também é reconhecido.",
        "Também procuramos e-mails, telefones fixos e celulares (com ou sem DDD e +55), CEP, RG nos formatos mais comuns e números de cartão que passam na verificação de Luhn. Os termos personalizados não diferenciam maiúsculas nem acentos: “joao” encontra “JOÃO”.",
        "A detecção depende do texto do PDF. Documentos escaneados ou fotos de documentos não têm texto: nesses casos, desenhe as tarjas manualmente sobre a página.",
      ],
    },
    {
      heading: "Dados pessoais e LGPD",
      body: [
        "Tarjar é uma forma prática de compartilhar só o necessário — por exemplo, enviar um contrato, uma decisão judicial ou um comprovante sem expor o CPF, o endereço ou o telefone de alguém. A Lei Geral de Proteção de Dados (Lei 13.709/2018) incentiva usar apenas os dados pessoais necessários para cada finalidade.",
        "O processamento acontece no seu navegador: o PDF não é enviado para nenhum servidor. Além das tarjas, removemos os metadados do documento (autor, título, programa usado), anexos, JavaScript e o formulário interativo, e as anotações das páginas tarjadas.",
      ],
    },
  ],
  faq: [
    {
      q: "A tarja pode ser removida depois para ver o que estava embaixo?",
      a: "Não. A página com tarja é substituída por uma imagem já com as áreas pintadas de preto, e o conteúdo original daquela página não é gravado no arquivo novo. Guarde o original se precisar dele depois.",
    },
    {
      q: "Por que o texto da página tarjada não pode mais ser selecionado?",
      a: "Porque a página virou imagem — é isso que garante que nada fica escondido por baixo da tarja. Se precisar de texto pesquisável nessas páginas, passe o arquivo tarjado na ferramenta OCR PDF: o reconhecimento só lê o que ficou visível.",
    },
    {
      q: "Preciso tarjar todo o CPF ou posso deixar parte visível?",
      a: "Depende da finalidade. Órgãos públicos costumam publicar o CPF parcialmente mascarado (ex.: ***.982.247-**). A detecção automática tarja o número inteiro; para deixar parte visível, desmarque a ocorrência e desenhe a tarja só sobre os dígitos que quer esconder.",
    },
    {
      q: "A ferramenta encontra dados em documentos escaneados?",
      a: "Não automaticamente, porque o PDF escaneado é só uma imagem, sem texto. Você pode desenhar as tarjas à mão sobre a página. Outra opção é aplicar OCR antes, para criar uma camada de texto, e depois tarjar.",
    },
    {
      q: "O arquivo fica maior depois de tarjar?",
      a: "As páginas tarjadas viram imagem, então costumam ocupar mais espaço do que o texto original. Use 150 DPI para um arquivo menor ou 300 DPI se for imprimir. As páginas sem tarja não mudam.",
    },
    {
      q: "Meu PDF tem senha. Consigo tarjar?",
      a: "Primeiro remova a senha com a ferramenta Desbloquear PDF (você precisa saber a senha). Depois de tarjar, se quiser, proteja o arquivo de novo com Proteger PDF.",
    },
  ],
  limitations: [
    "A detecção automática só encontra dados no texto do PDF; texto dentro de imagens, carimbos, assinaturas e documentos escaneados precisa ser tarjado à mão.",
    "A posição de cada tarja automática é estimada pelo tamanho médio das letras e recebe uma folga; confira na pré-visualização, principalmente em fontes muito largas ou estreitas.",
    "Valores digitados em campos de formulário e o texto de comentários não entram na detecção. O formulário interativo e os marcadores (sumário lateral) são removidos do documento inteiro: os campos deixam de ser editáveis.",
    "Páginas tarjadas viram imagem: perdem o texto selecionável, links e campos de formulário, e o arquivo tende a ficar maior.",
    "O RG não tem formato único no Brasil: a detecção cobre os formatos mais comuns e pode deixar passar ou marcar números a mais.",
    "Assinaturas digitais (certificado ICP-Brasil) do arquivo original deixam de ser válidas, porque o documento é reescrito.",
  ],
};

export default content;
