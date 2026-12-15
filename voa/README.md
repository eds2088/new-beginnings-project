# Voa v3 — modo gratuito

Busca Google Flights e Google Travel Explore pela SerpApi (plano Free, 250 consultas mensais compartilhadas, 50/hora conforme tabela consultada em 30/11/2026). Travelpayouts Data API opcional para referência por pessoa em cache. Nenhuma integração paga ativa, nenhuma reserva ou compra de créditos automática. A franquia é aplicada pelo provedor: não migre para plano pago nem habilite cobrança adicional. Cache local em memória de 15 minutos Google e 60 minutos Travelpayouts, não persistente em serverless.

## Instalação
1. Cadastre-se no plano Free: https://serpapi.com/users/sign_up e copie sua API key.
2. Opcional: https://www.travelpayouts.com/ — crie conta e copie o token Data API.
3. Extraia o ZIP e envie os arquivos da raiz ao GitHub. Importe na Vercel, preset Other. Configure `SERPAPI_KEY`, opcionalmente `TRAVELPAYOUTS_TOKEN`, e `VOA_ACCESS_CODE` (senha privada recomendada, especialmente em publicação pública). Faça deploy/redeploy. Não coloque as chaves em arquivos públicos nem no GitHub. Use a conta de hospedagem conforme os termos do plano gratuito e os limites vigentes.
4. Localmente: Node 20+, `SERPAPI_KEY=... VOA_ACCESS_CODE=... npm start` e abra http://localhost:3000. No Windows PowerShell: `$env:SERPAPI_KEY='...'` e `npm start`.

## Desenvolvimento sem gastar a franquia
- `npm run dev` — servidor local com `VOA_MOCK=1`: respostas vêm de `test/fixtures/` (nenhuma chamada à SerpApi/Travelpayouts). Abra http://localhost:3000.
- `npm test` — testes unitários (`node --test`).
- `npm run e2e` — teste de fumaça com Playwright (360px e 1280px), inicia e encerra o próprio servidor mock.
- Arquitetura, eventos e pontos de extensão: `docs/ARCHITECTURE.md`.

Variáveis de ambiente:
| Variável | Uso |
|---|---|
| `SERPAPI_KEY` | Chave SerpApi (plano Free). |
| `TRAVELPAYOUTS_TOKEN` | Opcional, referências Travelpayouts. |
| `VOA_ACCESS_CODE` | Opcional, senha do site (cabeçalho `x-voa-code`). |
| `VOA_MOCK` | `1` = usar fixtures locais (somente desenvolvimento/testes; não use no Netlify). |
| `VOA_MOCK_DELAY` | Opcional, latência simulada do mock em ms. |
| `VOA_FIXTURES_DIR` | Opcional, pasta alternativa de fixtures do mock. |
| `VOA_FLEX_MAX_CALLS` | Opcional, limite de consultas por clique em "Datas flexíveis" (padrão e máximo: 9). |
| `VOA_CALENDAR_MAX_CALLS` | Opcional, limite de consultas por clique no "Calendário de preços do mês" (padrão e máximo: 8). |
| `VOA_CHEAPEST_MAX_CALLS` | Opcional, limite de consultas por clique em "Mês mais barato" / amostra de fins de semana (padrão e máximo: 4). |

## Busca mais fácil
- **Autocomplete de cidades e aeroportos**: catálogo estático com 513 aeroportos (todos os brasileiros com voos regulares e os principais do mundo) em `public/data/airports.json`, com IATA, cidade, país, coordenadas e fuso. Busca sem acentos ("sao paulo", "brasilia"), por código, cidade, nome do aeroporto, país ou UF. Os escolhidos viram "chips" (vários aeroportos por campo). Para atualizar o catálogo, edite `scripts/airports.txt` e rode `node scripts/build-airports.mjs`.
- **Todos os aeroportos da cidade**: SAO (GRU, CGH, VCP), RIO, BHZ, NYC, WAS, CHI, ORL, YTO, BUE, LON, PAR, MIL, ROM, MOW, TYO, OSA, SEL, BJS. O código é expandido antes da consulta (no navegador e no backend).
- **Inverter origem e destino** (botão ⇄ em cada trecho).
- **Calendário visual** acessível (teclado, leitor de tela), com seleção de ida e volta de uma vez; o campo de data nativo continua funcionando.
- **Passageiros** em um seletor com botões +/−: adultos, crianças/adolescentes com idade, bebês no colo ou com assento (máx. 9, um bebê por adulto).
- **Buscas recentes** salvas apenas neste navegador (`localStorage`), com repetição em um clique (1 consulta) e botão "Limpar".
- **Link compartilhável**: a busca fica no endereço (`?v=1&tipo=round&o=SAO&d=MIA&ida=...`). Abrir o link preenche o formulário **sem pesquisar** (para economizar a franquia). Botões "Copiar link" e WhatsApp.
- **Aeroporto mais próximo** pela localização do navegador (só em https), com sugestões de outros aeroportos perto.
- **Datas flexíveis ±1 a ±3 dias** (opcional): só ida = 3/5/7 consultas; ida e volta "mesma duração" = 3/5/7; matriz ida × volta ±1 = 9 consultas. O botão mostra "+N consultas" e pede um segundo clique de confirmação; o servidor recusa custos não confirmados e acima do limite.
- **Fim de semana mais barato** (1 consulta, Google Travel Explore com mês + duração "fim de semana") e **mês mais barato** (2 a 4 consultas, uma por mês): resultados marcados como **estimativa**. Se o Explore não indicar preço, há a opção de amostrar até 4 fins de semana (sexta a domingo) no Google Flights, com aviso de que é só uma amostra.

## Preços e moedas
- **Moeda** (seletor no topo): BRL, USD, EUR, GBP, ARS, CLP, UYU, PYG, COP, PEN, MXN, CAD, JPY, CHF e AUD. A moeda vai para a SerpApi (`currency`) e os preços aparecem nela. Trocar a moeda **não pesquisa sozinho**: aparece o botão "Atualizar em XXX (+1 consulta)". Escolha salva no navegador.
- **Conversão de referência** ao lado do preço (≈ US$ … ou ≈ R$ …, ou outra moeda à escolha) via `GET /api/rates` → https://open.er-api.com (grátis, sem chave, não usa a franquia SerpApi), com cache de 6 h no servidor e no navegador. Se as cotações não estiverem disponíveis, a conversão some e o painel avisa.
- **Total do grupo e média por pessoa** lado a lado. O preço do Google já é o total de todos os passageiros; a média divide pelos assentos pagantes (bebê no colo não entra na divisão). No Travelpayouts (preço por pessoa) o total do grupo é marcado como estimativa.
- **Simulador de cartão**: IOF de compra internacional (padrão 3,5%, **editável** — confira a alíquota vigente), 1 a 12 parcelas e juros ao mês opcionais (tabela Price), total no cartão e, para moeda estrangeira, valor aproximado na fatura em reais. Botão "Simular no cartão" em cada voo.
- **Malas despachadas (estimativa)**: 0 a 3 malas por pessoa somadas ao preço de cada voo, com tabela embutida de taxas típicas da 1ª mala por companhia (Brasil / internacional, `public/js/lib/baggage.js`), editável na tela e salva no navegador. Quando o Google informa bagagem inclusa, ela é descontada. Ordenação "Menor preço com malas".
- **Este preço está bom?** Selo de nível (baixo / típico / alto), faixa típica com marcador do menor preço e **gráfico do histórico de preço** (SVG próprio, com dica ao passar o dedo/mouse, teclado e tabela de dados). Usa o `price_insights` da própria busca: nenhuma consulta extra. Cada voo recebe o selo "abaixo/acima do típico".
- **Calendário de preços do mês** (opcional): amostra de 4, 6 ou 8 datas espalhadas pelo mês (cada data = 1 consulta; ida e volta mantém a duração da viagem), calendário colorido do mais barato ao mais caro; dias não consultados ficam sem cor. Mostra "+N consultas", pede confirmação e o servidor limita a 8.
- **Ida e volta × duas só ida** (opcional, +2 consultas, com confirmação): menor só ida de cada trecho comparado com a menor ida e volta da lista, com aviso sobre bilhetes separados.
- **Onde comprar** (opcional, +1 consulta por voo): para voos com `booking_token` (só ida, multi e a volta escolhida na ida e volta), lista vendedores (companhia ou agência), preço, tarifa e diferença; cada botão abre o redirecionamento do Google em nova aba. Reabrir a lista não gasta outra consulta.

## O que funciona
- Busca agrupada por múltiplos aeroportos de origem/destino (até 10 códigos por campo), ida, ida/volta e múltiplos trechos (preço preliminar e detalhes do primeiro trecho para multicidades). Explore Brasil com região Brasil, exterior com filtro de país, ou qualquer lugar; destinos retornados pelo provedor, sem garantia de cobertura total.
- Idades 0–17, convertidas às categorias do Google (0–1 bebê, 2–11 criança, 12+ adulto tarifário); até 9 pessoas, opção de bebês no colo/assento. Confirme regras específicas na companhia.
- Ranking por preço em BRL, duração, custo-benefício, conexões, horários, companhia, aeronave, conexão máxima, noturno. Filtros detalhados aplicáveis somente quando o dado está disponível. Em ida/volta, selecione a ida para consultar a volta (mais uma chamada); não é possível filtrar a volta antes disso. Explore não fornece todos os detalhes de segmentos.
- Travelpayouts: fonte independente com tarifas recentes em cache, individuais, econômica. Busca de destino único ou exploração, uma origem. Não calcula preço para o grupo; Brasil/exterior usa catálogo limitado de aeroportos conhecidos; sem classificação de desconhecidos. Pode ter pouca cobertura em datas específicas. Não compara automaticamente cache com cotação Google.
- LATAM: link oficial e calculadora manual em reais. Não foi localizada uma API pública gratuita de resgate LATAM adequada; sem automação de login ou scraping. Bagagem, reembolso e alterações precisam ser confirmados no vendedor; removidos filtros que dependiam de dados Duffel não presentes no Google.

## Segurança e limites
Chaves ficam apenas no backend; código de acesso opcional via cabeçalho. Não é autenticação multiusuário. Não há contador distribuído de cota; confira o painel SerpApi. A franquia grátis do provedor impede uso além do plano quando não há créditos adicionais. Vercel pode ter limites próprios. Nenhuma chave inclusa. Não há cobertura garantida de todas as companhias, confirmação de reserva, histórico ou alertas. Não foram feitas chamadas reais sem credenciais. Testes de sintaxe e fixtures locais disponíveis: `npm test`.

Docs: https://serpapi.com/pricing | https://serpapi.com/google-flights-api | https://serpapi.com/google-travel-explore-api | https://support.travelpayouts.com/hc/en-us/articles/203956163-Aviasales-Data-API
