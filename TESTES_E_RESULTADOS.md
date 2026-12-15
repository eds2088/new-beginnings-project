# Testes e resultados

Última execução completa: **24/11/2026**, na branch `ccr-41e97162-a7v0no`, num contêiner Linux com 4 núcleos, Node 22 e Chromium do Playwright.
Todos os números abaixo saíram de comandos rodados de fato. Onde algo **não** foi testado, está escrito.

## Resumo

| Verificação | Comando | Resultado |
|---|---|---|
| Tipos | `npx tsc --noEmit -p .` | 0 erros |
| Lint | `npx eslint .` | 0 erros (72 avisos de estilo, a maioria `react-refresh/only-export-components`) |
| Unitários + banco | `npx vitest run` | **417/417** em 35 arquivos |
| Build de produção | `npx vite build` | ok (cliente + Worker da Cloudflare) |
| Worker de produção local | `npx wrangler dev --config dist/server/wrangler.json --local` | `/`, ferramentas, `/sitemap.xml`, `/robots.txt` e `/api/capabilities` → 200; página inexistente → 404; `/converter-pdf` → 301; `Host: borapdf.com` → 301 para `https://borapdf.com.br/...` com caminho e query |
| E2E (Playwright) **contra o build de produção** | `E2E_BASE_URL=http://127.0.0.1:8090 npx playwright test --workers 2 --retries 1` | **204 aprovados, 1 pulado, 1 falha**. A falha foi corrigida em seguida e o teste passou 4 vezes em 4 (ver "Problemas achados") |
| Acessibilidade (axe, WCAG 2.2 AA) | dentro de `tests/e2e/site.spec.ts` | nenhuma violação séria ou crítica nas páginas verificadas |
| Responsividade | `site.spec.ts` | nenhuma página com rolagem horizontal de 320 a 1366 px |
| Lighthouse | ver abaixo | Mobile 86–90, Desktop 100; Acessibilidade, Boas práticas e SEO 100 |

## Testes unitários e de banco (Vitest)

Rodam no Node com os mesmos motores do navegador (pdf-lib, pdf.js, qpdf em WASM, ExcelJS, docx etc.). **Cada teste abre o arquivo gerado e confere o conteúdo**: texto por página, ordem, tamanho, rotação, criptografia, metadados, células da planilha, parágrafos do DOCX.

| Área | Arquivos | Testes |
|---|---|---|
| Motor de PDF (`src/engine/__tests__`) | 28 | 369 |
| Busca por intenção | 1 | 16 |
| IA (orquestração, validação, estorno de créditos, exportação, recuperação de trechos) | 3 | 19 |
| Cobrança (webhook Mercado Pago: HMAC, replay, idempotência, valor, passes) | 1 | 9 |
| Conversão em servidor (adaptadores) | 1 | 4 |
| Middleware (301 canônico, cabeçalhos de segurança) | 1 | 4 |
| Migrações em Postgres real (PGlite): RLS, créditos atômicos, planos, passes | 1 | 10 |
| **Total** | **35** (+ 1 arquivo de apoio) | **417** |

Destaques do que é verificado:
- **Tarjar dados**: o texto tarjado **some do arquivo** (não é só um retângulo preto por cima). O teste extrai o texto do PDF resultante e confirma que o CPF não está mais lá.
- **Proteger/Desbloquear**: AES-256 real via qpdf. O arquivo não abre sem a senha e abre com ela.
- **Comprimir**: redução real em PDF com fotos. PDF só com texto devolve o original com aviso, sem fingir redução.
- **Créditos**: reserva, confirmação e estorno atômicos. Duas reservas simultâneas não passam do limite. O usuário não consegue alterar o próprio plano (RLS).

## E2E (Playwright)

35 arquivos de especificação, **206 execuções** (167 no perfil desktop 1366×900 e 39 no perfil celular Pixel 7, marcadas `@mobile`).
Os testes abrem a página real, enviam arquivos, clicam como um usuário, **baixam o resultado e inspecionam o arquivo** (páginas, texto, imagens, células, criptografia), não apenas a mensagem na tela.

Cobertura: as 32 ferramentas locais, o fluxo "Continuar com…", upload inteligente da página inicial, busca por intenção, busca rápida, tema escuro sem piscar, SEO renderizado no servidor (título, descrição, canonical, H1 único), sitemap/robots, 404 e 301, avisos honestos das ferramentas não configuradas (IA e servidor), responsividade e axe.

Pulado (1): o teste de toque longo do Organizar no perfil desktop, que só faz sentido com tela de toque e roda no perfil celular.

### Problemas achados pela suíte no build de produção (e corrigidos)

1. **Worker respondia 500 em todas as rotas** (`stream is not defined`). O empacotador descartava parte de um módulo interno do SDK da Anthropic. Corrigido em `vite.config.ts`.
2. **"Continuar com…" levava os arquivos da ferramenta anterior.** Juntar → Comprimir mostrava os 2 PDFs originais mais o resultado. O componente da área de trabalho era reaproveitado entre rotas. Corrigido com `key={def.id}`. O problema não aparecia no servidor de desenvolvimento.
3. **Teste de toque no Organizar (celular)**: um clique de mouse logo após toques simulados via CDP às vezes era descartado pelo Chrome. O teste agora usa `tap()`, como no celular de verdade, e passou 4 vezes em 4.

### Instabilidade conhecida sob carga

Com 3 ou 4 processos paralelos neste contêiner de 4 núcleos, 1 a 4 testes pesados (Organizar e Comprimir, que rodam qpdf, pdf.js e renderização de miniaturas ao mesmo tempo) ocasionalmente estouram o tempo ou perdem um evento de download. Um teste do Organizar ("adiciona outro PDF depois e reordena arrastando") falhou 2 vezes em cerca de 30 repetições: o segundo "Desfazer" não removeu o arquivo adicionado. A causa **não foi identificada**. Com 2 processos, a suíte completa passou. Recomendação: rodar com `--workers 2` em CI e investigar o histórico de desfazer do Organizar com rastreamento (`--trace on`).

## Lighthouse (build de produção no runtime local da Cloudflare)

`lighthouse` 12, Chromium headless, 24/11/2026. O perfil mobile simula 4G lento e CPU 4× mais lenta.

| Página | Perfil | Desempenho | Acessibilidade | Boas práticas | SEO | FCP | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|---|---|
| `/` | Mobile | 90 | 100 | 100 | 100 | 2,5 s | 3,1 s | 0,015 | 40 ms |
| `/comprimir-pdf` | Mobile | 87 | 100 | 100 | 100 | 2,8 s | 3,3 s | 0,005 | 80 ms |
| `/organizar-pdf` | Mobile | 86 | 100 | 100 | 100 | 2,8 s | 3,3 s | 0,005 | 120 ms |
| `/` | Desktop | 100 | 100 | 100 | 100 | 0,6 s | 0,7 s | 0,022 | 0 ms |

**Meta de LCP < 2,5 s no mobile: não atingida no laboratório** (3,1–3,3 s). CLS e TBT estão dentro da meta. Medição local tem limitações: sem CDN, sem cache de borda e com CPU compartilhada com outros processos. Os números reais (dados de campo, p75) só existirão após o lançamento. Próximos passos estão em `ROADMAP.md` (CSS crítico inline e carregamento sob demanda do menu móvel).

## O que NÃO foi testado de ponta a ponta

| Item | Por quê | O que foi feito no lugar |
|---|---|---|
| Ferramentas de IA (6) com provedor real | Sem chave de API no ambiente | Orquestração, validação com zod, rejeição de páginas inventadas e estorno testados com provedor simulado (`run.test.ts`). A interface mostra "em ativação". |
| Mercado Pago real (sandbox) | Sem credenciais | Webhook, assinatura HMAC, idempotência e conferência de valor testados com dublês de rede. O roteiro de sandbox está em `DEPLOY.md`. |
| Conversão em servidor (Gotenberg/ConvertAPI/CloudConvert) e PowerPoint para PDF | Sem serviço configurado | Adaptadores testados com respostas simuladas. O E2E confirma que a ferramenta avisa que não está ativa. |
| Login (Supabase Auth) | Sem projeto Supabase | Esquema, RLS e funções testados em Postgres real (PGlite) com um stub de `auth`. |
| Domínios (`borapdf.com.br`, `borapdf.com`) | Rede do ambiente bloqueada para Registro.br/RDAP | `scripts/check-domains.mjs` para rodar no seu computador. |
| Safari/iOS e Firefox | Só o Chromium está instalado | Recomendado testar manualmente antes do lançamento (principalmente OCR e arrastar no iPhone). |
| Revisão independente final do código das ferramentas | A etapa de revisão do workflow foi interrompida por limite de uso | Testes de saída cobrem o comportamento. Uma revisão de código humana é recomendada. |

## Como reproduzir

```bash
bun install
npx tsc --noEmit -p . && npx eslint . && npx vitest run
npx vite build
npx wrangler dev --config dist/server/wrangler.json --ip 127.0.0.1 --port 8090 --local &
E2E_BASE_URL=http://127.0.0.1:8090 npx playwright test --workers 2
npx lighthouse http://127.0.0.1:8090/ --chrome-flags="--headless=new"
```

Sem `E2E_BASE_URL`, o Playwright sobe o servidor de desenvolvimento (`vite dev`) sozinho.
