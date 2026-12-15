# SEO

## Arquitetura de indexação

- **SSR com TanStack Start.** O HTML chega pronto, com `<title>`, `meta description`, canonical, Open Graph, Twitter Cards, JSON-LD e todo o conteúdo editorial (H1, passo a passo, seções, FAQ, limitações, ferramentas relacionadas). Só a área interativa da ferramenta é hidratada no cliente (`ClientOnly`). O original era uma SPA que injetava meta tags via `useEffect`.
- **Uma URL por intenção de busca**, com slug em português na raiz: `/juntar-pdf`, `/comprimir-pdf`, `/pdf-para-word`, `/jpg-para-pdf`, `/ocr-pdf`, `/resumir-pdf`, `/assinar-pdf`, `/proteger-pdf`, `/pdf-para-texto` etc. São 39 páginas de ferramenta, cada uma com função real.
- **Sinônimos sem duplicar conteúdo:** `/png-para-pdf`, `/unir-pdf`, `/compactar-pdf`, `/pdf-para-png`, `/chat-pdf` e outros respondem com **301** para a página canônica (`src/tools/redirects.ts`). As URLs antigas do PDF Agora (`/converter-pdf`, `/resumir-documento`, `/extrair-dados`) também têm 301.
- **Canonical** absoluto em `https://borapdf.com.br` (`VITE_SITE_URL`). `.com` e `www` respondem 301 para o domínio principal (middleware no Worker).
- **hreflang:** só `pt-BR` e `x-default`, apontando para a própria página. Inglês e espanhol **não** são anunciados porque não existem. O original anunciava `/en/` e `/es/` inexistentes.
- **404 real** (status 404 + página útil com links), sem soft-404.

## Arquivos

| Recurso | Onde | Observação |
|---|---|---|
| `sitemap.xml` | `src/routes/sitemap[.]xml.ts` | Gerado do catálogo (`TOOLS`) e dos artigos (`POSTS`). Só URLs indexáveis; `/conta` e `/api` ficam de fora. |
| `robots.txt` | `src/routes/robots[.]txt.ts` | `Disallow: /api/` e `/conta`, com URL do sitemap. |
| `manifest.webmanifest` | `src/routes/manifest[.]webmanifest.ts` | Nome, cores e ícones da marca (PWA). |
| Open Graph | `public/brand/og-default.png` | 1200×630, gerado por `scripts/brand-assets.mts`. |
| Favicon e ícones | `public/brand/*`, `public/favicon.ico` | SVG + PNG + ICO. |

## Dados estruturados (schema.org)

| Página | Tipos |
|---|---|
| Todas | `Organization`, `WebSite` com `SearchAction` (busca em `/ferramentas?q=`) |
| Ferramenta | `WebApplication` (gratuito, BRL), `BreadcrumbList`, `FAQPage`, `HowTo` |
| Início | `FAQPage` |
| Catálogo | `BreadcrumbList`, `ItemList` |
| Artigo | `BlogPosting`, `BreadcrumbList` |
| Preços | `FAQPage` |

Valide com o [Teste de pesquisa aprimorada](https://search.google.com/test/rich-results) depois do deploy.

## Conteúdo

- Cada ferramenta tem conteúdo próprio em `src/tools/content/<id>.ts`: título até ~65 caracteres, descrição de 120–160, H1, lead, 3–5 passos, 2–3 seções com informação útil e verdadeira, 4–6 perguntas frequentes e **limitações honestas**. Nada de páginas finas ou geradas em massa.
- **Blog** (`src/content/blog.ts`, rotas `/blog` e `/blog/:slug`) com 6 tutoriais originais, ligados às ferramentas:
  - comprimir PDF para portais com limite;
  - assinatura eletrônica × digital × gov.br (Lei 14.063/2020);
  - como tarjar CPF de verdade;
  - quando a conversão PDF para Word funciona;
  - OCR e PDF pesquisável;
  - juntar PDFs no celular.
- **Linkagem interna:** menu com todas as ferramentas por categoria, rodapé completo, "Ferramentas relacionadas" em cada página, "Continuar com…" após o resultado e ferramentas citadas nos artigos.

## Desempenho (fator de ranqueamento)

Lighthouse no build de produção, rodando no runtime da Cloudflare (workerd) local, em 24/11/2026:

| Página | Perfil | Desempenho | Acessibilidade | Boas práticas | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|---|
| `/` | Mobile (4G lento simulado) | 90 | 100 | 100 | 100 | 3,1 s | 0,015 | 40 ms |
| `/comprimir-pdf` | Mobile | 87 | 100 | 100 | 100 | 3,3 s | 0,005 | 80 ms |
| `/organizar-pdf` | Mobile | 86 | 100 | 100 | 100 | 3,3 s | 0,005 | 120 ms |
| `/` | Desktop | 100 | 100 | 100 | 100 | 0,7 s | 0,022 | 0 ms |

Os detalhes e as limitações da medição estão em `TESTES_E_RESULTADOS.md`. O LCP mobile de laboratório (3,1–3,3 s) ainda **não** atinge a meta de 2,5 s. A meta de Core Web Vitals vale para dados de campo (p75), que só existirão após o lançamento.

## Plano de palavras-chave (prioridade)

1. Transacionais de alto volume: juntar pdf, comprimir pdf, pdf para word, jpg para pdf, word para pdf, dividir pdf, pdf para jpg.
2. Intenções brasileiras com cauda longa: "diminuir pdf para 1 mb", "pdf grande demais para o whatsapp", "tarjar cpf pdf", "rubricar todas as páginas pdf", "tirar senha de fatura pdf", "assinatura gov.br pdf".
3. IA: resumir pdf, chat pdf, traduzir pdf, extrair dados nota fiscal.

## Checklist pós-deploy

- [ ] Search Console: verificar o domínio (DNS), enviar `https://borapdf.com.br/sitemap.xml` e acompanhar a cobertura.
- [ ] Bing Webmaster Tools: importar do Search Console.
- [ ] Conferir que `borapdf.com` responde 301 para o `.com.br` (em produção).
- [ ] Testar resultados aprimorados (FAQ, HowTo, Breadcrumb).
- [ ] Monitorar Core Web Vitals de campo (CrUX) após 28 dias de tráfego.

## Idiomas

pt-BR é o único idioma publicado (`PUBLISHED_LOCALES` em `src/config/site.ts`). Para publicar inglês ou espanhol:

1. Traduzir o conteúdo e a interface (o conteúdo está em `src/tools/content`, `src/content` e textos dos componentes).
2. Criar rotas com prefixo (`/en/...`, `/es/...`).
3. Incluir o idioma em `PUBLISHED_LOCALES`, gerar hreflang recíproco e adicionar ao sitemap.

Nada disso deve ser anunciado antes de as páginas existirem.
