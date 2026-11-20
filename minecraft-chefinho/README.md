# O Poderoso Chefinho — Baby Corp (Minecraft Bedrock)

Mundo de fã para Minecraft Bedrock (celular), inspirado em *O Poderoso Chefinho: De Volta aos Negócios*.
Sem vínculo com a DreamWorks, a Netflix ou a Mojang.

## Arquivos prontos
Em [`entrega/`](entrega/):

- `Poderoso_Chefinho_BabyCorp.mcworld` — o mundo completo com os pacotes embutidos (Minecraft Bedrock 1.26.60+).
- `Poderoso_Chefinho_Addon.mcaddon` — só os pacotes.
- `MANUAL_DE_INSTALACAO.md`, `LISTA_DE_ITENS_E_FUNCIONALIDADES.md`, `RELATORIO_DE_VALIDACAO.md`.

## Como o projeto é gerado
Tudo é produzido por código, sem editor gráfico:

```
python3 tools/build.py      # pacotes + mundo + .mcworld/.mcaddon
python3 tools/validate.py   # verificações automáticas (JSON, modelos, mundo relido bloco a bloco, simulação dos scripts)
python3 tools/docs.py       # documentos de entrega/
```

| Pasta | Conteúdo |
|---|---|
| `tools/mc/` | bibliotecas: NBT, voxels, escritor de chunks LevelDB, modelos/atlas/renderizador |
| `tools/content/` | personagens, roupas, itens, blocos, entidades e as construções do mundo |
| `tools/packs.py` | monta o Resource Pack e o Behavior Pack |
| `src/scripts/` | Script API (`@minecraft/server` 2.6.0): missões, mochila, mamadeiras, gancho, NPCs, telão... |
| `tools/tests/` | simulação da lógica dos scripts fora do jogo |
| `ref/` | arquivos de referência oficiais da Mojang usados no build (lista de blocos, `player.json`) |

Dependências do build: Python 3 com `numpy`, `Pillow` e `amulet-leveldb`; `ffmpeg` (sons); Node.js (testes).
