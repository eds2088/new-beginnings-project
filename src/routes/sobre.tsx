import { createFileRoute, Link } from "@tanstack/react-router";
import { ContentPage } from "@/components/layout/ContentPage";
import { BRAND } from "@/config/brand";
import { seo } from "@/lib/seo";

const SECTIONS = [
  {
    heading: "O que é",
    paragraphs: [
      `${BRAND.name} é uma plataforma brasileira de ferramentas de PDF: juntar, dividir, comprimir, converter, assinar, proteger, tarjar dados, reconhecer texto (OCR) e usar inteligência artificial em documentos — em português e pensada primeiro para o celular.`,
    ],
  },
  {
    heading: "Privacidade que você pode verificar",
    paragraphs: [
      "Nas ferramentas marcadas “No seu aparelho”, o processamento acontece no navegador. Você não precisa acreditar só na nossa palavra — dá para conferir:",
    ],
    list: [
      "Teste do modo avião: abra a ferramenta, espere a página carregar, desligue a internet e processe o arquivo. Funciona, porque nada precisa ser enviado.",
      "No computador, abra as ferramentas de desenvolvedor do navegador (F12) → aba Rede (Network) e processe um arquivo: não aparece nenhum envio do seu documento.",
      "As bibliotecas que fazem o trabalho são de código aberto e servidas pelo próprio site, sem CDNs de terceiros.",
    ],
  },
  {
    heading: "Tecnologias de código aberto que usamos",
    list: [
      "pdf-lib (MIT) — criar e modificar PDFs.",
      "PDF.js, da Mozilla (Apache-2.0) — ler, renderizar e extrair texto.",
      "qpdf (Apache-2.0), compilado para WebAssembly — criptografia AES-256, reparo e otimização estrutural.",
      "Tesseract.js (Apache-2.0) — OCR com modelos de português, inglês e espanhol.",
      "docx, ExcelJS, PptxGenJS, mammoth e pdfmake (MIT/BSD) — formatos do Office.",
      "Fonte Roboto (Apache-2.0) para textos gerados nos PDFs.",
    ],
  },
  {
    heading: "Quando algo sai do aparelho",
    paragraphs: [
      "Ferramentas de IA enviam apenas o texto extraído para o provedor de IA, e as conversões de alta fidelidade em servidor (quando ativadas) enviam o arquivo ao serviço de conversão. Isso é sempre indicado na ferramenta, e o conteúdo não é guardado por nós. Detalhes na Política de privacidade.",
    ],
  },
];

export const Route = createFileRoute("/sobre")({
  head: () =>
    seo({
      title: `Sobre o ${BRAND.name} e como verificamos a privacidade`,
      description:
        "Ferramentas de PDF que rodam no seu navegador. Veja como conferir que seu arquivo não sai do aparelho e quais tecnologias abertas usamos.",
      path: "/sobre",
    }),
  component: () => (
    <ContentPage title={`Sobre o ${BRAND.name}`} intro={BRAND.tagline} sections={SECTIONS}>
      <p className="mt-8">
        <Link to="/privacidade" className="font-semibold text-primary underline">
          Ler a Política de privacidade
        </Link>
      </p>
    </ContentPage>
  ),
});
