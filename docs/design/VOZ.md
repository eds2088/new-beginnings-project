# BoraPDF — Guia de voz

Como o BoraPDF fala. Vale para todo texto que aparece na tela: títulos, botões, avisos, erros, FAQ, metadados e textos legais. O visual está em `docs/design/DESIGN_SYSTEM.md`.

## 1. Quem fala e com quem

Quem lê é uma pessoa comum, no celular, que veio do Google para resolver **uma** coisa: juntar dois PDFs, deixar um arquivo menor para o portal, assinar um contrato. Ela tem pressa, não conhece o site e desconfia de onde o arquivo dela vai parar.

O BoraPDF fala como aquele amigo que entende de computador e resolve sem fazer a pessoa se sentir burra. Jovem, direto, brasileiro. Não é um personagem, não é um meme, não é uma marca tentando parecer descolada.

**A régua:** se a frase soaria estranha dita em voz alta para um colega de 25 anos, está forçada. Se soaria estranha dita para a sua tia de 55, está difícil. Tem que passar nas duas.

## 2. Princípios

1. **Clareza vence estilo.** Se a gíria atrapalha entender o que fazer, sai a gíria. Sempre.
2. **Frase curta.** Uma ideia por frase. Verbo perto do começo. Ponto final em vez de vírgula e travessão.
3. **"Você", sempre.** Nunca "o usuário", nunca "prezado". A gente fala "a gente" (não "nós").
4. **Verbo antes de substantivo.** "Manda o arquivo", não "Realize o envio do arquivo".
5. **Fala do jeito que se fala.** "Pra", "tá", "tô", "né", "dá pra", "a gente". Imperativo coloquial: "manda", "escolhe", "baixa", "toca". Sem exagero: uma ou duas marcas de fala por frase bastam.
6. **Só o que é verdade.** "Grátis", "zero cadastro" e "não sai do seu aparelho" só onde isso vale. Nada de "milhões de usuários", "o melhor do Brasil", "100% seguro", selo ou depoimento inventado.
7. **Tranquiliza no momento da dúvida.** Onde a pessoa hesita (mandar o arquivo, esperar, baixar), tem uma frase curta dizendo o que está acontecendo.
8. **Humor seco, em dose pequena.** No máximo uma piscadela por tela, e nunca onde algo deu errado.
9. **Erro é coisa séria.** Diz o que houve, por quê e o que fazer. Sem piada, sem culpa, sem ponto de exclamação.
10. **Palavra-chave não se mexe.** Nome de ferramenta, H1, `<title>` e descrição mantêm os termos que as pessoas buscam ("Comprimir PDF", "Juntar PDF", "PDF para Word").

## 3. O que entra e o que não entra

### Entra

| Expressão                                      | Onde funciona                                                                                     |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **bora**                                       | chamada para agir: "Bora resolver seu PDF." Uma vez por tela, no máximo                           |
| **manda** / **mandar**                         | o ato de enviar o arquivo: "Manda o PDF"                                                          |
| **prontinho**                                  | sucesso: "Prontinho." Só na tela de resultado                                                     |
| **rapidinho**                                  | promessa de velocidade em texto de apoio, quando for verdade                                      |
| **de boa**                                     | tranquilizar: "Pode fechar a aba de boa"                                                          |
| **zero cadastro**                              | selo e apoio: "Grátis · zero cadastro"                                                            |
| **sem enrolação**                              | texto de apoio e preços                                                                           |
| **tá na mão**                                  | entrega: resultado, e-mail enviado                                                                |
| **deu ruim**                                   | só para falha genérica **nossa**, nunca para erro do arquivo da pessoa, e sempre seguido da saída |
| **partiu**                                     | botão secundário de continuar, com moderação                                                      |
| **pra, tá, tô, né, dá pra, a gente**           | em qualquer texto que não seja legal nem aria-label                                               |
| **coube**, **já sai**, **é só**, **na dúvida** | microcopy de ferramenta                                                                           |

### Não entra

| Fora                                                                                   | Por quê                                                                              |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| "top", "show de bola", "massa", "da hora", "irado"                                     | datado ou regional                                                                   |
| "mano", "véi", "bro", "parça", "galera"                                                | intimidade que a pessoa não deu                                                      |
| "slay", "crush", "hype", "flopou", "cringe", "vibe", "random"                          | anglicismo gratuito, envelhece em meses                                              |
| "é sobre isso", "e tá tudo bem", "simples assim", "confia"                             | bordão repetido                                                                      |
| diminutivo em série ("arquivinho", "cliquezinho", "rapidinho" três vezes)              | infantiliza. Um diminutivo por tela, no máximo                                       |
| emoji em botão, título, erro ou texto legal                                            | ruído, problema em leitor de tela. Emoji só em post de blog, raramente               |
| ponto de exclamação                                                                    | no máximo um por página, e nunca em erro                                             |
| CAIXA-ALTA para dar ênfase                                                             | grito. Caixa-alta só nos rótulos de categoria, por estilo                            |
| "kkk", "rs", "né?" no fim de toda frase                                                | tique                                                                                |
| "Ops!", "Eita!", "Xiii" em erro                                                        | piada em cima do problema da pessoa                                                  |
| "simplesmente", "basta", "é fácil"                                                     | quem está com dificuldade se sente burro                                             |
| "por favor, aguarde", "prezado usuário", "efetue", "realize", "clique aqui", "o mesmo" | voz de repartição                                                                    |
| jargão: "upload", "renderizar", "client-side", "buffer", "parsing"                     | a pessoa não precisa saber. Exceção: "upload" em "sem upload", que já é de uso comum |
| superlativo e promessa: "o melhor", "o mais rápido", "100% seguro", "garantido"        | não dá para provar                                                                   |

## 4. Regras por tipo de texto

### Título principal (H1)

- É o nome da tarefa com a palavra-chave, sem gíria: **Comprimir PDF**, **Juntar PDF**, **PDF para Word**.
- Sem ponto final, sem adjetivo, sem "online grátis" (isso vai no `<title>`).
- Exceção única: o H1 da home é a frase de marca, "Bora resolver seu PDF.", e as palavras-chave vão em negrito na linha de baixo.

### Subtítulo (lead)

- Uma ou duas frases. A primeira diz para que serve, em termos do problema da pessoa. A segunda, se existir, diz como.
- É aqui que o tom aparece. Imperativo coloquial liberado.
- Mantém pelo menos um termo de busca natural ("portal", "e-mail", "WhatsApp", "limite de tamanho").
- Exemplo: "Deixa seu PDF leve pra caber no portal, no e-mail ou no WhatsApp. Escolhe o nível ou o tamanho máximo e pronto."

### Título de seção (H2)

- Curto, pode ser pergunta ou frase de conversa: "O que você precisa fazer?", "Tudo que dá pra fazer", "Quer deixar como?".
- Em página de ferramenta, o H2 de conteúdo mantém a palavra-chave: "Como comprimir PDF", "Perguntas frequentes".

### Botão

- **Verbo + objeto**, 1 a 3 palavras: "Escolher PDF", "Comprimir PDF", "Baixar PDF", "Tirar foto".
- O botão principal usa o infinitivo e o nome da coisa. Nada de gíria no botão principal: é nele que a pessoa confia para agir.
- Botão secundário pode ser mais solto: "Trocar agora", "Escolher outro", "Comprimir outro PDF", "Partiu próxima".
- Nunca "Clique aqui", "OK", "Enviar" sozinho, "Sim"/"Não". O botão diz o que vai acontecer.
- Caixa de frase (só a primeira letra maiúscula), sem ponto final.

### Os três passos

- Fixos no site inteiro: **Manda → Ajusta → Baixa**. Não trocar por sinônimo em nenhuma ferramenta.
- No "Como fazer" de cada ferramenta (conteúdo de SEO), cada passo começa com o mesmo verbo em negrito e continua em frase normal: "**Manda o PDF.** Toca em “Escolher PDF” ou arrasta até 20 de uma vez."

### Estado vazio

- Diz o que fazer, não o que falta. "Toca aqui e manda o PDF", não "Nenhum arquivo selecionado".
- Uma frase + um botão. Limites logo abaixo, em texto de apoio: "Até 20 de uma vez · 500 MB cada".

### Progresso

- Gerúndio + o que está sendo feito + reticências: "Comprimindo as imagens…". Detalhe em dado: "página 8 de 12".
- Uma frase de calma, verdadeira: "Tá rolando aí no seu aparelho. Deixa a aba aberta que já sai." (só em ferramenta local).
- Em servidor ou IA: "Tá processando no servidor. Já sai." Nunca prometer tempo ("5 segundos") que não se controla.

### Sucesso

- "Prontinho." + o resultado em número quando houver ("−75% mais leve", "4,8 → 1,2 MB") + uma frase do que mudou.
- Variações honestas: "Coube." (meta de tamanho atingida), "Seu PDF já tava otimizado" (sem ganho; sem festa).
- Sem "Parabéns", sem "Sucesso!", sem confete em texto.

### Erro

Três partes, nesta ordem: **o que houve · por quê · o que fazer**. Tom sóbrio, sem piada, sem culpar.

- Título curto e específico: "Esse arquivo não é PDF".
- Explicação com o dado concreto: "“foto-rg.jpg” é uma imagem JPG."
- Saída em botão quando existe: "Abrir JPG para PDF" + "Escolher outro".
- "Deu ruim" só para falha genérica do nosso lado, e sempre com o próximo passo: "Deu ruim aqui do nosso lado. Tenta de novo."
- Contrações leves ("tá", "pra") podem ficar; gíria e humor, não.

### Aviso de privacidade

- Afirmação concreta e verificável, nunca adjetivo: "Roda no seu aparelho. O arquivo não é enviado pra servidor nenhum."
- **Só em ferramenta local.** Em ferramenta de servidor: "Essa aqui processa no servidor. A gente não guarda nada depois do resultado." Em IA: "Só o texto do documento vai pra IA."
- Nunca "100% seguro", "criptografia militar", "seus dados estão protegidos" sem dizer como.

### FAQ

- Pergunta do jeito que a pessoa digita no Google, com a palavra-chave: "Comprimir PDF diminui a qualidade?".
- A resposta começa respondendo ("Sim.", "Não.", "Depende do nível.") e depois explica em 2 a 4 frases.
- Tom de conversa liberado; dado técnico preciso mantido (limites, formatos, nomes de lei).

### Texto legal (privacidade, termos, cookies)

- **Preciso e sóbrio. Só mais simples.** Frase curta, voz ativa, "você" e "a gente/nós" (aqui "nós" é aceitável), termo jurídico explicado na primeira vez.
- **Sem gíria, sem contração coloquial** ("pra", "tá"), sem humor. Nomes de leis, artigos, prazos e direitos ficam exatamente como são.
- Pode ter um resumo de uma linha no topo de cada seção, em linguagem comum, desde que não contradiga o texto.

### aria-label e texto para leitor de tela

- **Neutro, descritivo, sem gíria.** Diz o que o controle é ou faz: "Enviar arquivo", "Remover arquivo relatorio.pdf", "Alternar tema", "Progresso da compressão".
- O texto visível pode ser "Manda"; o rótulo acessível do passo é "Etapa 1 de 3: enviar arquivo".
- Sem "clique", sem "botão" (o leitor já anuncia o papel).

### `<title>` e meta description

- `<title>`: palavra-chave primeiro, benefício depois, até 60 caracteres. "Comprimir PDF online grátis — diminuir o tamanho do PDF". **Não mexer nos que já ranqueiam.**
- Descrição: 140 a 155 caracteres, palavra-chave na primeira frase, benefício concreto, tom levemente mais solto, sem gíria marcada. "Comprima PDF pra caber no WhatsApp, no e-mail e em portais com limite de MB. Escolha o nível ou o tamanho máximo. Grátis, sem cadastro e sem enviar o arquivo."
- Aqui usar a forma padrão dos verbos ("Comprima", "Escolha"): é texto que aparece fora do site, sem o contexto da marca.

### Números, unidades e pontuação

- Vírgula decimal e espaço antes da unidade: "4,8 MB", "1,2 MB", "R$ 14,90".
- Separador de ideias curto: ponto médio com espaços ("Grátis · zero cadastro").
- Reticências como um caractere (…) e só em progresso.
- Aspas curvas (“ ”) para citar nome de botão ou texto digitado.
- Sem travessão no meio de frase de interface: dividir em duas frases.

## 5. Glossário

Um termo por conceito, no site todo.

| Conceito                          | Usar                                                          | Não usar                                                             |
| --------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------- |
| enviar arquivo (ação, em texto)   | **mandar** ("Manda o PDF")                                    | fazer upload, subir, carregar, anexar                                |
| enviar arquivo (botão)            | **Escolher arquivo** / **Escolher PDF**                       | Selecionar, Procurar, Upload, Enviar                                 |
| enviar arquivo (barra do celular) | **Enviar** (rótulo de 1 palavra)                              | Upload, Add                                                          |
| os três passos                    | **Manda · Ajusta · Baixa**                                    | Envie/Configure/Baixe, Passo 1/2/3                                   |
| baixar                            | **baixar** ("Baixar PDF")                                     | fazer download, salvar, exportar                                     |
| resultado                         | **resultado**; na tela, "Prontinho."                          | saída, output, arquivo final                                         |
| processar                         | o verbo da ferramenta: **comprimir, juntar, converter**       | processar, executar, rodar (como botão)                              |
| sem cadastro                      | **zero cadastro** (selo); "sem cadastro" (frase e meta)       | sem registro, sem login, sem conta                                   |
| grátis                            | **grátis**                                                    | gratuito, free, 0800, na faixa                                       |
| processamento local               | **no seu aparelho**                                           | no navegador (só em explicação técnica), client-side, offline, local |
| dispositivo                       | **aparelho**                                                  | dispositivo, device                                                  |
| celular                           | **celular**                                                   | smartphone, mobile, telefone                                         |
| toque / clique                    | **tocar** (celular), **clicar** (desktop); neutro: "escolher" | pressionar, acionar                                                  |
| arrastar e soltar                 | **arrastar** / **soltar** ("Solta o PDF aqui")                | drag and drop                                                        |
| limite de tamanho                 | **limite** / "ficar abaixo de um tamanho"                     | meta, target, teto                                                   |
| opção padrão                      | **Recomendado** + selo **Padrão**                             | default, sugerido                                                    |
| compartilhar                      | **Compartilhar**                                              | enviar para, share                                                   |
| continuar em outra ferramenta     | **Continuar com este PDF**                                    | encadear, pipeline, próximo passo                                    |
| refazer                           | **Comprimir outro PDF** (verbo da ferramenta + "outro")       | Recomeçar, Reiniciar, Novo                                           |
| cancelar                          | **Cancelar**                                                  | Abortar, Parar, Interromper                                          |
| inteligência artificial           | **IA**                                                        | AI, inteligência artificial (por extenso só em título de SEO)        |
| plano pago                        | **Pro**                                                       | Premium, VIP, Plus                                                   |
| conta                             | **conta** ("precisa de conta")                                | cadastro (exceto em "zero cadastro"), registro, perfil               |
| senha do PDF                      | **senha**                                                     | password, credencial                                                 |
| tarjar                            | **tarjar** / "esconder" em apoio                              | redigir, censurar, anonimizar                                        |
| erro genérico nosso               | **Deu ruim aqui** + saída                                     | Ops, Erro inesperado, Falha                                          |
| ferramenta                        | **ferramenta**                                                | recurso, funcionalidade, feature, app                                |
| a marca falando de si             | **a gente**                                                   | nós, o BoraPDF (em 3ª pessoa), a plataforma                          |

## 6. Antes → depois (54 exemplos reais)

Textos atuais do site, com a origem, e como ficam.

### Home (`src/components/home/HomePage.tsx`, `home-content.ts`)

| #   | Antes                                                                                                                                                                                                                                                                                                                                               | Depois                                                                                                                                                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Grátis · sem cadastro · no seu aparelho                                                                                                                                                                                                                                                                                                             | Grátis · zero cadastro                                                                                                                                                                                                                                                  |
| 2   | Junte, divida, comprima, converta, assine, proteja e reconheça texto em PDFs — em português, no celular ou no computador. 39 ferramentas, a maioria sem enviar seus arquivos para lugar nenhum.                                                                                                                                                     | **39 ferramentas de PDF em português:** juntar, comprimir, converter, assinar e mais. Manda o arquivo e resolve rapidinho.                                                                                                                                              |
| 3   | Mais usadas                                                                                                                                                                                                                                                                                                                                         | As mais usadas                                                                                                                                                                                                                                                          |
| 4   | Tudo o que dá para fazer                                                                                                                                                                                                                                                                                                                            | Tudo que dá pra fazer                                                                                                                                                                                                                                                   |
| 5   | Do arquivo ao resultado em três passos                                                                                                                                                                                                                                                                                                              | Manda → Ajusta → Baixa (vira o indicador de passos dentro do palco; o título some)                                                                                                                                                                                      |
| 6   | Escolha o arquivo — Da galeria, do computador ou com a câmera. Arraste para reordenar.                                                                                                                                                                                                                                                              | **Manda.** Da galeria, do computador ou direto da câmera.                                                                                                                                                                                                               |
| 7   | Processe no aparelho — O navegador faz o trabalho, com bibliotecas de código aberto.                                                                                                                                                                                                                                                                | **Ajusta.** Escolhe como quer e pronto. Quem faz o trabalho é o seu navegador.                                                                                                                                                                                          |
| 8   | Baixe ou continue — Baixe o resultado ou mande direto para a próxima ferramenta.                                                                                                                                                                                                                                                                    | **Baixa.** Ou já manda o resultado pra próxima ferramenta, sem baixar e mandar de novo.                                                                                                                                                                                 |
| 9   | Seu arquivo fica com você — A maioria das ferramentas roda no navegador. Sem upload, sem fila, sem cópia guardada em servidor.                                                                                                                                                                                                                      | **Seu arquivo fica com você.** Nas ferramentas com o selo “No seu aparelho”, quem faz o trabalho é o seu navegador. Sem upload, sem fila, sem cópia guardada em servidor.                                                                                               |
| 10  | Diga o que precisa — Escreva “PDF grande demais para o WhatsApp” e a gente leva você direto para a ferramenta certa.                                                                                                                                                                                                                                | **O que você precisa fazer?** Escreve do seu jeito. A gente te leva pra ferramenta certa.                                                                                                                                                                               |
| 11  | Tarja que apaga de verdade — Esconda CPF, CNPJ, e-mails e telefones detectados automaticamente — o conteúdo é removido, não só coberto.                                                                                                                                                                                                             | **Acha CPF e CNPJ sozinho.** E a tarja apaga de verdade.                                                                                                                                                                                                                |
| 12  | Feito para o jeito brasileiro de lidar com papelada                                                                                                                                                                                                                                                                                                 | Feito pra papelada brasileira.                                                                                                                                                                                                                                          |
| 13  | Comprimir com meta de tamanho para portais com limite (1 MB, 2 MB, 5 MB…)                                                                                                                                                                                                                                                                           | **Limite de 1, 2 ou 5 MB.** Comprime até caber no portal.                                                                                                                                                                                                               |
| 14  | Tudo em português do Brasil, sem tradução automática esquisita                                                                                                                                                                                                                                                                                      | **Português do Brasil.** Escrito aqui, não traduzido.                                                                                                                                                                                                                   |
| 15  | Entenda documentos longos sem ler tudo                                                                                                                                                                                                                                                                                                              | Entende o PDF comprido sem ler tudo.                                                                                                                                                                                                                                    |
| 16  | Resuma, pergunte ao PDF com a página de referência, extraia dados de notas fiscais e extratos, traduza e analise contratos. Só o texto vai para a IA — e respostas sem base no documento são descartadas.                                                                                                                                           | A IA resume, responde mostrando a página e puxa dados de nota e extrato. Só o texto vai pra ela, e precisa de conta.                                                                                                                                                    |
| 17  | Grátis para o dia a dia. Pro para quem usa muito.                                                                                                                                                                                                                                                                                                   | Grátis pro dia a dia. Pro pra quem usa muito.                                                                                                                                                                                                                           |
| 18  | O site é grátis mesmo? — Sim. Todas as ferramentas que rodam no navegador — juntar, dividir, organizar, comprimir, converter para imagem, assinar, proteger, tarjar e OCR, entre outras — são gratuitas e não exigem cadastro. Os recursos de inteligência artificial têm créditos diários gratuitos com conta e um plano pago para quem usa muito. | O site é grátis mesmo? — É. Tudo que roda no navegador (juntar, dividir, comprimir, converter pra imagem, assinar, proteger, tarjar, OCR e mais) é grátis e não pede cadastro. A IA tem créditos grátis por dia pra quem tem conta, e um plano pago pra quem usa muito. |
| 19  | Preciso instalar alguma coisa? — Não. Tudo funciona no navegador do celular ou do computador (Chrome, Edge, Firefox ou Safari atualizados).                                                                                                                                                                                                         | Preciso instalar alguma coisa? — Não. Abre no navegador do celular ou do computador e usa. Funciona no Chrome, Edge, Firefox e Safari atualizados.                                                                                                                      |

### Envio e busca (`SmartDrop`, `IntentSearch`, `FileDropzone`)

| #   | Antes                                                                                                  | Depois                                                                                                           |
| --- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| 20  | PDF, fotos, Word, Excel, PowerPoint ou texto — a gente sugere o que fazer                              | PDF, foto, Word, Excel, PowerPoint ou texto                                                                      |
| 21  | Diga o que precisa: "PDF grande demais para o WhatsApp"                                                | Ex.: pdf pesado demais pro portal                                                                                |
| 22  | Experimente:                                                                                           | Ou toca num exemplo:                                                                                             |
| 23  | Escolher arquivos                                                                                      | Escolher PDF (o botão diz o tipo que a ferramenta aceita; na home, "Escolher arquivo")                           |
| 24  | Nenhuma ferramenta aceita essa combinação de arquivos de uma vez. Tente enviar arquivos do mesmo tipo. | Esses arquivos não combinam. Nenhuma ferramenta aceita essa mistura de uma vez. Manda só arquivos do mesmo tipo. |

### Página de ferramenta (`ToolPage`, `ToolWorkspace`, `ProgressPanel`, `ResultPanel`)

| #   | Antes                                                                                                                                                                                          | Depois                                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 25  | Reduza o tamanho do PDF para enviar por WhatsApp, e-mail ou portais com limite de tamanho. (`registry.ts`)                                                                                     | Deixa leve pra caber no portal, no e-mail e no WhatsApp.                                                            |
| 26  | Combine vários PDFs em um único arquivo, na ordem que você quiser. (`registry.ts`)                                                                                                             | Vários arquivos viram um só, na ordem que você quiser.                                                              |
| 27  | Desenhe, digite ou envie sua assinatura e rubrique o documento. (`registry.ts`)                                                                                                                | Desenha, digita ou manda a foto da sua assinatura.                                                                  |
| 28  | Deixe seu PDF mais leve para anexar, enviar ou subir em portais com limite de tamanho — escolhendo o nível de compressão ou um tamanho máximo, como 1 MB ou 2 MB. (`content/comprimir-pdf.ts`) | Deixa seu PDF leve pra caber no portal, no e-mail ou no WhatsApp. Escolhe o nível ou o tamanho máximo e pronto.     |
| 29  | Processado no seu aparelho — o arquivo não é enviado para nenhum servidor.                                                                                                                     | Roda no seu aparelho. O arquivo não é enviado pra servidor nenhum.                                                  |
| 30  | Esta ferramenta envia o conteúdo para processamento em servidor. Nada é guardado após o resultado.                                                                                             | Essa aqui processa no servidor. A gente não guarda nada depois do resultado.                                        |
| 31  | Como comprimir — Escolher o nível: Você decide o equilíbrio entre tamanho e qualidade.                                                                                                         | Quer deixar como? — Já tá no Recomendado. Com pressa, é só comprimir.                                               |
| 32  | Recomprime fotos e imagens grandes (até 2000 px no maior lado). Texto continua nítido e selecionável. (`impl/comprimir-pdf.tsx`)                                                               | Imagens mais leves, texto continua nítido.                                                                          |
| 33  | Transforma cada página em imagem (~100 DPI). O texto deixa de ser selecionável.                                                                                                                | Cada página vira imagem. Não dá mais pra selecionar o texto.                                                        |
| 34  | Ficar abaixo de — Tentamos do nível mais leve ao mais forte e paramos no primeiro que couber.                                                                                                  | Qual o limite? — A gente tenta do nível mais leve ao mais forte e para no primeiro que couber.                      |
| 35  | Seu PDF já estava otimizado / original mantido                                                                                                                                                 | **Seu PDF já tava otimizado.** Não deu pra diminuir sem estragar. A gente te devolve o original, sem mexer em nada. |
| 36  | Continuar com este resultado — O arquivo segue para a próxima ferramenta sem precisar baixar e enviar de novo.                                                                                 | **Continuar com este PDF.** O arquivo vai junto. Não precisa baixar e mandar de novo.                               |
| 37  | Não há upload: você pode até desligar a internet depois que a página carregar. Veja como verificar                                                                                             | Não tem upload: dá até pra desligar a internet depois que a página carregar. Veja como conferir                     |

### Erros (`src/lib/errors.ts`, `ToolWorkspace`)

| #   | Antes                                                                                                   | Depois                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 38  | "foto-rg.jpg" não é PDF (é JPG).                                                                        | **Esse arquivo não é PDF.** “foto-rg.jpg” é uma imagem JPG. Quer transformar em PDF antes? [Abrir JPG para PDF] [Escolher outro]                              |
| 39  | O navegador ficou sem memória. Tente um arquivo menor, feche outras abas ou use um computador.          | **Faltou memória no navegador.** O arquivo é grande pra este aparelho. Fecha outras abas e tenta de novo, ou usa um computador.                               |
| 40  | Algo deu errado ao processar o arquivo. Tente novamente; se persistir, o arquivo pode estar danificado. | **Deu ruim aqui do nosso lado.** Tenta de novo. Se continuar, o arquivo pode estar danificado: passa ele no Reparar PDF. [Tentar de novo] [Abrir Reparar PDF] |

### Mais exemplos, pelo resto do site

| #   | Antes                                                                                                                                                                                                          | Depois                                                                                                                                                           | Origem          |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 41  | Senha incorreta. Confira maiúsculas, minúsculas e espaços.                                                                                                                                                     | Senha errada. Confere maiúsculas, minúsculas e espaços.                                                                                                          | `errors.ts`     |
| 42  | …está protegido por senha. Use "Desbloquear PDF" (com a senha correta) antes de continuar.                                                                                                                     | **Esse PDF tem senha.** Tira a senha no Desbloquear PDF (você precisa saber qual é) e volta aqui. [Abrir Desbloquear PDF]                                        | `errors.ts`     |
| 43  | Arquivo grande — Pode demorar e usar bastante memória, principalmente no celular.                                                                                                                              | **Arquivo grande.** Pode demorar e pesar na memória, ainda mais no celular.                                                                                      | `ToolWorkspace` |
| 44  | Escolha um arquivo primeiro.                                                                                                                                                                                   | Escolhe um arquivo primeiro.                                                                                                                                     | `ToolWorkspace` |
| 45  | Não foi possível compartilhar. Baixe o arquivo e envie pelo app.                                                                                                                                               | Não deu pra compartilhar daqui. Baixa o arquivo e manda pelo app.                                                                                                | `ResultPanel`   |
| 46  | Os recursos de inteligência artificial dependem de um provedor de IA que ainda não foi configurado neste site. Nenhuma resposta é simulada: assim que o serviço for ativado, a ferramenta funciona aqui mesmo. | **A IA ainda não tá ligada por aqui.** A gente não simula resposta. Quando o serviço for ativado, a ferramenta funciona nesta mesma página.                      | `ToolWorkspace` |
| 47  | Planos simples, sem pegadinha                                                                                                                                                                                  | Planos simples, sem pegadinha (fica: já está no tom)                                                                                                             | `precos.tsx`    |
| 48  | As ferramentas que rodam no seu aparelho são grátis e ilimitadas. Os planos pagos ampliam a inteligência artificial e os recursos em servidor.                                                                 | O que roda no seu aparelho é grátis e sem limite. Os planos pagos dão mais IA e mais recursos em servidor.                                                       | `precos.tsx`    |
| 49  | Mais escolhido                                                                                                                                                                                                 | Pra quem usa IA todo dia (o texto antigo afirma algo que não dá pra comprovar)                                                                                   | `precos.tsx`    |
| 50  | A conta é necessária só para a IA e as assinaturas. As demais ferramentas funcionam sem cadastro.                                                                                                              | Conta é só pra IA e assinatura. O resto funciona sem cadastro.                                                                                                   | `conta.tsx`     |
| 51  | Enviamos um e-mail de confirmação. Abra o link para ativar sua conta.                                                                                                                                          | Mandamos um e-mail de confirmação. Abre o link pra ativar sua conta.                                                                                             | `conta.tsx`     |
| 52  | Página não encontrada — O endereço pode ter mudado. Que tal procurar a ferramenta?                                                                                                                             | **Essa página não existe.** O endereço pode ter mudado. Procura a ferramenta aqui embaixo.                                                                       | `__root.tsx`    |
| 53  | Usamos apenas o armazenamento essencial para o site funcionar. Com sua permissão, também usamos medição de audiência e anúncios — nunca o conteúdo dos seus arquivos.                                          | A gente guarda só o essencial pro site funcionar. Se você deixar, também usamos medição de audiência e anúncios. O conteúdo dos seus arquivos nunca entra nisso. | `CookieBanner`  |
| 54  | Monte uma sequência de etapas e processe seus PDFs de uma vez — tudo no seu aparelho.                                                                                                                          | Monta uma sequência de etapas e resolve vários PDFs de uma vez. Tudo no seu aparelho.                                                                            | `fluxos`        |

Textos que **não mudam** (e por quê):

| Texto                                                                                                                             | Motivo                                                              |
| --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Comprimir PDF, Juntar PDF, PDF para Word… (39 nomes)                                                                              | palavra-chave de busca                                              |
| Comprimir PDF online grátis — diminuir o tamanho do PDF (`<title>`)                                                               | já ranqueia; palavra-chave na frente                                |
| Perguntas frequentes                                                                                                              | termo que o Google e as pessoas reconhecem                          |
| Cancelar, Compartilhar, Copiar, Entrar, Preços                                                                                    | convenção; trocar só confunde                                       |
| Esta política explica como o BoraPDF trata dados pessoais, conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD). | texto legal: preciso e sóbrio                                       |
| "A assinatura feita aqui tem validade jurídica?" e a resposta                                                                     | tema jurídico: simplificar a frase, manter os termos e as ressalvas |

## 7. Não fazer: exemplos forçados

Cada linha mostra a versão exagerada e a versão certa.

| Não fazer                                                    | Por quê                                                            | Fazer                                                                                  |
| ------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Bora amassar esse PDF, mano!                                 | gíria de intimidade + exclamação + metáfora que confunde           | Bora resolver seu PDF.                                                                 |
| Solta o arquivinho aqui rapidinho que a gente dá um jeitinho | três diminutivos na mesma frase                                    | Solta o PDF aqui                                                                       |
| Slay! Seu PDF ficou um arraso                                | anglicismo de meme; não diz o que aconteceu                        | Prontinho. −75% mais leve                                                              |
| Eita, deu ruim! Esse arquivo aí tá zoado kkk                 | piada com o problema da pessoa; não diz o que fazer                | Esse arquivo não é PDF. “foto-rg.jpg” é uma imagem JPG. Quer transformar em PDF antes? |
| Partiu comprimir                                             | gíria no botão principal; "Comprimir PDF" é o que a pessoa procura | Comprimir PDF                                                                          |
| Confia, é 100% seguro                                        | bordão + promessa sem prova                                        | Roda no seu aparelho. O arquivo não é enviado pra servidor nenhum.                     |
| Seu PDF tá on, pode baixar de boa, tá na mão, prontinho      | quatro expressões empilhadas                                       | Prontinho. Agora é só baixar.                                                          |
| Top demais: +1 milhão de PDFs resolvidos                     | gíria datada + número inventado                                    | 39 ferramentas de PDF em português                                                     |
| Comprima seu PDF, é fácil e simples                          | "fácil" para quem está com dificuldade soa como bronca             | Escolhe o nível ou o tamanho máximo e pronto.                                          |
| A gente tá ligado que privacidade é tudo, né? É sobre isso   | bordão; não informa nada                                           | Seu arquivo fica com você.                                                             |
| Tá de boa com os cookies?                                    | gíria em decisão de consentimento, que precisa ser clara           | A gente guarda só o essencial pro site funcionar. [Só o essencial] [Aceitar todos]     |
| Mó PDF pesadão, hein                                         | comentário sobre o arquivo da pessoa; regional                     | Arquivo grande. Pode demorar e pesar na memória.                                       |
| A gente trata seus dados de boa, conforme a LGPD             | gíria em texto legal                                               | Tratamos seus dados conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).    |
| `aria-label="Manda ver"`                                     | leitor de tela precisa de descrição neutra                         | `aria-label="Enviar arquivo"`                                                          |
| Aguenta aí que tá quase… só mais um pouquinho…               | enrola e promete tempo que não se controla                         | Comprimindo as imagens… página 8 de 12                                                 |

## 8. Conferência antes de publicar um texto

1. Dá para entender o que fazer lendo só o botão e o título?
2. A palavra-chave da página está intacta no H1, no `<title>` e na descrição?
3. Tem no máximo uma gíria marcada e um diminutivo na tela?
4. Tudo que está afirmado é verdade **nesta** ferramenta (grátis, sem cadastro, no aparelho)?
5. O erro diz o que houve, por quê e o que fazer, sem piada?
6. O `aria-label` é neutro e descreve a ação?
7. Usou os termos do glossário (mandar, baixar, aparelho, zero cadastro)?
8. Leu em voz alta? Passou no colega de 25 e na tia de 55?
9. Coube em 320 px sem cortar? (Botão com até 3 palavras; rótulo da barra com 1.)
