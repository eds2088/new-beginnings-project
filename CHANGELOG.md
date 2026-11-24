# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Datas no fuso de Brasília.

## [2.0.1] — 2026-11-24 — Marca definitiva BoraPDF

### Alterado
- Marca trocada de MolezaPDF (provisória) para **BoraPDF**, escolha do cliente: `src/config/brand.ts`, símbolo (documento com seta para frente), wordmark, slogan "Bora resolver seu PDF.", favicon, ícones PWA, imagem Open Graph, e-mails, `wrangler.jsonc` e documentação. Os domínios `borapdf.com.br` e `borapdf.com` continuam **não verificados** (ver `MARCA_E_DOMINIOS.md`).

### Corrigido
- O Worker de produção respondia 500 em todas as rotas (`stream is not defined`): o Rollup descartava namespaces do módulo `internal/node.mjs` do SDK da Anthropic. No bundle do servidor, esse módulo virou um stub (a chave da API é passada explicitamente, então a cadeia de credenciais automática não é usada).
- Build SSR falhava ao resolver `https` (PptxGenJS): no servidor ele aponta para `node:https`.
- `AnthropicProvider` volta a ser carregado sob demanda.
- "Continuar com…" levava também os arquivos da ferramenta anterior (a área de trabalho era reaproveitada entre rotas).
- Teste de toque do Organizar no celular usa `tap()`.

### Testes
- Suíte E2E completa rodada contra o build de produção (Worker local) e Lighthouse refeito. Ver `TESTES_E_RESULTADOS.md`.

## [2.0.0] — 2026-11-17 — PDF Agora vira BoraPDF

Reconstrução completa sobre o template Lovable TanStack Start (React 19, Vite 7, Tailwind 4, Cloudflare Workers), aproveitando e corrigindo o código do PDF Agora.

### Adicionado
- **Identidade de marca** (então provisória; ver 2.0.1): configuração central (`src/config/brand.ts`), símbolo, wordmark, paleta acessível, favicon, ícones PWA, imagem Open Graph (`scripts/brand-assets.mts`) e modo escuro.
- **Catálogo de 39 ferramentas** com página própria, conteúdo de SEO, FAQ e limitações honestas (ver `FERRAMENTAS_IMPLEMENTADAS.md`).
- **Processamento local**: pdf-lib, pdf.js, qpdf (WebAssembly, AES-256, reparo e otimização), Tesseract (OCR por/eng/spa), docx, ExcelJS, PptxGenJS, mammoth e pdfmake, todos servidos pelo próprio site.
- **Fluxo unificado** de ferramenta (enviar → configurar → processar → resultado → continuar): detecção do tipo real do arquivo, lote com ZIP, renomear saídas, Compartilhar (Web Share), "Continuar com…" sem novo upload.
- **Página inicial** com upload inteligente (operações compatíveis com o arquivo solto) e **busca por intenção** em português (local, sem IA paga); busca rápida Ctrl+K; favoritos e recentes.
- **Fluxos** (`/fluxos`): sequência de etapas com presets.
- **IA**: Resumir, Conversar com PDF (com página de referência), Extrair dados (NF-e, boleto, extrato, contrato, currículo, personalizado; XLSX/CSV/JSON), Traduzir, Reescrever e Analisar. Adaptadores Lovable AI Gateway, Anthropic e OpenAI; validação com zod; estorno de créditos em falha.
- **Contas** (Supabase): login por e-mail/senha, link mágico e Google; recuperação de senha; painel com plano, créditos, histórico sem conteúdo, exportação de dados e exclusão de conta.
- **Planos e pagamentos** Mercado Pago: assinatura mensal/anual e **passes Pix de 1 e 7 dias sem renovação automática**.
- **Conversão em servidor** por adaptadores (Gotenberg, ConvertAPI, CloudConvert), oculta enquanto não ativada.
- **SEO**: SSR, canonical, sitemap e robots dinâmicos, JSON-LD (Organization, WebSite, WebApplication, FAQPage, HowTo, BreadcrumbList, BlogPosting), 301 de sinônimos e URLs antigas, 404 real.
- **Blog** com 6 tutoriais originais; páginas Sobre (com teste de privacidade verificável), Contato, Privacidade, Termos e Cookies.
- **Segurança**: domínio canônico (.com → .com.br 301), cabeçalhos de segurança, CSP (report-only completa), banner de consentimento LGPD, AdSense preparado fora da área de trabalho.
- **Testes**: Vitest (motor, IA, cobrança, middleware), migrações em Postgres real (PGlite), E2E Playwright que inspeciona os arquivos baixados, responsividade de 320 a 1366 px, axe (WCAG 2.2 AA) e Lighthouse.
- Documentação completa (14 documentos) e `scripts/check-domains.mjs`.

### Corrigido (falhas do PDF Agora)
- **Crítico:** o usuário podia alterar o próprio plano e os créditos pelo navegador (RLS de UPDATE em todas as colunas).
- Funções de servidor processavam arquivos de outros usuários (caminho não validado com service role).
- `process-document` marcava tarefas como concluídas por temporizador, sem processar.
- "PDF para Word" entregava HTML renomeado para `.doc`; PDF para JPG devolvia só a 1ª página.
- Compressão sem redução real.
- Créditos com condição de corrida e reset no cliente.
- Webhook do Mercado Pago sem verificação de assinatura e sem idempotência; cancelamento que não cancelava no Mercado Pago.
- GA4 carregado antes do consentimento.
- hreflang para páginas em inglês e espanhol inexistentes; marca misturada (PDF Agora / ConvertDoc AI).

### Removido
- Depoimentos fictícios e selos sem comprovação ("LGPD Compliant", "Arquivos deletados em 1h").
- Integração PDF.co (a rota usada não gerava DOCX); substituída por conversão local e adaptadores.
- Arquivo corrompido `src/pages/ComprimirPdf.tsx</tsx`.
