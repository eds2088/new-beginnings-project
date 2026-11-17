# Integrações

Todas as integrações são **opcionais** e ativadas por variáveis de ambiente. Sem elas, o site funciona com as ferramentas locais, e cada recurso dependente mostra "ainda não está ativo". Nada é simulado. O estado atual pode ser conferido em `GET /api/capabilities`, que só devolve booleanos e nomes de provedor.

> **Nunca** coloque chaves em variáveis `VITE_*`: elas vão para o navegador. Só `VITE_SUPABASE_PUBLISHABLE_KEY` (chave pública/anon) pode ser exposta.

## Resumo

| Integração | Situação no código | Variáveis | Validação feita |
|---|---|---|---|
| Supabase (Auth + Postgres) | Implementado | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Migrações e RLS testadas em Postgres real (PGlite, 9 testes). Login real **não validado** (sem projeto Supabase). |
| IA: Lovable AI Gateway (padrão, herdado do original) | Implementado | `LOVABLE_API_KEY`, `AI_MODEL` (padrão `google/gemini-2.5-flash`), `AI_PROVIDER=lovable` | Orquestração testada com provedor dublê (12 testes). Chamada real **não validada** (sem chave). |
| IA: Anthropic (Claude) | Implementado (SDK oficial) | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (padrão `claude-opus-5-5`), `ANTHROPIC_EFFORT` (padrão `medium`), `AI_PROVIDER=anthropic` | Typecheck. Chamada real **não validada**. Saída estruturada (`output_config.format`) e `fallbacks: "default"` em recusas. Para reduzir custo, `ANTHROPIC_MODEL=claude-haiku-5-5` é uma opção (decisão de produto). |
| IA: OpenAI ou compatível | Implementado | `OPENAI_API_KEY`, `OPENAI_MODEL` (obrigatório), `OPENAI_BASE_URL`, `AI_PROVIDER=openai` | Igual ao Lovable (mesmo adaptador). |
| Mercado Pago (assinaturas) | Implementado | `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | Webhook testado com dublês (8 testes: HMAC, replay, idempotência, valores, falhas). **Não validado** no sandbox do MP. |
| Conversão Office: Gotenberg (auto-hospedado) | Implementado | `OFFICE_PROVIDER=gotenberg`, `GOTENBERG_URL`, `GOTENBERG_BASIC_AUTH` (opcional) | Contrato HTTP testado com dublês. **Não validado** contra um Gotenberg real. |
| Conversão: ConvertAPI | Implementado | `OFFICE_PROVIDER=convertapi`, `CONVERTAPI_SECRET` | Contrato testado com dublês. |
| Conversão: CloudConvert | Implementado | `OFFICE_PROVIDER=cloudconvert`, `CLOUDCONVERT_API_KEY` | Contrato testado com dublês. |
| Conversão exige conta | Configurável | `OFFICE_REQUIRE_ACCOUNT` (padrão `true`) | — |
| Analytics: Plausible ou GA4 | Implementado, só após consentimento | `VITE_PLAUSIBLE_DOMAIN`, `VITE_GA4_ID` | Banner de cookies aparece só se houver algo configurado. |
| AdSense | Espaços preparados (`AdSlot`) | `VITE_ADSENSE_CLIENT`, `VITE_ADSENSE_SLOT_TOOL`, `VITE_ADSENSE_SLOT_ARTICLE` | Renderiza só com consentimento de anúncios e fora da área de trabalho. |
| Monitoramento de erros | Variável reservada | `VITE_SENTRY_DSN` | **Não implementado**: SDK não incluído (ver `ROADMAP.md`). |
| Search Console | — | Verificação por DNS (recomendado) | `sitemap.xml` pronto para envio. |
| E-mail transacional | Pelo Supabase Auth | Configurar SMTP no painel do Supabase | Confirmação de cadastro, link mágico e recuperação de senha. |
| Stripe | **Não implementado** | — | Mercado Pago cobre o mercado brasileiro. A interface `BillingStore` permite adicionar outro provedor. |
| Fila de tarefas e API comercial | **Não implementados** | — | Ver `ROADMAP.md`. |

## Supabase

1. Crie o projeto (ou conecte pelo Lovable Cloud, que preenche as variáveis).
2. Aplique as migrações em ordem: `supabase db push` ou execute os arquivos de `supabase/migrations` no SQL Editor.
3. Em *Authentication → Providers*, habilite e-mail e Google (opcional). Configure a *Site URL* e as *Redirect URLs* (`https://<domínio>/conta`).
4. Em *Authentication → SMTP*, configure um provedor de e-mail com remetente do domínio da marca.
5. Se `pg_cron` estiver disponível, a migração agenda `purge_expired_data()` a cada 15 minutos; senão, agende externamente.
6. Opcional: regenere `src/integrations/supabase/types.ts` com `supabase gen types`.

## IA

- O servidor recebe **só texto** (`pages: {page, text}[]`), nunca o arquivo. Limite por requisição de 8 MB e caracteres por plano (`PLAN_MAX_CHARS`).
- Custo: `creditCost()` em `src/lib/ai/contract.ts` cobra 1 crédito a cada 25 mil caracteres (tradução ×2, chat = 1 por pergunta). O máximo é 20 por requisição.
- Robustez: validação com zod, uma nova tentativa com correção de formato e retentativa com espera para 429/5xx. Recusas do modelo viram erro claro e o crédito é **estornado** sempre que falha.
- Antialucinação: o prompt de sistema exige usar só o documento e tratá-lo como dado (contra injeção de instruções). Páginas citadas que não estavam nos trechos enviados são removidas.

## Mercado Pago

1. Crie a aplicação em *Suas integrações* e pegue o **Access Token** (produção ou teste).
2. Configure o **Webhook** para `https://<domínio>/api/webhooks/mercadopago` com os eventos *Planos e assinaturas* (`subscription_preapproval` e `subscription_authorized_payment`). Copie a **chave secreta** para `MERCADOPAGO_WEBHOOK_SECRET`.
3. Teste com usuários de teste do MP antes de usar credenciais de produção. O roteiro está em `DEPLOY.md`.
4. Comportamento:
   - checkout cria `checkout_sessions` (id = `external_reference`) e um `preapproval` pendente; o usuário paga no `init_point`;
   - o webhook ativa o plano só depois de consultar o MP e conferir referência e valor;
   - pagamento recusado deixa a assinatura `past_due` (com 7 dias de tolerância);
   - na troca de plano, a assinatura antiga é cancelada no MP;
   - o cancelamento mantém o acesso até `current_period_end`.

## Gotenberg (recomendado para Office → PDF)

```bash
docker run --rm -p 3000:3000 gotenberg/gotenberg:8
```

Defina `OFFICE_PROVIDER=gotenberg` e `GOTENBERG_URL=https://seu-gotenberg` (proteja com autenticação básica ou rede privada). Ele cobre Word, Excel, PowerPoint, ODF e HTML → PDF. PDF → DOCX/XLSX/PPTX de alta fidelidade exige ConvertAPI ou CloudConvert; os modos locais desses conversores funcionam sempre.
