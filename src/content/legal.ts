import { BRAND } from "@/config/brand";
import type { ContentSection } from "@/components/layout/ContentPage";

const controller = BRAND.legal.companyName
  ? `${BRAND.legal.companyName}${BRAND.legal.cnpj ? `, inscrita no CNPJ ${BRAND.legal.cnpj}` : ""}`
  : `os responsáveis pelo ${BRAND.name}`;

export const LEGAL_UPDATED = "17 de novembro de 2026";

export const PRIVACY: ContentSection[] = [
  {
    heading: "Quem somos e como falar conosco",
    paragraphs: [
      `Esta política explica como ${controller} ("nós") trata dados pessoais no site ${BRAND.primaryDomain}, conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD).`,
      `Para exercer seus direitos ou tirar dúvidas, escreva para ${BRAND.emails.privacy}.`,
    ],
  },
  {
    heading: "O princípio: seus arquivos não precisam sair do seu aparelho",
    paragraphs: [
      "As ferramentas marcadas como “No seu aparelho” processam os arquivos inteiramente no seu navegador. O conteúdo desses arquivos não é enviado para nós nem para terceiros, e não temos como acessá-lo.",
      "Somente duas categorias de recursos enviam dados para servidores, sempre com aviso na própria ferramenta: (1) as ferramentas de inteligência artificial, que enviam o TEXTO extraído do documento (não o arquivo) para o provedor de IA configurado; (2) a conversão de alta fidelidade em servidor, quando ativada, que envia o arquivo ao serviço de conversão para gerar o resultado.",
    ],
  },
  {
    heading: "Dados que tratamos",
    list: [
      "Conta (opcional): e-mail, nome informado e identificador da conta, para login e controle de créditos.",
      "Uso de IA e conversões em servidor: tipo de operação, tamanho, data, nome do arquivo e créditos consumidos. O conteúdo enviado é usado só para gerar a resposta e não é armazenado por nós.",
      "Assinaturas: plano, status e identificadores da assinatura no Mercado Pago. Dados de cartão são tratados exclusivamente pelo Mercado Pago; não os recebemos.",
      "Preferências locais: favoritos, ferramentas recentes, tema e escolhas de cookies ficam no armazenamento do seu navegador, não em nossos servidores.",
      "Medição de audiência e anúncios: somente com seu consentimento, e nunca com o conteúdo dos arquivos.",
      "Registros técnicos: endereço IP e dados de requisição podem ser registrados pela infraestrutura de hospedagem para segurança e prevenção de abuso.",
    ],
  },
  {
    heading: "Finalidades e bases legais",
    list: [
      "Prestar o serviço contratado (conta, créditos, assinatura): execução de contrato (art. 7º, V).",
      "Segurança, prevenção a fraudes e abuso: legítimo interesse (art. 7º, IX) e cumprimento de obrigação legal (art. 7º, II), incluindo a guarda de registros de acesso prevista no Marco Civil da Internet.",
      "Cobrança e obrigações fiscais: execução de contrato e obrigação legal.",
      "Medição de audiência e anúncios personalizados: consentimento (art. 7º, I), que pode ser revogado a qualquer momento.",
    ],
  },
  {
    heading: "Com quem compartilhamos",
    paragraphs: [
      "Usamos operadores que tratam dados em nosso nome, cada um apenas no necessário para sua função: hospedagem e entrega do site (Cloudflare), banco de dados e autenticação (Supabase), processamento de pagamentos (Mercado Pago), provedor de inteligência artificial configurado (por exemplo, Lovable AI Gateway, Anthropic ou OpenAI), serviço de conversão de documentos quando ativado e, se você consentir, ferramentas de medição de audiência e anúncios.",
      "A lista atualizada de operadores e as respectivas políticas de retenção dos provedores de IA e conversão devem ser consultadas antes do lançamento e mantidas nesta página.",
    ],
  },
  {
    heading: "Transferência internacional",
    paragraphs: [
      "Alguns operadores processam dados fora do Brasil. Nesses casos, a transferência ocorre com base no art. 33 da LGPD, com cláusulas contratuais e garantias adequadas oferecidas por esses fornecedores.",
    ],
  },
  {
    heading: "Por quanto tempo guardamos",
    list: [
      "Conteúdo de documentos enviados à IA ou à conversão em servidor: não armazenado por nós após a resposta.",
      "Histórico de operações (sem conteúdo): até você apagar ou excluir a conta.",
      "Registros de uso de créditos e eventos de pagamento: até 400 dias, ou o prazo exigido por lei.",
      "Arquivos legados no armazenamento do site anterior: apagados automaticamente após 1 hora.",
    ],
  },
  {
    heading: "Seus direitos",
    paragraphs: [
      "Você pode, a qualquer momento: confirmar a existência de tratamento, acessar seus dados (há um botão “Baixar meus dados” na sua conta), corrigir dados, pedir anonimização, bloqueio ou eliminação, solicitar portabilidade, saber com quem compartilhamos, revogar consentimentos e excluir sua conta (também disponível na própria conta). Você também pode apresentar reclamação à Autoridade Nacional de Proteção de Dados (ANPD).",
    ],
  },
  {
    heading: "Segurança",
    paragraphs: [
      "Adotamos conexão criptografada (HTTPS), controle de acesso por usuário no banco de dados (Row Level Security), validação no servidor de toda operação que consome créditos e chaves de serviços externos guardadas apenas no servidor. Nenhum sistema é 100% seguro; em caso de incidente relevante, comunicaremos os titulares e a ANPD conforme a lei.",
    ],
  },
  {
    heading: "Crianças e adolescentes",
    paragraphs: [
      "O cadastro é destinado a maiores de 18 anos ou a menores com consentimento dos responsáveis, nos termos do art. 14 da LGPD.",
    ],
  },
  {
    heading: "Alterações",
    paragraphs: [
      "Podemos atualizar esta política. Mudanças relevantes serão avisadas no site ou por e-mail aos usuários com conta.",
    ],
  },
];

export const TERMS: ContentSection[] = [
  {
    heading: "Aceitação",
    paragraphs: [
      `Ao usar o ${BRAND.name}, você concorda com estes termos. Se não concordar, não utilize o serviço.`,
    ],
  },
  {
    heading: "O serviço",
    paragraphs: [
      "Oferecemos ferramentas online para manipular documentos PDF e afins. A maioria funciona no seu navegador; recursos de inteligência artificial e conversões em servidor dependem de serviços de terceiros e podem estar indisponíveis.",
      "Os resultados dependem da qualidade e da estrutura dos arquivos de origem. Conversões entre formatos podem não reproduzir perfeitamente o layout original, e respostas de IA podem conter erros: confira sempre as informações importantes.",
    ],
  },
  {
    heading: "Uso permitido",
    list: [
      "Use o serviço apenas com documentos que você tem o direito de tratar.",
      "Remover senha ou restrições de um PDF só é permitido para documentos próprios ou com autorização do titular.",
      "É proibido usar o serviço para fraudes, falsificação de documentos ou assinaturas, violação de direitos autorais ou de privacidade de terceiros, ou para sobrecarregar a infraestrutura.",
    ],
  },
  {
    heading: "Assinatura visual não é assinatura digital certificada",
    paragraphs: [
      "A ferramenta Assinar PDF insere a imagem de uma assinatura no documento (assinatura eletrônica simples). Ela não equivale a uma assinatura digital qualificada com certificado ICP-Brasil. Verifique qual tipo de assinatura é exigido no seu caso.",
    ],
  },
  {
    heading: "Contas, créditos e planos pagos",
    list: [
      "Créditos de IA são diários, renovam à meia-noite (horário de Brasília) e não acumulam.",
      "Assinaturas são cobradas de forma recorrente pelo Mercado Pago até o cancelamento, que pode ser feito a qualquer momento na sua conta; o acesso segue até o fim do período pago.",
      "Para contratações feitas pela internet, você pode exercer o direito de arrependimento em até 7 dias, conforme o art. 49 do Código de Defesa do Consumidor, pelo e-mail de contato.",
      "Preços e limites podem mudar, com aviso prévio aos assinantes.",
    ],
  },
  {
    heading: "Propriedade intelectual",
    paragraphs: [
      "Você mantém todos os direitos sobre seus documentos. A marca, o site e o código próprio do serviço pertencem aos seus titulares; as bibliotecas de código aberto utilizadas seguem suas respectivas licenças.",
    ],
  },
  {
    heading: "Limitação de responsabilidade",
    paragraphs: [
      "O serviço é fornecido no estado em que se encontra. Na extensão permitida pela lei, não nos responsabilizamos por perdas decorrentes de arquivos de origem danificados, uso indevido, indisponibilidade de serviços de terceiros ou decisões tomadas exclusivamente com base em respostas de IA. Mantenha cópias dos seus arquivos originais.",
    ],
  },
  {
    heading: "Lei aplicável",
    paragraphs: [
      "Estes termos seguem a legislação brasileira. Fica eleito o foro do domicílio do consumidor, quando aplicável.",
    ],
  },
];

export const COOKIES: ContentSection[] = [
  {
    heading: "O que usamos",
    list: [
      "Essencial (sempre ativo): armazenamento local do navegador para tema, favoritos, ferramentas recentes, escolha de cookies e, se você entrar, a sessão da conta.",
      "Medição de audiência (opcional): só é carregada se você aceitar, para entender quais ferramentas são mais usadas. Nunca inclui o conteúdo dos arquivos.",
      "Anúncios (opcional, quando ativados): só com seu consentimento, e nunca dentro da área de trabalho das ferramentas.",
    ],
  },
  {
    heading: "Como mudar sua escolha",
    paragraphs: [
      "Você pode limpar os dados do site no seu navegador a qualquer momento; na próxima visita, a escolha de cookies é perguntada de novo.",
    ],
  },
];
