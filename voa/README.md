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
| `SEATS_AERO_KEY` | Opcional, chave da Partner API do [seats.aero](https://seats.aero) (plano pago) para **preços reais em milhas** (`/api/awards`). Sem ela, o endpoint responde 501 com explicação e o site usa entrada manual. Não usa a franquia SerpApi. Com `VOA_MOCK=1`, qualquer valor (ex.: `SEATS_AERO_KEY=mock npm run dev`) usa a fixture `test/fixtures/seats_aero_search.json`. |
| `ALERT_MAX_DAILY` | Opcional, máximo de verificações de alertas de preço **por dia no site todo** (padrão 5; cada verificação = 1 consulta SerpApi, inclusive o botão "Verificar agora"). 5/dia ≈ 150 consultas/mês no pior caso — reduza se a franquia estiver apertada. |
| `ALERT_MAX_PER_OWNER` | Opcional, alertas ativos por navegador (padrão 5). |
| `ALERT_MAX_TOTAL` | Opcional, alertas guardados no site todo (padrão 30). |
| `TELEGRAM_BOT_TOKEN` | Opcional, token do bot (@BotFather) para avisar alertas pelo Telegram. Sem ele, a opção Telegram fica desativada. |
| `TELEGRAM_BOT_NAME` | Opcional, nome de usuário do bot (sem @), mostrado nas instruções do formulário. |
| `RESEND_API_KEY` | Opcional, chave da [Resend](https://resend.com) para avisar alertas por e-mail. Sem ela, a opção e-mail fica desativada. |
| `ALERT_EMAIL_FROM` | Opcional, remetente dos e-mails (padrão `Voa <onboarding@resend.dev>`, que só entrega para o dono da conta Resend até você verificar um domínio). |
| `VOA_ALERTS_MEMORY` | Opcional (desenvolvimento), `1` = guardar alertas em memória em vez do Netlify Blobs. Com `VOA_MOCK=1` isso já acontece. |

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

## Milhas
Painel "Milhas e pontos" + bloco "Milhas" em cada voo. Tudo é calculado no navegador; saldos e preferências ficam só no `localStorage`. Lógica pura em `public/js/lib/miles-core.js` (testada em `test/miles.test.js`).
- **Calculadora** para LATAM Pass, Smiles, Azul Fidelidade (o antigo nome **TudoAzul** e Multiplus/Avios/Miles&Go são reconhecidos), TAP Miles&Go, AAdvantage, Iberia Plus (Avios) e Flying Blue: milhas + taxas × valor do milheiro contra a tarifa em dinheiro, com veredito, custo equivalente e valor obtido por milheiro. "Comparar com milhas" num voo preenche a tarifa.
- **Valor do milheiro por programa**: sugestões de mercado aproximadas (LATAM R$ 27, Smiles R$ 18, Azul R$ 16, TAP R$ 32, AAdvantage R$ 75, Iberia R$ 65, Flying Blue R$ 65), editáveis e salvas; "Restaurar sugestões".
- **Veredito por voo**: botão "Tenho o preço em milhas" abre programa, milhas (total da viagem) e taxas; o cartão mostra **"Use milhas"** ou **"Pague em dinheiro"** e a economia (selo no topo do cartão). A cotação fica salva para aquele voo. Para preços em outra moeda, o valor do milheiro é convertido com a cotação de `/api/rates`.
- **Milhas acumuladas (estimativa)** com a compra em dinheiro: regra prática por programa (por valor gasto na própria companhia — ex. LATAM/Smiles/Azul ~1 por real da tarifa sem taxas, AAdvantage 5/US$, Flying Blue e Iberia 4/€ — ou % da distância voada em parceiras por cabine). Sempre marcado como estimativa.
- **Carteira**: saldo por programa; cada voo ganha o selo "Dá com suas milhas" quando o saldo cobre a **tabela típica de resgate embutida** (por região — Brasil, América do Sul, América do Norte/Central, Europa, resto do mundo — e cabine, × trechos × passageiros). Filtro "Só ao alcance das minhas milhas". É estimativa: programas com preço dinâmico variam muito.
- **Buscar no programa**: links para a busca de prêmios **já preenchida** (rota, datas, passageiros) na LATAM Pass, Smiles, Azul (pontos) e AAdvantage; TAP, Iberia e Flying Blue abrem a página do programa (formato de link não público).
- **Simulador**: compra de milhas com desconto e bônus (custo efetivo por mil) e transferência de pontos do cartão (Livelo, Esfera, Itaú Pontos/ex-iupp, C6 Átomos, Inter Loop, Membership Rewards) com proporção e bônus editáveis; diz se compensa frente ao seu milheiro de referência.
- **Preços reais em milhas**: não existe API gratuita. `GET /api/awards` informa se está ativo; `POST /api/awards` consulta o **seats.aero** (Cached Search, 1 chamada por sentido, cache de 30 min, ±0 a 3 dias) somente com `SEATS_AERO_KEY`; caso contrário responde **501** com a explicação e o painel oferece a entrada manual. Os resultados (milhas por pessoa, taxas, assentos, voo direto) podem ser usados no veredito do cartão com um toque.

## Filtros
Tudo filtra **na hora, no navegador** — nenhum filtro gasta consulta da franquia. Lógica pura em `public/js/lib/filter-core.js` (testada em `test/filters.test.js`); painel em `public/js/filter-panel.js` e `public/css/filters.css`. Regra geral: se o provedor não informou o dado que o filtro precisa, o voo **sai** da lista enquanto o filtro estiver ligado (não presumimos), exceto bagagem fora do modo estrito.
- **Faixa de preço**: slider de duas pontas entre o menor e o maior preço da busca atual (substitui o antigo "Preço máximo").
- **Alianças**: Star Alliance, oneworld e SkyTeam, por um mapa embutido de código IATA (prefixo do número do voo) e nome da companhia. Todos os trechos precisam ser de companhias da(s) aliança(s) marcada(s). LATAM, GOL e Azul não pertencem a alianças.
- **Companhias**: lista montada a partir dos resultados, com quantidade de voos, menor preço e aliança; desmarque para esconder, botão "só" para ver apenas uma, "Todas" para voltar. O campo de texto antigo continua disponível.
- **Aeroportos de conexão**: lista dos aeroportos de conexão (código, nome e quantidade); desmarque para evitar.
- **Tempo de conexão**: slider de mínimo e máximo (passos de 15 min; substitui "Conexão máxima"). Voos diretos passam.
- **Sem troca de aeroporto** (quando o próximo voo sai de outro aeroporto, ex. chega em SDU e sai do GIG — o cartão também avisa) e **Sem madrugada** (qualquer trecho saindo ou chegando entre 00:00 e 05:59).
- **CO₂**: "abaixo do típico da rota" (`carbon_emissions.difference_percent`) e máximo em kg por passageiro.
- **Conforto a bordo**: espaço mínimo para as pernas (cm; "in" é convertido), Wi-Fi, tomada/USB e vídeo/streaming, lidos do texto das extensões do Google Flights em português, inglês e espanhol. Valem para todos os trechos.
- **Mala despachada incluída**: usa o texto do Google (extensões do voo) e, se você já abriu "Onde comprar" daquele voo, a bagagem informada pelos vendedores. Quando nada é informado o voo continua na lista com o aviso "Bagagem a confirmar", a não ser que você ligue o **modo estrito**.
- **Selos automáticos** entre os resultados visíveis: **Mais barato**, **Mais rápido** e **Melhor custo-benefício** (mesma fórmula da ordenação "Custo-benefício"). Cada cartão também mostra avisos de troca de aeroporto, madrugada, conexão curta (<1 h) ou longa (≥6 h), bagagem, CO₂ e conforto.
- **Contador de filtros ativos** e **"Limpar filtros"** (mantém a ordenação). A ordenação fica numa barra acima dos resultados.
- **Celular**: o painel vira *bottom sheet* — botão flutuante "Filtros" com o contador, arrastar para baixo, tocar fora ou Esc para fechar, rodapé "Limpar / Ver N voos".
- Backend: `normalize()` repassa `airline_logo`, `carbon_emissions`, duração por trecho, `travel_class`, `often_delayed_by_over_30_min`, `booking_token` e o nome dos aeroportos de conexão; a resposta de `/api/search` traz `insights` (normalizado) e `price_insights` (como veio da SerpApi). Nenhuma variável de ambiente nova.

## Resultados e informações
Nada aqui gasta a franquia sozinho: só "Refazer busca", "Pesquisar este destino" e "Verificar agora" usam consultas, e os botões mostram "+1 consulta". Lógica pura em `public/js/lib/itinerary.js`, `offers-core.js` e `country-info.js` (testada em `test/results-info.test.js`).
- **Linha do tempo de cada voo**: barras proporcionais à duração de cada trecho e de cada conexão (listradas; vermelhas quando há troca de aeroporto), horário e código do aeroporto em cada ponta e lista compacta dos trechos (companhia, voo, duração, aeronave, "costuma atrasar"). Os detalhes antigos continuam em "Detalhes dos trechos".
- **Logos das companhias**: usa o `airline_logo` do Google; se não vier ou não carregar, mostra um selo colorido com as iniciais (cor fixa por companhia).
- **Chegada "+1"/"+2"** quando o voo chega em outro dia (data local) e **diferença de fuso** entre origem e destino ("Miami está 2 h atrás de São Paulo"), com os fusos IANA do catálogo de aeroportos (considera horário de verão).
- **Comparador**: botão "⇄ Comparar" em cada voo (até 4, inclusive de buscas diferentes); barra fixa embaixo com os escolhidos e "Comparar" abre uma tabela lado a lado (preço, horários, duração, conexões, maior conexão, CO₂, espaço para as pernas, Wi-Fi, tomada, aeronaves, voos) com o melhor valor de cada linha em destaque. No celular abre como *bottom sheet*.
- **Favoritos**: estrela "☆ Salvar" em cada voo; painel "Favoritos" e atalho ★ no topo. Fica só neste navegador (`localStorage`). O preço é atualizado quando o mesmo voo aparece numa nova busca (mostra se caiu ou subiu). "Refazer busca" (+1 consulta) e "Comparar".
- **Exportar**: "⬇ CSV" baixa a lista visível (depois dos filtros e da ordenação) em CSV com `;` e vírgula decimal (abre direto no Excel/Planilhas em português); "🖨 PDF / imprimir" abre a impressão com uma folha de estilo própria (só o resumo da busca e os cartões) — escolha "Salvar como PDF".
- **Mapa dos destinos (Explore)**: Leaflet 1.9.4 (unpkg, versão fixa com SRI) + mapa OpenStreetMap, carregado só quando há resultados do Explore. Cada destino vira um marcador com o preço (o mais barato em destaque); tocar abre foto, datas e "Pesquisar este destino (+1 consulta)". Se o CDN estiver bloqueado, aparece um mapa simplificado com os mesmos preços.
- **Sobre o destino**: depois de uma busca de destino específico, painel com **previsão do tempo** para as datas da viagem (Open-Meteo, grátis e sem chave; até 16 dias à frente) ou, para datas mais distantes, o **clima nas mesmas datas do ano anterior**, marcado como **estimativa**; **fuso** (UTC, diferença para Brasília, hora local agora); **moeda**, **idioma**, **tomada/voltagem** (e se precisa de adaptador); **visto para passaporte brasileiro** e **vacinas** (febre amarela/CIVP) para 58 países. Os dados de visto/vacina são de referência (revisados em 12/2026) e o painel sempre pede para **confirmar em fontes oficiais** (Itamaraty, consulado, Anvisa). Função `GET /api/destino?iata=MIA&date=AAAA-MM-DD&back=AAAA-MM-DD` (cache de 3 h; não usa a SerpApi).
- **Alertas de preço**: "🔔 Criar alerta" na barra de resultados (buscas de destino específico, só ida ou ida e volta, Google Flights): preço-alvo e como avisar — Telegram (`TELEGRAM_BOT_TOKEN`), e-mail (`RESEND_API_KEY`) ou só no site. Criar é grátis. A função agendada `netlify/functions/check-alerts.mjs` (`@daily`) confere **no máximo `ALERT_MAX_DAILY` alertas por dia** (padrão 5, os verificados há mais tempo primeiro), guarda o último/menor preço e o histórico e avisa quando o preço fica ≤ meta (uma vez por novo mínimo). Sem canal configurado o alerta fica **"Meta atingida"** no painel do topo do site. "Verificar agora" (+1 consulta, com confirmação) conta no mesmo limite diário. Alertas expiram quando a data passa e são apagados 30 dias depois. Os dados ficam no **Netlify Blobs** (loja `voa-alerts`, dependência `@netlify/blobs`); o navegador guarda um token aleatório e o servidor só o hash dele — limpar os dados do navegador = perder o acesso aos alertas. API: `GET /api/alerts?owner=`, `POST /api/alerts` (criar, ou `{action:'check', id}`), `DELETE /api/alerts`.
- Testes: `npm run e2e` cobre tudo isso com o mock (Leaflet servido de `test/vendor/leaflet-1.9.4/`, cópia exata do pacote publicado, e mapa simplificado com o CDN bloqueado).

## O que funciona
- Busca agrupada por múltiplos aeroportos de origem/destino (até 10 códigos por campo), ida, ida/volta e múltiplos trechos (preço preliminar e detalhes do primeiro trecho para multicidades). Explore Brasil com região Brasil, exterior com filtro de país, ou qualquer lugar; destinos retornados pelo provedor, sem garantia de cobertura total.
- Idades 0–17, convertidas às categorias do Google (0–1 bebê, 2–11 criança, 12+ adulto tarifário); até 9 pessoas, opção de bebês no colo/assento. Confirme regras específicas na companhia.
- Ranking por preço em BRL, duração, custo-benefício, conexões, horários, companhia, aeronave, conexão máxima, noturno. Filtros detalhados aplicáveis somente quando o dado está disponível. Em ida/volta, selecione a ida para consultar a volta (mais uma chamada); não é possível filtrar a volta antes disso. Explore não fornece todos os detalhes de segmentos.
- Travelpayouts: fonte independente com tarifas recentes em cache, individuais, econômica. Busca de destino único ou exploração, uma origem. Não calcula preço para o grupo; Brasil/exterior usa catálogo limitado de aeroportos conhecidos; sem classificação de desconhecidos. Pode ter pouca cobertura em datas específicas. Não compara automaticamente cache com cotação Google.
- Milhas: calculadora e veredito com valores informados por você; preços reais de resgate só via seats.aero (chave paga). Sem automação de login ou scraping dos programas. Bagagem, reembolso e alterações precisam ser confirmados no vendedor; removidos filtros que dependiam de dados Duffel não presentes no Google.

## Segurança e limites
Chaves ficam apenas no backend; código de acesso opcional via cabeçalho. Não é autenticação multiusuário. Não há contador distribuído de cota; confira o painel SerpApi. A franquia grátis do provedor impede uso além do plano quando não há créditos adicionais. Vercel pode ter limites próprios. Nenhuma chave inclusa. Não há cobertura garantida de todas as companhias nem confirmação de reserva. Alertas de preço consomem a franquia (1 consulta por verificação, limitado por `ALERT_MAX_DAILY`). Não foram feitas chamadas reais sem credenciais. Testes de sintaxe e fixtures locais disponíveis: `npm test`.

Docs: https://serpapi.com/pricing | https://serpapi.com/google-flights-api | https://serpapi.com/google-travel-explore-api | https://support.travelpayouts.com/hc/en-us/articles/203956163-Aviasales-Data-API
