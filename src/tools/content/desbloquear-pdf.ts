import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Desbloquear PDF online grátis — remover senha do PDF",
  metaDescription:
    "Tire a senha de faturas, extratos e outros PDFs seus informando a senha correta, ou remova restrições de impressão e cópia. Grátis e feito no seu navegador.",
  h1: "Desbloquear PDF",
  lead: "Remova a senha de um PDF seu (informando a senha correta) ou libere restrições de impressão e cópia. O arquivo não sai do seu aparelho.",
  howTo: [
    "Escolha um ou mais PDFs protegidos (até 20 de uma vez).",
    "Veja a situação de cada arquivo: se ele pede senha para abrir, digite a senha.",
    "Toque em “Desbloquear PDF”.",
    "Baixe o PDF sem senha — ele passa a abrir direto, em qualquer leitor.",
  ],
  sections: [
    {
      heading: "Senha de abertura e restrições: qual é o seu caso?",
      body: [
        "Alguns PDFs pedem senha para abrir (comum em faturas de cartão, extratos bancários e contracheques). Para esses, é preciso digitar a senha correta — a ferramenta não quebra nem adivinha senhas.",
        "Outros abrem normalmente, mas bloqueiam impressão, cópia de texto ou edição com uma “senha de proprietário”. Nesse caso, a ferramenta remove as restrições sem pedir senha. Ao enviar o arquivo, mostramos qual é a situação de cada um.",
      ],
    },
    {
      heading: "Use só em documentos seus ou com autorização",
      body: [
        "Remover a proteção é útil para quem já tem acesso ao documento: arquivar uma fatura sem precisar digitar a senha toda vez, juntar extratos, imprimir um boleto ou enviar um comprovante a um portal que não aceita PDF protegido.",
        "Não use a ferramenta para contornar a proteção de documentos de terceiros sem permissão. Restrições de cópia podem existir por direitos autorais ou contratos.",
      ],
    },
    {
      heading: "Privacidade",
      body: [
        "O desbloqueio é feito pelo qpdf, uma ferramenta de código aberto, rodando dentro do seu navegador. O PDF e a senha não são enviados para nenhum servidor.",
        "Depois de desbloqueado, o arquivo abre sem senha para qualquer pessoa. Guarde-o com cuidado e, se for compartilhar, considere protegê-lo de novo com a ferramenta Proteger PDF.",
      ],
    },
  ],
  faq: [
    {
      q: "Qual é a senha da minha fatura ou extrato?",
      a: "Cada empresa define a sua regra, e ela costuma vir no e-mail ou no aplicativo junto com o documento. Muitas usam parte do CPF do titular ou a data de nascimento. Se não encontrar, consulte o atendimento da empresa.",
    },
    {
      q: "Dá para desbloquear sem saber a senha?",
      a: "Só se o PDF tiver apenas restrições (abre normalmente, mas não deixa imprimir ou copiar). Se ele pede senha para abrir, o conteúdo está criptografado e é preciso a senha correta.",
    },
    {
      q: "Apareceu “senha incorreta”, mas tenho certeza de que está certa. E agora?",
      a: "Confira maiúsculas e minúsculas, acentos, espaços no começo ou no fim e se o teclado do celular não trocou algum caractere. Use o botão de mostrar a senha para conferir o que foi digitado.",
    },
    {
      q: "Posso desbloquear vários PDFs de uma vez?",
      a: "Sim, até 20. A senha digitada é usada para todos os que pedirem senha; os que só têm restrições são liberados sem ela. Você baixa tudo em um ZIP.",
    },
    {
      q: "O conteúdo do PDF muda ao desbloquear?",
      a: "Não. Textos, imagens, links e formulários continuam iguais; só a criptografia e as restrições são removidas.",
    },
  ],
  limitations: [
    "PDFs que pedem senha para abrir só podem ser desbloqueados com a senha correta.",
    "Na versão em lote, a mesma senha é usada para todos os arquivos.",
    "Assinaturas digitais (certificado ICP-Brasil) do arquivo original deixam de ser válidas, porque o arquivo é reescrito.",
  ],
};

export default content;
