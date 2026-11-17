# Arquitetura

## Visão geral

```
Navegador (React 19 + TanStack Router/Start, SSR)
 ├─ Ferramentas locais ── pdf-lib · pdf.js · qpdf (WASM) · Tesseract (WASM) · docx/ExcelJS/PptxGenJS/mammoth/pdfmake
 │      (o arquivo nunca sai do aparelho; assets servidos de /vendor, sem CDN de terceiros)
 ├─ Ferramentas de IA ──── extrai texto localmente → POST /api/ai (só texto)
 └─ Conversão alta fidelidade (opcional) → POST /api/convert
                         │
Cloudflare Worker (TanStack Start server routes)
 ├─ /api/capabilities         quais integrações estão ativas (booleanos)
 ├─ /api/ai                   auth Supabase → limite do plano → reserva de crédito → provedor de IA → validação → confirma/estorna
 ├─ /api/convert              auth → crédito → adaptador (Gotenberg | ConvertAPI | CloudConvert)
 ├─ /api/billing/checkout     cria checkout_session + preapproval no Mercado Pago
 ├─ /api/billing/cancel       cancela no Mercado Pago
 ├─ /api/webhooks/mercadopago HMAC + idempotência + consulta autoritativa
 ├─ /api/account/delete       exclusão de conta (LGPD)
 └─ /sitemap.xml · /robots.txt · /manifest.webmanifest (gerados do catálogo/config)
                         │
Supabase (Postgres + Auth)
 profiles · documentos (histórico sem conteúdo) · subscriptions · checkout_sessions
 payment_events · usage_daily · usage_events · plan_limits
 RPC: reserve_credits / commit_credits / refund_credits (service_role) · my_usage · effective_plan
```

### Por que esta divisão

- **Local primeiro.** Juntar, dividir, comprimir, converter para imagem, OCR, assinar, proteger, tarjar e demais operações rodam no navegador. Isso reduz custo (não há servidor processando arquivos), elimina fila e upload e torna a promessa de privacidade **verificável**. Também permite oferecer as ferramentas sem cadastro.
- **Servidor só onde agrega:** IA, que precisa de um modelo hospedado, e conversões Office de alta fidelidade, que exigem LibreOffice ou serviço comercial. Ambos ficam atrás de adaptadores e são ocultados com transparência quando não configurados (`/api/capabilities`).
- **SSR para SEO.** O TanStack Start renderiza HTML com título, descrição, canonical, JSON-LD e o conteúdo editorial de cada ferramenta. A área interativa (que depende de APIs do navegador) é hidratada com `ClientOnly`.

## Estrutura de pastas

| Caminho | Conteúdo |
|---|---|
| `src/config/brand.ts` | **Fonte única da marca** (nome, domínios, cores, e-mails, slogan). Trocar a marca = editar este arquivo e rodar `scripts/brand-assets.mts`. |
| `src/config/site.ts` | URL canônica (`VITE_SITE_URL`), idiomas publicados e limites de arquivo. |
| `src/config/plans.ts` | Planos, preços (hipóteses) e limites, espelhando `plan_limits`. |
| `src/tools/registry.ts` | Catálogo de ferramentas (metadados leves: id/slug, categoria, tipos aceitos, palavras-chave para a busca por intenção, relacionadas). |
| `src/tools/impl/<id>.tsx` | Módulo da ferramenta (`ToolModule`): opções, validação, `run()` ou `Workspace` interativo. Carregado sob demanda via `import.meta.glob`. |
| `src/tools/content/<id>.ts` | Conteúdo de SEO da página (título, descrição, passo a passo, seções, FAQ, limitações). |
| `src/tools/redirects.ts` | Redirecionamentos 301 (URLs antigas e sinônimos). |
| `src/engine/*` | Motor **isomórfico** (sem DOM), testado no Node: pdf-lib, qpdf, intervalos, juntar, organizar, carimbos, reparo etc. |
| `src/lib/pdf/pdfjs.ts`, `src/lib/image.ts`, `src/lib/ocr*.ts` | Partes que exigem navegador (renderização, canvas, Tesseract). |
| `src/components/tool/*` | Fluxo unificado: `ToolWorkspace` (enviar → configurar → processar → resultado → continuar), `FileDropzone`, `FileList` (reordenável), `PageGrid` (miniaturas com seleção e arrastar), `ResultPanel` (download, ZIP, renomear, encadear), `AiWorkspace`. |
| `src/lib/search/intent.ts` | Busca por intenção 100% local (normalização, sinônimos, prefixos, frases típicas). |
| `src/lib/handoff.ts` | Passa arquivos entre ferramentas em memória ("Continuar com…"). |
| `src/lib/ai/*` | Contrato cliente-servidor da IA (zod), recuperação BM25 local, exportações, extração de texto. |
| `src/server/*` | Código só de servidor: provedores de IA, execução e validação, créditos, Mercado Pago, adaptadores de conversão, autenticação. |
| `src/routes/*` | Rotas de arquivo: páginas, `$toolId` (todas as ferramentas), `api/*`, `sitemap[.]xml`, `robots[.]txt`. |
| `supabase/migrations` | Migrações originais (histórico) + `20261117120000_seguranca_creditos_assinaturas.sql`. |
| `scripts/vendor-assets.ts` | Plugin do Vite que copia worker do pdf.js, CMaps, núcleo e idiomas do Tesseract, qpdf.wasm e fontes para `public/vendor`. |
| `tests/unit`, `tests/db`, `tests/e2e` | Testes do Vitest (Node), das migrações (PGlite) e E2E (Playwright, inspecionando o arquivo baixado). |

## Contrato de uma ferramenta

```ts
interface ToolModule<O> {
  defaultOptions: O;
  Options?: ComponentType<OptionsProps<O>>;          // painel de opções
  validate?(files, options): string | null;            // erro amigável
  run?(files, options, ctx): Promise<RunResult>;       // processamento (com progresso e cancelamento)
  Workspace?: ComponentType<WorkspaceProps>;            // ferramentas interativas (editor, organizar, tarjar, IA)
}
```

O `ToolWorkspace` cuida de validar o tipo real do arquivo (magic bytes, não a extensão), aplicar limites de tamanho, ler o número de páginas e detectar senha, receber arquivos de outra ferramenta, mostrar progresso e cancelamento, registrar recentes e exibir o `ResultPanel`. Ferramentas com `pipeline: true` também podem ser etapas em `/fluxos`.

## Decisões técnicas

| Decisão | Motivo |
|---|---|
| **qpdf em WebAssembly** para criptografia | pdf-lib não criptografa. O qpdf (Apache-2.0) gera AES-256 (R6) real, remove senha com a senha correta e faz otimização estrutural. Ghostscript e MuPDF foram evitados por serem AGPL. |
| **Reparo em duas etapas** | Esta build do qpdf não reconstrói a xref. O parser do pdf-lib lê objeto por objeto e recria a árvore de páginas a partir dos objetos `/Page` (`src/engine/repair.ts`). |
| **Tesseract self-hosted** | Modelos `por`, `eng` e `spa` (best_int) servidos pelo próprio site: OCR sem enviar arquivos a ninguém. |
| **Fonte Roboto embutida** | Textos gerados (números de página, marca d'água, texto para PDF) com acentos e símbolos fora da WinAnsi. |
| **Busca por intenção local** | Sem custo por consulta e sem latência. Os sinônimos cobrem o vocabulário brasileiro ("zap", "pesado", "tarjar", "rubrica"). |
| **BM25 no navegador para o chat** | Só os trechos relevantes vão à IA: custo fixo de 1 crédito por pergunta e referência de página verificável. |
| **Créditos em Postgres** (UPDATE condicional) | Atômico sob concorrência, idempotente por `request_id` e com estorno automático em falha. |
| **Adaptadores por variável de ambiente** | Trocar Lovable AI por Anthropic ou OpenAI, ou Gotenberg por ConvertAPI, sem mudar código. |

## Desempenho

- Code splitting por ferramenta (cada `impl/<id>.tsx` é um chunk) e bibliotecas pesadas (pdf.js, Tesseract, ExcelJS, pdfmake) importadas sob demanda.
- Miniaturas renderizadas só quando entram na tela (IntersectionObserver) e cache por arquivo.
- Laços pesados liberam canvas a cada página (`releaseCanvas`) para não estourar a memória no celular. O pdf.js e o Tesseract rodam em Web Workers próprios.
- Fontes da interface self-hosted (Inter e Bricolage Grotesque, subconjunto latino, `font-display: swap`).
- Medições: ver `TESTES_E_RESULTADOS.md`.
