# Monetização

> **Todos os preços são HIPÓTESES de lançamento.** Foram calibrados pelo benchmark de 17/11/2026 (`BENCHMARK_CONCORRENTES.md`), cujos valores vieram de fontes de terceiros. Valide com teste de preço antes de fixar. Nenhuma cobrança real foi feita nem configurada.

## Princípio

- **O que roda no navegador custa quase zero para nós** (não há servidor processando arquivos). Por isso é **grátis, ilimitado e sem cadastro**, e é o motor de aquisição orgânica (SEO) e de recorrência.
- **Cobramos o que tem custo variável** (IA e conversão Office em servidor) e o que tem valor para empresas.
- **Sem armadilhas:** sem teste que vira cobrança, cancelamento em 1 clique (de verdade, no Mercado Pago) e passes sem renovação automática. É o oposto das principais queixas contra os concorrentes no Reclame Aqui.

## Planos (`src/config/plans.ts` + tabela `plan_limits`)

| | Grátis | Pro | Empresas |
|---|---|---|---|
| Preço mensal | R$ 0 | **R$ 14,90** | **R$ 39,90** |
| Preço anual | — | **R$ 119** (≈ R$ 9,92/mês, −33%) | **R$ 399** |
| Ferramentas locais (juntar, comprimir, OCR, assinar, tarjar…) | Ilimitadas, sem cadastro | Ilimitadas | Ilimitadas |
| Créditos de IA por dia | 3 (com conta) | 60 | 250 |
| Tamanho máximo por documento na IA | ~80 mil caracteres | ~600 mil | ~1,5 milhão |
| Extrair dados, Traduzir, Analisar (IA) | — | ✓ | ✓ |
| Conversão Office de alta fidelidade (quando ativada) | — (créditos) | ✓ | ✓ |
| Anúncios | Fora da área de trabalho, com consentimento | Sem anúncios* | Sem anúncios* |

\* Para esconder anúncios de assinantes, passe `hidden={isPaid}` no `AdSlot`. O componente já aceita a propriedade; a checagem do plano no cliente fica para a ativação.

**Passes avulsos** (Checkout Pro do Mercado Pago, Pix ou cartão, pagamento único):

| Passe | Preço | Libera |
|---|---|---|
| 1 dia | **R$ 4,90** | Pro por 24 h |
| 7 dias | **R$ 12,90** | Pro por 7 dias |

## Por que estes valores

- **Âncoras públicas:** iLovePDF R$ 17,90–22,90/mês na loja BR, Smallpdf a partir de R$ 39,90/mês, Adobe a partir de US$ 14,99/mês e Sejda com passe semanal de US$ 5.
- **Pro a R$ 14,90** fica abaixo do líder, em real e sem IOF. O anual com −33% incentiva o compromisso.
- **Passes via Pix** atendem quem precisa uma vez (concurso, matrícula). Nenhum concorrente confirmou Pix no checkout.

## Custo da IA e margem

Um crédito equivale a até 25 mil caracteres (~6 mil tokens de entrada, mais ~1–2 mil de saída).

| Provedor/modelo | Custo aproximado por crédito | 60 créditos/dia × 30 (uso máximo) |
|---|---|---|
| Lovable AI Gateway, `google/gemini-2.5-flash` (padrão do original) | depende da tabela do Lovable; modelos "flash" ficam na casa de frações de centavo de dólar | baixo |
| Anthropic `claude-opus-5-5` (US$ 4 / US$ 20 por milhão) | ~US$ 0,05–0,06 | ~US$ 100/mês (pior caso) |
| Anthropic `claude-haiku-5-5` (US$ 0,10 / US$ 0,50 por milhão) | ~US$ 0,0016 | ~US$ 3/mês |

Recomendações:

- **Uso máximo raramente acontece**, mas o limite diário protege a margem. Com Opus no Pro, o limite deveria ficar menor ou o preço maior. Para um produto de massa, use um modelo econômico (`ANTHROPIC_MODEL=claude-haiku-5-5` ou o Gemini Flash do Lovable) e reserve modelos maiores para Empresas. A escolha é sua; o código só precisa da variável de ambiente.
- O chat usa **1 crédito por pergunta** e envia só os trechos relevantes (BM25 local), com custo previsível.
- Créditos são **estornados automaticamente** quando a IA falha.

## Pagamentos (Mercado Pago)

| Fluxo | Implementação | Situação |
|---|---|---|
| Assinatura mensal/anual (cartão) | `preapproval` + webhook `subscription_preapproval` / `subscription_authorized_payment` | Código + testes com dublês. **Não validado no sandbox.** |
| Passe 1/7 dias (Pix ou cartão) | Checkout Pro `preference` + webhook `payment` | Código + testes com dublês. **Não validado no sandbox.** |
| Upgrade/downgrade | Nova assinatura; a anterior é cancelada no MP quando a nova é aprovada | Testado com dublês |
| Cancelamento | `PUT /preapproval/{id}` `cancelled`; acesso até o fim do período | Implementado |
| Falha de pagamento | `past_due` com 7 dias de tolerância, depois volta ao grátis | Implementado (RPC `effective_plan`) |
| Estorno / chargeback de passe | Passe cancelado na hora | Implementado |
| Direito de arrependimento (CDC, art. 49) | Previsto nos Termos (atendimento por e-mail) | Processo manual |
| Nota fiscal | — | Depende do CNPJ e de um emissor (roadmap) |

**Antes de cobrar de verdade:** CNPJ e razão social em `BRAND.legal`, credenciais de produção do MP, webhook configurado, testes no sandbox com usuários de teste (roteiro em `DEPLOY.md`) e revisão jurídica dos Termos.

## Publicidade

- `src/components/layout/AdSlot.tsx`: AdSense com `VITE_ADSENSE_CLIENT` e slots por posição (`VITE_ADSENSE_SLOT_TOOL`, `VITE_ADSENSE_SLOT_ARTICLE`).
- Só carrega com **consentimento de anúncios** (banner LGPD) e **nunca** dentro da área de trabalho: aparece depois do conteúdo da ferramenta e no fim dos artigos. Altura mínima reservada para não causar mudança de layout (CLS).
- Em ferramentas de documentos sensíveis, anúncio discreto é melhor para a confiança do que mais impressões.

## Outras fontes de receita (avaliação)

| Ideia | Valor | Esforço | Recomendação |
|---|---|---|---|
| **API comercial** (juntar, comprimir, OCR em servidor) | Médio/alto (B2B) | Alto: exige processamento em servidor (as ferramentas hoje são locais) | Depois de tração. Começar com OCR e conversão via Gotenberg. |
| **Planos de equipe** (assentos, faturamento único) | Alto para escritórios | Médio (tabela de times, convites, RLS por time) | Próximo passo do Empresas. |
| **White-label** (contabilidades, cartórios, prefeituras) | Médio | Médio (a marca já é centralizada em `brand.ts`) | Sob demanda. |
| **Licenciamento / on-premise** | Baixo/médio | Alto | Não priorizar. |
| **Parcerias** (certificado digital ICP-Brasil, contabilidade, cursos para concurso) | Médio | Baixo | Afiliação com transparência. |
| **Educação (.edu.br)** | Aquisição | Baixo | Desconto ou Pro grátis para e-mail institucional (roadmap). |

## Métricas a acompanhar (com consentimento)

Uso por ferramenta (`tool_start`, `tool_complete`, `tool_error`), encadeamentos (`chain`), downloads e compartilhamentos, conversão para conta, uso de créditos, conversão para Pro ou passe, churn, motivos de cancelamento e reclamações.
