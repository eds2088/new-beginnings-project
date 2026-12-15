# BoraPDF — Design System "Palco"

Especificação definitiva do redesenho. Quem implementa segue este documento sem precisar perguntar nada. Onde houver dúvida entre este texto e um mock, vale este texto.

- Voz e textos: `docs/design/VOZ.md`.
- Mocks de referência (HTML estático, fora do repositório): `mock-home.html` e `mock-tool.html`, com capturas em 320, 390, 768 e 1440 px, claro e escuro.
- Stack alvo: React 19, TanStack Start, Tailwind 4 (`@theme inline`), shadcn/Radix, lucide-react. Nada de biblioteca nova de animação ou de UI.

## Índice

1. Conceito
2. Tokens (claro e escuro)
3. Fontes
4. Escala tipográfica
5. Raios, espaçamento e grade
6. Elevação
7. Gradientes e efeitos
8. Movimento
9. Classes utilitárias
10. Componentes
11. Layout por tela
12. Responsividade
13. Checklist de acessibilidade e performance
14. Marca: o que muda e o que não muda
15. Migração do código atual

---

## 1. Conceito

**Palco.** Cada tela tem uma única superfície elevada, o palco, onde a tarefa acontece do começo ao fim: manda o arquivo, ajusta, baixa. Tudo o que não é o palco fica calmo, plano e legível. A sensação de "site de ponta" vem de quatro coisas, nesta ordem:

1. **Uma ação óbvia por tela.** Só existe um botão verde-elétrico visível por vez. Ele tem um "degrau" de 3 px embaixo e afunda quando tocado. É o único elemento do site com esse tratamento.
2. **Três passos sempre à vista.** `Manda → Ajusta → Baixa` aparece no topo do palco em todas as ferramentas. A linha que liga os números é a própria barra de progresso.
3. **Fluidez de verdade.** O palco não troca de página entre os estados: ele se transforma (View Transitions), e a barra de ação do celular acompanha. Movimento só com `transform` e `opacity`.
4. **Luz com parcimônia.** Um brilho verde atrás do topo da página (aurora), uma borda luminosa só no palco vazio e no resultado. Nada de vidro, blur ou degradê espalhado.

Regras que decidem empates:

- Clareza vence estilo. Se um efeito atrapalha a leitura ou o toque, sai o efeito.
- Verde-elétrico é sinal de "a ação é aqui". Não é decoração. Texto verde usa o verde-fundo, nunca o elétrico (no tema claro).
- Amarelo-ipê é sotaque de marca: no máximo um uso por dobra (a palavra "Bora", o selo "É essa", a dobra da folha do logo).
- Cor de categoria só no ícone e no fundo do ícone. Nunca em botão, borda de cartão ou texto corrido.
- Só se afirma o que é verdade: "grátis", "zero cadastro" e "não sai do seu aparelho" (este último apenas em ferramenta local). Sem depoimento, contagem de usuários, selo ou certificação inventados.

---

## 2. Tokens

Todos os valores em `oklch`, todos dentro do gamut sRGB. Os nomes semânticos existentes foram mantidos; os novos estão marcados com `novo`. Substituir os blocos `:root` e `.dark` de `src/styles.css` pelos abaixo e acrescentar as linhas indicadas ao `@theme inline`.

### 2.1 Mudanças de significado (ler antes de colar)

| Token                | Antes                               | Agora                                                              | Por quê                                                                                                                                                                                       |
| -------------------- | ----------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--primary`          | verde-mata `#0B7A55`, usado em tudo | verde-fundo `#006D42` no claro, verde-elétrico `#2CF697` no escuro | continua sendo o verde legível de texto, ícone, anel de foco e preenchimento dos primitivos (switch, slider, radio, progress). `text-primary` e `bg-primary` seguem AA sem mexer nos 112 usos |
| `--cta` (novo)       | —                                   | verde-elétrico `#1FF193` (claro) / `#2CF697` (escuro)              | o botão da ação principal. Texto sempre azul-noite                                                                                                                                            |
| `--accent`           | amarelo-ipê                         | superfície neutra de hover                                         | é a convenção do shadcn; 33 dos 42 usos de `bg-accent` estão em primitivos (`src/components/ui`) que esperam um hover neutro                                                                  |
| `--highlight` (novo) | —                                   | amarelo-ipê `#FFC23A`                                              | o amarelo passa a morar aqui                                                                                                                                                                  |
| `--radius`           | `0.75rem`                           | `1rem`                                                             | toda a escala `rounded-*` ganha 4 px (ver seção 5)                                                                                                                                            |
| `--brand-paper`      | `#FFFDF7` (quente)                  | `#F8FAFC` (frio)                                                   | o papel acompanha o azul-noite; branco puro fica só nos cartões                                                                                                                               |

### 2.2 Bloco `:root` (tema claro)

```css
:root {
  color-scheme: light;

  /* marca */
  --brand-green: oklch(0.845 0.2 156); /* #1FF193 verde-bora (elétrico) */
  --brand-green-deep: oklch(0.47 0.11 158); /* #006D42 verde-fundo (texto) — novo */
  --brand-yellow: oklch(0.848 0.157 82.7); /* #FFC23A amarelo-ipê (igual ao atual) */
  --brand-ink: oklch(0.221 0.039 258.3); /* #0F1B2D azul-noite (igual ao atual) */
  --brand-coral: oklch(0.662 0.193 21.7); /* igual ao atual */
  --brand-paper: oklch(0.984 0.004 258); /* #F8FAFC */

  /* semânticos (shadcn) */
  --background: var(--brand-paper);
  --foreground: var(--brand-ink);
  --card: oklch(1 0 0);
  --card-foreground: var(--brand-ink);
  --popover: oklch(1 0 0);
  --popover-foreground: var(--brand-ink);
  --primary: var(--brand-green-deep);
  --primary-foreground: oklch(1 0 0);
  --primary-soft: oklch(0.955 0.045 157); /* #D9FAE4 — novo */
  --primary-soft-foreground: oklch(0.34 0.08 158); /* #004427 — novo */
  --primary-wash: oklch(0.98 0.018 157); /* #EFFCF4 — novo */
  --secondary: oklch(0.955 0.008 258); /* #EDF0F6 */
  --secondary-foreground: var(--brand-ink);
  --muted: oklch(0.966 0.006 258); /* #F1F4F8 */
  --muted-foreground: oklch(0.47 0.03 260); /* #515B6C */
  --accent: oklch(0.945 0.012 258); /* #E8EDF5 hover neutro */
  --accent-foreground: var(--brand-ink);
  --destructive: oklch(0.55 0.2 25); /* #CC272E */
  --destructive-foreground: oklch(1 0 0);
  --destructive-soft: oklch(0.96 0.019 25); /* novo */
  --success: var(--brand-green-deep);
  --warning: oklch(0.5 0.105 72); /* #875806 (texto) */
  --warning-soft: oklch(0.965 0.041 88); /* novo */
  --border: oklch(0.915 0.008 258); /* #E0E3E8 */
  --border-strong: oklch(0.85 0.012 258); /* #C9CED6 — novo */
  --input: oklch(0.6 0.025 260); /* #788190 — 3,9:1 sobre card */
  --ring: var(--brand-green-deep);

  /* ação principal — novo */
  --cta: var(--brand-green);
  --cta-hover: oklch(0.81 0.196 156);
  --cta-foreground: var(--brand-ink);
  --cta-edge: var(--brand-green-deep); /* o degrau de 3 px */
  --cta-halo: oklch(0.845 0.2 156 / 0.22);

  /* destaque de marca — novo */
  --highlight: var(--brand-yellow);
  --highlight-foreground: var(--brand-ink);
  --highlight-soft: oklch(0.965 0.041 88);
  --highlight-text: oklch(0.5 0.105 72);

  /* bloco invertido — novo */
  --inverse: var(--brand-ink);
  --inverse-foreground: oklch(0.97 0.006 258);
  --inverse-muted: oklch(0.8 0.02 258);
  --inverse-border: oklch(1 0 0 / 0.12);

  /* superfícies auxiliares — novo */
  --glass: oklch(1 0 0 / 0.84);
  --thumb: oklch(1 0 0);

  /* tons de categoria (ícone + fundo do ícone) — novo */
  --tone-green: oklch(0.47 0.11 158);
  --tone-green-bg: oklch(0.945 0.055 157);
  --tone-amber: oklch(0.5 0.105 72);
  --tone-amber-bg: oklch(0.945 0.064 88);
  --tone-blue: oklch(0.48 0.15 258);
  --tone-blue-bg: oklch(0.935 0.031 258);
  --tone-pink: oklch(0.5 0.18 2);
  --tone-pink-bg: oklch(0.935 0.034 2);
  --tone-orange: oklch(0.52 0.14 45);
  --tone-orange-bg: oklch(0.94 0.035 55);
  --tone-cyan: oklch(0.48 0.085 215);
  --tone-cyan-bg: oklch(0.94 0.04 210);
  --tone-violet: oklch(0.49 0.19 293);
  --tone-violet-bg: oklch(0.935 0.034 295);

  /* efeitos — novo */
  --aurora: oklch(0.845 0.2 156 / 0.34);
  --aurora-2: oklch(0.845 0.2 156 / 0.16);
  --glow: oklch(0.845 0.2 156 / 0.3);
  --stage-edge: oklch(0.72 0.19 156);
  --dots: oklch(0.221 0.039 258.3 / 0.1);
  --gradient-progress: linear-gradient(90deg, var(--primary), var(--cta));

  /* sombras */
  --shadow-xs: 0 1px 2px oklch(0.221 0.039 258.3 / 0.07), 0 0 0 1px oklch(0.221 0.039 258.3 / 0.03);
  --shadow-card:
    0 1px 2px oklch(0.221 0.039 258.3 / 0.05), 0 8px 24px -8px oklch(0.221 0.039 258.3 / 0.12);
  --shadow-stage:
    0 1px 2px oklch(0.221 0.039 258.3 / 0.05), 0 14px 32px -14px oklch(0.221 0.039 258.3 / 0.14),
    0 44px 80px -44px oklch(0.221 0.039 258.3 / 0.22);
  --shadow-pop:
    0 2px 6px oklch(0.221 0.039 258.3 / 0.07), 0 12px 36px -8px oklch(0.221 0.039 258.3 / 0.26);
  --shadow-cta: 0 3px 0 0 var(--cta-edge), 0 14px 26px -12px oklch(0.6 0.19 156 / 0.75);
  --shadow-cta-pressed: 0 0 0 0 var(--cta-edge), 0 6px 14px -10px oklch(0.6 0.19 156 / 0.6);

  /* forma */
  --radius: 1rem;

  /* movimento — novo */
  --ease-fluid: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-spring: linear(0, 0.36 9%, 0.75 20%, 1.01 32%, 1.08 41%, 1.06 51%, 1.01 68%, 1 100%);
  --dur-1: 140ms;
  --dur-2: 280ms;
  --dur-3: 520ms;

  /* gráficos e sidebar (primitivos shadcn; mantidos) */
  --chart-1: var(--tone-green);
  --chart-2: var(--tone-blue);
  --chart-3: var(--tone-amber);
  --chart-4: var(--tone-violet);
  --chart-5: var(--tone-orange);
  --sidebar: var(--card);
  --sidebar-foreground: var(--foreground);
  --sidebar-primary: var(--primary);
  --sidebar-primary-foreground: var(--primary-foreground);
  --sidebar-accent: var(--accent);
  --sidebar-accent-foreground: var(--accent-foreground);
  --sidebar-border: var(--border);
  --sidebar-ring: var(--ring);
}
```

### 2.3 Bloco `.dark` (tema escuro)

Só o que muda em relação ao `:root`. Os tokens `--brand-*`, `--highlight`, `--highlight-foreground`, `--cta-foreground`, `--gradient-progress`, `--radius` e os de movimento são herdados.

```css
.dark {
  color-scheme: dark;

  --background: oklch(0.165 0.022 258); /* #080F18 */
  --foreground: oklch(0.965 0.006 258); /* #F1F4F8 */
  --card: oklch(0.21 0.028 258); /* #101925 */
  --card-foreground: oklch(0.965 0.006 258);
  --popover: oklch(0.24 0.03 258); /* #16202E */
  --popover-foreground: oklch(0.965 0.006 258);
  --primary: oklch(0.86 0.2 156); /* #2CF697 */
  --primary-foreground: var(--brand-ink);
  --primary-soft: oklch(0.3 0.06 160); /* #0A3723 */
  --primary-soft-foreground: oklch(0.9 0.14 156); /* #89FAB7 */
  --primary-wash: oklch(0.245 0.035 175); /* #0B261F */
  --secondary: oklch(0.27 0.03 258); /* #1D2735 */
  --secondary-foreground: oklch(0.965 0.006 258);
  --muted: oklch(0.245 0.028 258); /* #18212E */
  --muted-foreground: oklch(0.75 0.025 260); /* #A5AFBE */
  --accent: oklch(0.3 0.034 258); /* #232E3F */
  --accent-foreground: oklch(0.965 0.006 258);
  --destructive: oklch(0.72 0.17 22); /* #FD7273 */
  --destructive-foreground: oklch(0.18 0.035 22);
  --destructive-soft: oklch(0.28 0.06 22);
  --success: oklch(0.86 0.2 156);
  --warning: oklch(0.87 0.142 85); /* #FFCC4F */
  --warning-soft: oklch(0.3 0.05 85);
  --border: oklch(1 0 0 / 0.1);
  --border-strong: oklch(1 0 0 / 0.18);
  --input: oklch(0.6 0.03 260); /* #768193 — 4,5:1 sobre card */
  --ring: oklch(0.86 0.2 156);

  --cta: oklch(0.86 0.2 156);
  --cta-hover: oklch(0.9 0.17 156);
  --cta-edge: oklch(0.6 0.145 156); /* #009B55 */
  --cta-halo: oklch(0.86 0.2 156 / 0.22);

  --highlight-soft: oklch(0.3 0.05 85);
  --highlight-text: oklch(0.87 0.142 85);

  --inverse: oklch(0.21 0.028 258);
  --inverse-foreground: oklch(0.965 0.006 258);
  --inverse-muted: oklch(0.75 0.025 260);
  --inverse-border: oklch(0.86 0.2 156 / 0.26);

  --glass: oklch(0.22 0.03 258 / 0.82);
  --thumb: oklch(0.36 0.034 258);

  --tone-green: oklch(0.86 0.2 156);
  --tone-green-bg: oklch(0.285 0.055 165);
  --tone-amber: oklch(0.87 0.142 85);
  --tone-amber-bg: oklch(0.3 0.05 85);
  --tone-blue: oklch(0.8 0.102 255);
  --tone-blue-bg: oklch(0.3 0.06 258);
  --tone-pink: oklch(0.82 0.109 0);
  --tone-pink-bg: oklch(0.3 0.06 0);
  --tone-orange: oklch(0.82 0.112 50);
  --tone-orange-bg: oklch(0.3 0.05 50);
  --tone-cyan: oklch(0.85 0.11 205);
  --tone-cyan-bg: oklch(0.3 0.045 215);
  --tone-violet: oklch(0.8 0.113 295);
  --tone-violet-bg: oklch(0.3 0.07 290);

  --aurora: oklch(0.86 0.2 156 / 0.2);
  --aurora-2: oklch(0.86 0.2 156 / 0.09);
  --glow: oklch(0.86 0.2 156 / 0.22);
  --stage-edge: oklch(0.86 0.2 156 / 0.8);
  --dots: oklch(1 0 0 / 0.1);

  --shadow-xs: 0 1px 2px oklch(0 0 0 / 0.4), inset 0 1px 0 oklch(1 0 0 / 0.06);
  --shadow-card: inset 0 1px 0 oklch(1 0 0 / 0.04), 0 10px 28px -12px oklch(0 0 0 / 0.7);
  --shadow-stage: inset 0 1px 0 oklch(1 0 0 / 0.05), 0 30px 70px -30px oklch(0 0 0 / 0.9);
  --shadow-pop: inset 0 1px 0 oklch(1 0 0 / 0.06), 0 14px 40px -8px oklch(0 0 0 / 0.75);
  --shadow-cta: 0 3px 0 0 var(--cta-edge), 0 14px 34px -10px oklch(0.86 0.2 156 / 0.45);
  --shadow-cta-pressed: 0 0 0 0 var(--cta-edge), 0 6px 16px -10px oklch(0.86 0.2 156 / 0.4);
}
```

O escuro é azul-noite (matiz 258), não preto-esverdeado. O verde aparece só como luz: ação, estado atual, ícone de categoria "organizar".

### 2.4 `@theme inline`

Trocar as duas fontes e acrescentar as linhas novas. As linhas existentes (`--color-background` … `--color-sidebar-*`, `--radius-sm` … `--radius-4xl`) ficam como estão.

```css
@theme inline {
  --font-sans:
    "Geist Variable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  --font-display:
    "Bricolage Grotesque Variable", "Geist Variable", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "Geist Mono Variable", ui-monospace, "SF Mono", Menlo, Consolas, monospace;

  --color-cta: var(--cta);
  --color-cta-hover: var(--cta-hover);
  --color-cta-foreground: var(--cta-foreground);
  --color-cta-edge: var(--cta-edge);
  --color-primary-soft: var(--primary-soft);
  --color-primary-soft-foreground: var(--primary-soft-foreground);
  --color-primary-wash: var(--primary-wash);
  --color-highlight: var(--highlight);
  --color-highlight-foreground: var(--highlight-foreground);
  --color-highlight-soft: var(--highlight-soft);
  --color-highlight-text: var(--highlight-text);
  --color-destructive-soft: var(--destructive-soft);
  --color-warning-soft: var(--warning-soft);
  --color-border-strong: var(--border-strong);
  --color-inverse: var(--inverse);
  --color-inverse-foreground: var(--inverse-foreground);
  --color-inverse-muted: var(--inverse-muted);
  --color-inverse-border: var(--inverse-border);
  --color-glass: var(--glass);
  --color-thumb: var(--thumb);
  --color-brand-green-deep: var(--brand-green-deep);

  --color-tone-green: var(--tone-green);
  --color-tone-green-bg: var(--tone-green-bg);
  --color-tone-amber: var(--tone-amber);
  --color-tone-amber-bg: var(--tone-amber-bg);
  --color-tone-blue: var(--tone-blue);
  --color-tone-blue-bg: var(--tone-blue-bg);
  --color-tone-pink: var(--tone-pink);
  --color-tone-pink-bg: var(--tone-pink-bg);
  --color-tone-orange: var(--tone-orange);
  --color-tone-orange-bg: var(--tone-orange-bg);
  --color-tone-cyan: var(--tone-cyan);
  --color-tone-cyan-bg: var(--tone-cyan-bg);
  --color-tone-violet: var(--tone-violet);
  --color-tone-violet-bg: var(--tone-violet-bg);

  --shadow-xs: var(--shadow-xs);
  --shadow-stage: var(--shadow-stage);
  --shadow-cta: var(--shadow-cta);
  --shadow-cta-pressed: var(--shadow-cta-pressed);
  /* --shadow-card e --shadow-pop já existem */

  --ease-fluid: var(--ease-fluid);
  --ease-spring: var(--ease-spring);
}
```

Com isso existem, entre outras, `bg-cta`, `text-cta-foreground`, `bg-highlight`, `bg-primary-soft`, `border-border-strong`, `bg-tone-blue-bg`, `text-tone-blue`, `shadow-stage`, `shadow-cta`, `font-mono`, `ease-fluid`.

### 2.5 Categoria → tom

| Categoria (`src/tools/types.ts`) | Tom    | Classes do ícone                     |
| -------------------------------- | ------ | ------------------------------------ |
| `organizar`                      | green  | `bg-tone-green-bg text-tone-green`   |
| `otimizar`                       | amber  | `bg-tone-amber-bg text-tone-amber`   |
| `converter`                      | blue   | `bg-tone-blue-bg text-tone-blue`     |
| `editar`                         | pink   | `bg-tone-pink-bg text-tone-pink`     |
| `seguranca`                      | orange | `bg-tone-orange-bg text-tone-orange` |
| `ocr`                            | cyan   | `bg-tone-cyan-bg text-tone-cyan`     |
| `ia`                             | violet | `bg-tone-violet-bg text-tone-violet` |

Implementar como um mapa único (`CATEGORY_TONE`) ao lado de `CATEGORY_LABELS` e consumir em `ToolIcon.tsx`. As classes precisam aparecer por extenso no código para o Tailwind gerá-las (sem montar o nome por interpolação).

### 2.6 Contraste conferido

Calculado pela fórmula WCAG a partir dos tokens convertidos para sRGB: 51 pares por tema, 102 de 102 passam. Os principais:

| Par                                  | Claro       | Escuro    | Mínimo |
| ------------------------------------ | ----------- | --------- | ------ |
| `foreground` / `background`          | 16,51       | 17,41     | 4,5    |
| `foreground` / `card`                | 17,29       | 16,01     | 4,5    |
| `muted-foreground` / `background`    | 6,52        | 8,66      | 4,5    |
| `muted-foreground` / `card`          | 6,82        | 7,97      | 4,5    |
| `muted-foreground` / `secondary`     | 5,99        | —         | 4,5    |
| `muted-foreground` / `accent`        | 5,81        | —         | 4,5    |
| `primary` / `background`             | 6,17        | —         | 4,5    |
| `primary` / `card`                   | 6,46        | 12,47     | 4,5    |
| `primary-foreground` / `primary`     | 6,46        | —         | 4,5    |
| `cta-foreground` / `cta`             | 11,59       | 12,16     | 4,5    |
| `cta-foreground` / `cta-hover`       | 10,33       | —         | 4,5    |
| `cta-edge` / `card` (borda do botão) | 6,46        | 4,80      | 3      |
| `highlight-foreground` / `highlight` | 10,73       | 10,73     | 4,5    |
| `highlight-text` / `card`            | 6,13        | —         | 4,5    |
| `input` / `card` (borda de campo)    | 3,95        | 4,49      | 3      |
| `input` / `background`               | 3,77        | —         | 3      |
| tons de categoria / fundo do tom     | 4,83 a 5,61 | 7,2 a 9,9 | 4,5    |

Consequências práticas:

- O verde-elétrico sobre branco tem contraste baixo. Por isso ele nunca é cor de texto nem de ícone sozinho no tema claro, e o botão verde sempre leva o degrau `--cta-edge`, que dá a borda de 3:1.
- `text-muted-foreground` pode ser usado sobre `background`, `card`, `muted`, `secondary` e `accent`. Não usar sobre os fundos de tom.
- Texto sobre `bg-primary-soft` usa `text-primary-soft-foreground`. Texto sobre `bg-highlight-soft` / `bg-warning-soft` usa `text-foreground` com título em `text-highlight-text`.

---

## 3. Fontes

Três famílias variáveis, só o subconjunto latino, só o eixo de peso. Total aproximado: 93,9 kB em woff2 (hoje são 89,6 kB).

| Família                      | Pacote                                                    | Arquivo importado | Onde entra                                                                                                                                                    |
| ---------------------------- | --------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bricolage Grotesque Variable | `@fontsource-variable/bricolage-grotesque` (já instalado) | `wght.css`        | `font-display`: H1, H2, marca-nominal, "Prontinho.", título do bloco de fechamento. Nada abaixo de 20 px                                                      |
| Geist Variable               | `@fontsource-variable/geist` (instalar)                   | `wght.css`        | `font-sans`: todo o resto. Corpo, botões, campos, cartões, H3                                                                                                 |
| Geist Mono Variable          | `@fontsource-variable/geist-mono` (instalar)              | `wght.css`        | `font-mono`: dados que o usuário compara (tamanho de arquivo, páginas, porcentagem), número dos passos, rótulo de categoria em caixa-alta, atalhos de teclado |

Remover `@fontsource-variable/inter`. As fontes de assinatura (`@fontsource/caveat`, `dancing-script`, `great-vibes`) continuam: são conteúdo do usuário, carregadas sob demanda.

Em `src/styles.css`:

```css
@import "@fontsource-variable/geist/wght.css";
@import "@fontsource-variable/geist-mono/wght.css";
@import "@fontsource-variable/bricolage-grotesque/wght.css";
```

Em `src/routes/__root.tsx`, o preload passa a ser de **Geist** e **Bricolage** (as duas da primeira dobra). Geist Mono não leva preload.

```ts
import sansFont from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import displayFont from "@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2?url";
```

Regras de uso:

- Bricolage: peso 700 (H1, H2) e 800 (marca-nominal). Não usar itálico, não usar o eixo de largura.
- Geist: 400 corpo, 500 rótulos, 550 a 650 ênfase e botões. Nunca 700+ em Geist.
- Geist Mono: 500 ou 600, com `font-variant-numeric: tabular-nums`. Em valores com unidade ("4,8 MB") aplicar `word-spacing: -0.22em` (classe `.num`, seção 9). **Preço dentro de frase não usa mono**: usa Geist 600 com `tabular-nums` e `white-space: nowrap`.
- Nenhum texto abaixo de 11 px. Texto corrido nunca abaixo de 13 px.

---

## 4. Escala tipográfica

| Papel                            | Família | Tamanho                                     | Altura | Peso          | Tracking                    | Classe                                 |
| -------------------------------- | ------- | ------------------------------------------- | ------ | ------------- | --------------------------- | -------------------------------------- |
| Display (H1 da home)             | display | `clamp(2.375rem, 1.55rem + 3.7vw, 4.5rem)`  | 1      | 700           | −0.022em                    | `.text-display`                        |
| H1 (ferramenta e páginas)        | display | `clamp(2rem, 1.5rem + 2.5vw, 3.25rem)`      | 1.04   | 700           | −0.02em                     | `.text-h1`                             |
| H2 (seção)                       | display | `clamp(1.625rem, 1.3rem + 1.5vw, 2.375rem)` | 1.08   | 700           | −0.016em                    | `.text-h2`                             |
| H3 (cartão, bloco)               | sans    | `1.125rem`                                  | 1.3    | 600           | −0.018em                    | `text-lg font-semibold tracking-tight` |
| Lead                             | sans    | `clamp(1rem, 0.94rem + 0.3vw, 1.1875rem)`   | 1.55   | 400           | 0                           | `.text-lead`                           |
| Corpo                            | sans    | `1rem`                                      | 1.6    | 400           | 0                           | `text-base`                            |
| Corpo pequeno                    | sans    | `0.875rem`                                  | 1.5    | 400           | 0                           | `text-sm`                              |
| Legenda                          | sans    | `0.8125rem`                                 | 1.45   | 400 a 550     | 0                           | `text-[0.8125rem]`                     |
| Botão                            | sans    | `1rem` (lg `1.0625rem`)                     | 1      | 600 (CTA 650) | −0.012em                    | —                                      |
| Olho (eyebrow)                   | mono    | `0.75rem`                                   | 1.2    | 500           | 0.08em, caixa-alta          | `.eyebrow`                             |
| Dado                             | mono    | `0.8125rem`                                 | 1.3    | 500           | 0                           | `.num`                                 |
| Número grande (64% do progresso) | mono    | `clamp(3.5rem, 2.6rem + 4.5vw, 5.5rem)`     | 1      | 600           | −0.07em                     | `.text-stat`                           |
| Número de resultado (−75%)       | mono    | `2.5rem`                                    | 1      | 600           | −0.06em, cor `text-primary` | `.text-stat-sm`                        |
| Rótulo da barra inferior         | sans    | `0.6875rem`                                 | 1.1    | 550           | 0                           | —                                      |

Títulos usam `text-wrap: balance`; lead e parágrafos, `text-wrap: pretty`. Largura máxima de leitura: 68 caracteres (`max-w-[68ch]`) em prosa, 768 px no bloco de conteúdo da ferramenta.

Hierarquia semântica: um `h1` por página, com a palavra-chave intacta ("Comprimir PDF", "Juntar PDF"). Títulos dentro do palco ("Quer deixar como?", "Prontinho.") são `h2`. A home usa `h1` com a frase de marca, e a lista de palavras-chave fica no lead, em negrito.

---

## 5. Raios, espaçamento e grade

### Raios

`--radius: 1rem` faz a escala do Tailwind virar:

| Classe         | Valor  | Uso                                              |
| -------------- | ------ | ------------------------------------------------ |
| `rounded-sm`   | 12 px  | selo quadrado pequeno, miniatura                 |
| `rounded-md`   | 14 px  | campo, item de menu, ícone de categoria (44 px)  |
| `rounded-lg`   | 16 px  | zona de envio, aviso, nível de compressão        |
| `rounded-xl`   | 20 px  | **cartão** (ferramenta, FAQ, painel)             |
| `rounded-2xl`  | 24 px  | bloco grande (privacidade, papelada, fechamento) |
| `rounded-3xl`  | 28 px  | **palco** e barra de ação                        |
| `rounded-full` | 999 px | botões, selos, chips, barra de navegação         |

Os 52 usos atuais de `rounded-3xl` e os 71 de `rounded-2xl` sobem 4 px sozinhos e ficam corretos. Regra de aninhamento: raio interno = raio externo − espaçamento interno (palco 28 com padding 12 → conteúdo 16).

### Espaçamento

Escala de 4 px do Tailwind. Ritmos fixos:

- Lateral da página: 16 px (celular), 24 px (≥ 640), 32 px (≥ 1024). Largura máxima 1120 px. A classe `.container-page` existente passa a ter esses valores.
- Entre seções: 64 px (celular), 96 px (≥ 768), 120 px (≥ 1024).
- Título de seção → conteúdo: 24 px (celular), 32 px (≥ 768).
- Entre cartões de uma grade: 8 px (celular), 12 px (≥ 640), 14 px (≥ 1024).
- Dentro do palco: padding 12 px (celular), 20 px (≥ 768); entre blocos 16 px.
- Folga inferior do `main` no celular: 132 px, para a barra fixa nunca cobrir o fim do conteúdo. `html { scroll-padding-bottom: 112px }`.

### Grade

- Celular: uma coluna. Cartões de ferramenta em lista (ícone à esquerda, texto, seta).
- ≥ 640: 2 colunas. ≥ 900: 4 colunas (cartões largos ocupam 2).
- Palco: largura máxima 720 px, centralizado. No herói da home em ≥ 1024, grade de 2 colunas `1.02fr 0.98fr` (texto à esquerda, palco à direita).

---

## 6. Elevação

Cinco níveis. Subir de nível só quando o elemento realmente flutua sobre outro.

| Nível | Token            | Classe                                  | Onde                                                      |
| ----- | ---------------- | --------------------------------------- | --------------------------------------------------------- |
| 0     | —                | `bg-background`                         | página                                                    |
| 1     | contorno         | `bg-card ring-1 ring-inset ring-border` | cartões em repouso, linhas de lista, FAQ                  |
| 2     | `--shadow-card`  | `shadow-card`                           | cartão em hover, botão central da barra                   |
| 3     | `--shadow-stage` | `shadow-stage`                          | o palco (um por tela)                                     |
| 4     | `--shadow-pop`   | `shadow-pop`                            | cabeçalho ao rolar, barras fixas, popover, diálogo, toast |

No escuro as sombras quase não aparecem; a separação vem do degrau de luminosidade (`background` 0.165 → `card` 0.21 → `popover` 0.24 → `secondary` 0.27) e do filete interno claro que já está nos tokens. Não adicionar bordas extras para compensar.

Cartão em repouso usa contorno (`ring-1 ring-inset ring-border`), não `border`, para não somar 1 px ao tamanho.

---

## 7. Gradientes e efeitos

São cinco, e só cinco. CSS exato na seção 9.

1. **Aurora** (`.fx-aurora`): dois degradês radiais verdes atrás do herói da home e do cabeçalho da ferramenta, mais uma malha de pontos mascarada. Pseudo-elementos estáticos, sem `filter: blur`, sem animação. Os dois `blur-3xl` do herói atual saem.
2. **Borda luminosa do palco** (`.stage-glow`): contorno de 1,5 px em degradê vertical (verde em cima, neutro embaixo) feito com máscara, mais um halo radial atrás. Aparece **só** no palco vazio (estado 1) e no resultado (estado 4). Nos estados 2 e 3 o palco tem contorno neutro.
3. **Degrau do botão** (`--shadow-cta`): sombra sólida de 3 px em `--cta-edge` sob o botão verde. No toque o botão desce 3 px e o degrau some. Exclusivo da ação principal.
4. **Realce amarelo** (`.hl`): bloco amarelo-ipê atrás de uma palavra do H1 da home ("Bora"). Uma vez por página.
5. **Vidro das barras** (`.glass`): cabeçalho e barras fixas inferiores com `background: var(--glass)` e `backdrop-filter: blur(20px) saturate(1.6)`. São os únicos elementos com blur. Sem suporte a `backdrop-filter`, o fundo vira `var(--card)`.

Degradê de progresso: `--gradient-progress` (verde-fundo → verde-elétrico), usado na barra de progresso e no trecho da linha do indicador de passos durante o processamento.

Proibido: degradê em texto, vidro em cartão, brilho em ícone, sombra colorida fora do botão verde, mais de um palco luminoso na tela, imagem de fundo.

---

## 8. Movimento

Tudo em CSS, só `transform` e `opacity` (a única exceção é `background-color`/`box-shadow` em transições de 140 a 280 ms de botões). Nenhuma biblioteca de animação.

### 8.1 Curvas e durações

| Token           | Valor                            | Uso                                                                     |
| --------------- | -------------------------------- | ----------------------------------------------------------------------- |
| `--dur-1`       | 140 ms                           | resposta ao toque (pressionar, hover, foco)                             |
| `--dur-2`       | 280 ms                           | mudança de estado de um componente (abrir, selecionar, preencher barra) |
| `--dur-3`       | 520 ms                           | entrada de bloco, transformação do palco                                |
| `--ease-fluid`  | `cubic-bezier(0.22, 1, 0.36, 1)` | padrão para tudo                                                        |
| `--ease-spring` | `linear(…)`                      | só no "pop" do check de sucesso e no polegar do controle segmentado     |

### 8.2 Keyframes

```css
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.985);
  }
}
@keyframes pop {
  from {
    opacity: 0;
    transform: scale(0.4);
  }
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes sheen {
  to {
    transform: translateX(100%);
  }
}
@keyframes breathe {
  0%,
  100% {
    opacity: 0.15;
    transform: scale(0.92);
  }
  50% {
    opacity: 0.55;
    transform: scale(1.06);
  }
}
```

| Animação  | Onde                                                                                              | Declaração                                                                                   |
| --------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `rise`    | entrada do conteúdo do palco a cada estado; primeira dobra da home (3 blocos, atraso 0/60/120 ms) | `animation: rise var(--dur-3) var(--ease-fluid) both`                                        |
| `pop`     | check do "Prontinho.", selo "É essa"                                                              | `animation: pop var(--dur-3) var(--ease-spring) both`                                        |
| `spin`    | arco do passo 3 e ícone do botão ocupado durante o processamento                                  | `animation: spin 0.9s linear infinite`                                                       |
| `sheen`   | brilho que cruza a barra de progresso                                                             | pseudo-elemento com `transform: translateX(-100%)` e `animation: sheen 1.6s linear infinite` |
| `breathe` | halo atrás do palco vazio, só em ≥ 768 px                                                         | `animation: breathe 6s ease-in-out infinite`                                                 |

Nada mais pisca, flutua ou pulsa. Nenhuma animação em loop no celular além de `spin` e `sheen` durante o processamento.

### 8.3 Transições padrão

```css
/* botões, chips, itens tocáveis */
transition:
  transform var(--dur-1) var(--ease-fluid),
  background-color var(--dur-1) linear,
  border-color var(--dur-1) linear,
  box-shadow var(--dur-2) var(--ease-fluid);

/* cartão de ferramenta */
transition:
  transform var(--dur-2) var(--ease-fluid),
  box-shadow var(--dur-2) var(--ease-fluid);
```

- Pressionar botão comum: `active:scale-[0.98]`. Botão verde: `active:translate-y-[3px]` com troca para `--shadow-cta-pressed`.
- Hover de cartão (só com `@media (hover: hover)`): `-translate-y-0.5` e `shadow-card`.
- Barra de progresso: `transform: translateX(calc(-100% + var(--p)))` no preenchimento, `transition: transform var(--dur-2) linear`. Nunca animar `width`.
- Acordeão (FAQ, diretório): `grid-template-rows: 0fr → 1fr` em `--dur-2`, ou o comportamento nativo de `<details>` sem animação. Não animar `height` em px.

### 8.4 View Transitions

Três usos, todos com degradação natural (sem suporte, a troca é instantânea).

1. **Entre páginas** (clicar num cartão e abrir a ferramenta): ativar `defaultViewTransition: true` em `createRouter` (`src/router.tsx`). Crossfade padrão de 200 ms.
2. **Entre os estados do palco** (vazio → opções → processando → resultado): o palco tem `view-transition-name: stage`, e a mudança de estado é embrulhada assim:

   ```ts
   import { flushSync } from "react-dom";

   export function withStageTransition(update: () => void) {
     const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
     if (reduce || !document.startViewTransition) return update();
     document.startViewTransition(() => flushSync(update));
   }
   ```

   Usar somente nas trocas de etapa do `ToolWorkspace` (arquivo escolhido, processamento iniciado, resultado pronto, "comprimir outro"). Não usar em atualizações de progresso.

3. **Barra inferior**: `view-transition-name: dock`, para ela se transformar de navegação em barra de ação sem pular.

```css
.stage-live {
  view-transition-name: stage;
}
.dock {
  view-transition-name: dock;
}
::view-transition-group(stage),
::view-transition-group(dock) {
  animation-duration: var(--dur-3);
  animation-timing-function: var(--ease-fluid);
}
```

Só pode existir um elemento com cada nome na página. **Não aplicar** `withStageTransition` em ferramentas com canvas ou editor (Editar PDF, Assinar PDF, Organizar/páginas com miniaturas, Tarjar): a captura do instantâneo custa caro e pisca. Nessas, a troca de etapa é direta, com `rise` no conteúdo novo.

### 8.5 Movimento reduzido

A regra global que já existe em `src/styles.css` fica, com o acréscimo das View Transitions:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
  ::view-transition-group(*),
  ::view-transition-old(*),
  ::view-transition-new(*) {
    animation: none !important;
  }
}
```

Com movimento reduzido, o progresso continua visível (a barra anda, o número muda); só some o brilho e o giro.

---

## 9. Classes utilitárias

Entram em `src/styles.css`, dentro de `@layer components` (as que têm pseudo-elemento) ou `@layer utilities`. As existentes `.container-page`, `.prose-tool` e `.checker-bg` continuam; `.container-page` passa a `max-width: 1120px` com as laterais da seção 5.

```css
@layer utilities {
  /* tipografia */
  .text-display {
    font-family: var(--font-display);
    font-size: clamp(2.375rem, 1.55rem + 3.7vw, 4.5rem);
    line-height: 1;
    letter-spacing: -0.022em;
    font-weight: 700;
    text-wrap: balance;
  }
  .text-h1 {
    font-family: var(--font-display);
    font-size: clamp(2rem, 1.5rem + 2.5vw, 3.25rem);
    line-height: 1.04;
    letter-spacing: -0.02em;
    font-weight: 700;
    text-wrap: balance;
  }
  .text-h2 {
    font-family: var(--font-display);
    font-size: clamp(1.625rem, 1.3rem + 1.5vw, 2.375rem);
    line-height: 1.08;
    letter-spacing: -0.016em;
    font-weight: 700;
    text-wrap: balance;
  }
  .text-lead {
    font-size: clamp(1rem, 0.94rem + 0.3vw, 1.1875rem);
    line-height: 1.55;
    color: var(--muted-foreground);
    text-wrap: pretty;
  }
  .eyebrow {
    font: 500 0.75rem/1.2 var(--font-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted-foreground);
  }
  .num {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums;
    word-spacing: -0.22em;
  }
  .text-stat {
    font: 600 clamp(3.5rem, 2.6rem + 4.5vw, 5.5rem) / 1 var(--font-mono);
    letter-spacing: -0.07em;
  }
  .text-stat-sm {
    font: 600 2.5rem/1 var(--font-mono);
    letter-spacing: -0.06em;
    color: var(--primary);
  }

  /* alvo de toque mínimo */
  .tap {
    min-width: 44px;
    min-height: 44px;
  }

  /* folga para a barra fixa do celular */
  .pb-dock {
    padding-bottom: calc(132px + env(safe-area-inset-bottom, 0px));
  }
  @media (min-width: 768px) {
    .pb-dock {
      padding-bottom: 0;
    }
  }

  /* entrada */
  .rise {
    animation: rise var(--dur-3) var(--ease-fluid) both;
  }
  .rise-2 {
    animation-delay: 60ms;
  }
  .rise-3 {
    animation-delay: 120ms;
  }
  .pop {
    animation: pop var(--dur-3) var(--ease-spring) both;
  }
}

@layer components {
  /* realce amarelo de uma palavra do título */
  .hl {
    padding: 0 0.16em 0.05em;
    margin-inline: -0.04em 0.02em;
    border-radius: 0.2em;
    background: var(--highlight);
    color: var(--highlight-foreground);
    -webkit-box-decoration-break: clone;
    box-decoration-break: clone;
  }
  @media (min-width: 1024px) {
    .hl {
      margin-inline-start: 0;
    }
  }

  /* vidro: só cabeçalho e barras fixas */
  .glass {
    background: var(--glass);
    -webkit-backdrop-filter: blur(20px) saturate(1.6);
    backdrop-filter: blur(20px) saturate(1.6);
  }
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    .glass {
      background: var(--card);
    }
  }

  /* aurora: pôr num elemento vazio, absoluto, atrás do herói */
  .fx-aurora {
    position: absolute;
    inset: -72px 0 auto 0;
    height: min(760px, 100%);
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
  }
  .fx-aurora::before {
    content: "";
    position: absolute;
    inset: 0;
    background:
      radial-gradient(70% 46% at 50% 0%, var(--aurora), transparent 72%),
      radial-gradient(40% 30% at 88% 30%, var(--aurora-2), transparent 70%);
  }
  .fx-aurora::after {
    content: "";
    position: absolute;
    inset: 0;
    background-image: radial-gradient(circle, var(--dots) 1px, transparent 1.4px);
    background-size: 22px 22px;
    -webkit-mask-image: radial-gradient(75% 70% at 50% 20%, #000 20%, transparent 78%);
    mask-image: radial-gradient(75% 70% at 50% 20%, #000 20%, transparent 78%);
  }

  /* palco */
  .stage {
    position: relative;
    padding: 12px;
    border-radius: var(--radius-3xl);
    background: var(--card);
    box-shadow: var(--shadow-stage);
  }
  @media (min-width: 768px) {
    .stage {
      padding: 20px;
    }
  }
  .stage::before {
    content: "";
    position: absolute;
    inset: 0;
    padding: 1px;
    border-radius: inherit;
    background: var(--border);
    -webkit-mask:
      linear-gradient(#000 0 0) content-box,
      linear-gradient(#000 0 0);
    -webkit-mask-composite: xor;
    mask:
      linear-gradient(#000 0 0) content-box exclude,
      linear-gradient(#000 0 0);
    pointer-events: none;
  }
  .stage-live {
    view-transition-name: stage;
  }
  /* borda luminosa: só estado vazio e resultado */
  .stage-glow::before {
    padding: 1.5px;
    background: linear-gradient(
      180deg,
      var(--stage-edge),
      var(--border-strong) 42%,
      var(--border) 100%
    );
  }
  /* halo atrás do palco luminoso: pôr no elemento que envolve o palco */
  .stage-halo {
    position: relative;
  }
  .stage-halo::before {
    content: "";
    position: absolute;
    inset: 22% 2% -30px 2%;
    z-index: -1;
    background: radial-gradient(50% 50% at 50% 60%, var(--glow), transparent 72%);
    pointer-events: none;
  }
  @media (min-width: 768px) {
    .stage-halo::before {
      animation: breathe 6s ease-in-out infinite;
    }
  }

  /* ilha invertida: remapeia os tokens para dentro de um bloco escuro no tema claro */
  .on-inverse {
    --background: var(--inverse);
    --foreground: var(--inverse-foreground);
    --card: oklch(1 0 0 / 0.06);
    --card-foreground: var(--inverse-foreground);
    --muted-foreground: var(--inverse-muted);
    --border: var(--inverse-border);
    --primary: oklch(0.86 0.2 156);
    --secondary: oklch(1 0 0 / 0.08);
    --ring: oklch(0.86 0.2 156);
    background: var(--inverse);
    color: var(--inverse-foreground);
  }
}
```

Regra para `.on-inverse`: dentro dela tudo continua usando as classes semânticas normais (`text-muted-foreground`, `border-border`, `text-primary`). Nunca escrever `text-white` ou `bg-brand-ink` na mão.

---

## 10. Componentes

As classes abaixo são o ponto de partida exato. Onde há CSS com pseudo-elemento, ele vai em `@layer components`.

### 10.1 Botão (`src/components/ui/button.tsx`)

Base do `cva`:

```
inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold
tracking-[-0.012em] select-none
transition-[transform,background-color,border-color,box-shadow] duration-150 ease-fluid
focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring
active:scale-[0.98] disabled:pointer-events-none
[&_svg]:size-5 [&_svg]:shrink-0
```

| Variante         | Classes                                                                                                                                            | Uso                                                                                           |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `cta` (nova)     | `bg-cta text-cta-foreground font-[650] shadow-cta mb-[3px] hover:bg-cta-hover active:translate-y-[3px] active:scale-100 active:shadow-cta-pressed` | **a** ação da tela: Escolher arquivo, Comprimir PDF, Baixar PDF. No máximo um visível por vez |
| `default`        | `bg-primary text-primary-foreground hover:bg-primary/90`                                                                                           | ação afirmativa secundária em formulários (Entrar, Salvar, Assinar plano)                     |
| `secondary`      | `bg-secondary text-secondary-foreground hover:bg-accent`                                                                                           | ação neutra ao lado da principal (Compartilhar, Ver ferramentas de IA)                        |
| `outline`        | `bg-card text-foreground ring-1 ring-inset ring-input hover:bg-accent`                                                                             | segunda opção de mesmo peso (Tirar foto, Escolher outro)                                      |
| `ghost`          | `text-foreground hover:bg-accent`                                                                                                                  | ações terciárias (Comprimir outro PDF, Cancelar no desktop)                                   |
| `destructive`    | `bg-destructive text-destructive-foreground hover:bg-destructive/90`                                                                               | apagar conta, remover tudo                                                                    |
| `link`           | `h-auto p-0 text-primary underline decoration-2 underline-offset-4 hover:decoration-primary/60`                                                    | link dentro de texto                                                                          |
| `inverse` (nova) | `bg-foreground text-background hover:bg-foreground/90`                                                                                             | botão de enviar da busca, botão central da barra em repouso                                   |

| Tamanho     | Classes                      | Altura                                                   |
| ----------- | ---------------------------- | -------------------------------------------------------- |
| `default`   | `h-12 px-5 text-base`        | 48 px                                                    |
| `lg`        | `h-14 px-7 text-[1.0625rem]` | 56 px (ação principal do palco e da barra)               |
| `sm`        | `h-11 px-4 text-sm`          | 44 px                                                    |
| `xs` (nova) | `h-11 px-3 text-sm md:h-9`   | 44 px no toque, 36 px em barra de ferramentas no desktop |
| `icon`      | `size-11`                    | 44 px                                                    |

Regras:

- Os tamanhos atuais (`h-9`, `h-8`, `h-10`) deixam de existir: nenhum botão tem menos de 44 px no celular.
- Ícone à esquerda quando descreve a ação (pasta, download), seta à direita quando leva adiante.
- Desabilitado: `bg-secondary text-muted-foreground shadow-none` (sem `opacity`). A ação principal, de preferência, não fica desabilitada: fica ativa e, se faltar algo, explica (ver VOZ.md, "Escolhe um arquivo primeiro.").
- Ocupado: troca o ícone por um arco girando (`animate-spin`) e o texto pelo gerúndio ("Comprimindo… 64%"); `aria-busy="true"`.
- O `mb-[3px]` do `cta` reserva o espaço do degrau; não remover.

### 10.2 Cartão

```
rounded-xl bg-card text-card-foreground ring-1 ring-inset ring-border
```

Padding 16 px (celular) ou 20 a 24 px (desktop). Cartão clicável acrescenta `transition-[transform,box-shadow] duration-300 ease-fluid hover:-translate-y-0.5 hover:shadow-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`. O `Card` do shadcn recebe essas classes; `CardTitle` vira `text-lg font-semibold tracking-tight` (sem `font-display`).

### 10.3 Campo de formulário

```
h-12 w-full rounded-md bg-card px-4 text-base text-foreground
ring-1 ring-inset ring-input placeholder:text-muted-foreground
focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring
aria-invalid:ring-2 aria-invalid:ring-destructive
```

- Rótulo sempre visível acima: `text-sm font-medium`, 6 px de distância. Placeholder é exemplo, nunca rótulo.
- Ajuda abaixo: `text-[0.8125rem] text-muted-foreground`. Erro abaixo: `text-[0.8125rem] text-destructive` com ícone `circle-alert`, ligado por `aria-describedby`.
- `font-size` nunca menor que 16 px em campo (evita o zoom do iOS).
- Busca por intenção: campo de 56 px, `rounded-full`, lupa à esquerda e botão `inverse` redondo de 44 px à direita.
- Seleção em cartão (níveis de compressão): `rounded-lg p-4 ring-1 ring-inset ring-border` com rádio visível de 20 px à esquerda; selecionado: `bg-primary-wash ring-2 ring-primary`. O selo "Padrão" usa o badge `brand`.
- Controle segmentado (Por nível | Ficar abaixo de um tamanho): trilho `grid grid-cols-2 rounded-full bg-secondary p-1 ring-1 ring-inset ring-border`; opção `h-11 rounded-full text-sm font-medium text-muted-foreground`; ativa `bg-thumb text-foreground shadow-xs font-semibold`. Tem trilho e polegar justamente para não se parecer com o indicador de passos.
- Chips de valor (1 MB, 2 MB, 5 MB): `h-11 min-w-14 rounded-full px-4 font-mono text-sm ring-1 ring-inset ring-input`; selecionado `ring-2 ring-primary bg-primary-wash`.

### 10.4 Selo (badge)

Base: `inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[0.8125rem] font-[550] whitespace-nowrap`.

| Variante    | Classes                                                        | Exemplo                     |
| ----------- | -------------------------------------------------------------- | --------------------------- |
| neutro      | `bg-secondary text-foreground`                                 | "Grátis · zero cadastro"    |
| `brand`     | `bg-primary-soft text-primary-soft-foreground`                 | "No seu aparelho", "Padrão" |
| `highlight` | `bg-highlight text-highlight-foreground font-semibold`         | "É essa" (um por tela)      |
| `tone`      | `bg-tone-violet-bg text-tone-violet` (e demais tons)           | "IA · precisa de conta"     |
| `outline`   | `ring-1 ring-inset ring-border-strong text-muted-foreground`   | "Em breve"                  |
| estado      | ponto de 8 px `bg-cta ring-2 ring-primary-soft` + texto neutro | selo do herói               |

### 10.5 Cartão de ferramenta (`ToolCard.tsx`)

Lista (celular e diretório):

```
group relative grid grid-cols-[44px_minmax(0,1fr)_20px] items-center gap-x-3.5 gap-y-0.5
min-h-18 rounded-xl bg-card p-3 pr-3.5 ring-1 ring-inset ring-border
```

- Ícone: `grid size-11 place-items-center rounded-md` + classes do tom da categoria; ícone lucide de 22 px, traço 2.
- Nome: `text-base font-semibold tracking-tight`. É o nome da ferramenta com a palavra-chave, sem mexer.
- Descrição: `text-sm text-muted-foreground`, até 2 linhas (`line-clamp-2`).
- Seta `chevron-right` de 20 px em `text-muted-foreground`, que anda 2 px no hover.
- O cartão inteiro é um único `<a>`. O botão de favoritar, quando existir, fica fora do link, sobreposto no canto, com 44 px.

Bento (≥ 640, bloco "As mais usadas"): cartão vertical com ícone em cima à esquerda, rótulo de categoria em `.eyebrow` no canto superior direito, nome em `text-lg font-semibold`, descrição. Dois cartões largos (Comprimir PDF e Resumir PDF com IA) ocupam 2 colunas e levam uma mini-ilustração feita em HTML/CSS (barras antes/depois; linhas de texto + resumo). Nada de imagem.

Estados: hover (sobe 2 px + `shadow-card`), foco (anel), pressionado (`scale-[0.99]`), "precisa de conta" (selo `tone`), "em ativação" (selo `outline` "Em breve", cartão continua clicável e explica na página).

### 10.6 Indicador de 3 passos

Sempre no topo do palco. Lista ordenada, não abas.

```html
<ol class="steps" aria-label="Três etapas: manda, ajusta, baixa. Você está na segunda.">
  <li class="is-done">
    <button type="button">
      <span class="n"><!-- check --></span>Manda
    </button>
  </li>
  <li class="is-current" aria-current="step"><span class="n">2</span>Ajusta</li>
  <li><span class="n">3</span>Baixa</li>
</ol>
```

```css
.steps {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 6px 2px;
}
.steps li {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  font-size: 0.9375rem;
  font-weight: 500;
  letter-spacing: -0.01em;
  line-height: 1;
  color: var(--muted-foreground);
  white-space: nowrap;
}
.steps li + li {
  flex: 1 1 0;
}
/* a linha que liga os passos é o próprio progresso */
.steps li + li::before {
  content: "";
  flex: 1 1 auto;
  min-width: 10px;
  height: 2px;
  margin-right: 1px;
  border-radius: 2px;
  background: var(--border-strong);
}
.steps li.is-done + li::before {
  background: var(--primary);
}
.steps li.is-done + li.is-busy::before {
  background: linear-gradient(
    90deg,
    var(--primary) var(--p, 50%),
    var(--border-strong) var(--p, 50%)
  );
}
.steps .n {
  position: relative;
  display: grid;
  place-items: center;
  flex: none;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1.5px var(--input);
  font: 600 0.8125rem/1 var(--font-mono);
}
.steps .is-current {
  color: var(--foreground);
  font-weight: 650;
}
.steps .is-current .n {
  background: var(--cta);
  color: var(--cta-foreground);
  box-shadow:
    inset 0 0 0 1.5px var(--cta-edge),
    0 0 0 4px var(--cta-halo);
}
.steps .is-done {
  color: var(--foreground);
}
.steps .is-done .n {
  background: var(--primary-soft);
  color: var(--primary-soft-foreground);
  box-shadow: none;
}
.steps .is-busy .n {
  margin-inline: 4px;
}
.steps .is-busy .n::after {
  content: "";
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 2px solid transparent;
  border-top-color: var(--primary);
  border-right-color: var(--primary);
  animation: spin 0.9s linear infinite;
}
@media (max-width: 359.98px) {
  .steps {
    gap: 5px;
    padding-inline: 2px;
  }
  .steps li {
    gap: 5px;
    font-size: 0.875rem;
  }
  .steps .n {
    width: 24px;
    height: 24px;
    font-size: 0.75rem;
  }
}
@media (min-width: 768px) {
  .steps {
    gap: 12px;
    padding: 8px 10px 2px;
  }
  .steps li {
    gap: 9px;
    font-size: 1rem;
  }
  .steps .n {
    width: 30px;
    height: 30px;
  }
}
```

| Estado da ferramenta | Passo 1 | Passo 2 | Passo 3                                                          |
| -------------------- | ------- | ------- | ---------------------------------------------------------------- |
| 1 vazio              | atual   | a fazer | a fazer                                                          |
| 2 opções             | feito   | atual   | a fazer                                                          |
| 3 processando        | feito   | feito   | `is-busy` (contorno + arco girando; a linha 2→3 enche com `--p`) |
| 4 resultado          | feito   | feito   | atual                                                            |

- Passos feitos são botões (voltar para trocar o arquivo ou as opções) com área de toque de 44 px (padding invisível). Passo futuro não é clicável.
- Os três rótulos são fixos em todo o site: **Manda**, **Ajusta**, **Baixa**. Ferramenta sem opções (ex.: Reparar PDF) mantém os três; o passo 2 fica "feito" assim que o arquivo entra.
- O estado nunca é comunicado só por cor: há número, check e peso do texto.

### 10.7 Área de envio (`FileDropzone.tsx`)

A zona inteira é o alvo. Estrutura: um `<label for>` que envolve ícone, título e o botão verde; o `<input type="file">` fica visualmente oculto (`sr-only`), fora do label, e o foco dele acende o anel no botão.

```
<!-- zona -->
flex flex-col items-center rounded-lg border-[1.5px] border-dashed border-input
bg-muted/50 px-3.5 pt-5.5 pb-4.5 text-center cursor-pointer
has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring
```

| Estado                 | Visual                                                                                                                                    | Texto (ver VOZ.md)                                                               |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Repouso, celular       | ícone `upload` em quadrado branco de 48 px, título, limite, botão `cta lg` de largura total                                               | "Toca aqui e manda o PDF" · "Até 20 de uma vez · 500 MB cada" · **Escolher PDF** |
| Repouso, desktop       | igual, botão com largura do conteúdo                                                                                                      | "Solta o PDF aqui" · "ou escolhe no seu aparelho. Ctrl+V também vale."           |
| Hover / foco           | borda `border-primary`, fundo `bg-primary-wash`                                                                                           | —                                                                                |
| Arrastando por cima    | borda sólida `border-2 border-primary`, fundo `bg-primary-soft`, ícone vira seta para baixo em quadrado `bg-cta`, o botão some            | "Pode soltar" · "2 arquivos · a gente cuida do resto"                            |
| Erro de arquivo        | bloco `bg-destructive-soft ring-1 ring-inset ring-destructive/35 rounded-lg p-4`, ícone `circle-alert`; a zona continua disponível abaixo | título + o que houve + **dois botões** (o conserto e "Escolher outro")           |
| Com arquivo (estado 2) | a zona encolhe para uma linha tracejada "Adicionar mais PDFs" (44 px) abaixo da lista de arquivos                                         | —                                                                                |

- Na home, dentro do palco do herói, a zona é reduzida a dois botões empilhados: **Escolher arquivo** (`cta lg`) e **Tirar foto** (`outline lg`, só em aparelho com câmera), mais a linha de formatos.
- Linha de arquivo: `grid grid-cols-[44px_1fr_44px] items-center rounded-lg bg-muted p-2`; miniatura de folha com etiqueta "PDF", nome em `font-medium truncate`, metadados em `.num text-[0.8125rem] text-muted-foreground` ("4,8 MB · 12 páginas"), botão de remover de 44 px.
- Abaixo do palco, uma linha de confiança com cadeado: "Roda no seu aparelho. O arquivo não é enviado pra servidor nenhum." **Só em ferramenta local.** Em ferramenta de servidor ou IA a linha muda (ver VOZ.md) e o ícone vira `cloud`.

### 10.8 Progresso (`ProgressPanel.tsx`)

Dentro do palco, centralizado:

1. Número grande: `.text-stat` + "%" menor em `text-muted-foreground`.
2. Etapa atual: `text-lg font-semibold` ("Comprimindo as imagens…").
3. Detalhe: `.num text-sm text-muted-foreground` ("página 8 de 12").
4. Barra:

```css
.progress {
  position: relative;
  overflow: hidden;
  height: 8px;
  border-radius: 99px;
  background: var(--secondary);
}
.progress > i {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--gradient-progress);
  transform: translateX(calc(-100% + var(--p, 0%)));
  transition: transform var(--dur-2) linear;
}
.progress > i::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, oklch(1 0 0 / 0.5), transparent);
  transform: translateX(-100%);
  animation: sheen 1.6s linear infinite;
}
```

5. Frase de calma: `text-sm text-muted-foreground`.
6. Cancelar: no desktop, botão `ghost` abaixo; no celular, na barra de ação.

A11y: `role="progressbar"` com `aria-valuenow/min/max` e `aria-label` neutro; região `aria-live="polite"` que anuncia a cada 25% e a troca de etapa, não a cada 1%. Progresso indeterminado: sem número, barra com faixa de 40% deslizando (`sheen`), texto da etapa.

### 10.9 Painel de resultado (`ResultPanel.tsx`)

Palco com `.stage-glow`. Ordem fixa, de cima para baixo:

1. Cabeçalho: check `size-8 rounded-full bg-cta text-cta-foreground` (com `.pop`) + "Prontinho." em `font-display text-2xl font-bold`; à direita o ganho em `.text-stat-sm` ("−75%") com legenda "mais leve".
2. Uma frase do que aconteceu.
3. Antes/depois: duas linhas com rótulo, barra proporcional (`bg-border-strong` antes, `--gradient-progress` depois) e valor em `.num font-semibold`.
4. Linha do arquivo gerado, com lápis para renomear.
5. Ações (desktop, dentro do palco): **Baixar PDF** `cta lg` com o tamanho em `.num` + **Compartilhar** `secondary lg`. No celular essas duas vivem na barra de ação e não se repetem no palco.
6. Nota de privacidade com cadeado.
7. "Continuar com este PDF": chips de ferramentas (`h-11 rounded-full ring-1 ring-inset ring-border pl-1.5 pr-4` com o ícone no tom da categoria).
8. Lá no fim, sozinho e centralizado: **Comprimir outro PDF** (`ghost`, ícone `rotate-ccw`). Fica longe do Baixar de propósito.

Variações obrigatórias:

- **Com meta de tamanho atingida**: título "Coube." e a frase com o valor e o limite.
- **Sem ganho**: aviso neutro (`bg-muted`, ícone `info`) "Seu PDF já tava otimizado", sem estatística e sem check de festa; o botão baixa o original.
- **Vários arquivos**: lista de linhas + "Baixar tudo (.zip, 3,4 MB)" como ação principal.
- **Resultado de texto (IA, OCR)**: o texto em bloco `rounded-lg bg-muted p-4` com "Copiar" como ação principal.

Ao entrar no estado 4 o foco vai para o título do resultado (`tabindex="-1"`), e uma região `aria-live` anuncia a conclusão.

### 10.10 Cabeçalho (`Header`)

- Fixo no topo (`sticky top-0 z-50`), 56 px no celular e 64 px em ≥ 768, `.glass` com `border-b border-border`.
- Celular: logo à esquerda, alternador de tema (44 px) à direita. Mais nada: busca e menu estão na barra inferior.
- Desktop (≥ 768): logo · Ferramentas (menu com as 7 categorias) · IA · Fluxos · Preços · Blog · campo-botão "Buscar ferramenta" com atalho `Ctrl K` em `.num` · tema · Entrar (`ghost sm`, quando contas estiverem ativas).
- Links: `h-11 px-3 rounded-full text-[0.9375rem] font-medium text-muted-foreground hover:text-foreground hover:bg-accent`; atual: `text-foreground` + `aria-current="page"`.
- Link "Pular para o conteúdo" como primeiro elemento focável.

### 10.11 Barra inferior do celular

**Regra de ouro: existe no máximo uma barra fixa na parte de baixo da tela.** Ou a de navegação, ou a de ação. Em ≥ 768 px nenhuma das duas existe.

Casca comum:

```
fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 rounded-[30px] p-1.5
glass ring-1 ring-inset ring-border shadow-pop md:hidden
```

```css
/* teclado aberto ou tela muito baixa: a barra sai da frente */
@media (max-height: 420px) {
  .dock {
    display: none;
  }
}
body:has(input:focus, textarea:focus, [contenteditable]:focus) .dock-nav {
  display: none;
}
```

**a) Barra de navegação** (`dock-nav`): home, catálogo, preços, blog, conta e o estado 1 das ferramentas.

- Grade de 5: `grid-cols-[minmax(44px,.8fr)_minmax(0,1.25fr)_auto_minmax(0,1.25fr)_minmax(44px,.8fr)]`.
- Itens: **Início** (`house`), **Ferramentas** (`layout-grid`), **Enviar** (centro), **Buscar** (`search`), **Menu** (`menu`). Todos com ícone de 22 px + rótulo de 11 px, altura 52 px. Atual: `text-foreground font-semibold` + `aria-current="page"`; demais `text-muted-foreground`.
- Botão central: círculo de 50 px que sobe 22 px acima da barra, ícone `plus`, rótulo "Enviar" embaixo. Abre o seletor de arquivo (na home: o envio inteligente; na ferramenta: o envio da própria ferramenta).
  - Em repouso é **neutro**: `bg-foreground text-background`, com `ring-4 ring-background`.
  - Fica **verde** (`bg-cta text-cta-foreground`, com o degrau) só quando nenhum botão `cta` está visível na tela. Implementação: `IntersectionObserver` (threshold 0.6) sobre os elementos `[data-main-cta]`; se nenhum intersecta, a barra recebe `is-armed`. Assim nunca há dois verdes competindo.
- "Menu" abre uma folha inferior com: IA, Fluxos, Preços, Blog, Conta, tema, links legais.

**b) Barra de ação** (`dock-action`): estados 2, 3 e 4 das ferramentas, Fluxos e editores.

- `rounded-[28px] p-2 pb-[11px]`, duas linhas:
  1. Contexto, uma linha com reticências: `text-[0.8125rem] text-muted-foreground`, com o trecho principal em `text-foreground font-medium`.
  2. Ações: um item lateral rotulado (52 px de largura, ícone + rótulo de 11 px) e o botão principal `cta lg` ocupando o resto.

| Estado        | Contexto                                             | Lateral                                         | Principal                                                                                                                                 |
| ------------- | ---------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 2 opções      | "relatorio-estagio-final.pdf · 4,8 MB · Recomendado" | **Mais** (`plus`, adiciona arquivos) à esquerda | **Comprimir PDF →**                                                                                                                       |
| 3 processando | "Comprimindo as imagens · página 8 de 12"            | **Cancelar** (`x`) à direita                    | botão ocupado, não clicável: "Comprimindo… 64%" em `bg-primary-soft text-primary-soft-foreground`, com o preenchimento acompanhando `--p` |
| 4 resultado   | "Prontinho. 75% mais leve · 4,8 → 1,2 MB"            | **Compartilhar** (`share-2`) à direita          | **Baixar PDF** + tamanho                                                                                                                  |

- Itens laterais sempre têm rótulo de texto. Nada de ícone sozinho na barra.
- Em editores (Editar, Assinar, Organizar), a barra de ferramentas do editor fica **no topo do palco**, não embaixo; embaixo fica só a barra de ação com "Aplicar" / "Baixar".
- O banner de cookies, enquanto aberto, aparece **acima** da barra (`bottom: calc(96px + env(safe-area-inset-bottom))`) como cartão, nunca por baixo dela.

### 10.12 Rodapé

- Fundo `bg-background`, `border-t border-border`, padding 48 px (celular) / 72 px (desktop) e `.pb-dock`.
- Logo + uma frase; 4 colunas de links no desktop (Organizar, Converter, Editar e proteger, BoraPDF), 2 colunas no celular; títulos em `.eyebrow`; links com 44 px de altura no celular.
- Linha final: "© 2026 BoraPDF" + Privacidade · Termos de uso · Cookies em `text-[0.8125rem] text-muted-foreground`.
- Sem ícones de rede social enquanto não houver perfis reais.

### 10.13 Avisos e toasts

Aviso em linha (dentro do fluxo):

```
flex gap-3 rounded-lg p-4 text-sm
```

| Tipo        | Fundo                                                       | Ícone / título                            | Quando                                                             |
| ----------- | ----------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------ |
| dica        | `bg-highlight-soft`                                         | `target` em `text-highlight-text`         | atalho útil antes de uma escolha ("Portal com limite de tamanho?") |
| atenção     | `bg-warning-soft`                                           | `triangle-alert`, título `text-warning`   | consequência irreversível (o texto vira imagem)                    |
| erro        | `bg-destructive-soft ring-1 ring-inset ring-destructive/35` | `circle-alert`, título `text-destructive` | o arquivo não serve, a senha tá errada                             |
| neutro      | `bg-muted`                                                  | `info` em `text-muted-foreground`         | informação sem urgência (sem ganho, em ativação)                   |
| privacidade | sem fundo                                                   | `lock` em `text-primary`                  | linha de confiança                                                 |

Todo erro tem três partes: o que houve, por quê, e o que fazer (com botão quando existe um conserto). Corpo do aviso em `text-foreground`.

Toast (sonner): só para confirmação curta que não pede ação ("Link copiado", "Nos favoritos"). `rounded-full bg-foreground text-background px-4 h-11 text-sm font-medium shadow-pop`. Posição: **topo-centro no celular** (para não brigar com a barra) e canto inferior direito no desktop. Duração de 3 s; erro nunca vai em toast, vai em aviso em linha perto do que causou.

### 10.14 Diálogos e folhas

- Celular: folha inferior (`Sheet side="bottom"`): `rounded-t-3xl bg-popover p-4 pb-[calc(16px+env(safe-area-inset-bottom))]`, puxador de 36 × 4 px `bg-border-strong` no topo, altura máxima 85dvh com rolagem interna. A ação principal fica no fim da folha, largura total.
- Desktop: centralizado, `max-w-md rounded-2xl bg-popover p-6 shadow-pop`.
- Fundo: `bg-brand-ink/50`, sem blur.
- Título em `text-xl font-semibold` (Geist), descrição `text-sm text-muted-foreground`, botões: principal à direita no desktop, empilhados com o principal em cima no celular.
- Fechar: botão de 44 px no canto, `Esc`, toque fora. Foco preso dentro e devolvido ao gatilho.
- Busca (`SearchDialog`): no celular abre em tela cheia com o campo no topo e o teclado já aberto; resultados são cartões de ferramenta em lista; o primeiro leva o selo "É essa".
- Popover e menu: `rounded-xl bg-popover p-1.5 shadow-pop ring-1 ring-inset ring-border`; itens `h-11 rounded-md px-3 hover:bg-accent`.

### 10.15 Outros padrões

- **FAQ**: `<details>` em lista, linha divisória `border-b border-border`, pergunta `text-base font-semibold` com 56 px de altura mínima, ícone `plus` que gira 45° ao abrir, resposta `text-muted-foreground` com `max-w-[68ch]`.
- **Bloco de privacidade** ("Seu arquivo fica com você."): `.on-inverse rounded-2xl p-6 md:p-16`, título `.text-h2`, três itens com ícone verde, diagrama em HTML (Seu PDF → Navegador → Pronto; "Servidor: não recebe nada nas ferramentas locais"). A ressalva sobre IA e conversões em servidor é obrigatória e fica dentro do bloco.
- **Bloco de fechamento**: cartão `rounded-2xl bg-card ring-1 ring-inset ring-border` com aurora interna, logo grande (88 px), "Bora resolver esse PDF?" em `.text-h2`, botão `cta lg`. É o único `cta` da dobra final.
- **Vazio** (favoritos, histórico, fluxo sem etapas): ícone de 40 px em `text-muted-foreground`, uma frase, um botão `secondary`. Sem ilustração.
- **Esqueleto de carregamento**: blocos `bg-muted rounded-md` estáticos (sem shimmer).
- **Foco**: `outline: 2px solid var(--ring); outline-offset: 2px` em tudo que é interativo. Nunca `outline: none` sem substituto.

---

## 11. Layout por tela

### 11.1 Home (`HomePage.tsx`)

Ordem das seções:

1. **Herói.** `.fx-aurora` atrás. Celular, alinhado ao topo e centralizado: selo "Grátis · zero cadastro" → H1 `.text-display` "**Bora** resolver seu PDF." (com `.hl` em "Bora") → lead com as palavras-chave em negrito → palco (`.stage .stage-glow`) com indicador de passos, **Escolher arquivo** (`cta lg`, largura total, `data-main-cta`), **Tirar foto**, linha de formatos, linha de confiança. Em 390 × 844 tudo isso cabe acima da barra; em 320 × 568 cabem H1, lead, passos e os dois botões. Desktop (≥ 1024): duas colunas, texto à esquerda com 4 atalhos (2 × 2) e palco à direita.
2. **Busca por intenção.** "O que você precisa fazer?" + campo grande + resultados ao vivo (o melhor com selo "É essa") + chips de exemplo.
3. **As mais usadas.** Bento com 10 cartões (seção 10.5) + "Ver todas as 39".
4. **Tudo que dá pra fazer.** Diretório com as 39 ferramentas em 7 grupos. Celular: acordeão de `<details>` (cabeçalho com ícone no tom, nome, contagem, seta; 56 px). Desktop (≥ 900): 4 colunas com todos os grupos abertos e sem contagem. Todos os links existem no HTML nos dois casos (SEO e navegação por teclado).
5. **Privacidade** (bloco invertido).
6. **Feito pra papelada brasileira.** Os 6 itens reais de `BR_FEATURES`, cada um com ícone em tom.
7. **Dupla IA + planos.** Dois cartões lado a lado (empilhados no celular), cada um com um botão `secondary`.
8. **Perguntas frequentes.** As 6 de `HOME_FAQ`.
9. **Fechamento.**
10. Rodapé. Barra de navegação.

Saem: os dois círculos `blur-3xl`, o bloco "Por que BoraPDF?" como grade de 4 cartões (o conteúdo foi absorvido por privacidade, busca e papelada), o bloco amarelo de IA.

### 11.2 Página de ferramenta (`ToolPage.tsx` + `ToolWorkspace.tsx`)

Cabeça, igual nos 4 estados: trilha (Início › Categoria › Ferramenta, com reticências no item atual) + favoritar e compartilhar (44 px cada) → H1 `.text-h1` com o nome da ferramenta → lead → selos ("No seu aparelho" **ou** "Processa em servidor" **ou** "IA · precisa de conta"; e "Grátis · zero cadastro" quando for verdade). No celular, cabeça centralizada.

Palco: largura máxima 720 px, `.stage-live`. Abaixo do palco, o conteúdo de SEO em coluna de 768 px: "Como {verbo} PDF" (3 passos numerados), cartão de segurança, seções de conteúdo, FAQ, ferramentas relacionadas (chips com tom).

| Estado                           | Palco                                                                                                                                                                                                                       | Barra do celular                               | Desktop                                         |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------- |
| **1. Manda** (vazio)             | `.stage-glow`; passos; área de envio; linha de confiança                                                                                                                                                                    | navegação (o botão central abre o seletor)     | botão dentro da zona                            |
| **2. Ajusta** (arquivo + opções) | contorno neutro; lista de arquivos; "Adicionar mais"; pergunta curta como `h2` ("Quer deixar como?") com a frase "Já tá no Recomendado. Com pressa, é só comprimir."; controle segmentado; dica; opções; linha de confiança | ação: contexto + Mais + **Comprimir PDF**      | botão `cta lg` de largura total no fim do palco |
| **3. Processando**               | contorno neutro; passos com `is-busy`; painel de progresso                                                                                                                                                                  | ação: botão ocupado + Cancelar                 | Cancelar como `ghost` abaixo da frase           |
| **4. Baixa** (resultado)         | `.stage-glow`; painel de resultado                                                                                                                                                                                          | ação: contexto + **Baixar PDF** + Compartilhar | Baixar e Compartilhar dentro do palco           |

Regras:

- A opção padrão já vem marcada, e a tela diz isso. O usuário com pressa toca uma vez no estado 2.
- Aviso de consequência (ex.: Extremo transforma o texto em imagem) aparece **no momento da escolha**, junto da opção, não depois.
- Em telas baixas (`max-height: 620px` e largura < 640): o lead fica em 2 linhas, o ícone da zona de envio some e as margens da cabeça encolhem, para o botão verde aparecer na primeira dobra de um iPhone SE.
- Ao trocar de estado, a página rola para o topo do palco se ele não estiver visível (`scrollIntoView({ block: "start" })`, respeitando movimento reduzido).
- Ferramentas com editor (canvas): o palco pode ir a 1120 px; a barra de ferramentas do editor fica grudada no topo do palco; nada de segunda barra fixa embaixo.
- Ferramenta "em ativação" (IA sem provedor, conversão sem serviço): estado 1 mostra aviso neutro no lugar da zona de envio, com as relacionadas logo abaixo. Não simula nada.

### 11.3 Catálogo (`/ferramentas`)

- H1 "Todas as ferramentas de PDF" (a contagem fica no lead e no `<title>`), lead de uma frase.
- Campo de busca grudado abaixo do cabeçalho ao rolar (`sticky top-14`), filtrando ao digitar.
- Chips de categoria com rolagem horizontal **dentro do próprio trilho** (`overflow-x-auto`, com `scroll-snap` e degradê de corte na borda direita); a página em si nunca rola na horizontal.
- Sete seções com `h2` (rótulo de `CATEGORY_LABELS`, ícone no tom, contagem) e cartões em lista: 1 coluna (celular), 2 (≥ 640), 3 (≥ 1024).
- Sem resultado: estado vazio com "Limpar busca".

### 11.4 Preços (`/precos`)

- H1 + lead; alternador Mensal | Anual (controle segmentado; o desconto anual em selo `brand`).
- Cartões de plano: 1 coluna no celular, com o **Grátis primeiro**; 3 colunas em ≥ 900. Cada cartão: nome, preço em `font-display text-4xl font-bold` com "/mês" em `text-muted-foreground`, uma frase, lista com `check` em `text-primary`, botão.
- Plano em destaque: `ring-2 ring-primary` + selo `brand`. O selo atual "Mais escolhido" (linha 126) **sai**: é uma afirmação que não dá para comprovar. Entra "Pra quem usa IA todo dia", que descreve a quem serve.
- O botão do plano grátis é `cta` ("Usar grátis agora", leva às ferramentas); os pagos usam `default`. Enquanto as assinaturas estiverem em ativação: botão `secondary` desabilitado "Em breve" + aviso neutro acima dos cartões.
- Tabela comparativa: no celular vira lista por plano; nada de tabela com rolagem lateral.
- FAQ de planos e fechamento.

### 11.5 Conta (`/conta`)

- Coluna única de 420 px, centralizada, um cartão `rounded-2xl p-6`.
- Abas Entrar | Criar conta em controle segmentado. Campos da seção 10.3. Botão principal `default lg` de largura total. "Continuar com Google" em `outline lg`. Links "Esqueci a senha" e "Entrar sem senha" como `link`.
- Acima do formulário, linha neutra: "Conta é só pra IA e assinatura. O resto funciona sem cadastro."
- Enquanto contas estiverem em ativação: aviso neutro no lugar do formulário + botão `cta` "Ver ferramentas".
- Logado: cartões empilhados (Plano e créditos, com barra de progresso de créditos; Dados; Sair / Apagar conta em `destructive` dentro de diálogo de confirmação).

### 11.6 Fluxos (`/fluxos`)

- Mesmo palco e mesmos 3 passos: Manda (arquivos) → Ajusta (montar a sequência) → Baixa.
- Sequência como lista vertical numerada de etapas (cartões `rounded-lg` com ícone no tom, nome, resumo das opções, alça de arrastar e botões "subir"/"descer" de 44 px como alternativa ao arrasto, remover). "Adicionar etapa" abre folha com as ferramentas compatíveis.
- Barra de ação: contexto "3 etapas · 2 arquivos" + **Executar fluxo**.
- Progresso: lista das etapas com check, arco girando ou número, mais a barra geral.

### 11.7 Blog, conteúdo e legal

- Lista do blog: cartões em 1/2/3 colunas, sem imagem de capa obrigatória; categoria em `.eyebrow`, título `text-lg font-semibold`, 2 linhas de resumo, data em `.num`.
- Artigo e páginas de conteúdo: coluna de 68ch, `.prose-tool` atualizada (H2 em `.text-h2` reduzido para `1.5rem` a `1.875rem`, H3 em Geist 600, parágrafos `text-[1.0625rem] leading-[1.7]`, links `text-primary underline`, listas com marcador `text-primary`, citações com barra lateral `border-l-2 border-primary`, tabelas com rolagem dentro de um contêiner `overflow-x-auto`).
- No fim de todo artigo: cartão com a ferramenta relacionada e botão `cta`.
- Legal (privacidade, termos, cookies): mesma coluna, sem aurora, sem realce, sem gíria (ver VOZ.md). Sumário no topo, data da última atualização em `.num`.
- 404: centralizado, "404" em `.text-stat text-muted-foreground`, H1, uma frase, busca e dois botões.

### 11.8 Banner de cookies

Cartão `rounded-2xl bg-popover p-4 shadow-pop ring-1 ring-inset ring-border`, largura máxima 480 px; celular: acima da barra inferior; desktop: canto inferior esquerdo. Dois botões de **mesmo peso visual** (`outline` "Só o essencial" e `default` "Aceitar todos", mesma altura e largura). Não bloqueia a página nem cobre o botão principal.

---

## 12. Responsividade

| Largura     | O que vale                                                                                                                                                           |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 320 a 359   | lateral 16 px; passos compactos (círculo de 24 px, texto de 14 px); selos podem quebrar em 2 linhas; rótulos da barra em 11 px; nenhum texto cortado sem reticências |
| 360 a 639   | base do projeto. 1 coluna. Barra inferior ativa. Botão principal de largura total                                                                                    |
| 640 a 767   | grades de 2 colunas; palco com 720 px máx.; barra inferior ainda ativa                                                                                               |
| 768 a 1023  | barra inferior some; cabeçalho completo; ações voltam para dentro do palco; padding do palco 20 px                                                                   |
| 1024 a 1439 | herói da home em 2 colunas; bento de 4 colunas; diretório em 4 colunas (a partir de 900)                                                                             |
| ≥ 1440      | conteúdo trava em 1120 px; só a aurora e os fundos vão de borda a borda                                                                                              |

Regras fixas:

- **Zero rolagem horizontal** de página em qualquer largura a partir de 320 px. `body { overflow-x: clip }` é rede de segurança, não solução: o teste mede `scrollWidth === clientWidth`.
- Todo filho de grid ou flex com texto leva `min-w-0`; nome de arquivo usa `truncate`; palavras longas, `break-words`.
- Alvo de toque ≥ 44 × 44 px, com 8 px entre alvos vizinhos. Ações principais na metade de baixo da tela no celular.
- Tipografia fluida por `clamp()`; nada de `vw` puro. Zoom de 200% não quebra o layout nem esconde conteúdo.
- Usar `dvh` (não `vh`) para alturas ligadas à tela; `env(safe-area-inset-*)` em tudo que é fixo.
- Hover só dentro de `@media (hover: hover)`.
- Paisagem no celular / teclado aberto: a barra inferior some (seção 10.11) e as ações ficam no fim do palco.

---

## 13. Checklist de acessibilidade e performance

### Acessibilidade (WCAG 2.2 AA, Lighthouse 100)

- [ ] Texto ≥ 4,5:1 e componentes/bordas de campo ≥ 3:1 nos dois temas (tabela da seção 2.6). Conferir com axe em claro e escuro.
- [ ] Verde-elétrico nunca como cor de texto ou ícone isolado no tema claro.
- [ ] Um `h1` por página; hierarquia sem pulos; `main`, `header`, `nav` (com `aria-label` distinto: "Principal", "Trilha", "Atalhos"), `footer`.
- [ ] Foco visível (2 px, `--ring`, offset 2 px) em tudo; ordem de foco igual à ordem visual; foco não fica escondido atrás da barra fixa (`scroll-padding-bottom: 112px`).
- [ ] Alvos ≥ 44 px (WCAG 2.5.8 pede 24; o projeto usa 44).
- [ ] Arrastar sempre tem alternativa por toque/teclado (botões subir/descer; seletor de arquivo além do arrastar-e-soltar).
- [ ] `aria-label` neutro e descritivo, sem gíria ("Enviar arquivo", "Remover arquivo relatorio.pdf", "Alternar tema"). Ver VOZ.md.
- [ ] Indicador de passos: `ol` + `aria-current="step"` + `aria-label` com a posição.
- [ ] Progresso: `role="progressbar"` + região `aria-live="polite"` com anúncios espaçados. Resultado e erro anunciados; foco movido para o título do resultado.
- [ ] Erros ligados ao campo (`aria-describedby`, `aria-invalid`), nunca só por cor.
- [ ] Diálogos e folhas com foco preso, `Esc` e retorno de foco (Radix já faz; não quebrar).
- [ ] `prefers-reduced-motion` respeitado (seção 8.5). Nada pisca mais de 3 vezes por segundo.
- [ ] `prefers-color-scheme` respeitado na primeira visita; a escolha manual persiste; sem flash de tema errado (script inline no `head`, como hoje).
- [ ] Ícones decorativos com `aria-hidden`; botão só com ícone sempre tem `aria-label`.
- [ ] `lang="pt-BR"`; zoom não bloqueado (`user-scalable` livre).

### Performance

- [ ] Animação só com `transform` e `opacity`. Nenhuma biblioteca de animação.
- [ ] `backdrop-filter` apenas em cabeçalho e barra inferior. Nenhum `filter: blur()` grande.
- [ ] Nenhuma imagem decorativa: aurora, pontos, ilustrações do bento e diagrama de privacidade são CSS/HTML/SVG inline.
- [ ] Fontes só de `@fontsource`, 3 arquivos woff2 latinos, `font-display: swap`, preload de 2 (Geist e Bricolage).
- [ ] Nenhuma CDN de terceiros.
- [ ] Animações em loop só enquanto visíveis e só durante o processamento; `breathe` só em ≥ 768 px.
- [ ] Seções abaixo da dobra da home com `content-visibility: auto` e `contain-intrinsic-size` (diretório, FAQ, papelada).
- [ ] CLS: reservar a altura do palco entre estados (`min-height` por estado), o `mb-[3px]` do botão verde e as dimensões de todos os ícones.
- [ ] A barra inferior e o cabeçalho não causam reflow ao aparecer (posição fixa, altura constante).
- [ ] View Transitions desligadas em editores com canvas.
- [ ] Metas: LCP < 2,0 s em 4G médio (o LCP é o H1, texto), CLS < 0,02, INP < 200 ms.

---

## 14. Marca: o que muda e o que não muda

### Não muda

- O nome **BoraPDF** e a marca-nominal "bora" + "pdf".
- O conceito do logo: uma folha com a dobra no canto e uma seta para a frente.
- O verde como cor-âncora, o amarelo-ipê `#FFC23A` e o azul-noite `#0F1B2D`.
- Bricolage Grotesque como fonte de título e da marca-nominal.
- URLs, nomes das ferramentas, H1 com palavra-chave, títulos e descrições de SEO (ajuste só de tom onde VOZ.md indicar).

### Muda

**`src/config/brand.ts` → `colors`:**

| Chave             | Antes     | Depois                                                             |
| ----------------- | --------- | ------------------------------------------------------------------ |
| `primary`         | `#0B7A55` | `#006D42` (verde-fundo: texto, `theme-color` de destaque, e-mails) |
| `electric` (nova) | —         | `#1FF193` (verde-bora: bloco do logo, botão principal)             |
| `accent`          | `#FFC23A` | `#FFC23A` (igual)                                                  |
| `ink`             | `#0F1B2D` | `#0F1B2D` (igual)                                                  |
| `coral`           | `#F2545B` | `#F2545B` (igual)                                                  |
| `paper`           | `#FFFDF7` | `#F8FAFC`                                                          |

`theme-color`: `#F8FAFC` no claro e `#080F18` no escuro (duas metatags com `media`).

**`src/components/brand/Logo.tsx` → `LogoMark`:**

| Parte                 | Antes                    | Depois                        |
| --------------------- | ------------------------ | ----------------------------- |
| Bloco (`rect`, rx 17) | `BRAND.colors.primary`   | `BRAND.colors.electric`       |
| Folha                 | `#FFFFFF`                | `BRAND.colors.ink`            |
| Dobra                 | `BRAND.colors.accent`    | `BRAND.colors.accent` (igual) |
| Seta                  | traço `BRAND.colors.ink` | traço `BRAND.colors.electric` |

O logo fica igual nos dois temas (bloco verde-elétrico com folha azul-noite funciona sobre claro e escuro). Marca-nominal: `font-display font-extrabold tracking-[-0.03em]`, "bora" em `text-foreground` e "pdf" em `text-primary`.

**Ativos derivados:** regenerar favicon, ícones de PWA, `apple-touch-icon` e imagem de compartilhamento com `scripts/brand-assets.mts` depois de atualizar `brand.ts`. A imagem de compartilhamento usa fundo azul-noite, logo, "Bora resolver seu PDF." em Bricolage e o realce amarelo em "Bora".

**Paleta em uma linha:** verde-elétrico para agir, verde-fundo para ler, amarelo-ipê para um destaque, azul-noite para todo o resto.

---

## 15. Migração do código atual

Ordem sugerida: tokens e fontes → primitivos (`button`, `card`, `input`, `badge`, `dialog`, `sheet`, `sonner`) → logo → cabeçalho, barra inferior e rodapé → casca da ferramenta (palco, passos, envio, progresso, resultado) → home → demais telas → textos (VOZ.md).

### 15.1 `accent` deixou de ser amarelo

Os primitivos em `src/components/ui` não mudam (eles querem o hover neutro). Fora deles, trocar à mão:

| Arquivo                                   | Linha(s)  | Hoje                                                                                     | Passa a ser                                                                        |
| ----------------------------------------- | --------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `src/routes/precos.tsx`                   | 125       | selo amarelo `bg-accent … text-accent-foreground` ("Mais escolhido")                     | badge `brand` com o texto novo (seção 11.4)                                        |
| `src/routes/precos.tsx`                   | 191       | `bg-gradient-to-br from-accent/20 to-secondary`                                          | cartão padrão (`bg-card ring-1 ring-inset ring-border`) ou aviso neutro `bg-muted` |
| `src/router.tsx`                          | 47        | `hover:bg-accent` num botão `outline`                                                    | nada a fazer (já é o hover neutro); só trocar para `<Button variant="outline">`    |
| `src/components/tool/opts.tsx`            | 111       | selo `bg-accent text-[10px]`                                                             | badge `brand` ("Padrão"), 13 px                                                    |
| `src/components/tool/ToolPage.tsx`        | 40        | `border-accent bg-accent/20`                                                             | badge `outline` ou `tone` conforme o caso                                          |
| `src/components/tool/ToolPage.tsx`        | 61        | estrela `fill-accent text-accent`                                                        | `fill-highlight text-highlight-text`                                               |
| `src/components/tool/ToolPage.tsx`        | 154, 159  | selos `border-accent` / `bg-accent`                                                      | badges da seção 10.4 (neutro, `brand`, `tone`)                                     |
| `src/components/tool/ToolIcon.tsx`        | 91, 98    | `bg-accent/25`, `from-accent/40 to-secondary`                                            | mapa de tons da seção 2.5 (sem degradê)                                            |
| `src/components/tool/ToolCard.tsx`        | 20, 24    | selos `bg-accent/30`, `bg-accent` com 11 px                                              | badges `tone` / `outline`, 13 px                                                   |
| `src/components/home/RecentFavorites.tsx` | 36        | `fill-accent text-accent`                                                                | `fill-highlight text-highlight-text`                                               |
| `src/components/home/HomePage.tsx`        | 68, 72    | dois círculos `blur-3xl`                                                                 | removidos; entra `.fx-aurora`                                                      |
| `src/components/home/HomePage.tsx`        | 85        | sublinhado SVG `text-accent`                                                             | removido; entra `.hl` na palavra "Bora"                                            |
| `src/components/home/HomePage.tsx`        | 230       | `from-accent/20 to-secondary`                                                            | cartão padrão                                                                      |
| `src/components/home/HomePage.tsx`        | 246 a 279 | `bg-brand-ink text-white`, `text-white/75`, `text-brand-yellow`, botão `bg-brand-yellow` | bloco `.on-inverse` com classes semânticas; o botão vira `secondary`               |
| `src/components/tool/PageGrid.tsx`        | 118       | `text-white`                                                                             | `text-primary-foreground` (ou `text-cta-foreground` se o fundo for `bg-cta`)       |

Os `accent-[var(--color-primary)]` em `opts.tsx:105`, `ocultar-dados.tsx:493` e `preencher-formulario.tsx` (164, 194, 240) são a propriedade CSS `accent-color` de checkbox/rádio nativos, não o token: continuam como estão.

Depois da troca, buscar no `src` (fora de `components/ui`) por `accent`, `brand-yellow`, `brand-ink`, `text-white`, `bg-white`, `blur-3xl` e confirmar que não sobrou nada sem intenção.

### 15.2 `primary` ficou mais escuro no claro

- `bg-primary` + `text-primary-foreground` (38 usos) continua correto: verde-fundo com texto branco, 6,46:1. Onde esse par era **o botão principal da tela**, trocar para `<Button variant="cta">`. Critério: é a ação que conclui a tarefa da página? Então é `cta`. Caso contrário fica `default`.
- `text-primary` (74) e `border-primary` (47) não precisam de mudança.
- No escuro, `--primary` é o verde-elétrico com texto azul-noite; conferir os lugares que escreveram `text-white` sobre `bg-primary`.

### 15.3 Demais pontos

- `--radius` novo: revisar componentes que usavam `rounded-lg` esperando 12 px em elementos muito pequenos (checkbox, miniaturas); usar `rounded-sm` ou valor explícito.
- `font-display` (62 usos): manter só em H1, H2, marca e títulos de resultado. Em título de cartão, rótulo e botão, remover.
- `shadow-[var(--shadow-card)]` e afins (29 usos): trocar por `shadow-card`, `shadow-pop`, `shadow-stage`.
- Tamanhos de `<Button>` (115 usos): `size="sm"` hoje tem 32 px; passa a 44 px. Revisar barras de ferramentas dos editores e usar `size="xs"` onde o desktop precisa de densidade.
- Diretório da home: `<details>` por grupo; em ≥ 900 px um efeito define `open` em todos (e remove ao voltar para o celular), com `::details-content { content-visibility: visible }` como reforço onde houver suporte. O HTML do servidor já sai com os links dentro.
- Barra inferior: um componente `Dock` com dois modos (`nav` | `action`), montado no layout raiz; as páginas de ferramenta informam o modo e o conteúdo por contexto. Nunca renderizar os dois.
- Remover o pacote `@fontsource-variable/inter` e seus imports em `src/styles.css` e `src/routes/__root.tsx`.
- Não usar sintaxe de cor relativa (`oklch(from …)`) nem `color-mix()` sem alternativa: todos os tons derivados já existem como token.
- Testes: atualizar seletores que dependem de texto (os textos mudam, ver VOZ.md) preferindo `getByRole` com o nome acessível neutro; manter a verificação de rolagem horizontal em 320 px e rodar axe nos dois temas.
