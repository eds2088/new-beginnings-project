"""Item registry: one place that defines every custom item (name, description, behaviour, icon, recipe, group)."""
from . import props as P
from .cast import WEARABLES

NS = "chefinho:"
FMT = "1.21.130"

# creative groups: id -> (category, pt-BR name, icon item)
GROUPS = {
    "roupas": ("equipment", "Roupas e Fantasias de Bebê", "terno_paleto"),
    "mochilas": ("equipment", "Mochilas e Chupetas", "mochila_staci"),
    "staci": ("equipment", "Equipamentos da Staci", "martelo_staci"),
    "armas": ("equipment", "Armas de Bebê", "chocalho_impacto"),
    "ferramentas": ("equipment", "Ferramentas de Bebê", "pa_brinquedo"),
    "mamadeiras": ("items", "Mamadeiras", "mamadeira"),
    "especiais": ("items", "Itens Especiais Baby Corp", "chapinha_babycorp"),
    "moveis": ("construction", "Móveis e Blocos Baby Corp", "computador"),
}

ITEMS = []   # dicts: id, name, desc, group, comps, icon=(kind, payload), recipe, stack


def item(id, name, desc, group, comps=None, icon=None, recipe=None, stack=64, hand=False, cat=None):
    ITEMS.append(dict(id=id, name=name, desc=desc, group=group, comps=comps or {}, icon=icon, recipe=recipe, stack=stack, hand=hand))


def use(kind, cooldown=None, **params):
    c = {"chefinho:usar": {"tipo": kind, **params}}
    if cooldown:
        c["minecraft:cooldown"] = {"category": "chefinho_" + kind, "duration": cooldown}
    return c


def food(nutrition, sat, always=False, to="chefinho:mamadeira_vazia"):
    return {"minecraft:food": {"nutrition": nutrition, "saturation_modifier": sat, "can_always_eat": always, "using_converts_to": to},
            "minecraft:use_modifiers": {"use_duration": 1.6, "movement_modifier": 0.35},
            "minecraft:use_animation": "drink"}


# shaped recipe helper: (pattern rows, key dict, count)
def R(rows, key, n=1):
    return dict(rows=rows, key=key, n=n)


W, P_, S, I, G = "minecraft:white_wool", "minecraft:paper", "minecraft:stick", "minecraft:iron_ingot", "minecraft:gold_ingot"
MILK, GL, STR = "minecraft:milk_bucket", "minecraft:glass", "minecraft:string"
DYE = {c: f"minecraft:{c}_dye" for c in ("black", "white", "pink", "blue", "light_blue", "red", "yellow", "green", "lime", "purple", "orange", "gray", "cyan")}
WOOL = {c: f"minecraft:{c}_wool" for c in ("black", "white", "pink", "blue", "light_blue", "red", "yellow", "green", "gray", "purple", "lime", "orange")}

# ---------------------------------------------------------------- wearables
_WREC = {
    "terno_paleto": R(["B B", "BWB", "BBB"], {"B": WOOL["black"], "W": WOOL["white"]}),
    "terno_calca": R(["BBB", "B B", "B B"], {"B": WOOL["black"]}),
    "terno_sapatos": R(["B B", "L L"], {"B": WOOL["black"], "L": "minecraft:leather"}),
    "staci_camiseta": R(["W W", "WPW", "WWW"], {"W": WOOL["white"], "P": DYE["pink"]}),
    "staci_tutu": R(["PPP", "P P"], {"P": WOOL["pink"]}),
    "staci_sapatilhas": R(["G G", "P P"], {"G": WOOL["gray"], "P": DYE["pink"]}),
    "jimbo_fralda": R(["WWW", "WGW"], {"W": WOOL["white"], "G": G}),
    "jimbo_babador": R(["S S", "WYW", " W "], {"S": STR, "W": WOOL["white"], "Y": DYE["yellow"]}),
    "func_camisa": R(["L L", "LBL", "LLL"], {"L": WOOL["light_blue"], "B": DYE["blue"]}),
    "func_short": R(["BBB", "B B"], {"B": WOOL["blue"]}),
    "exec_paleto": R(["G G", "GRG", "GGG"], {"G": WOOL["gray"], "R": DYE["red"]}),
    "exec_calca": R(["GGG", "G G", "G G"], {"G": WOOL["gray"]}),
    "seg_colete": R(["B B", "BIB", "BBB"], {"B": WOOL["blue"], "I": I}),
    "seg_calca": R(["BBB", "B B", "Y Y"], {"B": WOOL["blue"], "Y": DYE["yellow"]}),
    "seg_quepe": R(["BBB", "BGB"], {"B": WOOL["blue"], "G": G}),
    "jaleco": R(["W W", "WWW", "WPW"], {"W": WOOL["white"], "P": P_}),
    "pijama_camisa": R(["L L", "LYL", "LLL"], {"L": WOOL["light_blue"], "Y": DYE["yellow"]}),
    "pijama_calca": R(["LLL", "L L", "L L"], {"L": WOOL["light_blue"]}),
    "pantufas": R(["W W", "P P"], {"W": WOOL["white"], "P": DYE["pink"]}),
    "dino_capuz": R(["GOG", "G G"], {"G": WOOL["green"], "O": DYE["orange"]}),
    "dino_corpo": R(["G G", "GYG", "GGG"], {"G": WOOL["green"], "Y": DYE["yellow"]}),
    "dino_pernas": R(["GGG", "G G", "G G"], {"G": WOOL["green"]}),
    "tina_terninho": R(["B B", "BYB", "BBB"], {"B": WOOL["black"], "Y": DYE["yellow"]}),
    "fralda_protecao": R(["WIW", "WWW"], {"W": WOOL["white"], "I": I}),
    "cobertor": R(["LL", "LL", "LL"], {"L": WOOL["light_blue"]}),
    "chupeta_especial": R([" G ", "LIL", " L "], {"G": G, "L": DYE["light_blue"], "I": I}),
    "chupeta_teleporte": None,
}
_WDESC = {
    "chefinho": "Conjunto do Poderoso Chefinho. Elegância de bebê executivo.",
    "staci": "Conjunto da Staci: camiseta branca, tutu rosa e sapatilhas.",
    "jimbo": "Visual do Jimbo, o bebê mais forte do time.",
    "funcionario": "Uniforme dos funcionários da Baby Corp.",
    "executivo": "Uniforme dos executivos da Baby Corp.",
    "seguranca": "Uniforme da segurança da Baby Corp. Boa proteção.",
    "cientista": "Jaleco do laboratório da Baby Corp.",
    "pijama": "Pijama fofinho para a hora da soneca.",
    "dino": "Fantasia de dinossauro. Rawr!",
    "tina": "Terninho da Tina Templeton, com gravata amarela.",
    "especial": "Proteção extra para bebês em missão.",
    "chupeta": "Equipe na cabeça: aparece na boca. Agache 2x rápido para usar o poder.",
}
SLOT = {"head": "slot.armor.head", "chest": "slot.armor.chest", "legs": "slot.armor.legs", "feet": "slot.armor.feet"}
for wid, slot, name, prot, builder, setid in WEARABLES:
    item(wid, name, _WDESC[setid], "mochilas" if setid == "chupeta" else "roupas",
         {"minecraft:wearable": {"slot": SLOT[slot], "protection": prot}},
         icon=("wear", wid), recipe=_WREC.get(wid), stack=1)

# ---------------------------------------------------------------- backpacks
item("mochila_staci", "Mochila da Staci", "27 espaços. Use para colocar no chão, toque para abrir, bata para guardar. Nunca perde os itens.",
     "mochilas", use("mochila", cor=1), icon=("model", lambda: P.backpack_prop("i.mochila_staci")), stack=1,
     recipe=R(["PSP", "PCP", "PPP"], {"P": WOOL["pink"], "S": STR, "C": "minecraft:chest"}))
item("mochila_azul", "Mochila Azul Baby Corp", "Igual à mochila da Staci, na cor azul.", "mochilas", use("mochila", cor=2),
     icon=("model", lambda: P.backpack_prop("i.mochila_azul", "#4aa3e0", "#2f6fb0")), stack=1,
     recipe=R(["PSP", "PCP", "PPP"], {"P": WOOL["light_blue"], "S": STR, "C": "minecraft:chest"}))

# ---------------------------------------------------------------- bottles
item("mamadeira", "Mamadeira", "Leite quentinho: mata a fome do bebê. Vira mamadeira vazia depois de beber.", "mamadeiras",
     food(6, 0.8), icon=("model", lambda: P.bottle("i.mamadeira", **P.BOTTLES["mamadeira"])), stack=16,
     recipe=dict(shapeless=["chefinho:mamadeira_vazia", MILK], n=4))
item("mamadeira_vazia", "Mamadeira Vazia", "Encha numa Estação de Leite ou num Galão de Leite.", "mamadeiras", {},
     icon=("model", lambda: P.bottle("i.mamadeira_vazia", **P.BOTTLES["mamadeira_vazia"])), stack=16,
     recipe=R([" O ", "G G", " G "], {"O": DYE["orange"], "G": GL}, 4))
item("mamadeira_dourada", "Mamadeira Dourada", "PODER: 9 corações extras temporários. Não acumula: beber outra só recarrega até 9.", "mamadeiras",
     food(8, 1.2, True), icon=("model", lambda: P.bottle("i.mamadeira_dourada", **P.BOTTLES["mamadeira_dourada"])), stack=16,
     recipe=dict(shapeless=["chefinho:mamadeira", "chefinho:leite_estelar", "chefinho:po_de_ouro", "chefinho:bico_dourado"], n=2))
item("mamadeira_velocidade", "Mamadeira de Velocidade", "Corre muito rápido por 45 segundos.", "mamadeiras", food(4, 0.6, True),
     icon=("model", lambda: P.bottle("i.mamadeira_velocidade", **P.BOTTLES["mamadeira_velocidade"])), stack=16,
     recipe=dict(shapeless=["chefinho:mamadeira", "minecraft:sugar"], n=1))
item("mamadeira_superpulo", "Mamadeira de Superpulo", "Pula bem alto por 45 segundos (sem dano de queda).", "mamadeiras", food(4, 0.6, True),
     icon=("model", lambda: P.bottle("i.mamadeira_superpulo", **P.BOTTLES["mamadeira_superpulo"])), stack=16,
     recipe=dict(shapeless=["chefinho:mamadeira", "minecraft:slime_ball"], n=1))
item("mamadeira_visao", "Mamadeira de Visão Noturna", "Enxerga no escuro por 2 minutos.", "mamadeiras", food(4, 0.6, True),
     icon=("model", lambda: P.bottle("i.mamadeira_visao", **P.BOTTLES["mamadeira_visao"])), stack=16,
     recipe=dict(shapeless=["chefinho:mamadeira", "minecraft:golden_carrot"], n=1))

# ---------------------------------------------------------------- Staci gear
item("arco_staci", "Arco da Staci", "Segure para puxar e solte para atirar flechas de brinquedo.", "staci",
     {"minecraft:use_modifiers": {"use_duration": 72000, "movement_modifier": 0.6},
      "minecraft:shooter": {"ammunition": [{"item": NS + a, "use_offhand": True, "search_inventory": True, "use_in_creative": True}
                                           for a in ("flecha_brinquedo", "flecha_espuma", "flecha_efeito")],
                            "max_draw_duration": 1.0, "scale_power_by_draw_duration": True, "charge_on_draw": False},
      "minecraft:durability": {"max_durability": 600}},
     icon=("bow", None), stack=1, recipe=R([" PS", "P S", " PS"], {"P": WOOL["pink"], "S": STR}))
for aid, nm, ds, rec in (("flecha_brinquedo", "Flecha de Brinquedo", "Flecha com ventosa. Dano equilibrado.", R(["R", "S", "F"], {"R": DYE["red"], "S": S, "F": "minecraft:feather"}, 8)),
                         ("flecha_espuma", "Flecha de Espuma", "Pouco dano, mas empurra o alvo para longe.", R(["W", "S", "F"], {"W": WOOL["white"], "S": S, "F": "minecraft:feather"}, 8)),
                         ("flecha_efeito", "Flecha Soneca", "Deixa o alvo lento e fraco por alguns segundos.", R(["P", "S", "F"], {"P": DYE["purple"], "S": S, "F": "minecraft:feather"}, 8))):
    item(aid, nm, ds, "staci", {"minecraft:projectile": {"projectile_entity": NS + aid}}, icon=("2d", aid), recipe=rec)
item("martelo_staci", "Martelo da Staci", "Golpe que afasta os inimigos ao redor, com som e estrelinhas.", "staci",
     {"minecraft:damage": 5, "minecraft:hand_equipped": True, "chefinho:martelo": {"empurrao": 1.6, "raio": 2.5},
      "minecraft:durability": {"max_durability": 800}},
     icon=("model", lambda: P.hammer("i.martelo_staci")), stack=1, hand=True,
     recipe=R(["RYR", " P ", " P "], {"R": WOOL["red"], "Y": DYE["yellow"], "P": S}))
item("gancho_staci", "Cordinha com Gancho da Staci", "Mire numa parede/teto e use: o gancho prende e a corda puxa você. Alcance 24 blocos.", "staci",
     use("gancho", 1.5, alcance=24), icon=("model", lambda: P.hook_model("i.gancho")), stack=1, hand=True,
     recipe=R([" II", "SSI", "PS "], {"I": I, "S": STR, "P": WOOL["pink"]}))

# ---------------------------------------------------------------- baby weapons
item("chocalho_impacto", "Chocalho de Impacto", "Use: onda sonora que empurra inimigos próximos.", "armas",
     {**use("onda", 2.0, raio=5, dano=3), "minecraft:damage": 3, "minecraft:hand_equipped": True},
     icon=("model", lambda: P.rattle("i.chocalho_impacto")), stack=1, hand=True, recipe=R(["GYG", " S ", " S "], {"G": G, "Y": DYE["yellow"], "S": S}))
item("lancador_fraldas", "Lançador de Fraldas", "Dispara fraldas fedidas: dano e fraqueza.", "armas", use("lancar", 0.8, proj="fralda", forca=1.6),
     icon=("model", lambda: P.launcher("i.lancador_fraldas", ammo="fralda", wide=True)), stack=1, hand=True,
     recipe=R(["LLW", "  S"], {"L": WOOL["light_blue"], "W": WOOL["white"], "S": S}))
item("pistola_bolhas", "Pistola de Bolhas de Sabão", "Rajada de bolhas que fazem os inimigos flutuar.", "armas", use("lancar", 0.35, proj="bolha", forca=1.1),
     icon=("model", lambda: P.launcher("i.pistola_bolhas", "#ff9ed1", bubbles=True)), stack=1, hand=True,
     recipe=R(["PPG", "  S"], {"P": WOOL["pink"], "G": GL, "S": S}))
item("canhao_mamadeiras", "Canhão de Mamadeiras", "Tiro forte de mamadeira. Recarga lenta.", "armas", use("lancar", 1.6, proj="mamadeira_proj", forca=2.2),
     icon=("model", lambda: P.launcher("i.canhao_mamadeiras", "#ffd23f", "#e53935", ammo="mamadeira", wide=True)), stack=1, hand=True,
     recipe=R(["IIM", " SI"], {"I": I, "M": "chefinho:mamadeira", "S": S}))
item("estilingue_chupetas", "Estilingue de Chupetas", "Dispara chupetas rápidas e certeiras.", "armas", use("lancar", 0.5, proj="chupeta_proj", forca=2.6),
     icon=("model", lambda: P.slingshot("i.estilingue")), stack=1, hand=True, recipe=R(["SRS", " S ", " S "], {"S": S, "R": STR}))
item("ursinho_confete", "Ursinho Explosivo de Confete", "Arremesse: explode em confete, empurra inimigos e NÃO quebra blocos.", "armas",
     {"minecraft:throwable": {"do_swing_animation": True, "launch_power_scale": 1.0, "max_launch_power": 1.0},
      "minecraft:projectile": {"projectile_entity": NS + "ursinho"}},
     icon=("model", lambda: P.teddy("i.ursinho")), stack=16, recipe=R(["BWB", "BGB"], {"B": "minecraft:brown_wool", "W": WOOL["white"], "G": "minecraft:gunpowder"}, 4))
item("martelo_gigante", "Martelo de Brinquedo Gigante", "Golpe pesado com grande empurrão em área.", "armas",
     {"minecraft:damage": 7, "minecraft:hand_equipped": True, "chefinho:martelo": {"empurrao": 2.4, "raio": 3.5},
      "minecraft:durability": {"max_durability": 500}},
     icon=("model", lambda: P.hammer("i.martelo_gigante", "#4aa3e0", "#ffd23f", "#e53935", big=True)), stack=1, hand=True,
     recipe=R(["BYB", "BYB", " S "], {"B": WOOL["blue"], "Y": WOOL["yellow"], "S": S}))
item("bumerangue_babador", "Bumerangue de Babador", "Vai, acerta e volta para a sua mão.", "armas", use("bumerangue", 1.2),
     icon=("model", lambda: P.bib_boomerang("i.bumerangue")), stack=1, hand=True, recipe=R(["WW", "W "], {"W": WOOL["white"]}))

# ---------------------------------------------------------------- tools
_dig = lambda tags, speed: {"minecraft:digger": {"use_efficiency": True, "destroy_speeds": [{"block": {"tags": tags}, "speed": speed}]}}  # noqa: E731
item("pa_brinquedo", "Pá de Brinquedo", "Cava terra, areia e neve rapidinho.", "ferramentas",
     {**_dig("q.any_tag('minecraft:is_shovel_item_destructible')", 6), "minecraft:damage": 2, "minecraft:hand_equipped": True, "minecraft:durability": {"max_durability": 400}},
     icon=("model", lambda: P.simple_tool("i.pa", "pa")), stack=1, hand=True, recipe=R(["R", "Y", "Y"], {"R": WOOL["red"], "Y": S}))
item("picareta_colorida", "Picareta Colorida", "Quebra pedra e minérios.", "ferramentas",
     {**_dig("q.any_tag('minecraft:is_pickaxe_item_destructible')", 6), "minecraft:damage": 3, "minecraft:hand_equipped": True, "minecraft:durability": {"max_durability": 400}},
     icon=("model", lambda: P.simple_tool("i.picareta", "picareta")), stack=1, hand=True, recipe=R(["YIY", " S ", " S "], {"Y": WOOL["yellow"], "I": I, "S": S}))
item("tesoura_infantil", "Tesoura Infantil de Fantasia", "Corta folhas, lã e teias. Sem ponta!", "ferramentas",
     {**_dig("q.any_tag('minecraft:is_shears_item_destructible')", 8), "minecraft:damage": 1, "minecraft:hand_equipped": True, "minecraft:durability": {"max_durability": 300}},
     icon=("model", lambda: P.simple_tool("i.tesoura", "tesoura")), stack=1, hand=True, recipe=R([" I", "I "], {"I": I}))
item("ferramenta_babycorp", "Ferramenta de Construção Baby Corp", "Use num bloco: coloca um Bloco de Montar. Agachado: remove.", "ferramentas",
     use("construir", 0.2), icon=("model", lambda: P.simple_tool("i.ferramenta", "ferramenta")), stack=1, hand=True,
     recipe=R(["I I", " L ", " L "], {"I": I, "L": WOOL["light_blue"]}))
item("lanterna_bebe", "Lanterna de Bebê", "Ilumina ao redor enquanto estiver na mão.", "ferramentas", {"minecraft:hand_equipped": True},
     icon=("model", lambda: P.simple_tool("i.lanterna", "lanterna")), stack=1, hand=True, recipe=R(["G", "Y", "T"], {"G": GL, "Y": WOOL["yellow"], "T": "minecraft:torch"}))
item("binoculo", "Binóculo de Espionagem", "Use para dar zoom. Use de novo para voltar.", "ferramentas", use("binoculo", 0.3),
     icon=("model", lambda: P.simple_tool("i.binoculo", "binoculo")), stack=1, recipe=R(["G G", "PPP"], {"G": GL, "P": WOOL["purple"]}))
item("radio", "Rádio Comunicador", "Abre o Menu do Bebê: missões, poderes, aparência, amigos e chamada de mochila.", "ferramentas", use("radio", 0.5),
     icon=("model", lambda: P.simple_tool("i.radio", "radio")), stack=1, recipe=R([" I", "RG", "II"], {"I": I, "R": "minecraft:redstone", "G": GL}))

# ---------------------------------------------------------------- specials
item("chocalho_distracao", "Chocalho que Distrai", "Use: adultos e inimigos próximos param e ficam olhando para o chocalho.", "especiais", use("distrair", 12.0, raio=10, duracao=8),
     icon=("model", lambda: P.rattle("i.chocalho_distracao", "#ff6fae", "#ffffff", "#9b6bff", maraca=True)), stack=1, hand=True,
     recipe=R(["P", "S", "S"], {"P": WOOL["pink"], "S": S}))
item("carrinho_bebe", "Carrinho de Bebê", "Coloque no chão e suba: dá para dirigir! Bata para guardar.", "especiais",
     {"minecraft:entity_placer": {"entity": NS + "carrinho"}}, icon=("model", lambda: P.stroller("i.carrinho")), stack=1,
     recipe=R(["LWL", "LLL", "I I"], {"L": WOOL["light_blue"], "W": WOOL["white"], "I": I}))
item("chapinha_babycorp", "Chapinha Baby Corp", "Dispositivo secreto: leva você para a Baby Corp e traz de volta.", "especiais", use("teleporte", 3.0),
     icon=("model", lambda: P.disc("i.chapinha")), stack=1)
item("manual", "Manual do Bebê Agente", "Use para ler: controles, itens, poderes e missões.", "especiais", use("manual", 0.5), icon=("2d", "manual"), stack=1,
     recipe=dict(shapeless=["minecraft:book", DYE["light_blue"]], n=1))
item("moeda", "Moeda Baby Corp", "Dinheiro dos bebês. Ganhe em missões e gaste nas lojas.", "especiais", {}, icon=("2d", "moeda"))
item("documentos_puppyco", "Documentos Secretos da Puppy Co", "Item de missão: entregue ao Poderoso Chefinho.", "especiais", {}, icon=("2d", "documentos"), stack=1)
item("formula_perdida", "Fórmula Perdida", "Item de missão: a fórmula secreta dos bebês.", "especiais", {},
     icon=("model", lambda: P.jar("i.formula", "#7fe3c0", flask=True)), stack=1)
item("leite_estelar", "Leite Estelar", "Ingrediente da Mamadeira Dourada.", "especiais", {}, icon=("model", lambda: P.jar("i.leite_estelar", "#fbfbf6", sparkle="#ffd23f")))
item("po_de_ouro", "Pó de Ouro", "Ingrediente da Mamadeira Dourada.", "especiais", {}, icon=("model", lambda: P.pouch("i.po_de_ouro")))
item("bico_dourado", "Bico Dourado", "Ingrediente da Mamadeira Dourada.", "especiais", {}, icon=("model", lambda: P.golden_nipple("i.bico_dourado")))
item("chupeta_dourada", "Chupeta Dourada", "Colecionável escondido pelo mundo. Junte todas!", "especiais", {},
     icon=("model", lambda: P.pacifier_prop("i.chupeta_dourada")))

# blocks that appear in the creative catalogue (id, pt-BR name, description)
BLOCKS = [
    ("leite", "Bloco de Leite", "Leite branquinho. Toque com uma mamadeira vazia para encher."),
    ("galao_leite", "Galão de Leite", "Estação de recarga pequena para casas. Enche mamadeiras vazias sem acabar."),
    ("computador", "Computador Baby Corp", "Toque para abrir o sistema: missões, informações, equipamentos, amor e segurança."),
    ("cadeira", "Cadeira de Bebê", "Toque para sentar."),
    ("banco", "Banco", "Toque para sentar."),
    ("cadeirao", "Cadeira de Alimentação", "Sente e recupere a fome aos poucos."),
    ("berco", "Berço", "Toque para descansar: define seu ponto de renascimento e cura."),
    ("bloco_babycorp", "Bloco Baby Corp", "Bloco decorativo com o logotipo."),
    ("bloco_puppyco", "Bloco Puppy Co", "Bloco decorativo da empresa rival."),
    ("maquina_formula", "Máquina de Fórmulas", "Mistura fórmulas especiais (Mamadeira Dourada)."),
    ("arquivo", "Arquivo", "Gavetas cheias de documentos."),
    ("bau_brinquedos", "Baú de Brinquedos", "Guarda um presente para cada bebê."),
    ("portal", "Plataforma de Teletransporte", "Pise para viajar entre a Baby Corp e o bairro."),
    ("alvo", "Alvo de Treino", "Acerte com o Arco da Staci."),
    ("pista", "Pista", "Uma pista de investigação."),
    ("blocos_montar", "Blocos de Montar", "Blocos coloridos de brinquedo."),
    ("tela", "Tela", "Pixel do Telão do Amor."),
]
