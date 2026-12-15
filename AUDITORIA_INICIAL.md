# Auditoria inicial — código original "PDF Agora"

**Fonte auditada:** `pdfagora-source-direct.zip` (144 arquivos), recebido em 17/11/2026 e lido arquivo por arquivo.
**Stack original:** React 18, Vite 5, React Router 6, Tailwind 3, shadcn/Radix, Supabase (Auth, Postgres, Storage e 9 Edge Functions em Deno), i18next, Lovable Cloud Auth e PDF.co.
**Destino:** o repositório `new-beginnings-project` (template Lovable com TanStack Start, React 19, Vite 7, Tailwind 4 e Cloudflare Workers). O original não foi copiado como está. Aproveitamos e corrigimos as partes úteis: migrações SQL (mantidas como histórico), prompts e integração de IA (Lovable AI Gateway), integração Mercado Pago, estrutura de páginas, rotas de ferramentas e conteúdo.

> Linha de base: não foi possível *executar* o original contra o backend dele. Não havia credenciais do Supabase do projeto antigo nem a chave do PDF.co. A classificação abaixo vem da leitura do código e do comportamento que ele produz.

## 1. Classificação dos recursos do original

| Recurso | Classificação | Evidência |
|---|---|---|
| Página inicial: área de upload | **Quebrado** | `pages/Index.tsx`: o clique só navega para `/converter-pdf`; o arquivo arrastado não é aproveitado. |
| Página inicial: depoimentos (Ana Silva, Carlos Mendes, Beatriz Costa) | **Fictício** | `testimonials` fixo no código, sem fonte. **Removido.** |
| Selos "LGPD Compliant", "256-bit SSL", "Arquivos deletados em 1h" | **Afirmação sem evidência** | Não existe rotina de exclusão. O bucket `documentos-input` não tem expiração. A coluna `expires_at` existe, mas nada a usa. **Removido.** |
| Catálogo `/ferramentas` | **Parcial** | Proteger, PDF → Imagem, Editar e Traduzir apontam para `/ferramentas`. Word → PDF aponta para `/converter-pdf`, que não converte Word. |
| Converter PDF → Word | **Quebrado (formato errado)** | `convert-pdf/index.ts` chama `/v1/pdf/convert/to/html` do PDF.co e salva como `.doc` ("Word abre HTML"). Entrega HTML renomeado, não DOCX. |
| Converter PDF → Excel | **Parcial / dependente** | PDF.co `to/xlsx`. Exige `PDFCO_API_KEY` e não foi validado. |
| Converter PDF → JPG | **Parcial** | Devolve só `urls[0]`, ou seja, apenas a primeira página. |
| PDF → PowerPoint | **Não implementado** | Anunciado no texto de `ConverterPdf.tsx`, mas não existe na interface nem no backend. |
| Formato desconhecido | **Fallback incorreto** | `endpointMap[format] \|\| "/v1/pdf/convert/to/html"` entrega HTML no lugar do formato pedido. |
| Comprimir PDF | **Simulado / ineficaz** | `compress-pdf` copia as páginas com pdf-lib e apaga metadados, sem reprocessar imagens. A "redução" pode ser zero ou negativa e mesmo assim é exibida. |
| Juntar PDF | **Funcional com ressalvas** | Funciona no servidor, mas exige login, upload ao Storage e consumo de crédito para algo que roda no navegador. Tem falha de IDOR (seção 2). |
| Dividir PDF | **Parcial** | O modo `equal_parts` devolve só a primeira parte ("Return just the first part for now"). Todos os modos geram um único arquivo. |
| `process-document` (fila de jobs) | **Simulado** | Cobra o crédito, cria o registro e um `setTimeout(5000)` marca `concluido` sem processar nada nem gerar arquivo. |
| Resumir / Extrair dados / Reescrever (IA) | **Funcional se configurado** | `ai-process` usa o Lovable AI Gateway (`google/gemini-2.5-flash`). Quando o parse falha, o JSON vira `{raw}`. Não há defesa contra respostas inválidas nem contra injeção de instruções pelo documento. |
| Créditos diários | **Inseguro e inconsistente** | O reset acontece **no navegador** (`useUser.tsx` atualiza `creditos_usados=0`). O consumo é ler, somar e gravar, sem atomicidade (condição de corrida). |
| Planos e assinatura (Mercado Pago) | **Parcial e inseguro** | Webhook sem verificação de assinatura e sem idempotência. Falhas de pagamento não são tratadas. Ver seção 2. |
| Cancelar assinatura | **Quebrado** | `Configuracoes.tsx` só faz `update({ plano: "free" })` no perfil; **a assinatura continua cobrando no Mercado Pago**. |
| Histórico e dashboard | **Funcional** | Leitura com RLS por usuário. |
| Login e-mail/senha e Google | **Funcional** | Supabase Auth + `@lovable.dev/cloud-auth-js`. |
| SEO | **Fraco** | SPA com meta tags injetadas via `useEffect` (crawlers podem não ver). `index.html` com título "ConvertDoc AI". `og-default.png` referenciado, mas inexistente. |
| Idiomas (hreflang) | **Enganoso** | `SEOHead` e `sitemap.xml` anunciam `/es/` e `/en/`, rotas que **não existem**. As páginas estão em português fixo, e os arquivos de tradução cobrem só o menu. |
| Marca | **Inconsistente** | "PDF Agora" e "ConvertDoc AI" misturados em `index.html`, `ConverterPdf.tsx`, `create-payment` e outros. |
| Analytics (GA4) | **Contra a LGPD** | `lib/analytics.ts` carrega o GA4 e chama `config` **antes** de checar o consentimento. |
| Política de privacidade | **Afirmações falsas** | Promete "deletados automaticamente após 1 hora" e "SSL de 256 bits", sem implementação correspondente. |
| Testes | **Inexistentes** | `test/example.test.ts` faz `expect(true).toBe(true)`. O Playwright estava configurado, mas sem testes. |
| Arquivo corrompido | **Lixo** | `src/pages/ComprimirPdf.tsx</tsx` (nome inválido) duplica uma página. |

## 2. Falhas de segurança

1. **Crítica: o usuário altera o próprio plano e os créditos.** A política RLS `"Users can update own profile"` (migração `20260408032757`) libera UPDATE em **todas** as colunas de `profiles`. Qualquer usuário logado roda `update profiles set plano='business', creditos_usados=0` pelo próprio navegador.
   *Corrigido:* migração `20261117120000_seguranca_creditos_assinaturas.sql` revoga UPDATE e libera só a coluna `nome`. Plano e créditos passam a viver em tabelas sem escrita pelo cliente. Testado em `tests/db/migrations.test.ts`.
2. **Alta: IDOR nas Edge Functions.** `compress-pdf`, `split-pdf`, `merge-pdf` e `convert-pdf` recebem `filePath` do cliente e baixam com a **service role**, sem checar se o caminho começa com o `userId`. Um usuário processa e recebe arquivos de outro se souber o caminho.
   *Corrigido por arquitetura:* as ferramentas de PDF rodam no navegador, sem Storage. A rota `/api/convert` recebe o arquivo direto, sem caminhos.
3. **Alta: créditos manipuláveis e sem atomicidade.** Ver item 1 e o reset feito no cliente.
   *Corrigido:* funções `reserve_credits`, `commit_credits` e `refund_credits` (SECURITY DEFINER, executáveis só pelo `service_role`), com UPDATE condicional atômico e idempotência por `request_id`. O crédito é estornado quando o processamento falha.
4. **Média: webhook do Mercado Pago sem autenticação nem idempotência.**
   *Corrigido:* verificação HMAC do cabeçalho `x-signature` com proteção contra replay, tabela `payment_events` com chave única, consulta autoritativa à API do MP e conferência do `external_reference` e do valor contra `checkout_sessions`, gerada no servidor.
5. **Média: cancelamento falso.** Ver seção 1.
   *Corrigido:* `/api/billing/cancel` cancela no Mercado Pago (`PUT /preapproval/{id}`).
6. **Média: GA4 antes do consentimento.**
   *Corrigido:* `lib/analytics.ts` só carrega após consentimento explícito.
7. **Baixa: `job-status` e funções com CORS `*`.** No novo projeto, as rotas `/api` ficam na mesma origem e checam `Origin` nas rotas que alteram estado.
8. **Baixa: o JSON da IA não é validado e o documento pode injetar instruções.**
   *Corrigido:* validação com zod, nova tentativa única, descarte de páginas citadas que não foram enviadas e instrução de sistema que trata o documento como dado.

## 3. Problemas investigados a pedido

| Ponto | Situação encontrada | Tratamento no novo produto |
|---|---|---|
| `process-document` com temporizador | Conclusão fictícia após 5 s | Removido. Nenhuma operação é concluída por tempo. Ferramentas locais terminam quando o arquivo está pronto, e as de servidor quando o provedor responde. |
| `convert-pdf` (PDF.co) | HTML vendido como Word, só a 1ª página em JPG, fallback errado | PDF → Word, Excel e PowerPoint **locais** geram DOCX, XLSX e PPTX reais. O modo de alta fidelidade usa adaptadores (Gotenberg, ConvertAPI ou CloudConvert) e fica **oculto** enquanto não é ativado. O PDF.co não foi mantido: a rota usada para "Word" não gera DOCX. |
| `compress-pdf` com pdf-lib | Sem redução real | Recompressão real das imagens embutidas, com níveis, meta de tamanho e otimização estrutural via qpdf. Se o resultado não ficar menor, o original é devolvido com aviso. |
| Ferramentas sem página | Links para `/ferramentas` | 39 ferramentas no catálogo, cada uma com página, módulo e conteúdo próprios (ver `FERRAMENTAS_IMPLEMENTADAS.md`). |
| Autenticação obrigatória | Login exigido até para juntar PDFs | Ferramentas locais sem cadastro. Conta só para IA e assinaturas. |
| Pagamentos | Ver seção 2 | Reescritos e testados com dublês de rede (`src/server/billing/*.test.ts`). |
| Privacidade e depoimentos | Promessas falsas e depoimentos inventados | Removidos. As afirmações de privacidade agora correspondem ao funcionamento real e podem ser verificadas pelo usuário (página `/sobre`). |
| SEO e idiomas | hreflang para páginas inexistentes, meta tags só no cliente | SSR (TanStack Start), canonical e hreflang só em pt-BR, sitemap gerado do catálogo, JSON-LD por página (ver `SEO.md`). |

## 4. Itens reaproveitados

- **Supabase:** as tabelas `profiles` e `documentos`, o gatilho `handle_new_user` e as migrações originais (mantidas intactas como histórico). O novo esquema estende o antigo sem quebrar compatibilidade. As colunas antigas de plano e crédito foram marcadas como depreciadas, e as assinaturas existentes migram automaticamente.
- **Prompts de IA** (resumo, extração e reescrita) e o **Lovable AI Gateway** como provedor padrão.
- **Mercado Pago** (preapproval), reescrito com as correções da seção 2.
- **Slugs** `juntar-pdf`, `dividir-pdf`, `comprimir-pdf` e `reescrever-texto` mantidos. `converter-pdf`, `resumir-documento` e `extrair-dados` recebem **301** para os novos endereços (`src/tools/redirects.ts`).
- **Temas do blog** (PDF para Word, compressão, OCR), reescritos sem promessas falsas.
