# 🧺 Minha Feira

App (PWA) para a feira do Ceagesp: recebe o pedido da família pelo WhatsApp, organiza a lista por seção, calcula o gasto e avisa a família do que foi comprado. Site estático — sem build, sem framework.

## Como usar na feira (toque em **❓ Como funciona?** no app)
1. **Família faz a lista e envia**: por mensagem no WhatsApp, ou abrindo o link da família (👥) e adicionando direto.
2. **Você junta os pedidos** na aba **Pedidos**: cole cada mensagem (pode colar várias de uma vez) e informe quem pediu. O app separa itens e quantidades (`2 kg de banana`, `banana x3`, `meio kilo de cebola`), corrige erros de digitação e **soma os itens repetidos de listas diferentes numa lista só**. Na Lista, filtre por pessoa pelos botões no topo. No Android, com o app instalado, também dá para usar **Compartilhar → Minha Feira** direto no WhatsApp.
3. **▶ Iniciar trajeto**: o relógio começa a contar.
4. **Comprando**: itens agrupados por seção; toque no círculo ao comprar (✓) ou marque “Não encontrei” (✕); **⏱ Falta muito?** mostra progresso, o que falta e o tempo estimado. Se alguém adicionar um item (ou aumentar a quantidade) enquanto você compra, aparece um **aviso amarelo no topo** e o item fica marcado como “novo”.
5. **Finalizar**: a tela pede os preços que faltam, e você escolhe se os itens não comprados ficam na lista da próxima feira.
6. **Fica salvo** no Histórico: preços, horários e duração. A próxima compra já vem com a **unidade, quantidade e último preço** de cada produto, e há o botão **↺ Repetir a última feira**.
Funciona sem internet (os dados ficam no aparelho e sincronizam quando o sinal voltar).

## Publicar
### 1. Supabase — já feito
Projeto `minha-feira` (São Paulo) criado, `supabase.sql` aplicado e URL/chave anon gravadas em `config.js`. Para recriar em outro projeto: rode o `supabase.sql` no SQL Editor e troque a URL e a chave em `config.js` (chave **anon**, nunca a `service_role`).

### 2. Vercel
1. <https://vercel.com/new> → importe este repositório (branch de produção = `main`). Framework: **Other**; o `vercel.json` já define o resto. Não precisa de variáveis de ambiente.
2. Clique **Deploy**. A cada push na `main`, a Vercel publica sozinha.

### 3. Família
Abra o site, toque em **👥 Família** e envie o link para quem for usar. O link contém um código aleatório que funciona como senha: **quem tiver o link lê e edita tudo** — não publique. Depois, instale: Android: Chrome → menu → *Instalar app*; iPhone: Safari → Compartilhar → *Adicionar à Tela de Início*. (Abra o link da família *antes* de instalar.)

## Como a previsão de tempo funciona
Cada vez que você marca um item (comprado ou “não achei”), o app registra o horário e a seção. O tempo entre duas marcações vira uma amostra do seu ritmo; pausas acima de 10 min (café, fila) e marcações em rajada (< 3 s) são ignoradas. A previsão soma, para cada item pendente, o ritmo médio da **seção dele** (frutas, verduras…), combinando as feiras anteriores com o ritmo de hoje (que pesa o dobro). Com menos de 3 amostras usa 1m30s por item. O log fica no Histórico de cada feira e sincroniza com a família.

## Limitações
- Sem login: a segurança é o link secreto. Para trocar de “sala”, limpe os dados do site e comece de novo.
- Edições simultâneas são mescladas (itens novos dos dois lados são mantidos), mas uma exclusão feita ao mesmo tempo que outra edição pode reaparecer.
- Preços são por unidade escolhida; a previsão usa a média do histórico na mesma unidade (sem converter kg/g).
- “Compartilhar → Minha Feira” só existe no Android; no iPhone, copie e cole.

## Desenvolvimento
Abra `index.html` por qualquer servidor estático (`python3 -m http.server`). Arquivos: `app.js` (lógica), `style.css`, `sw.js` (offline), `manifest.json`, `supabase.sql`, `build.mjs`.
