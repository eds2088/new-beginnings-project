# Relatório de validação

## Resumo honesto
- **75 de 75 verificações automáticas passaram** (lista completa abaixo).
- **Nada foi testado dentro do Minecraft.** Este ambiente não tem o jogo nem o servidor Bedrock (o acesso de rede para baixá-lo não foi liberado).
  Tudo o que depende do aplicativo real está listado em "Precisa de teste no celular".
- O mundo foi gravado diretamente no formato do Bedrock (LevelDB) e depois **relido bloco a bloco**: 335,611 blocos conferem 100%.
- Os scripts passam na checagem de tipos contra as definições oficiais de `@minecraft/server` 2.6.0 e `@minecraft/server-ui` 2.0.0,
  e a lógica principal roda numa simulação fora do jogo (mamadeira dourada, mochila, gancho, chupeta, missões, lojas, telão).

## Números do build
| | |
|---|---|
| Blocos colocados | 335,611 |
| Chunks gravados | 415 |
| Tipos/estados de bloco | 309 |
| Marcadores no mapa | 264 (bau: 9, collect: 14, dummy: 4, enemy: 32, npc: 83, pista: 3, place: 47, region: 3, taxi: 5, text: 64) |
| Tamanho do .mcworld | 2.35 MB |
| Versão alvo | Minecraft Bedrock 1.26.60+ · Script API 2.6.0 (estável) |

## O que foi comprovado aqui (automático)

- ✅ Todos os 385 arquivos JSON dos pacotes são válidos
- ✅ Manifestos: UUIDs exclusivos
- ✅ Manifestos: BP depende do RP e o RP do BP
- ✅ Manifesto: script de entrada existe — scripts/main.js
- ✅ Manifesto: módulos estáveis da Script API (sem beta) — {'@minecraft/server': '2.6.0', '@minecraft/server-ui': '2.0.0'}
- ✅ Manifesto: min_engine_version 1.26.60
- ✅ Itens: 67 itens com ícone PNG e nome em português
- ✅ Receitas: 58 receitas só usam itens existentes
- ✅ Itens: munições, projéteis e conversões apontam para definições existentes
- ✅ Inventário criativo: 84 itens em 8 grupos, todos existentes e com nome
- ✅ Geometrias: 102 modelos, todas as UVs dentro das texturas
- ✅ Entidades (cliente): 47 definições com geometria, textura, animações e render controllers existentes
- ✅ Entidades: toda entidade do Behavior Pack tem visual no Resource Pack (e vice-versa) — set() set()
- ✅ Roupas 3D: 28 attachables presos aos mesmos ossos/pivôs do corpo de bebê
- ✅ Chupeta: presa ao osso da cabeça, na frente do rosto e na altura da boca (não em cima da cabeça)
- ✅ Tutu da Staci: saia com volume 3D (camadas mais largas que o corpo, sem peças nas pernas)
- ✅ Texturas: todas as texturas referenciadas existem e têm o tamanho declarado
- ✅ Blocos: 17 blocos com geometria, textura, nome e estados coerentes
- ✅ Scripts: 85 identificadores chefinho:* usados existem (itens, blocos, entidades, partículas, eventos)
- ✅ Scripts: 28 sons usados existem (do pacote ou vanilla)
- ✅ Sons do pacote: arquivos .ogg existem
- ✅ Scripts: todos os lugares citados existem no mapa
- ✅ Missões: todos os NPCs necessários estão colocados no mundo
- ✅ Missões: baús, pistas, alvos, bonecos e pontos de defesa necessários existem
- ✅ Missões: 8 missões principais definidas
- ✅ NPCs: todos os tipos colocados no mapa têm definição de entidade
- ✅ Scripts: checagem de tipos contra @minecraft/server 2.6.0 e server-ui 2.0.0 (tsc)
- ✅ Simulação: Kit inicial: todo bebê começa com exatamente 12 mamadeiras, manual e rádio
- ✅ Simulação: Mamadeira Dourada dá exatamente 9 corações extras (18 pontos)
- ✅ Simulação: Mamadeira Dourada não acumula: beber duas continua em 9 corações
- ✅ Simulação: Corações extras absorvem o dano e diminuem (5 de dano -> 13 pontos, vida intacta)
- ✅ Simulação: Corações extras não se regeneram com o tempo
- ✅ Simulação: Beber outra restaura a proteção até o limite de 9 corações
- ✅ Simulação: Dano maior que o escudo: o excedente passa para a vida normal e o escudo zera
- ✅ Simulação: Sem escudo o dano volta ao normal (saúde básica não é alterada)
- ✅ Simulação: O efeito é temporário: expira após 5 minutos
- ✅ Simulação: Estação de leite: mamadeira vazia vira cheia e pode repetir sem limite
- ✅ Simulação: Mochila: colocar no chão cria UMA entidade de 27 espaços e tira o item da mão
- ✅ Simulação: Mochila: ao bater, volta para o inventário com o conteúdo preservado (nada cai no chão)
- ✅ Simulação: Mochila: recolocada no chão é a MESMA mochila com os mesmos itens (sem duplicar)
- ✅ Simulação: Mochila: item copiado (duplicata) aponta para a mesma mochila — conteúdo não é duplicado
- ✅ Simulação: Mochila: cada mochila tem identidade própria (uma segunda mochila é independente)
- ✅ Simulação: Mochila: aparece nas costas quando está no inventário (propriedade sincronizada)
- ✅ Simulação: Chupeta Especial: agachar 2x ativa o Modo Bebê Inocente (marca + resistência) e entra em recarga
- ✅ Simulação: Gancho: prende no bloco mirado, cria o gancho visível, desenha a corda e puxa o jogador por tração
- ✅ Simulação: Gancho: sem alvo dentro do alcance não puxa (não é teleporte)
- ✅ Simulação: Gancho: sem dano de queda durante/logo após a escalada
- ✅ Simulação: Martelo da Staci: afasta inimigos próximos e conta no treino com bonecos
- ✅ Simulação: Lançadores: disparam projétil próprio com dono definido
- ✅ Simulação: Ursinho de confete: explode em partículas e afasta inimigos sem alterar nenhum bloco
- ✅ Simulação: Chapinha Baby Corp: leva à área de chegada da Baby Corp e depois devolve ao ponto de origem
- ✅ Simulação: Teletransporte é individual por jogador (multiplayer)
- ✅ Simulação: Missão 1 completa (falar, beber, vestir, mochila) entrega prêmios e libera a Missão 2
- ✅ Simulação: Progresso das missões é salvo e recarregado (fechar e abrir o mundo)
- ✅ Simulação: Missões são independentes por jogador (multiplayer) e não travam: itens-chave podem ser reemitidos
- ✅ Simulação: As 8 missões podem ser concluídas em sequência pelos eventos previstos (sem bloqueio)
- ✅ Simulação: Medidor de Amor: pontuação real do mundo (placar) muda com as missões e fica entre 20 e 100
- ✅ Simulação: Telão do Amor: as barras são redesenhadas com blocos conforme o valor atual
- ✅ Simulação: Lojas: compra desconta moedas e entrega o item; sem moedas não entrega
- ✅ Simulação: Computador: menu com missões, informações, equipamentos, amor e segurança
- ✅ Simulação: NPCs: aparecem a partir dos marcadores com nome, casa e passeio; a conversa abre diálogo
- ✅ Simulação da lógica dos scripts executou sem erro
- ✅ Mundo: level.dat válido (cabeçalho + NBT)
- ✅ Mundo: pacotes ativados (world_behavior_packs / world_resource_packs)
- ✅ Mundo: 415 chunks gravados, todos com versão, biomas/alturas, estado final e subchunks
- ✅ Mundo: 335611 blocos relidos do banco de dados conferem 100% com as construções — 0 diferentes
- ✅ Mundo: nenhum bloco que exige dados de bloco-entidade (baús, camas, placas...)
- ✅ Mundo: todos os blocos existem no Minecraft Bedrock 1.26.60 (lista oficial) ou no pacote — 309 tipos/estados
- ✅ Mundo: ponto de nascimento seguro (chão sólido, 2 blocos livres) e no Bairro Templeton — (0, -60, 4)
- ✅ Mundo: 264 marcadores (NPCs, lugares, táxis, inimigos) em posições livres e com chão
- ✅ Mundo: estações de leite na casa do Chefinho e na Baby Corp (blocos de leite presentes) — 1147 blocos de leite
- ✅ Mundo: Telão do Amor presente com a região de tela marcada
- ✅ Reserva: 43 estruturas .mcstructure das construções (reparo automático) válidas
- ✅ Pacote Poderoso_Chefinho_BabyCorp.mcworld: zip íntegro com a estrutura correta — 643 arquivos, 2.3 MB
- ✅ Pacote Poderoso_Chefinho_Addon.mcaddon: zip íntegro com a estrutura correta — 633 arquivos, 2.1 MB

## Precisa de teste no celular (não comprovado)
Itens da lista de testes obrigatórios que só o jogo real confirma. A coluna "base" diz em que a implementação se apoia.

| # | Verificação no jogo | Base da implementação |
|---|---|---|
| 1 | O mundo importa e abre; nascimento no bairro | level.dat e chunks no formato conferido contra a implementação de referência (Amulet) e relidos |
| 2–3 | Resource Pack e Behavior Pack carregam sem erro de conteúdo | JSON válido, formatos copiados dos arquivos vanilla 1.26.x e da documentação oficial |
| 4–5 | Itens aparecem com ícone; roupas vestem e aparecem no corpo | attachables presos aos ossos do modelo de bebê (pivôs conferidos) |
| 6, 12 | Tutu sem geometria quebrada; chupeta na boca | conferido na geometria e em render de pré-visualização |
| 7–8 | Mochila mantém itens e não duplica | lógica simulada; depende de a entidade com inventário abrir a interface de baú ao toque |
| 9 | Mamadeira alimenta e vira vazia | componente nativo `minecraft:food` |
| 10–11 | Mamadeira dourada: 9 corações, sem acumular, diminuem com dano | lógica simulada; depende do evento "antes do dano" da API 2.6 |
| 13 | Poder da chupeta (agachar 2x) | lógica simulada; inimigos usam filtro por marca |
| 14 | Arco dispara e anima | padrão oficial de arco personalizado (`minecraft:shooter`) |
| 15–16 | Martelo empurra; gancho puxa com corda | lógica simulada; a sensação da tração precisa de ajuste fino no aparelho |
| 17 | Estação gigante enche mamadeiras | componente de bloco personalizado; lógica simulada |
| 18–19 | Viagem à Baby Corp e retorno | lógica simulada |
| 20–21 | NPCs aparecem, conversam e vendem | criados por script ao chegar perto; botão "Conversar" via `minecraft:interact` |
| 22–23 | Missões salvam; telão mostra valores | propriedades dinâmicas; lógica simulada |
| 27 | Mundo continua funcionando após fechar e abrir | estado em propriedades persistentes do mundo/jogador |
| — | Desempenho em celular intermediário | não medido |
| — | Câmera de bebê (3ª pessoa baixa) e opção de colisão alta | API de câmera oficial; ver limitação 1 |

## Limitações reais e decisões técnicas
1. **Tamanho do jogador**: o Bedrock não tem ajuste oficial de "tamanho do jogador". A solução usada é sobrescrever `player.json` com `minecraft:scale` 0,58
   e trocar o modelo por um corpo de bebê: modelo, caixa de colisão (≈ 0,35 × 1,04 bloco) e itens na mão ficam menores; adultos têm 1,9.
   **A câmera de 1ª pessoa não desce junto**: é uma limitação conhecida do jogo ([bug MCPE-160813](https://bugs.mojang.com/browse/MCPE-160813), ainda aberto), então em 1ª pessoa o bebê enxerga da altura de um adulto.
   Alternativas incluídas no Rádio → *Câmera e tamanho*: **Câmera de bebê** (3ª pessoa oficial `follow_orbit`, presa na altura da cabeça do bebê) e **Colisão alta**
   (para quem preferir que a tela nunca entre em tetos baixos). Todos os caminhos obrigatórios do mapa têm 2 blocos ou mais de altura.
   Por sobrescrever `player.json`/`player.entity.json`, o pacote pode precisar de atualização quando o Minecraft mudar esses arquivos.
2. **Aparência**: dentro deste mundo todos aparecem como bebês (a skin pessoal não é usada). Por isso **não há pacote de skins separado**: ele não é necessário.
3. **Itens na mão**: usam a renderização padrão do Minecraft (ícone com espessura), com ícones gerados a partir dos modelos 3D. Modelos 3D presos à mão exigem ajuste visual
   dentro do jogo e ficaram de fora para não entregar algo torto. O arco usa o padrão oficial com quadros de animação. Os modelos 3D aparecem ao vestir, colocar no chão e disparar.
4. **Armaduras vanilla** (ferro, diamante...) não foram redesenhadas para o corpo de bebê e ficam desalinhadas; use as roupas do pacote.
5. **Mamadeira Dourada**: a absorção nativa só existe em múltiplos de 2 corações, então os 9 corações são controlados por script e exibidos na barra de ação (♥), não como ícones nativos de coração.
6. **Fidelidade**: estilo de blocos do Minecraft. A pesquisa confirmou a aparência do Chefinho, Staci, Jimbo, Tim, Janice, Ted, Francis, Magnus, Hendershot, Bootsy, Tina e Armstrong;
   para trigêmeos (bebês), Mega Fat, Eugene, Estes, Gigi, Simmons, Amal, Marsha e Danny a roupa é uma aproximação, pois não foi encontrada referência confiável.
7. **Itens que não são do desenho**: arco, martelo, gancho e mochila "da Staci" e a "Chapinha Baby Corp" são criações deste mapa a pedido; no desenho a viagem é pela chupeta (incluída).
8. **Rotinas dos NPCs**: passeio dentro de um raio em volta do posto, olhar para o jogador, guardas que lutam no evento; não há agenda por horário.
9. **Sentar**: usa um assento invisível; a altura exata do bebê sentado pode precisar de ajuste fino.
10. **iOS**: mesmo arquivo; não testado.
