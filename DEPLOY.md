# Deploy e lançamento

> Nada foi publicado em produção, nenhum DNS foi alterado e nenhum domínio foi registrado. Este é o roteiro para você executar.

## Requisitos

- Node 22+ e **bun** (o lockfile oficial do Lovable é `bun.lockb`; `npm install` falha por conflito de peer com o Vite 8). Use `bun install`.
- Conta Cloudflare (Workers), projeto Supabase e conta Mercado Pago (para cobrar).

## Comandos

```bash
bun install
bun run dev -- --host 127.0.0.1 --port 8080   # desenvolvimento
npx tsc --noEmit -p .                           # typecheck
npx eslint .                                    # lint
npx vitest run                                  # testes unitários e de banco
npx playwright test --project=desktop           # E2E (sobe o dev server se não houver)
npx vite build                                  # build de produção (dist/client + dist/server para Workers)
npx wrangler dev --config dist/server/wrangler.json --local --port 8090   # roda o Worker de produção localmente
```

O build copia automaticamente para `public/vendor` (fora do git) o worker do pdf.js, CMaps, núcleo e idiomas do Tesseract, qpdf.wasm e fontes Roboto (`scripts/vendor-assets.ts`).

## Opção A: Lovable (recomendado, o template é Lovable)

1. Conecte o repositório no Lovable e use a branch desta entrega.
2. Conecte o **Lovable Cloud / Supabase**, que preenche `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_*` e `SUPABASE_SERVICE_ROLE_KEY`.
3. Aplique as migrações de `supabase/migrations` (o Lovable aplica as novas automaticamente; confira no painel).
4. Em *Secrets*, configure as variáveis da tabela abaixo.
5. Publique e aponte os domínios (seção DNS).

## Opção B: Cloudflare Workers direto

```bash
npx vite build
npx wrangler deploy --config dist/server/wrangler.json
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY   # repita para cada segredo
```

Ajuste `name` em `wrangler.jsonc` (ex.: `borapdf`) antes do primeiro deploy. Variáveis `VITE_*` são embutidas **no build**: defina-as no ambiente de build (CI ou `.env.production`), não como secrets do Worker.

## Opção C: Vercel

O mesmo código gera um build para a Vercel (Nitro, preset `vercel`, função Node 22 + arquivos estáticos). A Vercel define `VERCEL=1` no build e o `vite.config.ts` troca o alvo sozinho. Localmente: `DEPLOY_TARGET=vercel npx vite build` gera `.vercel/output`.

1. Em vercel.com → **Add New → Project**, importe o repositório do GitHub. O `vercel.json` já define `bun install` e `vite build`; não mude o Framework Preset nem o Output Directory.
2. Em *Settings → Environment Variables*, cadastre as variáveis da tabela abaixo. As `VITE_*` valem no build; as demais, na função.
3. Cada push numa branch que não é a de produção gera uma **URL de preview** (protegida por login da Vercel, por padrão). Para produção, faça o merge na branch de produção e aponte os domínios em *Settings → Domains*.

Diferença em relação à Cloudflare: na Vercel, os arquivos estáticos são servidos pela CDN dela, então os cabeçalhos de segurança do middleware valem para as páginas e as rotas `/api`, mas não para `/vendor` e `/assets`.

## Variáveis de ambiente

| Variável | Onde | Obrigatória? | Para quê |
|---|---|---|---|
| `VITE_SITE_URL` | build | Recomendado | `https://borapdf.com.br` (canonical, OG, sitemap) |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | build | Para contas | Login no navegador |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Worker (secret) | Para contas, IA e pagamentos | Validação de token, créditos, assinaturas |
| `AI_PROVIDER` + `LOVABLE_API_KEY` (e `AI_MODEL`) / `ANTHROPIC_API_KEY` (e `ANTHROPIC_MODEL`, `ANTHROPIC_EFFORT`) / `OPENAI_API_KEY` + `OPENAI_MODEL` | Worker | Para IA | Ver `INTEGRACOES.md` |
| `OFFICE_PROVIDER` + `GOTENBERG_URL` / `CONVERTAPI_SECRET` / `CLOUDCONVERT_API_KEY` | Worker | Opcional | Conversão de alta fidelidade e PowerPoint para PDF |
| `OFFICE_REQUIRE_ACCOUNT` | Worker | Opcional (`true`) | Exigir conta na conversão em servidor |
| `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | Worker | Para cobrar | Assinaturas e passes |
| `CANONICAL_REDIRECT` | Worker | Opcional | `false` desativa o 301 para o domínio principal |
| `VITE_PLAUSIBLE_DOMAIN` ou `VITE_GA4_ID` | build | Opcional | Analytics (com consentimento) |
| `VITE_ADSENSE_CLIENT`, `VITE_ADSENSE_SLOT_TOOL`, `VITE_ADSENSE_SLOT_ARTICLE` | build | Opcional | Anúncios (com consentimento) |

## Domínios e DNS (Cloudflare)

1. **Verifique e registre** os domínios: `node scripts/check-domains.mjs borapdf` e depois Registro.br (`.com.br`) e um registrador `.com`. Ver `MARCA_E_DOMINIOS.md`.
2. Adicione as duas zonas na Cloudflare (troque os nameservers no Registro.br e no registrador do `.com`).
3. Em *Workers → seu Worker → Domains & Routes*, adicione **Custom Domains**: `borapdf.com.br`, `www.borapdf.com.br`, `borapdf.com` e `www.borapdf.com`.
4. O próprio Worker devolve **301** de `.com` e `www` para `https://borapdf.com.br` (mesmo caminho e query). Teste:
   ```bash
   curl -sI https://borapdf.com/juntar-pdf | grep -i location   # → https://borapdf.com.br/juntar-pdf
   ```
5. Ative *Always Use HTTPS* e HSTS (o Worker já envia o cabeçalho).
6. E-mail: configure MX e SPF/DKIM/DMARC para `contato@`, `privacidade@` e `financeiro@` (e o SMTP do Supabase Auth).

## Supabase

1. Aplique as migrações (`supabase db push` ou SQL Editor, em ordem).
2. *Auth → URL Configuration*: Site URL `https://borapdf.com.br`; Redirect URLs `https://borapdf.com.br/conta`.
3. *Auth → Providers*: e-mail (com confirmação) e Google (opcional).
4. *Auth → SMTP*: remetente do domínio.
5. Confirme que `purge_expired_data` foi agendada (`select * from cron.job`) ou agende externamente.

## Mercado Pago: roteiro de testes no sandbox (antes de produção)

1. Crie usuários de teste (vendedor e comprador) no painel de desenvolvedor.
2. Configure as credenciais **de teste** e o webhook `https://<preview>/api/webhooks/mercadopago` (eventos: assinaturas e pagamentos). Copie a chave secreta.
3. Execute e confira no banco (`subscriptions`, `payment_events`):
   - [ ] assinar Pro mensal → `active`;
   - [ ] reenviar o mesmo webhook → "duplicado", sem duplicar a assinatura;
   - [ ] webhook com assinatura HMAC inválida → 401;
   - [ ] pagamento recusado (cartão de teste de recusa) → `past_due`;
   - [ ] trocar para Empresas → assinatura antiga cancelada no MP;
   - [ ] cancelar na conta → `canceled` no MP e no banco, acesso até `current_period_end`;
   - [ ] passe 7 dias com Pix de teste → Pro por 7 dias; estorno → cancelado.
4. Só então use credenciais de produção.

## Checklist de lançamento

- [ ] Domínios verificados e registrados; busca INPI feita (classes 9 e 42).
- [ ] `src/config/brand.ts`: e-mails reais, razão social, CNPJ, cidade e redes sociais.
- [ ] Revisão jurídica de `/privacidade`, `/termos` e `/cookies`.
- [ ] Supabase em produção, migrações aplicadas, SMTP configurado.
- [ ] Provedor de IA escolhido e chave configurada (avalie o custo em `MONETIZACAO.md`).
- [ ] (Opcional) Gotenberg ou ConvertAPI configurado para Office de alta fidelidade e PowerPoint para PDF.
- [ ] Mercado Pago testado no sandbox e depois em produção.
- [ ] Search Console + sitemap enviado.
- [ ] Analytics com consentimento (Plausible recomendado por ser mais simples para a LGPD).
- [ ] Monitoramento de erros (Sentry) e alertas de custo da IA.
- [ ] Rodar a suíte completa: `npx vitest run && npx playwright test`.
- [ ] Lighthouse em produção (mobile) e Core Web Vitals após 28 dias.
- [ ] Endurecer a CSP (sair do modo report-only).

## Divulgação (sugestão)

1. Conteúdo: publicar 2 tutoriais por semana sobre as dores brasileiras (portais com limite, concursos, contratos, LGPD).
2. Comunidades: fóruns de concurseiros, grupos de contadores e MEIs (ferramentas de NF-e e boleto) e professores.
3. Prova de privacidade como mensagem: "teste no modo avião".
4. Parcerias com cursinhos e escritórios de contabilidade (plano Empresas).
