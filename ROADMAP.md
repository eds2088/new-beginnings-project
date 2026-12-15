# Roadmap

Prioridade por **valor ao usuário ÷ custo operacional**, a partir do benchmark (`BENCHMARK_CONCORRENTES.md`). Itens marcados como "depende de ativação" já têm código pronto e só precisam de credenciais ou serviço externo.

## Agora: ativação (você)

1. Verificar e registrar os domínios (`node scripts/check-domains.mjs`) e fazer a busca no INPI.
2. Supabase de produção + migrações + SMTP → **contas**.
3. Chave do provedor de IA → **6 ferramentas de IA** (resumir, conversar, extrair, traduzir, reescrever, analisar).
4. Mercado Pago (sandbox, depois produção) → **assinaturas e passes Pix**.
5. Gotenberg (auto-hospedado) ou ConvertAPI → **PowerPoint para PDF**, **.doc/.xls/.odt**, **URL para PDF** e modo de alta fidelidade dos conversores.
6. Revisão jurídica dos textos legais.

## Próximas 4–6 semanas

| Item | Por quê | Esforço |
|---|---|---|
| XML da NF-e → DANFE em PDF (local) | Demanda brasileira forte e barata (XML estruturado, sem IA) | Médio |
| Boleto: extrair linha digitável e vencimento sem IA (regex + validação de dígitos) | Lote grátis para MEIs e contadores | Baixo |
| Tarja de CNH, PIS/PASEP, título de eleitor e chave Pix | Completar a tarja brasileira | Baixo |
| Tarjar CPF automaticamente **antes** de enviar texto à IA (opção) | Privacidade na IA | Baixo |
| Kits por situação (matrícula, concurso, admissão, aluguel) | Fluxos prontos com instruções | Baixo |
| Recorte e correção de perspectiva da foto (scanner pelo celular) | "Câmera → PDF" de qualidade | Médio |
| PWA offline (service worker cacheando `/vendor`) | Uso sem internet, coerente com a proposta | Médio |
| Aviso por e-mail antes da renovação anual | Transparência de cobrança | Baixo |
| Ocultar anúncios para assinantes (`AdSlot hidden`) | Benefício do Pro | Baixo |
| Monitoramento de erros (Sentry, sem PII) | Operação | Baixo |

## Médio prazo

- **Planos de equipe** (assentos, convites, faturamento único) para escritórios e contabilidades.
- **API comercial** (OCR, conversão e compressão em servidor) com chaves por cliente e cobrança por uso.
- **Extrato bancário → OFX** e conciliação simples.
- **Verificador "pronto para protocolo"** (PDF/A, tamanho, fontes embutidas, sem senha) para tribunais e órgãos.
- **Assinatura digital ICP-Brasil e verificação de assinaturas** (integração com provedor certificado).
- **Inglês e espanhol** com tradução humana revisada; só então hreflang e sitemaps por idioma.
- **Fila de tarefas em servidor** (Cloudflare Queues) para lotes grandes de OCR e conversão.
- **Programa educação (.edu.br)** e parcerias com cursinhos.

## Dívidas técnicas conhecidas

- Tipos do Supabase em `src/integrations/supabase/types.ts` estão genéricos (`any`). Regenerar com `supabase gen types` quando o projeto existir.
- CSP completa em modo report-only. Endurecer após observar a produção.
- Bundle inicial de ~160 KB (gzip). Ainda dá para reduzir carregando sob demanda o menu móvel (Radix Dialog) e o `sonner`.
- LCP mobile de laboratório em 3,1–3,3 s (meta 2,5 s). Investigar CSS crítico inline e a ordem de preload.
- O build do qpdf em WASM não reconstrói a tabela xref. O reparo usa o parser do pdf-lib como fallback (`src/engine/repair.ts`), e casos extremos de corrupção continuam irrecuperáveis.
