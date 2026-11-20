# O Poderoso Chefinho — Baby Corp · Manual de instalação

Projeto de fã, sem vínculo com a DreamWorks, a Netflix ou a Mojang.

## O que você recebeu
| Arquivo | Para que serve |
|---|---|
| `Poderoso_Chefinho_BabyCorp.mcworld` | **O mundo completo**, já com o Behavior Pack e o Resource Pack embutidos e ativados. É só este que você precisa. |
| `Poderoso_Chefinho_Addon.mcaddon` | Só os dois pacotes, caso queira usar os itens, roupas e personagens em outro mundo. |

## Requisito
**Minecraft Bedrock 1.26.60 ou mais novo** (Android ou iOS). Em versão mais antiga o mundo não abre.

## Android
1. Baixe o arquivo `.mcworld` para o celular.
2. Abra o app **Arquivos**, toque no arquivo e escolha **Abrir com → Minecraft**.
3. O jogo abre e mostra "Importação do mundo iniciada" e depois "concluída".
4. Em **Jogar → Mundos**, entre em **O Poderoso Chefinho - Baby Corp**.

## iPhone / iPad
1. Salve o `.mcworld` no app **Arquivos**.
2. Toque e segure o arquivo → **Compartilhar** → **Minecraft**.
3. Entre no mundo em **Jogar → Mundos**.

## Multiplayer (2 a 6 jogadores)
Quem importou o mundo abre o jogo; os outros entram pela aba **Amigos** (mesma rede Wi-Fi ou amigos da conta Microsoft).
Os pacotes são baixados automaticamente por quem entra. Cada jogador tem missões, viagem e mochila próprias.

## Primeiros passos dentro do jogo
- Você nasce no Bairro Templeton, em frente à casa, como um bebê de fralda com 12 mamadeiras, o Manual e o Rádio.
- Fale com o **Poderoso Chefinho** no jardim para começar a Missão 1.
- Use o **Rádio Comunicador** para abrir o Menu do Bebê (missões, aparência, mochila, manual).

## Se algo der errado
- **"Falha na importação"**: confira a versão do Minecraft (precisa ser 1.26.60+).
- **Construções faltando em alguma área**: o mundo tem reparo automático; fique alguns segundos no local. Para forçar: `/scriptevent chefinho:reconstruir`.
- **Personagens sumiram**: `/scriptevent chefinho:reset_npcs` (eles reaparecem ao chegar perto).
- **Perdi um item de missão**: use qualquer computador → *Solicitar equipamentos*.
- Comandos de apoio para o dono do mundo: `/scriptevent chefinho:missao 3` (pula para a missão 3), `/scriptevent chefinho:moedas 50`, `/scriptevent chefinho:kit`.
