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

## O que funciona
- Busca agrupada por múltiplos aeroportos de origem/destino (até 10 códigos por campo), ida, ida/volta e múltiplos trechos (preço preliminar e detalhes do primeiro trecho para multicidades). Explore Brasil com região Brasil, exterior com filtro de país, ou qualquer lugar; destinos retornados pelo provedor, sem garantia de cobertura total.
- Idades 0–17, convertidas às categorias do Google (0–1 bebê, 2–11 criança, 12+ adulto tarifário); até 9 pessoas, opção de bebês no colo/assento. Confirme regras específicas na companhia.
- Ranking por preço em BRL, duração, custo-benefício, conexões, horários, companhia, aeronave, conexão máxima, noturno. Filtros detalhados aplicáveis somente quando o dado está disponível. Em ida/volta, selecione a ida para consultar a volta (mais uma chamada); não é possível filtrar a volta antes disso. Explore não fornece todos os detalhes de segmentos.
- Travelpayouts: fonte independente com tarifas recentes em cache, individuais, econômica. Busca de destino único ou exploração, uma origem. Não calcula preço para o grupo; Brasil/exterior usa catálogo limitado de aeroportos conhecidos; sem classificação de desconhecidos. Pode ter pouca cobertura em datas específicas. Não compara automaticamente cache com cotação Google.
- LATAM: link oficial e calculadora manual em reais. Não foi localizada uma API pública gratuita de resgate LATAM adequada; sem automação de login ou scraping. Bagagem, reembolso e alterações precisam ser confirmados no vendedor; removidos filtros que dependiam de dados Duffel não presentes no Google.

## Segurança e limites
Chaves ficam apenas no backend; código de acesso opcional via cabeçalho. Não é autenticação multiusuário. Não há contador distribuído de cota; confira o painel SerpApi. A franquia grátis do provedor impede uso além do plano quando não há créditos adicionais. Vercel pode ter limites próprios. Nenhuma chave inclusa. Não há cobertura garantida de todas as companhias, confirmação de reserva, histórico ou alertas. Não foram feitas chamadas reais sem credenciais. Testes de sintaxe e fixtures locais disponíveis: `npm test`.

Docs: https://serpapi.com/pricing | https://serpapi.com/google-flights-api | https://serpapi.com/google-travel-explore-api | https://support.travelpayouts.com/hc/en-us/articles/203956163-Aviasales-Data-API
