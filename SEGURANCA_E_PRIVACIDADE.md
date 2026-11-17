# Segurança e privacidade

> Este documento descreve controles **implementados e testados no código**. Não declaramos certificações (ISO 27001, SOC 2 etc.) nem "conformidade LGPD" como selo: conformidade é um processo jurídico e operacional que precisa de revisão por profissional antes do lançamento (ver a seção final).

## 1. Modelo de dados e fluxo dos arquivos

| Recurso | O arquivo sai do aparelho? | O que vai ao servidor | Retenção |
|---|---|---|---|
| Ferramentas "No seu aparelho" (juntar, dividir, comprimir, OCR, assinar, proteger, tarjar, converter para/de imagem, PDF ↔ Office local etc.) | **Não** | Nada (as bibliotecas e os modelos de OCR vêm do próprio site, sem CDN de terceiros) | — |
| Ferramentas de IA | Não. O **texto** extraído no navegador é enviado | Texto (até o limite do plano), nome do arquivo e tamanho | Conteúdo **não armazenado**. Histórico só com nome, operação e data. |
| Conversão de alta fidelidade (opcional) | Sim, para o provedor configurado | O arquivo | Não armazenado por nós. O provedor tem política própria (documente antes de ativar). |
| Conta | — | E-mail, nome | Até a exclusão da conta (botão na conta) |
| Pagamento | — | Ids e status da assinatura | Até 400 dias (eventos) ou o prazo legal |

Prova verificável para o usuário em `/sobre`: o teste do modo avião e a aba Rede do navegador.

## 2. Controles de acesso (Supabase)

- **RLS** em todas as tabelas. Cada usuário lê **só** os próprios registros (`profiles`, `documentos`, `subscriptions`, `usage_daily`, `usage_events`).
- **Privilégios por coluna:** o usuário só atualiza `profiles.nome`. Plano, créditos e assinatura ficam em tabelas sem permissão de escrita para `anon`/`authenticated`. Isso corrige a falha crítica do original, em que o usuário alterava o próprio plano.
- Tabelas internas (`checkout_sessions`, `payment_events`) ficam **sem acesso** para clientes.
- Funções de crédito (`reserve_credits`, `commit_credits`, `refund_credits`) são **SECURITY DEFINER** e executáveis **só pelo `service_role`**. O servidor só as chama depois de validar o token do usuário (`auth.getUser`).
- **Testado em Postgres real** (PGlite) em `tests/db/migrations.test.ts`:
  - usuário não altera plano nem créditos;
  - não altera outro usuário;
  - não cria assinatura;
  - não chama funções de crédito;
  - RLS isola os dados;
  - créditos são atômicos e idempotentes;
  - passes expiram.

## 3. Servidor (Cloudflare Worker)

- **Nunca confia no navegador:** o `userId` vem do token validado, o tipo de arquivo vem dos **magic bytes** (não da extensão nem do MIME) e plano e limites são consultados no banco.
- **Créditos:** reserva atômica antes da execução, confirmação após sucesso e **estorno automático** em falha. Idempotência por `requestId` impede cobrar duas vezes a mesma requisição.
- **CSRF:** rotas que alteram estado exigem `Authorization: Bearer` (não usam cookies) e recusam `Origin` diferente do host.
- **Limites de entrada:** IA até 8 MB de JSON e limite de caracteres por plano; conversão até 50 MB.
- **Webhook do Mercado Pago:**
  - HMAC-SHA256 do cabeçalho `x-signature` (manifest `id;request-id;ts`) com comparação em tempo constante e janela anti-replay de 10 minutos;
  - idempotência por chave única em `payment_events`;
  - consulta **autoritativa** à API do MP;
  - conferência do `external_reference` (gerado no servidor) e do **valor** cobrado.
- **IA:**
  - o prompt de sistema trata o documento como **dado**, não como instrução (mitiga injeção de instruções);
  - saída validada com zod;
  - páginas citadas que não foram enviadas são descartadas.
- **Segredos** só em variáveis de servidor. Variáveis `VITE_*` contêm apenas chaves públicas (anon do Supabase, ids de analytics e AdSense).
- **Cabeçalhos HTTP** (`src/server/middleware.ts`):
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`, `COOP`, HSTS (em HTTPS);
  - CSP com `frame-ancestors 'none'; base-uri 'self'; object-src 'none'`;
  - **CSP completa em modo report-only** (inclui `'wasm-unsafe-eval'`, necessário ao pdf.js, qpdf e Tesseract). Passe para modo de bloqueio depois de observar a produção.
- **Domínio canônico:** 301 para `molezapdf.com.br` (evita conteúdo duplicado e hosts não oficiais).

## 4. Navegador

- **XSS:**
  - React escapa todo o conteúdo;
  - JSON-LD serializado com `<` escapado;
  - HTML de usuário (HTML para PDF, Word para PDF via mammoth) passa por **DOMPurify** antes de virar PDF;
  - o relatório de comparação escapa todo o texto.
- **Open redirect:** o parâmetro `voltar` da conta só aceita caminhos internos.
- **Downloads:** nomes de arquivo sanitizados (caracteres de controle e de caminho removidos).
- **Memória:** limite de 500 MB por arquivo, aviso acima de 150 MB e canvases liberados a cada página.
- **Armazenamento local** só para preferências (tema, favoritos, recentes, consentimento). Nenhum conteúdo de arquivo é persistido.

## 5. Ferramentas sensíveis

- **Proteger PDF:** AES-256 (PDF 2.0 / R6) via qpdf. Testado: o arquivo exige senha, a senha errada falha e as permissões são aplicadas.
- **Desbloquear PDF:** exige a senha correta (ou remove só restrições de dono). Os Termos limitam o uso a documentos próprios ou autorizados.
- **Ocultar dados (tarja):**
  - remove de verdade o conteúdo: páginas tarjadas viram imagem sem o texto original;
  - remove metadados;
  - **verifica** depois de aplicar que os termos tarjados não aparecem no arquivo final.
- **Assinar PDF:** assinatura **visual** (eletrônica simples), comunicada com clareza. Não é assinatura digital ICP-Brasil.

## 6. Dependências

- Bibliotecas de processamento com licenças permissivas (MIT, Apache-2.0, BSD). **Evitamos AGPL** (Ghostscript, MuPDF) para não impor obrigações ao produto comercial.
- Auditoria: rode `npm audit --omit=dev` (ou `bun pm audit`) antes de cada lançamento. O resultado da última execução está em `TESTES_E_RESULTADOS.md`.

## 7. Privacidade e LGPD

- **Minimização:** a maioria das operações não coleta dado algum. A IA recebe só texto.
- **Consentimento:** analytics e anúncios só carregam após "Aceitar" no banner. O original carregava o GA4 antes do consentimento.
- **Direitos do titular:**
  - exportar dados ("Baixar meus dados" em JSON);
  - apagar histórico;
  - excluir conta (`/api/account/delete`, em cascata);
  - contato do encarregado em `BRAND.emails.privacy`.
- **Retenção:**
  - `purge_expired_data()` apaga arquivos legados do Storage após 1 h, sessões de checkout antigas e eventos após 400 dias;
  - fica agendada via `pg_cron` quando disponível.
- **Textos legais** (`/privacidade`, `/termos`, `/cookies`, em `src/content/legal.ts`): minuta honesta, alinhada ao funcionamento real.

## 8. Pendências que exigem você ou terceiros

1. **Revisão jurídica** da Política de Privacidade, dos Termos de Uso e do Aviso de Cookies (LGPD, CDC e Marco Civil), com razão social, CNPJ e encarregado (DPO) preenchidos em `src/config/brand.ts`.
2. **Lista de operadores e suas políticas de retenção** (provedor de IA escolhido, serviço de conversão, Supabase, Cloudflare, Mercado Pago, analytics) publicada na política.
3. **Registro de operações de tratamento** (ROPA) e plano de resposta a incidentes.
4. **Endurecer a CSP** (sair do modo report-only) depois de observar a produção.
5. **Monitoramento de erros** (Sentry ou similar) sem dados pessoais nos eventos.
