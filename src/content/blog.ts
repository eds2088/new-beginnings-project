/**
 * Artigos do blog: tutoriais originais, ligados às ferramentas do site.
 * Regra editorial: só afirmar o que é verificável; nada de estatísticas inventadas.
 */
export type Block =
  | { type: "p"; text: string }
  | { type: "h2"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "tip"; text: string };

export interface Post {
  slug: string;
  title: string;
  description: string;
  date: string; // ISO
  updated?: string;
  readingMinutes: number;
  tools: string[];
  body: Block[];
}

export const POSTS: Post[] = [
  {
    slug: "como-diminuir-tamanho-pdf-portal-gov-concurso",
    title:
      "Como diminuir o tamanho de um PDF para portais com limite (gov.br, concursos, faculdade)",
    description:
      "O portal só aceita arquivo de até 1 ou 2 MB? Veja por que o PDF fica pesado, como comprimir com uma meta de tamanho e o que fazer quando não dá para reduzir mais.",
    date: "2026-11-17",
    readingMinutes: 6,
    tools: ["comprimir-pdf", "jpg-para-pdf", "juntar-pdf"],
    body: [
      {
        type: "p",
        text: "Muitos sistemas de inscrição, órgãos públicos e faculdades limitam o tamanho dos anexos — às vezes a 1 MB por documento. Quem fotografa o RG com o celular e transforma em PDF costuma ultrapassar esse limite com facilidade.",
      },
      { type: "h2", text: "Por que o PDF fica pesado" },
      {
        type: "p",
        text: "Em quase todos os casos, o peso vem das imagens: fotos de celular têm milhões de pixels e, quando viram PDF sem tratamento, carregam toda essa resolução. Textos digitados ocupam pouquíssimo espaço. Por isso, comprimir um PDF é, na prática, reduzir a resolução e a qualidade das imagens dentro dele.",
      },
      { type: "h2", text: "Passo a passo com meta de tamanho" },
      {
        type: "ol",
        items: [
          "Abra a ferramenta Comprimir PDF e escolha o arquivo.",
          "Em vez de escolher um nível, selecione a opção de meta de tamanho (por exemplo, “abaixo de 2 MB”).",
          "A ferramenta tenta os níveis em ordem — do mais leve ao mais forte — e para no primeiro que cabe no limite.",
          "Confira o resultado antes de enviar: abra o PDF e veja se o documento continua legível.",
        ],
      },
      {
        type: "tip",
        text: "Se o portal pede um único arquivo com vários documentos, junte tudo primeiro (Juntar PDF) e depois comprima — o resultado segue de uma ferramenta para a outra sem novo upload.",
      },
      { type: "h2", text: "Quando não dá para reduzir mais" },
      {
        type: "p",
        text: "Se o arquivo já está otimizado, a ferramenta avisa e mantém o original — ela não entrega um arquivo maior. O nível “Extremo” transforma cada página em imagem de baixa resolução, o que reduz muito o tamanho, mas o texto deixa de ser selecionável. Use apenas quando o portal aceitar documentos escaneados.",
      },
      {
        type: "p",
        text: "Outra saída é tirar uma nova foto com menos resolução ou enquadrando só o documento: uma foto bem recortada já nasce menor.",
      },
      { type: "h2", text: "E a privacidade?" },
      {
        type: "p",
        text: "A compressão roda no seu navegador: documentos pessoais como RG, CPF e comprovantes não são enviados para nenhum servidor.",
      },
    ],
  },
  {
    slug: "assinatura-eletronica-ou-digital-qual-vale",
    title: "Assinatura eletrônica, digital e do gov.br: qual vale para cada documento?",
    description:
      "Entenda a diferença entre assinatura eletrônica simples, avançada e qualificada, onde entra a assinatura do gov.br e quando basta inserir sua assinatura em um PDF.",
    date: "2026-11-17",
    readingMinutes: 7,
    tools: ["assinar-pdf", "proteger-pdf"],
    body: [
      {
        type: "p",
        text: "“Assinar o PDF” pode significar coisas bem diferentes. A Lei nº 14.063/2020 classifica as assinaturas eletrônicas em três níveis — simples, avançada e qualificada — e cada situação pode exigir um nível específico.",
      },
      { type: "h2", text: "Os três níveis" },
      {
        type: "ul",
        items: [
          "Simples: identifica quem assinou de forma básica — por exemplo, a imagem da sua assinatura inserida no documento, um aceite eletrônico ou um login.",
          "Avançada: usa meios que permitem associar a assinatura ao signatário de forma inequívoca e detectar alterações posteriores. A assinatura eletrônica oferecida pelo gov.br para cidadãos é um exemplo de assinatura avançada.",
          "Qualificada: usa certificado digital emitido no padrão ICP-Brasil (instituído pela MP nº 2.200-2/2001). É o nível com maior presunção de validade jurídica.",
        ],
      },
      { type: "h2", text: "Quando a assinatura simples resolve" },
      {
        type: "p",
        text: "Para documentos do dia a dia entre particulares — autorizações, recibos simples, propostas, fichas internas — inserir a imagem da sua assinatura costuma ser aceito, desde que as partes concordem. É exatamente o que a ferramenta Assinar PDF faz: você desenha, digita ou envia a foto da assinatura e posiciona no documento, inclusive rubricando todas as páginas.",
      },
      { type: "h2", text: "Quando você precisa de mais" },
      {
        type: "p",
        text: "Órgãos públicos, cartórios, contratos de maior valor e processos judiciais podem exigir assinatura avançada ou qualificada. Em caso de dúvida, pergunte a quem vai receber o documento qual tipo é aceito.",
      },
      {
        type: "tip",
        text: "Depois de assinar visualmente, você pode proteger o PDF com senha (Proteger PDF) para evitar edições casuais — isso não transforma a assinatura em certificada, mas dificulta alterações.",
      },
      { type: "h2", text: "Cuidado ao editar documentos já assinados digitalmente" },
      {
        type: "p",
        text: "Qualquer alteração em um PDF com assinatura digital (certificada) — juntar com outro arquivo, comprimir, girar páginas — invalida a assinatura original. Faça essas operações antes de assinar.",
      },
    ],
  },
  {
    slug: "como-tarjar-cpf-dados-pessoais-pdf",
    title: "Como tarjar CPF e dados pessoais de um PDF (de verdade, sem deixar o texto escondido)",
    description:
      "Um retângulo preto por cima não apaga o texto. Veja como ocultar CPF, CNPJ, e-mail e telefone de forma permanente e como conferir se a tarja funcionou.",
    date: "2026-11-17",
    readingMinutes: 5,
    tools: ["ocultar-dados", "remover-metadados", "verificar-pdf"],
    body: [
      {
        type: "p",
        text: "Compartilhar documentos com dados pessoais de terceiros exige cuidado — a LGPD pede que se use apenas o necessário. Um erro comum é desenhar um retângulo preto sobre o CPF: visualmente parece oculto, mas o texto continua no arquivo e pode ser copiado ou encontrado na busca.",
      },
      { type: "h2", text: "Como funciona a tarja permanente" },
      {
        type: "p",
        text: "Na ferramenta Ocultar dados, as páginas com tarjas são reconstruídas como imagem com as áreas pintadas de preto. O texto original dessas páginas deixa de existir no arquivo. Páginas sem tarja permanecem intactas, com texto selecionável.",
      },
      {
        type: "ol",
        items: [
          "Envie o PDF e marque o que detectar automaticamente: CPF, CNPJ, e-mails, telefones, CEP, cartões ou palavras específicas.",
          "Revise a lista de ocorrências e desmarque o que não deve ser ocultado.",
          "Desenhe tarjas extras com o dedo ou o mouse, se precisar (assinaturas, fotos).",
          "Aplique. A ferramenta confere o arquivo final e avisa se algum termo tarjado ainda pode ser encontrado.",
        ],
      },
      {
        type: "tip",
        text: "A detecção de CPF e CNPJ confere os dígitos verificadores, para não tarjar números aleatórios por engano.",
      },
      { type: "h2", text: "Não esqueça os metadados" },
      {
        type: "p",
        text: "O PDF pode guardar o nome do autor, o programa usado e datas. A tarja remove os metadados do documento automaticamente; para outros arquivos, use Remover metadados. Para conferir, a ferramenta Verificar PDF mostra todas as propriedades do arquivo.",
      },
    ],
  },
  {
    slug: "pdf-para-word-quando-funciona",
    title: "PDF para Word: quando a conversão fica boa (e quando não)",
    description:
      "Por que alguns PDFs viram documentos Word perfeitos e outros não, como escolher o modo certo e o que fazer com PDFs escaneados.",
    date: "2026-11-17",
    readingMinutes: 6,
    tools: ["pdf-para-word", "ocr-pdf", "pdf-para-texto"],
    body: [
      {
        type: "p",
        text: "O PDF foi criado para mostrar o documento igual em qualquer tela, não para ser editado. Ele guarda letras em posições na página, sem a noção de “parágrafo” do Word. Converter é reconstruir essa estrutura — e o resultado depende muito de como o PDF foi gerado.",
      },
      { type: "h2", text: "Funciona bem" },
      {
        type: "ul",
        items: [
          "PDFs exportados de Word, Google Docs ou LibreOffice, com texto corrido.",
          "Contratos, petições, apostilas e relatórios com títulos e parágrafos.",
        ],
      },
      { type: "h2", text: "Funciona com limitações" },
      {
        type: "ul",
        items: [
          "Layouts em várias colunas, caixas de texto e diagramação de revista.",
          "Tabelas complexas — para elas, experimente PDF para Excel.",
          "Fontes incomuns, que podem ser substituídas.",
        ],
      },
      { type: "h2", text: "Não funciona sem OCR" },
      {
        type: "p",
        text: "PDFs escaneados (fotos ou scanner) não têm texto, só imagem. Antes de converter, rode o OCR em PDF para reconhecer o texto; depois converta o arquivo pesquisável.",
      },
      {
        type: "tip",
        text: "Precisa só do texto, sem formatação? PDF para texto é o caminho mais rápido e fiel.",
      },
    ],
  },
  {
    slug: "o-que-e-ocr-pdf-escaneado-pesquisavel",
    title: "O que é OCR e como deixar um PDF escaneado pesquisável",
    description:
      "Entenda o reconhecimento óptico de caracteres, como funciona o OCR em português no navegador e dicas para melhorar a precisão em documentos escaneados.",
    date: "2026-11-17",
    readingMinutes: 5,
    tools: ["ocr-pdf", "ocr-imagem", "jpg-para-pdf"],
    body: [
      {
        type: "p",
        text: "OCR (reconhecimento óptico de caracteres) é a técnica que identifica letras em uma imagem e as transforma em texto. Em um PDF escaneado, cada página é uma foto: você vê o texto, mas não consegue selecioná-lo, copiá-lo ou pesquisar por ele.",
      },
      { type: "h2", text: "PDF pesquisável: imagem + camada invisível de texto" },
      {
        type: "p",
        text: "Ao aplicar OCR, mantemos a página original e acrescentamos, por baixo, uma camada de texto invisível posicionada sobre cada palavra. O documento continua com a mesma aparência, mas passa a responder à busca (Ctrl+F) e permite copiar trechos.",
      },
      { type: "h2", text: "Dicas para um OCR mais preciso" },
      {
        type: "ul",
        items: [
          "Prefira digitalizações a 300 DPI; fotos devem estar nítidas, retas e bem iluminadas.",
          "Escolha o idioma certo do documento (português, inglês ou espanhol).",
          "Documentos manuscritos e carimbos sobre texto têm precisão menor.",
        ],
      },
      {
        type: "p",
        text: "O reconhecimento usa o Tesseract, um motor de OCR de código aberto, rodando no seu navegador. Isso significa privacidade total — e também que a velocidade depende do seu aparelho: páginas grandes podem levar alguns segundos cada.",
      },
    ],
  },
  {
    slug: "como-juntar-pdf-no-celular",
    title: "Como juntar PDFs no celular (Android e iPhone) sem instalar aplicativo",
    description:
      "Junte vários PDFs e fotos de documentos em um único arquivo pelo navegador do celular, escolhendo a ordem e sem enviar nada para a internet.",
    date: "2026-11-17",
    readingMinutes: 4,
    tools: ["juntar-pdf", "jpg-para-pdf", "organizar-pdf"],
    body: [
      {
        type: "p",
        text: "Não é preciso instalar aplicativo para juntar documentos no celular: o navegador dá conta, e os arquivos não saem do aparelho.",
      },
      {
        type: "ol",
        items: [
          "Abra Juntar PDF no navegador (Chrome, Safari, Samsung Internet ou outro).",
          "Toque em “Escolher arquivos” e selecione os PDFs — no iPhone, eles podem estar no app Arquivos; no Android, em Downloads.",
          "Use as setas ou toque e segure para arrastar e acertar a ordem.",
          "Toque em “Juntar PDFs” e depois em “Baixar”.",
        ],
      },
      { type: "h2", text: "E se algum documento for foto?" },
      {
        type: "p",
        text: "Transforme as fotos em PDF com JPG para PDF (dá para tirar a foto direto pela câmera) e então junte com os demais.",
      },
      {
        type: "tip",
        text: "Precisou tirar ou girar uma página depois? Use Organizar PDF: ele mostra miniaturas de todas as páginas para reordenar, girar e excluir com o dedo.",
      },
    ],
  },
];

export function getPost(slug: string): Post | undefined {
  return POSTS.find((p) => p.slug === slug);
}
