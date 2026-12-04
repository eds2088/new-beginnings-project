# Benchmark de concorrentes

**Data da pesquisa:** 17/11/2026. **Método:** 5 agentes de pesquisa web (busca e leitura de páginas públicas), mais uma síntese. Dados completos com fontes: `docs/pesquisa-marca-e-concorrentes.json`.

> **Limitação importante:** os sites oficiais dos concorrentes (ilovepdf.com, smallpdf.com, adobe.com etc.) **não abriram** no ambiente de pesquisa, que tinha acesso de rede restrito. Os números vêm de páginas de terceiros, trechos de busca e lojas de apps, e aparecem como "não confirmado" quando divergem. Confira os preços nas páginas oficiais antes de tomar decisões comerciais.

## Comparativo

| Produto | Ferramentas | Grátis | Pago (público) | IA | Onde processa | Lacunas para o Brasil |
|---|---|---|---|---|---|---|
| **iLovePDF** | 30+ (não confirmado) | "Acesso limitado", sem números públicos | Premium US$ 9/mês ou US$ 60/ano. Na loja BR: R$ 17,90–22,90/mês | Resumo, tradução, Smart Split (2.000 créditos/mês no Premium) | Servidor (apaga em ~2 h) | Preço em US$ no site, queixas de cobrança e cancelamento no Reclame Aqui, nada para NF-e/boleto/CPF |
| **Smallpdf** | 30–48 (inconsistente) | ~2 tarefas/dia | Pro ~US$ 9–15/mês. Loja BR R$ 39,90–79,90/mês | Chat, resumo, tradução | Servidor (UE, ISO 27001) | Grátis muito restrito, queixas de cobrança no teste |
| **PDF24 Tools** | 25–40 | Tudo grátis, sem cadastro | Sem plano pago (anúncios) | Nenhuma | Servidor (apaga em ~1 h) | Sem IA, interface com anúncios, sem foco no Brasil |
| **Adobe Acrobat online** | 25+ | 1 transação por ferramenta (premium a cada 30 dias), login para baixar | Standard/Pro/Studio US$ 14,99–24,99/mês (anual) | AI Assistant (pago à parte) | Servidor (Document Cloud) | Muro de login, preço alto para o Brasil |
| **PDF2Go** | ~30 | Limitado (~50 MB, lote pequeno) | Créditos: Starter ~US$ 6,42 / Pro ~US$ 23,17 por mês | Resumo, chat, tradução (consomem mais créditos) | Servidor (apaga em 24 h) | Modelo de créditos confuso, EUR/USD, IOF |
| **Sejda** | 30+ | 3 tarefas/hora, 50 MB, 200 páginas | Passe semanal US$ 5 (sem renovação), US$ 7,50/mês | Não confirmada | Servidor (apaga em 2 h) | Limites baixos, sem IA |
| **Soda PDF** | — | 2 arquivos/dia ou 3 MB | ~US$ 7/mês (anual) | Chat, resumo, tradução (pagos) | Nuvem + desktop | Grátis muito restrito, reputação de cobrança |
| **Stirling-PDF** | 50+ (código aberto) | Auto-hospedado | Pro US$ 8–12/usuário | Não | Servidor do próprio cliente | Exige TI; não é para o usuário comum |
| **PDFgear** | Suíte completa | Grátis (modelo pouco claro) | Divergente | Copilot (ChatGPT) | Local nos apps; IA na nuvem | Modelo de negócio incerto |
| **ChatPDF** | Só IA | ~2 PDFs/dia | Plus ~US$ 19,99/mês | Chat com citações | Servidor | Só IA, sem ferramentas de PDF |

### Principais conclusões

1. **Ninguém processa localmente na web por padrão** entre os líderes, e todos dependem de upload. Processar no navegador é diferencial real de privacidade e de custo.
2. **Planos grátis cada vez mais restritos** (Smallpdf ~2 tarefas/dia, Soda 2 arquivos/dia, Adobe com muro de login). Um grátis generoso e sem cadastro é a principal arma de aquisição.
3. **Nenhum concorrente com Pix ou boleto confirmado no checkout.** Preços em dólar geram IOF e cartão recusado, e o Reclame Aqui concentra queixas de renovação automática e dificuldade de cancelar.
4. **Nada voltado a documentos brasileiros:** NF-e/DANFE, boleto, tarja de CPF/CNPJ, rubrica de contrato, limites dos portais públicos.
5. **SEO:** todos usam uma página por ferramenta e idioma com slugs traduzidos (`/pt/juntar-pdf`). O nosso domínio `.com.br` com slugs em português na raiz compete diretamente.

## Oportunidades priorizadas e situação no produto

Valor ao usuário e custo operacional, segundo a síntese da pesquisa.

| # | Oportunidade | Valor | Custo | Situação |
|---|---|---|---|---|
| 1 | Processamento 100% local por padrão, com prova visível | high | low | ✅ Implementado: processamento local por padrão; prova verificável em /sobre (modo avião, aba Rede). |
| 2 | Ferramentas locais grátis, sem cadastro e sem cota diária | high | low | ✅ Implementado: ferramentas locais sem cadastro e sem cota. |
| 3 | Preço em R$ com Pix e boleto via Mercado Pago, sem IOF | high | low | 🟡 Parcial: preços em R$; passes via Pix pelo Checkout Pro do Mercado Pago. Boleto e Pix Automático na assinatura recorrente: não. |
| 4 | Tarja automática de CPF, CNPJ, RG, CNH, PIS, telefone, e-mail e chave Pix | high | low | 🟡 Parcial: CPF e CNPJ (com dígito verificador), e-mail, telefone, CEP, RG, cartão e termos livres. CNH, PIS e chave Pix: roadmap. |
| 5 | Compressão com tamanho-alvo e presets por destino (WhatsApp, e-mail, portais) | high | low | ✅ Implementado (grupo de otimização): níveis + meta de tamanho (1, 2, 5, 10, 25 MB). |
| 6 | NF-e: XML para DANFE em PDF, e DANFE/XML para planilha | high | low | 🟡 Parcial: DANFE → planilha via IA (Extrair dados). XML → DANFE: roadmap. |
| 7 | Boleto: extrair linha digitável, valor, vencimento e beneficiário, em lote | high | low | 🟡 Parcial: extração de boleto via IA, um arquivo por vez. |
| 8 | Lote local ilimitado no plano grátis | high | low | ✅ Implementado: ferramentas em lote (batch) geram ZIP, sem cota. |
| 9 | Passe avulso via Pix (24 h ou 7 dias) sem renovação automática | high | low | ✅ Implementado: passe de 1 e 7 dias, sem renovação (código pronto; depende de credenciais do MP). |
| 10 | Cobrança transparente: cancelar em 1 clique, teste sem cartão, aviso antes da renovação | high | low | 🟡 Parcial: cancelamento em 1 clique na conta, com cancelamento real no MP. Aviso antes da renovação: roadmap (e-mail transacional). |
| 11 | Busca por intenção em português na página inicial | high | low | ✅ Implementado: busca por intenção local (16 casos testados). |
| 12 | Receitas encadeadas sem reenviar o arquivo | high | low | ✅ Implementado: 'Continuar com…' sem novo upload + /fluxos (sequência de etapas). |
| 13 | Assinatura gov.br e ICP-Brasil: preparar, orientar e verificar | high | low | 🟡 Parcial: orientação honesta (assinatura visual x gov.br x ICP-Brasil). Verificação de assinatura: roadmap. |
| 14 | OCR em português grátis no navegador | high | low | ✅ Implementado (grupo OCR): Tesseract por/eng/spa no navegador. |
| 15 | SEO em pt-BR por intenção e por documento brasileiro | high | low | ✅ Implementado: página por intenção, SSR, JSON-LD, sitemap e blog com tutoriais BR. |
| 16 | Kits para situações brasileiras (matrícula, concurso, aluguel, admissão) | high | low | 🟡 Parcial: fluxos prontos (juntar + comprimir etc.). Kits por situação: roadmap. |
| 17 | Compartilhar direto no WhatsApp e histórico local | high | low | 🟡 Parcial: botão Compartilhar (Web Share: WhatsApp e outros) + recentes locais. |
| 18 | Scanner pelo celular em PWA (câmera para PDF), sem instalar app | high | low | 🟡 Parcial: 'Tirar foto' (câmera) em JPG para PDF e OCR de imagem + manifest PWA. Recorte e perspectiva automáticos: roadmap. |
| 19 | IA com dados minimizados: texto extraído local e CPF tarjado antes de enviar | high | low | 🟡 Parcial: texto extraído localmente (só texto vai à IA). Tarjar CPF antes de enviar à IA: roadmap. |
| 20 | Página de privacidade e LGPD clara, sem retenção, com o código local auditável | high | low | ✅ Implementado: política de privacidade sem promessas falsas + /sobre. |
| 21 | IA em pt-BR com cota diária grátis e respostas que citam a página | high | medium | ✅ Implementado (depende de provedor): cota diária, citação de página validada no servidor. |
| 22 | Extrato bancário em PDF para Excel, CSV ou OFX | high | medium | 🟡 Parcial: PDF para Excel local (tabelas por posição) + extração de extrato via IA. OFX: roadmap. |
| 23 | Verificador 'pronto para protocolo' (tribunais e órgãos) | medium | low | ⏳ Roadmap. |
| 24 | Marca d'água de finalidade em cópias de documentos | medium | low | ✅ Implementado: marca d'água com texto livre (ex.: 'Cópia para fins de matrícula'). |
| 25 | Uma tabela pública e única de limites (grátis x Pro x Empresas) | medium | low | ✅ Implementado: tabela de planos pública em /precos. |
| 26 | Nenhum anúncio dentro do fluxo da ferramenta | medium | low | ✅ Implementado: AdSlot nunca dentro da área de trabalho. |
| 27 | Plano Empresas para contadores e MEIs | medium | low | 🟡 Parcial: plano Empresas (uma conta). Multiusuário: roadmap. |
| 28 | Programa de educação com e-mail institucional (.edu.br) | medium | low | ⏳ Roadmap. |
| 29 | IA para documentos brasileiros (contrato de aluguel, holerite, contrato social, certidões) | medium | medium | 🟡 Parcial: tipos genéricos (contrato, extrato, currículo, boleto, NF-e) + campos personalizados. |
| 30 | Office de alta fidelidade e IA no servidor, com exclusão imediata e região Brasil | medium | medium | 🟡 Parcial: adaptadores sem retenção. Região Brasil depende do provedor contratado. |
| 31 | API em R$ com créditos pagos via Pix | medium | medium | ⏳ Roadmap. |
| 32 | Tradução de PDF de EN/ES para PT-BR mantendo o layout | medium | high | ⏳ Roadmap. |
| 33 | Bot de WhatsApp (mandar o PDF e receber de volta comprimido ou tarjado) | medium | high | ⏳ Roadmap. |

## Proposta de preços (hipótese)

Ver `MONETIZACAO.md`. Resumo: **Grátis** generoso (ferramentas locais ilimitadas e 3 créditos de IA/dia com conta), **Pro R$ 14,90/mês ou R$ 119/ano**, **passes Pix sem renovação: R$ 4,90 (1 dia) e R$ 12,90 (7 dias)**, **Empresas R$ 39,90/mês**. Todos abaixo da âncora do iLovePDF na loja BR (R$ 17,90–22,90/mês) e bem abaixo de Smallpdf e Adobe.
