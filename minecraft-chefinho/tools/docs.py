#!/usr/bin/env python3
"""Generates the deliverable documents in entrega/ from the real build data (run after build.py and validate.py)."""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from content import items as IT  # noqa: E402
from content.cast import NPCS, ANIMALS, WEARABLES  # noqa: E402

B, D = os.path.join(ROOT, "build"), os.path.join(ROOT, "entrega")


def main():
    data = json.load(open(f"{B}/data.json", encoding="utf-8"))
    val = json.load(open(f"{B}/validacao.json", encoding="utf-8"))
    stats = json.load(open(f"{B}/stats.json", encoding="utf-8"))
    marks = data["marcadores"]
    kinds = {}
    for m in marks:
        kinds[m["k"]] = kinds.get(m["k"], 0) + 1

    # ------------------------------------------------------------ install guide
    open(f"{D}/MANUAL_DE_INSTALACAO.md", "w", encoding="utf-8").write(f"""# O Poderoso Chefinho — Baby Corp · Manual de instalação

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
4. Em **Jogar → Mundos**, entre em **{stats_name()}**.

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
""")

    # ------------------------------------------------------------ feature list
    L = ["# Lista de itens e funcionalidades\n", f"Gerada automaticamente a partir do build ({len(IT.ITEMS)} itens, {len(IT.BLOCKS)} blocos, "
         f"{len(NPCS) + len(ANIMALS)} tipos de personagem, {stats['blocos']:,} blocos colocados, {kinds.get('npc', 0)} personagens no mapa).\n".replace(",", ".")]
    for gid, (cat, gname, _) in IT.GROUPS.items():
        L.append(f"\n## {gname}\n\n| Item | O que faz | Como obter |\n|---|---|---|")
        rows = [(b[1], b[2], "Criativo; alguns nas lojas") for b in IT.BLOCKS] if gid == "moveis" else \
            [(i["name"], i["desc"], ("Receita na bancada, loja ou missão" if i["recipe"] else "Missões, baús ou lojas")) for i in IT.ITEMS if i["group"] == gid]
        for n, d, o in rows:
            L.append(f"| {n} | {d} | {o} |")
    L.append("\n## Personagens\n\n| Personagem | Tipo | Onde aparece |\n|---|---|---|")
    where = {}
    for m in marks:
        if m["k"] in ("npc", "enemy"):
            where.setdefault(m["n"], []).append(m)

    def area(m):
        x, z = m["x"], m["z"]
        if x > 1800:
            return "Baby Corp"
        if x > 220:
            return "Puppy Co"
        if x > 60:
            return "Cidade"
        if x < -78:
            return "Área de Aventuras"
        return "Parque" if z > 16 else "Bairro Templeton"
    for nid, (name, variants, scale, kind) in NPCS.items():
        ms = where.get(nid, [])
        areas = sorted({area(m) for m in ms})
        L.append(f"| {name} | {dict(baby='bebê', kid='criança', adult='adulto')[kind]}{' (inimigo)' if nid == 'guarda_puppyco' else ''} | {', '.join(areas) or '— (ovo de criação)'} ({len(ms)}) |")
    for nid, (name, _) in ANIMALS.items():
        ms = where.get(nid, [])
        L.append(f"| {name} | animal (inimigo) | {', '.join(sorted({area(m) for m in ms}))} ({len(ms)}) |")
    L.append("""
## Sistemas
- **Bebês**: todos os jogadores têm corpo de bebê de fralda (≈ 1 bloco de altura, 55% de um adulto), com 5 tons de pele e 8 cabelos (Rádio → Aparência).
- **Roupas 3D**: 27 peças vestíveis com modelo próprio preso ao corpo de bebê (terno do Chefinho, conjunto da Staci com tutu volumoso, uniformes, jaleco, pijama, dinossauro, cobertor, fraldas).
- **Mochila da Staci**: 27 espaços, interface de baú, colocar/guardar sem perder nem duplicar itens, aparece nas costas.
- **Mamadeiras**: comum (fome), vazia (recarregável), dourada (9 corações extras exatos, não cumulativos), velocidade, superpulo, visão noturna.
- **Estações de leite**: mamadeira gigante de vidro com leite na Baby Corp e no quintal da casa; galões pequenos nas cozinhas e refeitório.
- **Equipamentos da Staci**: arco com 3 tipos de flecha, martelo com empurrão em área, gancho com corda visível e tração.
- **Chupeta Especial**: aparece na boca; Modo Bebê Inocente (inimigos param de perseguir + resistência), com recarga.
- **Viagem**: Chapinha Baby Corp, Chupeta de Teletransporte, plataformas, elevador da sede e Carrinho-Táxi entre as áreas.
- **Baby Corp**: sede nas nuvens com 4 andares, Telão do Amor ligado à pontuação real do mundo, computadores com menu, lojas, laboratórios, berçário, arquivos e Centro de Treinamento.
- **Campanha**: 8 missões principais + secundárias (chupetas douradas, baús, pista de obstáculos, bife do Ted), com progresso salvo por jogador.
- **Evento**: Defesa da Baby Corp em 3 ondas, com guardas aliados.
""")
    open(f"{D}/LISTA_DE_ITENS_E_FUNCIONALIDADES.md", "w", encoding="utf-8").write("\n".join(L))

    # ------------------------------------------------------------ validation report
    ok = [t for t in val["testes"] if t["ok"]]
    bad = [t for t in val["testes"] if not t["ok"]]
    R = [f"""# Relatório de validação

## Resumo honesto
- **{len(ok)} de {val['total']} verificações automáticas passaram** (lista completa abaixo){'.' if not bad else f' — **{len(bad)} falharam**.'}
- **Nada foi testado dentro do Minecraft.** Este ambiente não tem o jogo nem o servidor Bedrock (o acesso de rede para baixá-lo não foi liberado).
  Tudo o que depende do aplicativo real está listado em "Precisa de teste no celular".
- O mundo foi gravado diretamente no formato do Bedrock (LevelDB) e depois **relido bloco a bloco**: {stats['blocos']:,} blocos conferem 100%.
- Os scripts passam na checagem de tipos contra as definições oficiais de `@minecraft/server` 2.6.0 e `@minecraft/server-ui` 2.0.0,
  e a lógica principal roda numa simulação fora do jogo (mamadeira dourada, mochila, gancho, chupeta, missões, lojas, telão).

## Números do build
| | |
|---|---|
| Blocos colocados | {stats['blocos']:,} |
| Chunks gravados | {stats['chunks']} |
| Tipos/estados de bloco | {stats['paleta']} |
| Marcadores no mapa | {stats['marcadores']} ({', '.join(f'{k}: {v}' for k, v in sorted(kinds.items()))}) |
| Tamanho do .mcworld | {stats['mcworld_mb']} MB |
| Versão alvo | Minecraft Bedrock 1.26.60+ · Script API 2.6.0 (estável) |
""".replace(",", ".", 0)]
    R.append("## O que foi comprovado aqui (automático)\n")
    for t in ok:
        R.append(f"- ✅ {t['teste']}" + (f" — {t['detalhe']}" if t["detalhe"] and len(t["detalhe"]) < 90 else ""))
    if bad:
        R.append("\n## Verificações que falharam\n")
        for t in bad:
            R.append(f"- ❌ {t['teste']} — {t['detalhe']}")
    R.append("""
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
""")
    open(f"{D}/RELATORIO_DE_VALIDACAO.md", "w", encoding="utf-8").write("\n".join(R))
    print("docs gerados em", D)


def stats_name():
    return "O Poderoso Chefinho - Baby Corp"


if __name__ == "__main__":
    main()
