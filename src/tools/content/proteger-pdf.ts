import type { ToolContent } from "@/tools/types";

const content: ToolContent = {
  title: "Proteger PDF com senha online grátis — criptografia AES-256",
  metaDescription:
    "Coloque senha no PDF com criptografia AES-256 e bloqueie impressão, cópia ou edição. Grátis, sem cadastro e sem enviar o arquivo: tudo no seu navegador.",
  h1: "Proteger PDF com senha",
  lead: "Coloque uma senha para abrir o PDF e escolha se quem recebe pode imprimir, copiar ou editar. A criptografia é feita no seu aparelho.",
  howTo: [
    "Escolha um ou mais PDFs (até 20 de uma vez).",
    "Digite a senha de abertura e repita no campo de confirmação.",
    "Se quiser, desligue permissões como imprimir, copiar texto ou editar.",
    "Toque em “Proteger PDF” e baixe o arquivo protegido — com vários arquivos, baixe tudo em um ZIP.",
  ],
  sections: [
    {
      heading: "Como funciona a proteção",
      body: [
        "O arquivo é criptografado com AES-256, o padrão mais forte previsto na especificação do PDF (o mesmo usado pelo Adobe Acrobat nas versões recentes). Sem a senha, o conteúdo não pode ser lido — não é só um aviso na tela.",
        "Usamos o qpdf, uma ferramenta de código aberto bastante conhecida, rodando dentro do seu navegador. O PDF e a senha não são enviados para nenhum servidor, então nem nós temos acesso a eles.",
      ],
    },
    {
      heading: "Senha de abertura x senha de proprietário",
      body: [
        "A senha de abertura é a que será pedida para ver o documento. A senha de proprietário (opcional, na seção Avançado) serve para liberar as permissões que você bloqueou, como imprimir ou copiar.",
        "Se você restringir alguma permissão e não definir a senha de proprietário, criamos uma aleatória automaticamente: se ela fosse igual à senha de abertura, qualquer pessoa com a senha teria todos os direitos e as restrições não valeriam.",
        "As restrições de impressão, cópia e edição são respeitadas pelos leitores comuns (Adobe Reader, navegadores, apps de celular), mas alguns programas conseguem ignorá-las. A proteção que realmente impede a leitura é a senha de abertura.",
      ],
    },
    {
      heading: "Dicas para uma senha boa",
      body: [
        "Prefira senhas longas: uma frase curta, como “café com pão de queijo 2026”, é mais forte e mais fácil de lembrar do que uma palavra com símbolos. Evite datas de nascimento e sequências como 123456.",
        "Envie a senha por um canal diferente do arquivo — por exemplo, o PDF por e-mail e a senha por mensagem ou ligação.",
      ],
    },
  ],
  faq: [
    {
      q: "Esqueci a senha do PDF. Vocês conseguem recuperar?",
      a: "Não. A senha não sai do seu aparelho e não fica guardada em lugar nenhum. Com AES-256, sem a senha não há como abrir o arquivo — por isso anote a senha antes de enviar o documento.",
    },
    {
      q: "Posso proteger vários PDFs de uma vez?",
      a: "Sim, até 20 arquivos. Todos recebem a mesma senha e as mesmas permissões, e você baixa tudo em um ZIP.",
    },
    {
      q: "O PDF protegido abre no celular?",
      a: "Sim. Leitores atuais — o do Chrome, Safari, Adobe Acrobat Reader e os apps de arquivos do Android e do iPhone — pedem a senha e abrem normalmente. Leitores muito antigos podem não reconhecer AES-256.",
    },
    {
      q: "Dá para impedir que copiem o texto do PDF?",
      a: "Sim: desligue “Permitir copiar texto e imagens”. Os leitores comuns bloqueiam a seleção e a cópia. Lembre que ninguém impede uma foto da tela; para dados sensíveis, considere também tarjar as informações com a ferramenta Ocultar dados.",
    },
    {
      q: "E se o PDF já tiver senha?",
      a: "Primeiro remova a senha atual com a ferramenta Desbloquear PDF (você precisa saber a senha) e depois proteja de novo com a senha nova.",
    },
  ],
  limitations: [
    "PDFs que já têm senha ou restrições não são aceitos: desbloqueie antes.",
    "Restrições de impressão, cópia e edição dependem do leitor respeitá-las; só a senha de abertura impede a leitura de fato.",
    "Assinaturas digitais (certificado ICP-Brasil) existentes deixam de ser válidas, porque o arquivo é reescrito ao ser criptografado.",
    "Leitores de PDF muito antigos (anteriores a 2008) podem não abrir arquivos com AES-256.",
  ],
};

export default content;
