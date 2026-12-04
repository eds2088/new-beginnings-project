# BoraPDF — Bora resolver seu PDF.

Plataforma brasileira de ferramentas de PDF: juntar, dividir, organizar, comprimir, converter, editar, assinar, proteger, tarjar dados, OCR e inteligência artificial, em português e pensada primeiro para o celular. **A maioria das ferramentas roda no navegador: o arquivo não sai do aparelho.**

> Evolução completa do antigo **PDF Agora** (ver `AUDITORIA_INICIAL.md`). Marca definida: **BoraPDF** (escolha do cliente, 3º no ranking da pesquisa). Os domínios `.com.br` e `.com` ainda **não** foram verificados (ver `MARCA_E_DOMINIOS.md`). Trocar a marca = editar `src/config/brand.ts`.

## Destaques

- **39 ferramentas** com página, conteúdo de SEO e função real (`FERRAMENTAS_IMPLEMENTADAS.md`).
- **Local primeiro:** pdf-lib, pdf.js, qpdf (AES-256) e Tesseract (OCR em português) em WebAssembly, servidos pelo próprio site.
- **Grátis e sem cadastro** nas ferramentas locais. Conta só para IA e planos.
- **Busca por intenção:** "meu PDF está grande demais para o WhatsApp" leva a Comprimir PDF.
- **Upload inteligente na página inicial:** solte o arquivo e veja só as operações compatíveis.
- **Fluxos:** resultado de uma ferramenta segue para a próxima sem novo upload; `/fluxos` monta sequências (juntar → numerar → comprimir → proteger).
- **IA com controle de custo e sem invenção:** só texto vai ao provedor; respostas validadas; páginas citadas conferidas; créditos estornados em falha.
- **Pagamentos Mercado Pago reescritos com segurança:** webhook com HMAC e idempotência, cancelamento real, passes Pix sem renovação.
- **SSR + SEO:** canonical, sitemap, JSON-LD (FAQ, HowTo, Breadcrumb), 301 de URLs antigas, 404 real.

## Começando

```bash
bun install                                   # use bun (lockfile oficial); npm install falha por peer deps
bun run dev -- --host 127.0.0.1 --port 8080
```

Sem nenhuma variável de ambiente, o site funciona com todas as ferramentas locais. Contas, IA, pagamentos e conversão em servidor aparecem como "em ativação". Para ativar, veja `INTEGRACOES.md` e `DEPLOY.md`.

## Qualidade

```bash
npx tsc --noEmit -p .        # tipos
npx eslint .                 # lint
npx vitest run               # unitários + banco (PGlite)
npx playwright test          # E2E: envia arquivos, baixa o resultado e inspeciona o conteúdo
npx vite build               # build de produção (Cloudflare Workers)
```

Resultados da última execução: `TESTES_E_RESULTADOS.md`.

## Documentação

| Documento | Conteúdo |
|---|---|
| `AUDITORIA_INICIAL.md` | Análise do código original, falhas e o que foi corrigido |
| `MARCA_E_DOMINIOS.md` | Pesquisa de 24 nomes, escolha, riscos, identidade visual e domínios |
| `BENCHMARK_CONCORRENTES.md` | iLovePDF, Smallpdf, PDF24, Adobe, PDF2Go, Sejda, Soda e outros; 33 oportunidades |
| `ARQUITETURA.md` | Visão técnica, estrutura de pastas e decisões |
| `FERRAMENTAS_IMPLEMENTADAS.md` | Situação real de cada ferramenta |
| `INTEGRACOES.md` | Supabase, IA, Mercado Pago, conversão, analytics e AdSense |
| `MONETIZACAO.md` | Planos, passes, custos de IA e publicidade |
| `SEO.md` | Indexação, dados estruturados, conteúdo e desempenho |
| `SEGURANCA_E_PRIVACIDADE.md` | Controles implementados, LGPD e pendências |
| `TESTES_E_RESULTADOS.md` | Comandos executados e resultados |
| `DEPLOY.md` | Deploy, DNS, Mercado Pago (sandbox) e checklist de lançamento |
| `ROADMAP.md` | Próximos passos |
| `CHANGELOG.md` | Histórico de mudanças |

## Stack

React 19 · TanStack Start/Router (SSR) · Vite 7 · Tailwind 4 · shadcn/Radix · Cloudflare Workers · Supabase · pdf-lib · pdf.js · qpdf (WASM) · Tesseract.js · docx · ExcelJS · PptxGenJS · mammoth · pdfmake · Vitest · PGlite · Playwright.
