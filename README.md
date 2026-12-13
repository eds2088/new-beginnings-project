# 🧺 Minha Feira

App (PWA) para a feira do Ceagesp: recebe o pedido da família pelo WhatsApp, organiza a lista por seção, calcula o gasto e avisa a família do que foi comprado. Site estático — sem build, sem framework.

## Como usar na feira (toque em **❓ Como funciona?** no app)
**Entrada:** o app do comprador pede login e senha (ver “Login” abaixo). A família **não** passa por essa tela: ela usa só o link de pedido.

1. **Família monta o pedido** no **link de pedido** (👥 Família → *Enviar no WhatsApp*). Cada pessoa abre o link, escreve o nome e toca nos **ícones dos produtos** (abas Mais pedidos / Frutas / Verduras / Legumes / Temperos); `−` e `+` ajustam a quantidade, e “Outro item” aceita texto livre. **↺ Repetir pedido anterior** carrega o último pedido para ajustar. Depois de enviar, **✏️ Editar este pedido** permite mudar ou cancelar: a lista de quem compra é atualizada com aviso (o que já foi comprado não muda). Ela só envia pedidos: **não vê nem edita a sua lista**.
2. **O pedido chega ao seu celular** na hora, com um **aviso amarelo no topo** (“📥 Maria enviou 4 itens”), o nome de quem pediu e os itens marcados como “novo”. Pedidos que chegam por WhatsApp também valem: na aba **Pedidos**, cole a mensagem e informe quem pediu (no Android, com o app instalado, dá para usar **Compartilhar → Minha Feira**).
3. **Vários pedidos viram uma lista só**: itens repetidos são somados e mostram quem pediu. Na Lista, filtre por pessoa pelos botões do topo.
4. **▶ Iniciar trajeto**: o relógio começa a contar.
4b. **A família acompanha** no próprio link de pedido: se a feira já começou, quanto falta, a hora prevista de término e a situação dos itens dela (comprado / não achou). Quando você finaliza, aparece “✅ Terminou às 10:42 — está voltando!”. Ela vê só esse resumo, nunca a lista completa, preços ou histórico.
5. **Para quem**: ao adicionar um item, o app pergunta “Para quem é?” (🙋 Eu, as pessoas que pediram ou ＋ nome); dá para mudar depois no item (e na feira fechada). Se era só seu e você toca em outra pessoa, o item passa para ela; para dividir, marque as duas. Item de duas ou mais pessoas mostra **“Quanto de cada um”**: ex.: 1,5 kg de tomate → Karen 1 kg, Yuki 0,5 kg; o valor e a economia de cada um seguem essa quantidade (“Dividir igual” volta ao meio a meio).
5b. **Comprando**: itens por seção; o **✏️** de cada item abre um comentário (ex.: “tá caro”, “tá feio, não vou comprar”), que a família vê no link dela e que vai junto no aviso pelo WhatsApp; toque no círculo ao comprar (✓) ou marque “Não encontrei” (✕); **⏱ Falta muito?** mostra progresso, o que falta e o tempo estimado. Se chegar item novo (ou a quantidade subir) enquanto você compra, o aviso aparece de novo.
6. **Finalizar**: a tela pede os preços que faltam, e você escolhe se os itens não comprados ficam para a próxima feira.
7. **Fica salvo** no Histórico: preços, horários e duração. A próxima compra já vem com **unidade, quantidade e último preço** de cada produto, e há o botão **↺ Repetir a última feira**.
Funciona sem internet (os dados ficam no aparelho e sincronizam quando o sinal voltar).

## Economia vs Oba Hortifruti
Cada item comprado é comparado com o produto mais parecido do **Oba Hortifruti** (Carrefour como reserva; o Pão de Açúcar bloqueia consultas automáticas). A busca roda na Edge Function `precos` do Supabase (`supabase/functions/precos`), que guarda os preços por 3 dias.
- O app converte a unidade (ex.: banana em dúzia ↔ Oba vende por kg com peso médio de 0,13 kg/unidade). Quando a conversão é um palpite (saco, caixa, bandeja, maço, ou “unidade” × embalagem), aparece **⚠️ confira a unidade**; produto diferente aparece como **parecido**. Em **ajustar** dá para mudar “1 bandeja = X embalagens/kg da loja”, trocar por outro produto ou **não comparar**.
- Economia aparece na barra da Lista (compra atual), no Histórico (geral, por feira e **por pessoa**) e para a família no link de pedido.
- Em **Histórico → Ver e editar itens** dá para mudar preço e **para quem** foi cada item mesmo com a feira fechada; os totais por pessoa se recalculam e a família vê o valor atualizado.

## Seus dados estão seguros
- A lista fica no aparelho **e** no Supabase. Toda gravação guarda uma **cópia de segurança automática** no banco (tabela `feira_backups`, até 300 versões por lista); dá para voltar a qualquer versão.
- Atualizações do site **não apagam** dados: campos novos são acrescentados e os antigos são mantidos.
- Além disso, **Histórico → Baixar backup** gera um arquivo com tudo.

## Login
A senha **não** está no código: só um código embaralhado (hash) em `AUTH_HASH`, no `app.js`. Para trocar: `node hash.mjs <login> <senha>`, cole o resultado em `AUTH_HASH` e publique. **Atenção:** é uma trava de tela. Ela impede o acesso casual (ex.: alguém pega o seu celular), mas não é segurança forte: como o repositório é público, quem quiser consegue descobrir uma senha simples testando palavras. Escolha uma senha longa e única, e lembre que a lista em si só pode ser lida por quem tem o link secreto da sala.

## Publicar
### 1. Supabase — já feito
Projeto `minha-feira` (São Paulo) criado, `supabase.sql` aplicado e URL/chave anon gravadas em `config.js`. Para recriar em outro projeto: rode o `supabase.sql` no SQL Editor e troque a URL e a chave em `config.js` (chave **anon**, nunca a `service_role`).

### 2. Vercel
1. <https://vercel.com/new> → importe este repositório (branch de produção = `main`). Framework: **Other**; o `vercel.json` já define o resto. Não precisa de variáveis de ambiente.
2. Clique **Deploy**. A cada push na `main`, a Vercel publica sozinha.

### 3. Família
Abra o app, toque em **👥 Família → Enviar no WhatsApp** e mande o link de pedido. Ele só permite enviar pedidos. O botão *Copiar link de acesso total* serve só para abrir a lista em outro celular **seu** (e pede login); esse link dá acesso total, não envie para a família. Depois, instale: Android: Chrome → menu → *Instalar app*; iPhone: Safari → Compartilhar → *Adicionar à Tela de Início*. (Abra o link da família *antes* de instalar.)

## Como a previsão de tempo funciona
Cada vez que você marca um item (comprado ou “não achei”), o app registra o horário e a seção. O tempo entre duas marcações vira uma amostra do seu ritmo; pausas acima de 10 min (café, fila) e marcações em rajada (< 3 s) são ignoradas. A previsão soma, para cada item pendente, o ritmo médio da **seção dele** (frutas, verduras…), combinando as feiras anteriores com o ritmo de hoje (que pesa o dobro). Com menos de 3 amostras usa 1m30s por item. O log fica no Histórico de cada feira e sincroniza com a família.

## Limitações
- O Supabase gratuito **pausa o projeto após ~1 semana sem uso**; o app passa a mostrar “Sem conexão”. Reative em supabase.com (botão *Restore*); os dados são mantidos.
- Sem login: a segurança é o link secreto. Para trocar de “sala”, limpe os dados do site e comece de novo.
- Edições simultâneas são mescladas (itens novos dos dois lados são mantidos), mas uma exclusão feita ao mesmo tempo que outra edição pode reaparecer.
- Preços são por unidade escolhida; a previsão usa a média do histórico na mesma unidade (sem converter kg/g).
- “Compartilhar → Minha Feira” só existe no Android; no iPhone, copie e cole.

## Desenvolvimento
Abra `index.html` por qualquer servidor estático (`python3 -m http.server`). Arquivos: `app.js` (lógica), `style.css`, `sw.js` (offline), `manifest.json`, `supabase.sql`, `build.mjs`.
