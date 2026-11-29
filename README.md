# 🧺 Minha Feira

App (PWA) para a feira do Ceagesp: recebe o pedido da família pelo WhatsApp, organiza a lista por seção, calcula o gasto e avisa a família do que foi comprado. Site estático — sem build, sem framework.

## Como usar na feira
1. **Pedidos** → cole a mensagem do WhatsApp (pode colar várias de uma vez). O app separa itens, quantidades (`2 kg de banana`, `banana x3`, `meio kilo de cebola`, `1 bandeja morango`), reconhece quem pediu e corrige erros de digitação. Confira a pré-visualização e toque em **Adicionar à lista**.
   - No Android, com o app instalado, dá para usar **Compartilhar → Minha Feira** direto no WhatsApp.
2. **Lista** → itens agrupados por seção (Frutas, Verduras, Legumes, Temperos). Toque no círculo ao comprar; `−`/`+` ajustam a quantidade; toque no nome para informar o preço ou marcar “Não encontrei”. A tela fica acesa durante o uso.
3. **Pedidos → Avisar a família** → envia no WhatsApp o resultado da feira (✅ comprado, ❌ não achei, total), da lista toda ou de cada pessoa.
4. **Finalizar feira** guarda no **Histórico**; o app passa a sugerir preço médio e a última unidade usada em cada produto.
Funciona sem internet (os dados ficam no aparelho e sincronizam quando o sinal voltar).

## Publicar
### 1. Supabase — já feito
Projeto `minha-feira` (São Paulo) criado, `supabase.sql` aplicado e URL/chave anon gravadas em `config.js`. Para recriar em outro projeto: rode o `supabase.sql` no SQL Editor e troque a URL e a chave em `config.js` (chave **anon**, nunca a `service_role`).

### 2. Vercel
1. <https://vercel.com/new> → importe este repositório (branch de produção = `main`). Framework: **Other**; o `vercel.json` já define o resto. Não precisa de variáveis de ambiente.
2. Clique **Deploy**. A cada push na `main`, a Vercel publica sozinha.

### 3. Família
Abra o site, toque em **👥 Família** e envie o link para quem for usar. O link contém um código aleatório que funciona como senha: **quem tiver o link lê e edita tudo** — não publique. Depois, instale: Android: Chrome → menu → *Instalar app*; iPhone: Safari → Compartilhar → *Adicionar à Tela de Início*. (Abra o link da família *antes* de instalar.)

## Limitações
- Sem login: a segurança é o link secreto. Para trocar de “sala”, limpe os dados do site e comece de novo.
- Edições simultâneas são mescladas (itens novos dos dois lados são mantidos), mas uma exclusão feita ao mesmo tempo que outra edição pode reaparecer.
- Preços são por unidade escolhida; a previsão usa a média do histórico na mesma unidade (sem converter kg/g).
- “Compartilhar → Minha Feira” só existe no Android; no iPhone, copie e cole.

## Desenvolvimento
Abra `index.html` por qualquer servidor estático (`python3 -m http.server`). Arquivos: `app.js` (lógica), `style.css`, `sw.js` (offline), `manifest.json`, `supabase.sql`, `build.mjs`.
