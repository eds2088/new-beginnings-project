# Marca e domínios

> **Situação: marca BoraPDF escolhida pelo cliente. Os dois domínios NÃO foram verificados.** O ambiente de desenvolvimento não tinha acesso de rede a `registro.br`, `rdap.registro.br`, `rdap.verisign.com` nem `busca.inpi.gov.br`: as conexões foram recusadas pelo proxy, e um pedido de liberação de rede foi negado durante a sessão. Por isso, nenhum domínio foi apresentado como disponível. A triagem abaixo usa busca na web: um site indexado prova que o domínio está registrado, mas a ausência de resultado **não** prova que está livre.
>
> **Antes de registrar, rode no seu computador:** `node scripts/check-domains.mjs borapdf` (consulta o RDAP da Verisign para `.com` e a API de disponibilidade do Registro.br para `.com.br`, e imprime uma tabela com data e fonte).

## Marca escolhida: **BoraPDF** (decisão do cliente em 24/11/2026)

A pesquisa colocou o MolezaPDF em 1º (62 pontos). Em 24/11/2026 o cliente escolheu o **BoraPDF**, 3º colocado (60 pontos, empatado com MassaPDF), e a marca foi trocada em todo o produto.

- **Domínio principal:** `borapdf.com.br`. **Complementar:** `borapdf.com`, com 301 para o `.com.br`, implementado em `src/server/middleware.ts` e testado.
- **Conceito:** "Bora!" é a forma brasileira, informal e nacional, de dizer "vamos". Passa ação, rapidez e energia, e rende chamadas naturais: "Bora juntar seu PDF", "Bora comprimir". Curto (4 letras + PDF), sem acento, fácil de falar e de digitar.
- **Slogan:** *Bora resolver seu PDF.*
- **Riscos identificados pela pesquisa** (ver tabela abaixo e `docs/pesquisa-marca-e-concorrentes.json`):
  1. **Várias marcas brasileiras já usam BORA** em outros setores: a plataforma de recompensas BORA (Core/Wibx), o app BORA+ (E4 Sistemas), Bora Pride e outros. Por ser palavra comum, a proteção no INPI tende a ser **fraca** no termo isolado, e a marca mista (nome + logotipo) é a mais defensável. Busque **BORA**, **BORAPDF** e **BORA PDF** no INPI, classes **9** e **42**, antes de investir.
  2. **borbpdf.com**, de uma biblioteca de PDF, está a uma letra de distância (risco de digitação e confusão).
  3. Diferenciação 6/10 na pesquisa: é gíria comum, então a identidade visual e o tom precisam carregar a distinção.
  4. **Disponibilidade dos domínios não confirmada** (ver aviso no topo). Busca na web: nenhum site indexado em borapdf.com nem em borapdf.com.br foi encontrado, mas isso **não prova** que estão livres.
- **Plano B:** se `borapdf.com.br` ou `borapdf.com` estiver registrado, os melhores candidatos com risco baixo são **MolezaPDF** (1º) e **MassaPDF** (2º). A troca leva minutos: editar `src/config/brand.ts` e rodar `scripts/brand-assets.mts`.

## As 5 melhores candidatas

Notas de 0 a 10 por critério (síntese da pesquisa):

| Critério | MolezaPDF | MassaPDF | BoraPDF | JeitoPDF | ProntinhoPDF |
|---|---|---|---|---|---|
| Memorização | 8 | 8 | 8 | 7 | 8 |
| Sonoridade BR | 9 | 8 | 9 | 8 | 9 |
| Digitação | 9 | 8 | 9 | 8 | 6 |
| Potencial de marca | 7 | 7 | 7 | 8 | 6 |
| Expansão | 7 | 7 | 7 | 8 | 6 |
| Identidade visual | 7 | 7 | 7 | 6 | 7 |
| Diferenciação | 8 | 7 | 6 | 7 | 6 |
| Risco de conflito (inverso) | 7 | 8 | 7 | 6 | 8 |
| **Total** | **62** | **60** | **60** | **58** | **56** |

- **MassaPDF:** gíria de "legal" (forte no Nordeste, entendida no país todo), com o trocadilho "conversão **em massa**", que ajuda a vender o processamento em lote. Contra: palavra comum (massa de comer, sobrenome).
- **BoraPDF:** muito brasileira e boa para chamadas ("Bora juntar seu PDF"). Contra: várias marcas brasileiras já usam BORA, e a marca tende a ser fraca no registro.
- **JeitoPDF:** "do seu jeito", boa para expansão (Jeito Docs, Jeito Assina). Contra: a fintech **Jeitto** soa quase igual e atua com boletos; "jeitinho" tem conotação ambígua.
- **ProntinhoPDF:** ótimo para a tela de sucesso ("Prontinho!"). Contra: 12 letras com "nh" (erros de digitação) e tom infantil para empresas.

## Todos os nomes pesquisados (24)

Pesquisa feita em 17/11/2026 por busca na web (resultados indexados, lojas de apps, redes sociais e menções a marcas), com 6 agentes de pesquisa e uma síntese. **Coluna de domínios:** "sem evidência de registro" não significa disponível.

| # | Nome | Pontos | .com.br | .com | Risco de conflito | Observação |
|---|---|---|---|---|---|---|
| 1 | MolezaPDF | 62 | sem evidência de registro | sem evidência de registro | low | 'É moleza' é uma expressão nacional que quer dizer 'é fácil', exatamente a promessa do produto. Escreve-se como se fala, sem acento. Não foi achado nenhum produto, app ou perfil MolezaPDF. O vizinho mais próximo é o Moleza App, um marketplace de serviços de ou… |
| 2 | MassaPDF | 60 | sem evidência de registro | sem evidência de registro | low | 'Massa' é gíria para 'legal', forte em Pernambuco e no Nordeste mas entendida no país todo, e 'em massa' quer dizer 'em lote', um trocadilho que ajuda a vender o Pro e o lote. Não há produto de PDF com esse nome. Os vizinhos são mínimos: o pacote massiepdf, o… |
| 3 | BoraPDF | 60 | sem evidência de registro | sem evidência de registro | low | 'Bora' é gíria nacional de ação e rende bons CTAs ('Bora juntar seu PDF'). É curtíssimo e fácil de digitar. Pontos fracos: várias marcas brasileiras já usam BORA (a plataforma de recompensas da Core/Wibx, o app BORA+, a Bora Pride); o borbpdf.com, de uma bibli… |
| 4 | JeitoPDF | 58 | sem evidência de registro | sem evidência de registro | low | 'Do seu jeito' e 'dar um jeito' dão um tom flexível e menos infantil, bom para B2B e para expansão (Jeito Docs, Jeito Assina). Riscos: a Jeitto, fintech de crédito com 10 a 15 milhões de clientes, soa quase igual e lançou um agregador de boletos, vizinho diret… |
| 5 | ProntinhoPDF | 56 | sem evidência de registro | sem evidência de registro | low | 'Prontinho!' é o jeito simpático de encerrar um serviço no Brasil, ótimo para a tela de sucesso. Contras: 12 caracteres com 'nh', sujeito a erros como 'prontino'; tom infantil para B2B; 'pronto' é descritivo, e o projeto TudoPronto-PDF ocupa o mesmo nicho conc… |
| 6 | SussaPDF | 55 | sem evidência de registro | sem evidência de registro | low | 'Tá sussa' passa a ideia de 'sem estresse', com tom jovem, e não há conflito com marcas de PDF. Contras: informal demais para jurídico e governo; o 'sus' (suspeito, na gíria de meme) dentro do nome é ruim para uma ferramenta que lida com arquivos; o app financ… |
| 7 | JoinhaPDF | 54 | sem evidência de registro | sem evidência de registro | low | 'Joinha' (o 👍) é reconhecido no país inteiro e fácil de lembrar. Contras: matérias de 2024 a 2026 (Xataka BR, Forbes Brasil, Gazeta SP, O Liberal) relatam que o joinha soa frio ou passivo-agressivo para a Geração Z; um logo de polegar lembra o 'Curtir' da Meta… |
| 8 | BelezaPDF | 53 | sem evidência de registro | sem evidência de registro | low | 'Beleza!' quer dizer 'ok, combinado' em todo o Brasil. O problema é que a busca associa 'beleza' a cosméticos: pesquisas por 'beleza pdf' trazem e-books de beleza, o que dilui o SEO e confunde a categoria. A Belleza Apps tem um leitor de PDF no Android, e o IN… |
| 9 | TranquiloPDF | 51 | sem evidência de registro | sem evidência de registro | medium | A mensagem tranquiliza, combina com privacidade e LGPD, e a grafia é igual em espanhol, o que ajuda na América Latina. Contras: é genérico; já existe um app 'Tranquilo: Sleep & Meditation' com a palavra exata; as contabilidades 'Fica Tranquilo' (que emite NFS-… |
| 10 | CafezinhoPDF | 51 | sem evidência de registro | sem evidência de registro | medium | É o nome mais caloroso e o que rende o melhor ícone (uma xícara). Contras: longo (12 caracteres), com tentação de escrever 'café' com acento; buscas por 'cafezinho pdf' trazem conteúdo de café; o portal O Cafezinho publica guias de PDF (XML para PDF), o que di… |
| 11 | BarbadaPDF | 50 | sem evidência de registro | sem evidência de registro | low | 'Barbada' quer dizer coisa fácil ou favorito certo, mas esse sentido não foi confirmado em dicionário indexado. Os fundadores do app 'Que Barbada' disseram à imprensa que a palavra soa sulista demais para um app nacional e que pensavam em renomear, uma evidênc… |
| 12 | TchePDF | 50 | sem evidência de registro | sem evidência de registro | low | Curto, simpático e sem conflito: o único nome parecido é a biblioteca TCPDF, usada por desenvolvedores. Mas 'tchê' é uma marca regional gaúcha muito forte, e usuários do Norte e do Nordeste podem não se identificar, o que limita a escala nacional. O circunflex… |
| 13 | LigeiroPDF | 48 | sem evidência de registro | sem evidência de registro | low | 'Ligeiro' quer dizer rápido, mas o sentido ecoa o LightPDF, que é vendido no Brasil (App Store BR, imprensa de tecnologia). O Dicio também registra 'esperto, finório' e até 'desonesto', o que é ruim para uma ferramenta de confiança. A associação com o Ligeirin… |
| 14 | PDFeito | 48 | sem evidência de registro | sem evidência de registro | low | Na escrita, o trocadilho com 'perfeito' e 'feito' funciona bem. Falado ('pê-dê-éfe-eito'), o trocadilho se perde e o nome pode soar como 'defeito'. Os buscadores corrigem para PDFelement (Wondershare, ativo no Brasil), e já existe o formato e app 'PDFe'. As va… |
| 15 | OxePDF | 47 | sem evidência de registro | sem evidência de registro | medium | 'Oxe' carrega orgulho regional nordestino e é fácil de lembrar. Contras: tom de indignação ('Oxe, que é isso?'); variantes de grafia (ôxe, oxi, oxente) e o circunflexo some no domínio; o Ôxe Bank (OXE Pagamentos) usa o mesmo radical; o 0xPdf, uma API de PDF pa… |
| 16 | UaiPDF | 42 | sem evidência de registro | sem evidência de registro | medium | Eliminado: Semelhança confusa com uma marca de PDF estabelecida: os buscadores corrigem UaiPDF para UPDF (editor de PDF com IA ativo no Brasil), e o nome contém 'aiPDF'. |
| 17 | PapumPDF | 42 | sem evidência de registro | sem evidência de registro | low | Eliminado: Conotação negativa: 'pum' significa flatulência, um alvo fácil de deboche. |
| 18 | PDFArretado | 40 | sem evidência de registro | sem evidência de registro | medium | Eliminado: Conotações negativas (sentido sexual e de raiva em parte do país), agravadas pela gíria 'PDF' para 'pedófilo'. |
| 19 | PDFzinho | 38 | sem evidência de registro | sem evidência de registro | medium | Eliminado: Tradução quase literal de uma marca estabelecida (Smallpdf), somada à conotação pejorativa atual de 'pdfzinho'. |
| 20 | AmoPDF | 37 | sem evidência de registro | sem evidência de registro | high | Eliminado: Tradução literal de iLovePDF, o líder da categoria, que o público brasileiro já chama de 'Eu Amo PDF'. |
| 21 | PDFNaMao | 34 | **registrado** (site indexado) | sem evidência de registro | high | Eliminado: pdfnamao.com.br provavelmente registrado e em uso por um produto brasileiro de PDF da mesma categoria (repositório no GitHub com essa homepage e og:url). |
| 22 | XodoPDF | 33 | sem evidência de registro | sem evidência de registro | high | Eliminado: Idêntico ao nome do produto 'Xodo PDF' da Apryse (mesmo elemento distintivo e mesmos produtos, com marca registrada), uma semelhança confusa máxima. |
| 23 | MeuPDF | 33 | **registrado** (site indexado) | **registrado** (site indexado) | high | Eliminado: meupdf.com e meupdf.com.br já registrados, com sites ativos e indexados; o .com.br é um conversor de PDF da mesma categoria. |
| 24 | AmoMuitoPDF | 27 | sem evidência de registro | sem evidência de registro | medium | Eliminado: Imitação conceitual e quase tradução de iLovePDF ('I love PDF'), com risco de confusão com o líder da categoria. |

## Procedimento de registro (quando os domínios forem confirmados)

1. Rode `node scripts/check-domains.mjs borapdf` no seu computador e guarde a saída (data e fonte).
2. Registre `borapdf.com.br` no [Registro.br](https://registro.br) (exige CPF/CNPJ) e `borapdf.com` em um registrador de `.com`. Ative a renovação automática e o bloqueio de transferência.
3. Faça a busca no INPI (pePI → Marcas): BORA, BORAPDF e BORA PDF, classes 9 e 42. Se estiver livre, deposite a marca (nominativa e mista, com o logotipo de `public/brand`).
4. Reserve `@borapdf` nas redes (Instagram, TikTok, X, YouTube, LinkedIn) e preencha `BRAND.social` em `src/config/brand.ts`, que alimenta o `sameAs` do schema.org.

## Configuração de domínio principal e redirecionamento

- **Canônico:** `https://borapdf.com.br` (`VITE_SITE_URL`). As tags canonical, Open Graph, o sitemap e o robots usam essa URL.
- **Redirecionamento 301** de `borapdf.com`, `www.borapdf.com` e `www.borapdf.com.br` para `https://borapdf.com.br` (mesmo caminho e query), feito no Worker (`src/start.ts` → `canonicalRedirect`). Basta apontar os 4 hostnames para o mesmo Worker na Cloudflare (ver `DEPLOY.md`). Para desativar, use `CANONICAL_REDIRECT=false`.
- Um único site e um único idioma publicado (pt-BR) evitam conteúdo duplicado.

## Identidade visual

- **Símbolo:** folha de documento branca com canto dobrado em amarelo-ipê, sobre um quadrado verde-mata arredondado, com uma **seta para a frente** em azul-noite: "bora!", o PDF resolvido sem enrolação. Funciona em 16 px e em tamanhos grandes. Arquivos: `public/brand/favicon.svg`, `logo-512.png`, `icon-192.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `public/favicon.ico` e `logo-horizontal.svg`. Componente: `src/components/brand/Logo.tsx`.
- **Wordmark:** "bora" em azul-noite e "pdf" em verde, em minúsculas, na fonte Bricolage Grotesque ExtraBold.
- **Paleta** (contraste WCAG medido):

| Cor | Hex | Uso | Contraste |
|---|---|---|---|
| Verde-mata | `#0B7A55` | primária (botões, links) | 5,3:1 com branco |
| Verde-mata escuro | `#086646` | texto em fundos claros | 7,0:1 |
| Amarelo-ipê | `#FFC23A` | destaque, selos | 10,7:1 com azul-noite |
| Azul-noite | `#0F1B2D` | texto, fundos escuros | 17,3:1 com branco |
| Coral | `#F2545B` / `#C9343B` | alertas e erros | 5,2:1 (#C9343B) |
| Papel | `#FFFDF7` | fundo claro | — |
| Modo escuro | fundo `#0F1B2D`, primária `#3FD39A` | — | 9,1:1 |

- **Tipografia:** Bricolage Grotesque (títulos, personalidade) e Inter (texto, legibilidade), ambas self-hosted e com subconjunto latino.
- **Ícones:** Lucide, traço 2 px, em "pastilhas" coloridas por categoria (`ToolIcon`).
- **Componentes:** botões arredondados (pílula), cartões com raio de 16–24 px, sombras suaves e foco visível em verde. Alvos de toque de pelo menos 44 px. Modo escuro completo.
- **Imagem Open Graph:** `public/brand/og-default.png` (1200×630).

## Tom de voz

- Português do Brasil, próximo e direto, com "você". Animado sem forçar a gíria: "bora" aparece em chamadas para ação ("Bora juntar?", "Bora de novo") e em momentos de sucesso, com moderação.
- Honesto sobre limitações: cada ferramenta tem uma seção "Limitações". Nunca prometer "sem perder qualidade" quando há perda, nem "validade jurídica" para assinatura visual.
- Erros explicam o que aconteceu e o que fazer ("Este PDF está protegido por senha. Use Desbloquear PDF…").

## Conceito de comunicação

- **Ideia central:** *Bora resolver seu PDF.* A burocracia brasileira é chata; o PDF não precisa travar ninguém.
- **Mensagens de apoio:** "Seu arquivo não sai do seu aparelho (teste no modo avião)", "Diga o que precisa: 'PDF grande demais para o WhatsApp'", "Tarja que apaga de verdade".
- **Situações para anúncios e conteúdo:** inscrição em concurso com limite de 2 MB; contrato para assinar e rubricar no celular; fatura de cartão com senha; RG fotografado que vira PDF.

## Fontes (amostra; lista completa em `docs/pesquisa-marca-e-concorrentes.json`)

- MolezaPDF: https://pypi.org/project/molpdf/0.1.0
- MolezaPDF: https://diariodocomercio.com.br/negocios/prestadores-de-servico-em-transformacao-digital-ganham-app/
- MolezaPDF: https://www.siteconfiavel.com.br/site/moleca-com-br
- MolezaPDF: https://kaikki.org/dictionary/All languages combined/meaning/m/mo/moleza.html
- MassaPDF: https://pypi.org/project/massiepdf
- MassaPDF: https://help.relativity.com/Server2026/Content/Relativity/Mass_operations/Mass_PDF.htm
- MassaPDF: https://apps.apple.com/us/app/id6443487135
- MassaPDF: https://plainlab.gumroad.com/l/plainmerge
- BoraPDF: https://alternativeto.net/software/bravepdf-ai/about
- BoraPDF: https://github.com/borb-pdf/borb
- BoraPDF: https://pypi.org/project/borb/2.0.8
- BoraPDF: https://dev.to/jorisschellekens/borb-the-open-source-pure-python-pdf-library-4b94
- JeitoPDF: https://www.jopdf.com/
- JeitoPDF: https://www.jopdf.com/about-us/
- JeitoPDF: https://www.siteconfiavel.com.br/site/jopdf-com
- JeitoPDF: https://www.siteconfiavel.com.br/site/jeitto-com-br
- ProntinhoPDF: https://github.com/carimocarlos61-pixel/TudoPronto-PDF.
- ProntinhoPDF: https://www.siteconfiavel.com.br/site/clubinhopdf-com-br
- ProntinhoPDF: https://apps.apple.com/us/app/pront/id6737724955
- ProntinhoPDF: https://apps.apple.com/us/app/id1489994403
- MeuPDF: https://meupdf.com.br/
- MeuPDF: https://meupdf.com.br/?p=5
- MeuPDF: https://meupdf.com.br/?p=6
- MeuPDF: https://meupdf.com/
- PDFNaMao: https://github.com/pdfnamao/pdfnamao
- PDFNaMao: https://raw.githubusercontent.com/pdfnamao/pdfnamao/main/README.md
- PDFNaMao: https://raw.githubusercontent.com/pdfnamao/pdfnamao/main/comprimir/index.html
- PDFNaMao: https://smallpdf.com/pt/download/android
- AmoPDF: https://cidesp.com.br/v3/conteudo/eu-amo-pdf-como-acessar-e-usar-a-plataforma
- AmoPDF: https://ilovepdf.com/pt
- AmoPDF: https://www.capterra.com/p/173963/iLovePDF/reviews/?page=32
- AmoPDF: https://github.com/GianBala/EuAmoPDF
- XodoPDF: https://apps.apple.com/ca/app/xodo-pdf/id805075929
- XodoPDF: https://chrome.google.com/webstore/detail/xodo-pdf-viewer-editor/okimpmfnmbjbaciaeaikdiecpobfomfh/reviews
- XodoPDF: https://www.apkmirror.com/apk/apryse-software-inc/xodo-pdf-reader-editor/xodo-pdf-reader-editor-8-0-15-release/
- XodoPDF: https://xodo.com/blog/introducing-new-xodo-pdf-studio
- UaiPDF: https://updf.com/br/contact-us/
- UaiPDF: https://updf.com/br/ai-how-to-videos/
- UaiPDF: https://apps.apple.com/br/app/updf-editor-de-pdf-com-ia/id1595826623
- UaiPDF: https://apps.apple.com/app/id1619925971
