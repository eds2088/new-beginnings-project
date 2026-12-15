# Retomada do redesign "Palco" (pausado em 15/12/2026)

Estado: direção de design aprovada pelo painel e documentada (`DESIGN_SYSTEM.md`, `VOZ.md`). **A implementação ainda não começou**: nenhum arquivo de código foi alterado.

## Descobertas que mudam a implementação

1. **Sem testid duplicado no DOM.** O Playwright roda em modo estrito, então `download`, `download-zip` e `run` existem uma vez só. Um hook `useMediaQuery("(min-width: 768px)")` decide onde ficam: na barra de ação inferior (celular) ou dentro do palco (desktop). O workspace já é `ClientOnly`. O projeto mobile do Playwright (Pixel 7, 412 px) clica em `run` e `download` na barra.
2. **Barra inferior via portal.** Um `DockProvider` no `__root` guarda só o modo (`nav` ou `action`) e o elemento de destino. `<Dock>` mostra a navegação ou um destino vazio. O `ToolWorkspace` pede `action` num effect e renderiza com `createPortal`. Nada de ReactNode em estado de contexto, que causa re-render em laço.
3. **Ferramentas com área própria já têm barra grudada embaixo** (`sticky bottom-3` com `data-testid="run"`):
   - `assinar-pdf.tsx:543`
   - `editar-pdf.tsx:1170` (e uma barra no topo em `:929`)
   - `organizar-pdf.tsx:636`
   - `preencher-formulario.tsx:526`
   - `ocultar-dados.tsx:958`

   No estado 2 elas escondem o dock. Um campo opcional `setDockAction?` em `WorkspaceProps` permite migrá-las depois.

4. **Textos que os testes procuram.** Ao mudar estes textos, atualize os testes junto, sem enfraquecer o que eles verificam:
   - "PDF comprimido: N% menor", "Não deu para ficar abaixo de", "já estava otimizado" e "menor tamanho alcançado foi" (vêm de `comprimir-pdf.tsx`).
   - O `data-testid="result-stats"` precisa existir.
   - O botão de tema precisa ter nome acessível que case com `/Tema:/`.
   - O placeholder da busca Ctrl+K precisa casar com `/WhatsApp/`.
   - Seletores usados: `radio` com nome `/^Recomendado/`, `getByTitle(<nome do arquivo>)` e `chain-<id>`.

## Ordem de trabalho

1. `bun add @fontsource-variable/geist @fontsource-variable/geist-mono` (versões publicadas há mais de 2 semanas) e `bun remove @fontsource-variable/inter`.
2. `src/styles.css`:
   - tokens das seções 2.2 a 2.4 e imports da seção 3;
   - keyframes e reduced-motion da seção 8;
   - classes das seções 9, 10.6, 10.8 e 10.11;
   - `.container-page` com 1120 px, `scroll-padding-bottom` e `.pb-dock`.
3. `__root.tsx`: preload de Geist e Bricolage e as duas `theme-color`. `router.tsx`: `defaultViewTransition: true`.
4. Marca: em `brand.ts`, `primary` vira `#006D42`, entra `electric` `#1FF193` e `paper` vira `#F8FAFC`. Depois `Logo.tsx`, e `node --experimental-strip-types scripts/brand-assets.mts` (conferir as imagens geradas).
5. Primitivos:
   - `button` (variantes `cta` e `inverse`, tamanho `xs`), `badge`, `card`, `input`, `sheet`/`dialog`, `sonner`;
   - `CATEGORY_TONE` + `ToolIcon` + `ToolCard`.
6. `StepIndicator` e `useMediaQuery`. Depois `FileDropzone`, `ProgressPanel` e `ResultPanel`.
7. `DockProvider`/`Dock`, `SiteHeader`, `SiteFooter`, `ThemeToggle`, `SearchDialog`/`CommandSearch` e `CookieBanner`.
8. `ToolPage` e `ToolWorkspace`: palco com `phase` → 3 passos, View Transitions e portal da barra de ação.
9. Verificação:
   - `tsc`, `eslint` e `vitest` (417/417);
   - dev server com `VITE_CACHE_DIR=node_modules/.vite-fundacao npx vite dev --port 8180`;
   - E2E: `site`, `comprimir`, `juntar`, `organizar` e `assinar`;
   - capturas em 390 e 1440 px, claro e escuro, e 320 px.
10. Depois da fundação:

- telas: home, catálogo, preços, conta, fluxos, blog e legais;
- textos das 39 ferramentas (`src/tools/content`, `src/tools/impl`, `registry.ts`) no tom do `VOZ.md`;
- suíte completa, Lighthouse e publicação na Vercel (pedida pelo usuário ao final).
