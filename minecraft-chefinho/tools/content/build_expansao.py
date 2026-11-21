"""Expansão "Missões Extras": the NEW builds pasted into the existing world as .mcstructure tiles.

The canvas holds ONLY the new builds; unset cells keep what the world has (flat grass at y = G-1, air above).
Every block stays inside the verified-empty boxes listed in BOXES (checked at the end of `build`).

    A  Distrito das Missões   x -75..75,  z -175..-95   (+ the 3-wide path x -20..-18, z 5..-95)
       QG da Tina, Palco dos Bebês, Delegacia dos Bebês, praça com mamadeira gigante
    A' Arena do Robô Gigante  x -60..60,  z -270..-180  (centre -19, -228)
    B  Abrigo de Filhotes     x -130..-90, z -130..-96
    C  Cofre de Laser         x 232..298, z -160..-92
    D  Parkour nas Nuvens     x 2105..2215, z 1925..2035, y 150..192
"""
import math
import random

from mc.voxel import AIR, G, facing, ladder, lantern, log, slab, stairs
from content.common_builds import giant_bottle

F = G - 1
YAW = {"south": 0, "west": 90, "north": 180, "east": -90}
LIGHT = "sea_lantern"
FLOWERS = ["poppy", "dandelion", "oxeye_daisy", "cornflower", "pink_tulip"]

# (x1, z1, x2, z2, ymin, ymax, ground) -- ground=True: the unset grass at y = F counts as solid floor
BOXES = {
    "distrito": (-75, -175, 75, -95, F, 319, True),
    "caminho": (-20, -95, -18, 5, F, 319, True),
    "arena": (-60, -270, 60, -180, F, 319, True),
    "abrigo": (-130, -130, -90, -96, F, 319, True),
    "cofre": (232, -160, 298, -92, F, 319, True),
    "parkour": (2105, 1925, 2215, 2035, 150, 192, False),
}


# ---------------------------------------------------------------------------------------------- helpers
def npc(c, name, x, y, z, look="south", wander=3, **data):
    c.marker("npc", name, x, y, z, yaw=YAW[look], wander=wander, **data)


def place(c, name, x, y, z, **data):
    c.marker("place", name, x, y, z, **data)


def text(c, x, y, z, t, name="placa"):
    c.marker("text", name, x, y, z, text=t)


def lamp(c, x, z, y=G, h=4, post="stone_brick_wall"):
    c.fill(x, y, z, x, y + h - 2, z, post)
    c.set(x, y + h - 1, z, LIGHT)
    c.set(x, y + h, z, slab("smooth_stone_slab"))


def trail_lamp(c, x, z, y=G):
    c.fill(x, y, z, x, y + 1, z, "oak_fence")
    c.set(x, y + 2, z, lantern(False))


def plant(c, x, y, z, leaves="azalea_leaves_flowered"):
    c.set(x, y, z, "orange_terracotta")
    c.set(x, y + 1, z, leaves)


def free_ground(c, x, z):
    return c.get(x, F, z) is None and c.get(x, G, z) is None


def flowers(c, cells, rng, density=0.5):
    spots = {(m["x"] + a, m["z"] + b) for m in c.markers if m["kind"] in ("npc", "place")
             for a in (-1, 0, 1) for b in (-1, 0, 1)}
    for (x, z) in cells:
        if rng.random() < density and free_ground(c, x, z) and (x, z) not in spots:
            c.set(x, G, z, rng.choice(FLOWERS))


def tree(c, x, z, h=5, kind="oak"):
    leaves = {"oak": "oak_leaves", "cherry": "cherry_leaves", "birch": "birch_leaves"}[kind]
    c.tree(x, G, z, h, "minecraft:%s_log" % kind, "minecraft:" + leaves)


def ring_dist(dx, dz):
    return math.sqrt(dx * dx + dz * dz)


# ============================================================================== A. Distrito das Missões
AV_X1, AV_X2 = -21, -17          # main avenue (centre x = -19)
PLAZA = (-19, -128, 10)          # centre x, z, radius


def caminho(c):
    """3-wide lit path x -20..-18 from the Rua Templeton sidewalk (z 5) north to the district (z -95)."""
    for z in range(-95, 6):
        c.set(-20, F, z, "smooth_stone")
        c.set(-18, F, z, "smooth_stone")
        c.set(-19, F, z, LIGHT if z % 5 == 0 else "yellow_concrete")
    for i, z in enumerate(range(-5, -95, -10)):
        x = -20 if i % 2 == 0 else -18
        c.fill(x, G, z, x, G + 1, z, "oak_fence")
        c.set(x, G + 2, z, lantern(False))


def avenida(c):
    for z in range(-175, -95):
        c.set(AV_X1, F, z, "smooth_stone")
        c.set(AV_X2, F, z, "smooth_stone")
        c.set(-20, F, z, "polished_andesite")
        c.set(-18, F, z, "polished_andesite")
        c.set(-19, F, z, LIGHT if z % 5 == 0 else "yellow_concrete")
    # entrance arch at the district edge
    for px in (-24, -14):
        c.fill(px, G, -98, px + 1, G + 6, -97, "white_concrete")
        c.fill(px, G + 7, -98, px + 1, G + 7, -97, "light_blue_concrete")
        c.set(px, G + 8, -98, LIGHT)
        c.set(px + 1, G + 8, -97, LIGHT)
        for y in (G + 2, G + 4):
            c.fill(px, y, -98, px + 1, y, -97, "light_blue_concrete")
    c.fill(-24, G + 5, -98, -13, G + 6, -97, "light_blue_concrete")
    c.fill(-21, G + 5, -98, -17, G + 5, -98, "white_concrete")
    c.set(-19, G + 6, -98, "chefinho:bloco_babycorp")
    c.set(-19, G + 6, -97, "chefinho:bloco_babycorp")
    c.set(-19, G + 7, -98, "chefinho:bloco_babycorp")
    for x in (-22, -16):
        c.set(x, G + 4, -98, lantern(True))
    text(c, -19, G + 9, -97, "§l§bDistrito das Missões§r\n§7Missões especiais da Baby Corp", "distrito")
    # end of the avenue (towards the arena): two small pillars
    for px in (-23, -15):
        c.fill(px, G, -174, px, G + 2, -174, "light_blue_concrete")
        c.set(px, G + 3, -174, LIGHT)
    text(c, -19, G + 3, -173, "§e↑ Arena do Robô Gigante", "seta_arena")


def praca(c, rng):
    cx, cz, r = PLAZA
    for dx in range(-r, r + 1):
        for dz in range(-r, r + 1):
            d = ring_dist(dx, dz)
            if d <= r + 0.3:
                b = "white_concrete" if int(d) % 3 else "light_blue_concrete"
                if d > r - 0.7:
                    b = "smooth_stone"
                c.set(cx + dx, F, cz + dz, b)
    giant_bottle(c, cx, G, cz, r=3, body=8, name="estacao_leite_distrito")
    # benches + planters on the ring
    for ang in range(0, 360, 45):
        a = math.radians(ang + 22.5)
        x, z = cx + round(7.5 * math.sin(a)), cz + round(7.5 * math.cos(a))
        if abs(x - cx) <= 2 or abs(z - cz) <= 2:
            continue
        plant(c, x, G, z, "azalea_leaves_flowered" if ang % 90 else "flowering_azalea")
    for (x, z, d) in ((-26, -134, "east"), (-26, -122, "east"), (-12, -134, "west"), (-12, -122, "west")):
        c.set(x, G, z, facing("chefinho:banco", d))
        c.set(x, G, z + 1, facing("chefinho:banco", d))
    for (x, z) in ((-27, -136), (-11, -136), (-27, -120), (-11, -120)):
        lamp(c, x, z)
    text(c, -26, G + 2, -129, "§b← QG da Tina", "seta_qg")
    text(c, -12, G + 2, -124, "§dPalco dos Bebês →", "seta_palco")
    text(c, -25, G + 2, -137, "§9↖ Delegacia dos Bebês", "seta_delegacia")


def paths_distrito(c):
    def strip(x1, z1, x2, z2, mid=None):
        for x in range(min(x1, x2), max(x1, x2) + 1):
            for z in range(min(z1, z2), max(z1, z2) + 1):
                if c.get(x, F, z) is None:
                    c.set(x, F, z, "polished_andesite")
    strip(-35, -130, -28, -128)        # plaza -> QG
    strip(-45, -162, -22, -160)        # avenue -> delegacia
    strip(-16, -123, 7, -121)          # avenue -> palco (audience)


def lamps_avenida(c):
    for z in range(-100, -175, -10):
        for x in (AV_X1 - 2, AV_X2 + 2):
            ok = all(c.get(x + dx, F, z + dz) is None and c.get(x + dx, G, z + dz) is None
                     for dx in (-1, 0, 1) for dz in (-1, 0, 1))
            if ok:
                lamp(c, x, z)


def qg_tina(c):
    x1, x2, z1, z2 = -50, -36, -136, -122
    # floor
    for x in range(x1, x2 + 1):
        for z in range(z1, z2 + 1):
            c.set(x, F, z, "white_concrete" if (x + z) % 2 else "light_blue_concrete")
    c.walls(x1, G, z1, x2, G + 4, z2, "light_blue_concrete")
    c.fill(x1, G + 4, z1, x2, G + 4, z2, "white_concrete")      # band
    c.fill(x1 + 1, G, z1 + 1, x2 - 1, G + 4, z2 - 1, AIR)        # interior 5 high
    for (x, z) in ((x1, z1), (x1, z2), (x2, z1), (x2, z2)):
        c.fill(x, G, z, x, G + 5, z, "white_concrete")
    # roof + parapet
    c.fill(x1, G + 5, z1, x2, G + 5, z2, "white_concrete")
    c.walls(x1, G + 6, z1, x2, G + 6, z2, "light_blue_concrete")
    for x in range(x1 + 2, x2 - 1, 4):
        for z in range(z1 + 3, z2 - 1, 4):
            c.set(x, G + 5, z, LIGHT)
    # roof sign + antenna
    c.fill(-37, G + 6, -131, -37, G + 8, -127, "chefinho:bloco_babycorp")
    c.fill(-38, G + 6, -131, -38, G + 8, -127, "white_concrete")
    c.fill(-46, G + 6, -128, -46, G + 10, -128, "iron_bars")
    c.set(-46, G + 11, -128, "red_concrete")
    c.set(-46, G + 12, -128, "glowstone")
    text(c, -36, G + 10, -129, "§l§bQG da Tina§r\n§7Central de Missões", "qg_tina")
    # front (east) wall: 3-wide entrance, windows
    c.fill(x2, G, -130, x2, G + 2, -128, AIR)
    c.fill(x2, G + 3, -131, x2, G + 3, -127, "white_concrete")
    c.set(x2, G + 3, -129, "chefinho:bloco_babycorp")
    for zz in ((-134, -132), (-126, -124)):
        c.fill(x2, G + 1, zz[0], x2, G + 2, zz[1], "glass_pane")
    for xx in ((-48, -45), (-41, -38)):
        c.fill(xx[0], G + 1, z2, xx[1], G + 2, z2, "glass_pane")
        c.fill(xx[0], G + 1, z1, xx[1], G + 2, z1, "glass_pane")
    c.fill(-48, G + 1, z1, -38, G + 2, z1, "light_blue_concrete")   # screen wall stays solid
    # mission board (inside face of the west wall)
    bx = x1 + 1
    c.fill(bx, G + 1, -134, bx, G + 4, -124, "white_wool")
    c.fill(bx, G + 1, -135, bx, G + 4, -135, "yellow_concrete")
    c.fill(bx, G + 1, -123, bx, G + 4, -123, "yellow_concrete")
    posters = [("red", "orange"), ("lime", "green"), ("pink", "magenta"), ("light_blue", "blue"), ("yellow", "orange")]
    for i, z in enumerate((-133, -131, -129, -127, -125)):
        top, bot = posters[i]
        c.set(bx, G + 3, z, top + "_concrete")
        c.set(bx, G + 2, z, bot + "_concrete")
        c.set(bx, G + 4, z + 1 if z + 1 <= -124 else z, "yellow_concrete")
    for z in (-132, -128, -124):
        c.set(bx, G + 1, z, "red_wool")
    text(c, bx + 1, G + 5, -129, "§e§lQUADRO DE MISSÕES", "quadro_missoes")
    # big screen on the north wall
    c.fill(-47, G + 1, z1 + 1, -39, G + 4, z1 + 1, "black_concrete")
    c.fill(-46, G + 1, z1 + 1, -40, G + 3, z1 + 1, "chefinho:tela")
    for x in range(-46, -39):
        if x != -43:
            c.set(x, G, -132, facing("chefinho:banco", "north"))
    # desk + computer + chair, filing cabinet
    c.fill(-40, G, -124, -38, G, -124, "smooth_quartz")
    c.set(-39, G + 1, -124, facing("chefinho:computador", "north"))
    c.set(-39, G, -125, facing("chefinho:cadeira", "south"))
    c.set(-37, G, -123, facing("chefinho:arquivo", "west"))
    c.set(-37, G, -124, facing("chefinho:arquivo", "west"))
    # milk counter
    c.fill(-38, G, -135, -37, G, -135, "smooth_quartz")
    c.set(-37, G + 1, -135, facing("chefinho:galao_leite", "south"))
    plant(c, -48, G, -123)
    plant(c, -48, G, -135, "flowering_azalea")
    plant(c, -37, G, -133)
    # entrance rug
    c.fill(-38, G, -130, -37, G, -128, "light_blue_carpet")
    npc(c, "tina", -46, G, -128, look="east", wander=2, label="Tina Templeton — Agente Especial")
    place(c, "qg_tina", -43, G, -128)
    # front garden
    for z in list(range(-135, -131)) + list(range(-127, -122)):
        c.set(-35, G, z, "cornflower" if z % 2 else "pink_tulip")


def palco(c, rng):
    sx1, sx2, sz1, sz2 = 10, 34, -148, -136
    # audience floor
    for x in range(6, 39):
        for z in range(-134, -109):
            c.set(x, F, z, "polished_andesite" if (x + z) % 2 else "smooth_stone")
    for z in range(-134, -109):
        for x in (21, 22, 23):
            c.set(x, F, z, "red_concrete")                    # red carpet aisle
    # stage platform (1 block high, top face at G+1)
    c.fill(sx1, F, sz1, sx2, F, sz2, "smooth_stone")
    c.fill(sx1, G, sz1, sx2, G, sz2, "dark_oak_planks")
    c.fill(sx1, G, sz2, sx2, G, sz2, "spruce_planks")
    for x in range(sx1, sx2 + 1, 3):
        c.set(x, G, sz2, "glowstone")                       # footlights
    for x in range(19, 26):
        c.set(x, G, sz2 + 1, stairs("dark_oak_stairs", "north"))
    for z in (-142, -141, -140):
        c.set(sx1 - 1, G, z, stairs("dark_oak_stairs", "east"))
        c.set(sx2 + 1, G, z, stairs("dark_oak_stairs", "west"))
    # back wall + curtains
    c.fill(sx1 - 1, G, sz1 - 1, sx2 + 1, G + 9, sz1 - 1, "purple_concrete")
    c.fill(sx1 - 1, G + 10, sz1 - 1, sx2 + 1, G + 10, sz1 - 1, "yellow_concrete")
    for x in range(sx1, sx2 + 1):
        c.fill(x, G + 1, sz1, x, G + 8, sz1, "red_wool" if x < 15 or x > 29 else "purple_concrete")
        c.set(x, G + 8, sz1, "red_wool")
        c.set(x, G + 7, sz1, "red_wool" if x % 2 else "yellow_concrete")
    for x in range(15, 30, 3):                              # stars on the backdrop
        c.set(x, G + 4 + (x % 2), sz1, "yellow_concrete")
    for x in (19, 22, 25):
        c.set(x, G + 9, sz1 - 1, "chefinho:bloco_babycorp")
    for z in range(sz1, sz1 + 4):                           # side curtains
        c.fill(sx1, G + 1, z, sx1, G + 8, z, "red_wool")
        c.fill(sx2, G + 1, z, sx2, G + 8, z, "red_wool")
    # lighting truss across the front
    for px in (sx1 - 1, sx2 + 1):
        c.fill(px, G, sz2, px, G + 8, sz2, "polished_deepslate")
    c.fill(sx1 - 1, G + 9, sz2, sx2 + 1, G + 9, sz2, "polished_deepslate")
    for c_i, x in enumerate(range(sx1 + 1, sx2, 3)):
        c.set(x, G + 8, sz2, ["ochre_froglight", "pearlescent_froglight", "verdant_froglight"][c_i % 3])
    for x in range(sx1 + 2, sx2 - 1, 4):
        c.set(x, G + 9, sz1 + 1, LIGHT)
        c.set(x, G + 10, sz1 + 1, "polished_deepslate")
    # speakers both sides
    for x0 in (5, 37):
        c.fill(x0, F, -148, x0 + 2, F, -144, "smooth_stone")
        c.fill(x0, G, -148, x0 + 2, G + 5, -146, "black_concrete")
        for y in (G + 1, G + 4):
            c.set(x0 + 1, y, -145, "gray_concrete")
        c.set(x0 + 1, G + 6, -147, LIGHT)
    # the 4 music pads (row, one block gap), flush with the stage floor
    for x, cor in ((19, "vermelha"), (21, "azul"), (23, "verde"), (25, "amarela")):
        c.set(x, G, -143, "chefinhox:nota_" + cor)
        c.marker("nota", cor, x, G, -143)
    place(c, "palco", 22, G + 1, -140)
    text(c, 22, G + 3, -140, "§d§lPALCO DOS BEBÊS§r\n§7Repita a música pisando nas notas!", "palco")
    text(c, 22, G + 12, -149, "§l§dPalco dos Bebês", "palco_titulo")
    # audience benches (facing the stage)
    for z in range(-131, -112, 3):
        for x in range(10, 35):
            if 20 <= x <= 24:
                continue
            c.set(x, G, z, facing("chefinho:banco", "north"))
    place(c, "palco_publico", 22, G, -125)
    for (x, z) in ((7, -133), (37, -133), (7, -122), (37, -122), (7, -111), (37, -111)):
        lamp(c, x, z)
    # balloons
    for (x, z, col) in ((8, -135, "red"), (36, -135, "light_blue"), (9, -110, "yellow"), (35, -110, "pink")):
        c.fill(x, G, z, x, G + 3, z, "oak_fence")
        c.set(x, G + 4, z, col + "_concrete")
        c.set(x, G + 5, z, col + "_concrete")
    flowers(c, [(x, z) for x in range(4, 41) for z in (-108, -107)], rng, 0.5)


def delegacia(c):
    x1, x2, z1, z2 = -70, -46, -172, -150
    for x in range(x1, x2 + 1):
        for z in range(z1, z2 + 1):
            c.set(x, F, z, "light_gray_concrete" if (x + z) % 2 else "white_concrete")
    c.walls(x1, G, z1, x2, G + 4, z2, "blue_concrete")
    c.fill(x1 + 1, G, z1 + 1, x2 - 1, G + 4, z2 - 1, AIR)
    c.walls(x1, G + 2, z1, x2, G + 2, z2, "white_concrete")      # police stripe
    c.fill(x1, G + 5, z1, x2, G + 5, z2, "blue_concrete")
    c.walls(x1, G + 6, z1, x2, G + 6, z2, "white_concrete")
    for x in range(x1 + 3, x2, 4):
        for z in range(z1 + 3, z2, 4):
            c.set(x, G + 5, z, LIGHT)
    # interior walls
    c.fill(-58, G, z1 + 1, -58, G + 4, z2 - 1, "white_concrete")
    c.fill(x1 + 1, G, -160, -59, G + 4, -160, "white_concrete")
    c.fill(-58, G, -165, -58, G + 2, -164, AIR)                 # lobby -> interrogation
    c.fill(-58, G, -156, -58, G + 2, -155, AIR)                 # lobby -> kitchen
    c.fill(-58, G + 1, -170, -58, G + 2, -168, "glass")         # observation window
    # main entrance (east) + back door (north)
    c.fill(x2, G, -162, x2, G + 2, -160, AIR)
    c.fill(-51, G, z1, -50, G + 2, z1, AIR)
    for zz in ((-169, -166), (-156, -153)):
        c.fill(x2, G + 1, zz[0], x2, G + 1, zz[1], "glass_pane")
        c.fill(x2, G + 3, zz[0], x2, G + 3, zz[1], "glass_pane")
    for xx in ((-56, -53), (-67, -62)):
        c.fill(xx[0], G + 1, z2, xx[1], G + 1, z2, "glass_pane")
        c.fill(xx[0], G + 3, z2, xx[1], G + 3, z2, "glass_pane")
    # badge over the door + roof siren
    c.set(x2, G + 3, -161, "gold_block")
    c.set(x2, G + 3, -162, "yellow_concrete")
    c.set(x2, G + 3, -160, "yellow_concrete")
    c.set(-51, G + 6, -161, "glowstone")
    c.set(-52, G + 6, -161, "red_stained_glass")
    c.set(-50, G + 6, -161, "blue_stained_glass")
    text(c, -45, G + 5, -161, "§l§9DELEGACIA DOS BEBÊS§r\n§7O Mistério do Leite Azul", "delegacia")
    place(c, "delegacia", -44, G, -161)
    c.set(-45, G, -163, lantern(False))
    c.set(-45, G, -159, lantern(False))
    # --- lobby: front desk
    c.fill(-53, G, -158, -53, G, -152, "spruce_planks")
    c.fill(-56, G, -158, -54, G, -158, "spruce_planks")
    c.set(-53, G + 1, -155, facing("chefinho:computador", "west"))
    c.set(-54, G, -155, facing("chefinho:cadeira", "east"))
    c.set(-53, G + 1, -152, lantern(False))
    c.set(-57, G, -152, facing("chefinho:arquivo", "east"))
    c.set(-57, G, -153, facing("chefinho:arquivo", "east"))
    # waiting bench, water cooler, plants, wanted posters
    for z in (-170, -169, -168):
        c.set(-47, G, z, facing("chefinho:banco", "west"))
    c.set(-47, G, -152, "smooth_quartz")
    c.set(-47, G + 1, -152, facing("chefinho:galao_leite", "west"))
    plant(c, -47, G, -158)
    plant(c, -57, G, -171)
    c.fill(-56, G + 2, z1 + 1, -53, G + 3, z1 + 1, "yellow_concrete")
    c.set(-55, G + 3, z1 + 1, "black_concrete")
    c.set(-54, G + 2, z1 + 1, "red_wool")
    c.fill(-48, G, -164, -48, G, -157, "red_carpet")
    # evidence near the desk + at the back door
    c.set(-51, G, -156, facing("chefinhox:prova", "east"))
    c.marker("prova", "prova_2", -51, G, -156)
    c.set(-52, G, -170, facing("chefinhox:prova", "south"))
    c.marker("prova", "prova_3", -52, G, -170)
    # --- interrogation room (x -69..-59, z -171..-161)
    for x in range(-69, -58):
        for z in range(-171, -160):
            c.set(x, F, z, "gray_concrete")
    c.fill(-65, G, -166, -63, G, -165, "spruce_planks")
    c.set(-64, G + 4, -166, lantern(True))
    c.set(-66, G, -170, facing("chefinho:cadeira", "east"))
    c.set(-60, G, -170, facing("chefinho:cadeira", "west"))
    # suspects board (inside face of the west wall)
    bx = -69
    c.fill(bx, G + 1, -171, bx, G + 4, -161, "brown_terracotta")
    faces = [("brown_terracotta", "lime"), ("white", "light_gray"), ("black", "blue"), ("yellow", "orange")]
    for i, z in enumerate((-171, -168, -165, -162)):
        hair, shirt = faces[i]
        for zz in (z, z + 1):
            c.set(bx, G + 4, zz, hair if "_" in hair and hair.endswith("terracotta") else hair + "_concrete")
            c.set(bx, G + 3, zz, "black_concrete")
            c.set(bx, G + 2, zz, "white_terracotta")
            c.set(bx, G + 1, zz, shirt + "_concrete")
    text(c, -68, G + 4, -166, "§c§lQUADRO DE SUSPEITOS§r\n§7Jimbo · Cozinheiro · Estagiário · Trigêmeo", "quadro_suspeitos")
    npc(c, "suspeito_jimbo", -67, G, -165, look="east", wander=0, label="Jimbo")
    npc(c, "suspeito_cozinheiro", -61, G, -165, look="west", wander=0, label="Cozinheiro")
    npc(c, "suspeito_estagiario", -64, G, -168, look="south", wander=0, label="Estagiário")
    npc(c, "suspeito_trigemeo", -64, G, -163, look="north", wander=0, label="Trigêmeo")
    # --- test kitchen with the BLUE milk (x -69..-59, z -159..-151)
    c.fill(-69, G, -158, -69, G, -152, "smooth_quartz")
    c.set(-69, G, -155, facing("chefinho:maquina_formula", "east"))
    c.set(-69, G + 1, -157, facing("chefinho:galao_leite", "east"))
    c.set(-69, G + 1, -153, facing("chefinho:galao_leite", "east"))
    c.fill(-69, G, -159, -69, G + 1, -159, "iron_block")         # fridge
    c.fill(-68, G, -151, -66, G, -151, "smooth_quartz")
    c.set(-67, G + 1, -151, lantern(False))
    # overturned bottle lying east-west, blue milk pouring out of the nipple
    c.set(-65, G, -154, "white_concrete")
    c.set(-64, G, -154, "light_blue_stained_glass")
    c.set(-63, G, -154, "light_blue_stained_glass")
    c.set(-62, G, -154, "light_blue_concrete")
    c.set(-61, G, -154, "orange_terracotta")
    puddle = [(-60, -154), (-60, -153), (-59, -153), (-60, -155), (-61, -153), (-61, -155), (-59, -154),
              (-62, -153), (-60, -156), (-59, -152), (-61, -152)]
    for (x, z) in puddle:
        c.set(x, F, z, "light_blue_concrete")
        c.set(x, G, z, "light_blue_carpet")
    for (x, z) in ((-62, -152), (-63, -153), (-59, -156), (-61, -156), (-62, -155)):
        c.set(x, F, z, "light_blue_concrete")
    c.set(-60, G, -152, facing("chefinhox:prova", "west"))
    c.marker("prova", "prova_1", -60, G, -152)
    text(c, -63, G + 3, -155, "§b§lCOZINHA DE TESTE§r\n§7Quem derramou o leite azul?", "cozinha_teste")
    # back garden of the station
    for x in range(-69, -46, 3):
        c.set(x, G, -149, "cornflower")


def decor_distrito(c, rng):
    for (x, z, k) in ((-62, -105, "oak"), (-45, -103, "cherry"), (-30, -110, "oak"), (-5, -100, "cherry"),
                      (-62, -140, "oak"), (-60, -118, "oak"), (50, -105, "oak"), (60, -125, "cherry"),
                      (55, -150, "oak"), (45, -165, "oak"), (25, -165, "oak"), (5, -160, "cherry"),
                      (-32, -150, "oak"), (-35, -170, "cherry"), (68, -100, "oak"), (-70, -100, "oak"),
                      (68, -168, "oak"), (-8, -170, "oak"), (-72, -125, "cherry")):
        tree(c, x, z, 5, k)
    cells = [(x, z) for x in range(-73, 74) for z in range(-173, -96)
             if rng.random() < 0.04]
    flowers(c, cells, rng, 0.7)


def distrito(c, rng):
    caminho(c)
    avenida(c)
    praca(c, rng)
    paths_distrito(c)
    qg_tina(c)
    palco(c, rng)
    delegacia(c)
    lamps_avenida(c)
    decor_distrito(c, rng)


# ============================================================================== A'. Arena do Robô Gigante
ACX, ACZ = -19, -228
R_FLOOR = 22.5
R_STANDS = 30.5


def arena(c):
    cx, cz = ACX, ACZ
    inside = lambda dx, dz: ring_dist(dx, dz) <= R_FLOOR
    wall, stands, rim = set(), {}, set()
    for dx in range(-33, 34):
        for dz in range(-33, 34):
            d = ring_dist(dx, dz)
            if d <= R_FLOOR:
                continue
            if any(inside(dx + a, dz + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                wall.add((dx, dz))
            elif d <= R_STANDS:
                stands[(dx, dz)] = min(7, int(d - 23.6) + 1)
    for dx in range(-33, 34):
        for dz in range(-33, 34):
            if (dx, dz) in wall or (dx, dz) in stands or ring_dist(dx, dz) <= R_FLOOR:
                continue
            if any((dx + a, dz + b) in stands for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                rim.add((dx, dz))
    # fighting floor
    for dx in range(-23, 24):
        for dz in range(-23, 24):
            d = ring_dist(dx, dz)
            if d > R_FLOOR:
                continue
            b = "smooth_stone"
            if 8 <= d < 9 or 16 <= d < 17:
                b = "light_blue_concrete"
            elif d < 2.5:
                b = "blue_concrete"
            elif d < 3.5:
                b = "white_concrete"
            if dx % 6 == 0 and dz % 6 == 0 and d > 4:
                b = LIGHT
            c.set(cx + dx, F, cz + dz, b)
    c.set(cx, F, cz, "chefinho:bloco_babycorp")
    # 4-high wall
    for (dx, dz) in wall:
        x, z = cx + dx, cz + dz
        c.fill(x, F, z, x, G + 2, z, "light_blue_concrete")
        c.set(x, G + 3, z, "white_concrete")
    for ang in range(0, 360, 30):
        a = math.radians(ang + 15)
        dx, dz = round(23 * math.sin(a)), round(23 * math.cos(a))
        if (dx, dz) in wall:
            c.set(cx + dx, G + 1, cz + dz, "chefinho:bloco_babycorp")
            c.set(cx + dx, G + 3, cz + dz, LIGHT)
    # stands (stepped rings), seats coloured per row, sparse lights
    for (dx, dz), k in stands.items():
        x, z = cx + dx, cz + dz
        top = G + 3 + k
        c.fill(x, F, z, x, top - 1, z, "light_gray_concrete")
        seat = ["white_concrete", "light_blue_concrete", "yellow_concrete"][k % 3]
        if (dx * 7 + dz * 13) % 23 == 0:
            seat = LIGHT
        c.set(x, top, z, seat)
    for (dx, dz) in rim:
        x, z = cx + dx, cz + dz
        c.fill(x, F, z, x, G + 12, z, "blue_concrete")
        if (dx + dz) % 6 == 0:
            c.set(x, G + 12, z, LIGHT)
    # banners on the outer rim (Baby Corp)
    for ang in range(0, 360, 30):
        a = math.radians(ang)
        best = min(rim, key=lambda p: abs(math.atan2(p[0], p[1]) - math.atan2(math.sin(a), math.cos(a))) + 0.01 * ring_dist(*p))
        x, z = cx + best[0], cz + best[1]
        for y in range(G + 4, G + 12):
            c.set(x, y, z, "white_wool" if (y - G) % 2 else "light_blue_concrete")
        c.set(x, G + 12, z, "chefinho:bloco_babycorp")
        c.set(x, G + 13, z, "chefinho:bloco_babycorp")
    # light towers on 4 diagonals
    for ang in (45, 135, 225, 315):
        a = math.radians(ang)
        best = min(rim, key=lambda p: abs(math.atan2(p[0], p[1]) - math.atan2(math.sin(a), math.cos(a))))
        x, z = cx + best[0], cz + best[1]
        c.fill(x, G + 13, z, x, G + 18, z, "polished_andesite")
        c.fill(x - 1, G + 19, z - 1, x + 1, G + 19, z + 1, "glowstone")
        c.set(x, G + 20, z, LIGHT)
    # entrances: south (main, towards the district) and west, 3 wide tunnels
    for dx in range(-33, 34):
        for dz in range(-33, 34):
            south = abs(dx) <= 1 and dz > 0
            west = abs(dz) <= 1 and dx < 0
            if not (south or west) or ring_dist(dx, dz) <= R_FLOOR:
                continue
            p = (dx, dz)
            if p in wall or p in stands or p in rim:
                x, z = cx + dx, cz + dz
                c.fill(x, G, z, x, G + 2, z, AIR)
                c.set(x, F, z, "polished_andesite")
                if (dx == 0 or dz == 0) and (dx + dz) % 3 == 0 and c.get(x, G + 3, z) not in (None, AIR):
                    c.set(x, G + 3, z, LIGHT)
    # gate tops over the main entrance
    for dx in (-2, 2):
        for dz in range(29, 33):
            if (dx, dz) in rim or (dx, dz) in stands:
                c.set(cx + dx, G + 13, cz + dz, LIGHT)
    text(c, cx, G + 5, cz + 32, "§l§cARENA DO ROBÔ GIGANTE§r\n§7Desligue os 3 geradores!", "arena")
    text(c, cx - 32, G + 5, cz, "§cArena do Robô Gigante", "arena_oeste")
    # generator platforms (3x3 metal)
    for i, (dx, dz) in enumerate(((14, -14), (-15, -13), (15, 13)), 1):
        x, z = cx + dx, cz + dz
        c.fill(x - 1, G, z - 1, x + 1, G, z + 1, "iron_block")
        c.set(x, G, z, "polished_deepslate")
        for (ex, ez) in ((x - 2, z - 2), (x + 2, z + 2)):
            c.set(ex, G, ez, ("lightning_rod", {"facing_direction": 1}))
        place(c, "gerador_%d" % i, x, G + 1, z)
    place(c, "arena_entrada", cx, G, cz + 20)
    place(c, "arena_centro", cx, G, cz + 1)
    place(c, "robo_spawn", cx, G, cz - 14)
    c.marker("region", "arena", cx - 22, G, cz - 22, x2=cx + 22, y2=G + 12, z2=cz + 22)
    # path from the district gap (z -180) to the main entrance
    zr = cz + 32
    for z in range(zr, -179):
        if c.get(AV_X1, F, z) is None:
            c.set(AV_X1, F, z, "smooth_stone")
            c.set(AV_X2, F, z, "smooth_stone")
            c.set(-20, F, z, "polished_andesite")
            c.set(-18, F, z, "polished_andesite")
            c.set(-19, F, z, LIGHT if z % 5 == 0 else "yellow_concrete")
    for z in (-182, -190):
        lamp(c, AV_X1 - 2, z)
        lamp(c, AV_X2 + 2, z)
    # podium with the trophy (outside, east of the path)
    px, pz = -7, -191
    c.fill(px - 2, F, pz - 1, px + 2, F, pz + 3, "white_concrete")
    c.fill(px, G, pz, px, G + 1, pz, "gold_block")
    c.set(px - 1, G, pz, "iron_block")
    c.set(px + 1, G, pz, "smooth_quartz")
    c.set(px, G + 2, pz, facing("chefinhox:trofeu", "south"))
    for x in (px - 2, px + 2):
        c.fill(x, G, pz - 1, x, G + 2, pz - 1, "light_blue_concrete")
        c.set(x, G + 3, pz - 1, LIGHT)
    place(c, "podio", px, G, pz + 2)
    text(c, px, G + 4, pz, "§6§lPÓDIO DOS CAMPEÕES", "podio")


# ============================================================================== B. Abrigo de Filhotes
def abrigo(c, rng):
    px1, px2, pz1, pz2 = -122, -109, -126, -115
    # fence pen, 2-wide opening on the south side (no gate)
    for x in range(px1, px2 + 1):
        for z in (pz1, pz2):
            c.set(x, G, z, "oak_fence")
    for z in range(pz1, pz2 + 1):
        for x in (px1, px2):
            c.set(x, G, z, "oak_fence")
    c.set(-116, G, pz2, AIR)
    c.set(-115, G, pz2, AIR)
    for (x, z) in ((px1, pz1), (px2, pz1), (px1, pz2), (px2, pz2), (-117, pz2), (-114, pz2)):
        c.set(x, G + 1, z, lantern(False))
    # dog houses
    for (x0, roof_st, roof_b, wall) in ((-121, "red_nether_brick_stairs", "red_concrete", "yellow_concrete"),
                                        (-112, "prismarine_stairs", "cyan_concrete", "pink_concrete")):
        z0 = -125
        for x in range(x0, x0 + 3):
            for z in range(z0, z0 + 3):
                if (x, z) != (x0 + 1, z0 + 1):
                    c.fill(x, G, z, x, G + 1, z, wall)
        c.fill(x0 + 1, G, z0 + 2, x0 + 1, G + 1, z0 + 2, AIR)      # door (south)
        c.set(x0 + 1, G, z0 + 1, "red_carpet")
        c.fill(x0, G + 2, z0 - 1, x0, G + 2, z0 + 3, stairs(roof_st, "east"))
        c.fill(x0 + 2, G + 2, z0 - 1, x0 + 2, G + 2, z0 + 3, stairs(roof_st, "west"))
        c.fill(x0 + 1, G + 2, z0 - 1, x0 + 1, G + 2, z0 + 3, roof_b)
        c.set(x0 + 1, G + 3, z0 + 1, slab("smooth_stone_slab"))
    # bowls, bones, toys
    for (x, z) in ((-117, -124), (-111, -118), (-120, -118)):
        c.set(x, G, z, "light_blue_carpet")
    c.set(-116, G, -124, "orange_carpet")
    for (x, z) in ((-114, -121), (-119, -121)):
        c.set(x, G, z, ("bone_block", {"pillar_axis": "x"}))
    c.set(-112, G, -117, "red_wool")
    c.set(-121, G, -117, "yellow_carpet")
    c.marker("region", "abrigo_curral", px1 + 1, G, pz1 + 1, x2=px2 - 1, y2=G + 3, z2=pz2 - 1)
    text(c, -115, G + 3, pz2, "§a§lCURRAL DOS FILHOTES§r\n§7Traga os filhotes perdidos para cá!", "curral")
    place(c, "abrigo_entrada", -116, G, -113)
    # reception hut x -106..-96, z -126..-118, door south
    hx1, hx2, hz1, hz2 = -106, -96, -126, -118
    c.fill(hx1, F, hz1, hx2, F, hz2, "oak_planks")
    c.walls(hx1, G, hz1, hx2, G + 3, hz2, "birch_planks")
    c.fill(hx1 + 1, G, hz1 + 1, hx2 - 1, G + 3, hz2 - 1, AIR)
    for (x, z) in ((hx1, hz1), (hx1, hz2), (hx2, hz1), (hx2, hz2)):
        c.fill(x, G, z, x, G + 3, z, log("oak_log"))
    c.fill(-102, G, hz2, -101, G + 1, hz2, AIR)
    for xx in ((-105, -104), (-99, -97)):
        c.fill(xx[0], G + 1, hz2, xx[1], G + 2, hz2, "glass_pane")
    for zz in ((-124, -120),):
        c.fill(hx1, G + 1, zz[0], hx1, G + 2, zz[1], "glass_pane")
        c.fill(hx2, G + 1, zz[0], hx2, G + 2, zz[1], "glass_pane")
    # gable roof (ridge along x), pink gable ends
    for i in range(5):
        y = G + 4 + i
        c.fill(hx1 - 1, y, hz1 - 1 + i, hx2 + 1, y, hz1 - 1 + i, stairs("cherry_stairs", "south"))
        c.fill(hx1 - 1, y, hz2 + 1 - i, hx2 + 1, y, hz2 + 1 - i, stairs("cherry_stairs", "north"))
        if i > 0:
            for x in (hx1, hx2):
                c.fill(x, y, hz1 + i, x, y, hz2 - i, "pink_concrete")
    c.fill(hx1 - 1, G + 8, -122, hx2 + 1, G + 8, -122, "cherry_planks")
    # hut interior
    c.fill(-103, G, -121, -99, G, -121, "oak_planks")
    c.set(-101, G + 1, -121, facing("chefinho:computador", "north"))
    c.set(-101, G, -122, facing("chefinho:cadeira", "south"))
    c.set(-105, G, -125, facing("chefinho:arquivo", "east"))
    for x in (-105, -104, -103):
        c.set(x, G, -119, facing("chefinho:banco", "north"))
    c.fill(-99, G, -125, -97, G, -124, "orange_carpet")           # puppy bed
    c.set(-97, G, -119, "light_blue_carpet")
    # paw print poster on the inside of the north wall
    for (x, y) in ((-102, G + 1), (-101, G + 1), (-102, G + 2), (-101, G + 2), (-103, G + 3), (-101, G + 3), (-100, G + 3)):
        c.set(x, y, hz1 + 1, "brown_terracotta")
    c.fill(hx1 + 1, G + 4, hz1 + 1, hx2 - 1, G + 4, hz2 - 1, "birch_planks")
    for (x, z) in ((-104, -123), (-98, -123), (-104, -120), (-98, -120)):
        c.set(x, G + 4, z, "glowstone")
    c.set(-101, G + 2, hz2, "orange_concrete")
    text(c, -101, G + 4, hz2 + 1, "§6§lABRIGO DE FILHOTES§r\n§7Recepção", "abrigo")
    npc(c, "cuidadora", -99, G, -114, look="south", wander=3, label="Dona Rosa — Abrigo de Filhotes")
    # paths (south to the box edge, branch to the hut)
    for z in range(-114, -95):
        for x in (-117, -116, -115):
            c.set(x, F, z, "grass_path")
    for x in range(-114, -100):
        for z in (-111, -110):
            c.set(x, F, z, "grass_path")
    for z in range(-117, -109):
        for x in (-102, -101):
            c.set(x, F, z, "grass_path")
    for z in range(-112, -97, 5):
        trail_lamp(c, -118, z)
        trail_lamp(c, -114, z - 2) if c.get(-114, F, z - 2) is None else None
    trail_lamp(c, -103, -116)
    # entrance arch at the box edge
    for px in (-119, -113):
        c.fill(px, G, -97, px, G + 4, -97, log("oak_log"))
    c.fill(-119, G + 5, -97, -113, G + 5, -97, "yellow_concrete")
    for x, col in zip(range(-118, -113), ("red", "orange", "lime", "light_blue", "pink")):
        c.set(x, G + 6, -97, col + "_concrete")
    c.set(-116, G + 4, -97, lantern(True))
    text(c, -116, G + 7, -97, "§l§6Abrigo de Filhotes§r\n§7Ajude a Dona Rosa!", "abrigo_arco")
    # flowers & bushes
    cells = [(x, z) for x in range(-128, -91) for z in range(-129, -97)
             if not (px1 <= x <= px2 and pz1 <= z <= pz2)]
    flowers(c, [p for p in cells if rng.random() < 0.08], rng, 0.9)
    for (x, z) in ((-127, -100), (-93, -100), (-127, -128), (-92, -112)):
        tree(c, x, z, 5, "cherry" if x > -100 else "oak")


# ============================================================================== C. Cofre de Laser da Puppy Co
WALL_C = "gray_concrete"
STRIPE_C = "red_concrete"


def cofre(c):
    shells = [
        (275, -102, 287, -94, G + 5),     # hall
        (279, -141, 283, -102, G + 4),    # corridor A (north)
        (258, -141, 283, -137, G + 4),    # corridor B (west)
        (258, -141, 270, -137, G + 7),    # room 5 (tall)
        (242, -147, 258, -131, G + 6),    # vault
    ]
    for (x1, z1, x2, z2, top) in shells:
        c.fill(x1, F, z1, x2, top, z2, WALL_C)
    for (x1, z1, x2, z2, top) in shells:
        c.fill(x1, G + 2, z1, x2, G + 2, z2, STRIPE_C)
    carve = [
        (276, -101, 286, -95, G, G + 4),
        (280, -94, 282, -94, G, G + 2),
        (280, -102, 282, -102, G, G + 3),
        (280, -140, 282, -103, G, G + 3),
        (259, -140, 282, -138, G, G + 3),
        (259, -140, 269, -138, G, G + 6),
        (258, -140, 258, -138, G, G + 3),
        (243, -146, 257, -132, G, G + 5),
    ]
    for (x1, z1, x2, z2, y1, y2) in carve:
        c.fill(x1, y1, z1, x2, y2, z2, AIR)
        c.fill(x1, F, z1, x2, F, z2, "polished_blackstone")
    # floors with hazard edge
    for z in range(-140, -102):
        if z % 2:
            c.set(280, F, z, "polished_blackstone_bricks")
            c.set(282, F, z, "polished_blackstone_bricks")
    # ceiling lights
    for z in range(-139, -102, 3):
        c.set(281, G + 4, z, LIGHT)
    for x in range(260, 280, 3):
        c.set(x, G + 4 if x > 269 else G + 7, -139, LIGHT)
    for x in range(278, 285, 4):
        for z in (-100, -96):
            c.set(x, G + 5, z, LIGHT)
    for x in range(245, 257, 4):
        for z in range(-143, -133, 4):
            c.set(x, G + 6, z, LIGHT)
    # --- facade
    c.fill(280, G + 3, -94, 282, G + 4, -94, "chefinho:bloco_puppyco")
    for x in (277, 285):
        c.set(x, G + 3, -94, "chefinho:bloco_puppyco")
        c.set(x, G + 1, -94, "red_stained_glass")
    for x in (275, 287):
        c.fill(x, G + 6, -94, x, G + 7, -94, "polished_deepslate")
        c.set(x, G + 8, -94, "red_stained_glass")
    c.fill(276, G + 6, -94, 286, G + 6, -94, "polished_deepslate")
    text(c, 281, G + 7, -93, "§c§lCOFRE DA PUPPY CO§r\n§7Pegue o Chip do Robô sem tocar nos lasers!", "cofre")
    # path from the box edge (z -92) to the door
    for z in (-93, -92):
        for x in (280, 281, 282):
            c.set(x, F, z, "polished_andesite")
        c.set(279, F, z, "red_concrete")
        c.set(283, F, z, "red_concrete")
    for x in (278, 284):
        lamp(c, x, -93)
    # roof antennas + red lights
    for (x, z) in ((281, -120), (281, -135), (265, -139), (250, -139)):
        top = G + 8 if 258 <= x <= 270 else (G + 7 if x < 258 else G + 5)
        c.fill(x, top, z, x, top + 2, z, "iron_bars")
        c.set(x, top + 3, z, "red_concrete")
        c.set(x, top + 4, z, "red_stained_glass")
    for x in range(244, 258, 4):
        c.set(x, G + 4, -147, "chefinho:bloco_puppyco")
        c.set(x, G + 4, -131, "chefinho:bloco_puppyco")
    # --- hall interior
    c.fill(281, F, -101, 281, F, -95, "red_concrete")
    for x in (276, 286):
        c.set(x, G, -101, facing("chefinho:arquivo", "east" if x == 276 else "west"))
        c.set(x, G, -96, "chefinho:bloco_puppyco")
    c.fill(276, G + 1, -101, 276, G + 2, -97, "red_stained_glass")
    place(c, "cofre_inicio", 281, G, -101)
    text(c, 281, G + 3, -101, "§eAtenção: lasers!§r\n§7Toque num laser e volte ao último ponto seguro", "cofre_inicio")

    lasers = []

    def beam_a(z, y, modo, periodo=None, fase=None):
        """Beam across corridor A (along x 280..282) at row z."""
        c.set(279, y, z, "chefinhox:laser")
        c.set(283, y, z, "chefinhox:laser")
        lasers.append(("laser", 280, y, z, dict(x2=282, y2=y, z2=z, modo=modo, periodo=periodo, fase=fase)))

    def beam_b(x, y, modo, periodo=None, fase=None):
        """Beam across corridor B (along z -140..-138) at column x."""
        c.set(x, y, -141, "chefinhox:laser")
        c.set(x, y, -137, "chefinhox:laser")
        lasers.append(("laser", x, y, -140, dict(x2=x, y2=y, z2=-138, modo=modo, periodo=periodo, fase=fase)))

    # room 1: two "alto" beams (walk under)
    beam_a(-105, G + 1, "alto")
    beam_a(-108, G + 1, "alto")
    text(c, 281, G + 3, -104, "§eSala 1: você é pequeno!§r\n§7Passe por BAIXO dos lasers", "sala1")
    # CP1
    cp(c, 1, -111)
    # room 2: three "baixo" beams 4 apart (jump)
    for z in (-114, -118, -122):
        beam_a(z, G, "baixo")
    text(c, 281, G + 3, -113, "§eSala 2: PULE os lasers baixos!", "sala2")
    cp(c, 2, -125)
    # room 3: blinking walls (G and G+1 together, wait for the gap)
    for z, per, fase in ((-128, 70, 0), (-131, 70, 35), (-134, 60, 15)):
        beam_a(z, G, "pisca", per, fase)
        beam_a(z, G + 1, "pisca", per, fase)
    text(c, 281, G + 3, -127, "§eSala 3: espere o laser APAGAR...", "sala3")
    cp(c, 3, -137)
    # room 4 (corridor B): mixed
    beam_b(277, G + 1, "alto")
    beam_b(274, G, "baixo")
    beam_b(271, G, "pisca", 60, 20)
    beam_b(271, G + 1, "pisca", 60, 20)
    text(c, 280, G + 3, -139, "§eSala 4: tudo misturado!", "sala4")
    # room 5: ladder + parkour over a blinking beam
    c.fill(264, G, -140, 266, G + 2, -138, "gray_concrete")
    for z in (-140, -139, -138):
        for y in (G, G + 1, G + 2):
            c.set(267, y, z, ladder("east"))
    c.fill(262, G, -140, 262, G + 2, -138, "gray_concrete")
    c.fill(260, G, -140, 260, G + 2, -138, "gray_concrete")
    for x in (266, 262, 260):
        c.set(x, G + 2, -139, "yellow_concrete")
    beam_b(263, G + 3, "pisca", 80, 40)
    beam_b(261, G + 3, "pisca", 80, 0)
    text(c, 268, G + 4, -139, "§eSala 5: suba a escada e pule!§r\n§7Cuidado com o laser piscando", "sala5")
    # vault room
    c.fill(244, F, -139, 257, F, -139, "red_concrete")
    c.set(250, G, -139, "quartz_pillar")
    c.set(250, G + 1, -139, "chiseled_quartz_block")
    for (x, z) in ((249, -140), (251, -140), (249, -138), (251, -138)):
        c.set(x, F, z, "gold_block")
    for (x, z) in ((243, -146), (257, -146), (243, -132), (257, -132)):
        c.fill(x, G, z, x, G + 1, z, "gold_block")
        c.set(x, G + 2, z, LIGHT)
    for (x, z) in ((244, -146), (243, -145), (244, -132), (243, -133), (256, -146), (256, -132)):
        c.set(x, G, z, "gold_block")
    for z in (-145, -133):
        c.set(250, G, z, facing("chefinho:arquivo", "south" if z < -139 else "north"))
    c.fill(242, G + 1, -142, 242, G + 3, -136, "chefinho:bloco_puppyco")
    place(c, "cofre_fim", 253, G, -139)
    text(c, 250, G + 3, -139, "§6§lCHIP DO ROBÔ§r\n§7Pegue e fuja!", "cofre_fim")
    for kind, x, y, z, data in lasers:
        data = {k: v for k, v in data.items() if v is not None}
        c.marker("region", kind, x, y, z, **data)
    return lasers


def cp(c, i, z):
    """Safe checkpoint in corridor A at row z (3 rows long, green floor)."""
    for zz in (z - 1, z, z + 1):
        for x in (280, 281, 282):
            c.set(x, F, zz, "lime_concrete")
    c.set(281, F, z, "verdant_froglight")
    place(c, "cofre_cp_%d" % i, 281, G, z)
    text(c, 281, G + 3, z, "§a§lPONTO SEGURO %d" % i, "cofre_cp_%d" % i)


# ============================================================================== D. Parkour nas Nuvens
PASTEL = ["pink_concrete", "light_blue_concrete", "lime_concrete", "yellow_concrete", "magenta_concrete",
          "white_wool"]
LIGHTS_D = ["pearlescent_froglight", "ochre_froglight", "verdant_froglight"]


def cloud(c, cx, ytop, cz, s, top, light=True, under=True, idx=0):
    h = s // 2
    c.fill(cx - h, ytop, cz - h, cx + h, ytop, cz + h, top)
    if s >= 5:
        for x in range(cx - h, cx + h + 1):
            for z in range(cz - h, cz + h + 1):
                if x in (cx - h, cx + h) or z in (cz - h, cz + h):
                    c.set(x, ytop, z, "white_wool")
    if under and ytop - 1 >= 150:
        hu = max(0, h - 1) if s > 3 else 1
        c.fill(cx - hu, ytop - 1, cz - hu, cx + hu, ytop - 1, cz + hu, "white_wool")
        c.set(cx, ytop - 1, cz, LIGHT)
        if s >= 5 and ytop - 2 >= 150:
            c.fill(cx - 1, ytop - 2, cz - 1, cx + 1, ytop - 2, cz + 1, "white_concrete")
    if light:
        c.set(cx, ytop, cz, LIGHTS_D[idx % 3])


def parkour(c):
    # plan: (kind, size, dy, gap)   kind: p = platform, cp = checkpoint, g = grapple ledge, s = slime, top = summit
    plan = [("start", 7, 0, 0)]
    plan += [("p", 3, 1, 1)] * 5
    plan += [("p", 3, 0, 2), ("cp", 5, 1, 1)]
    plan += [("g", 5, 6, 3)]
    plan += [("p", 3, 1, 1), ("p", 3, 1, 1), ("s", 3, 0, 2), ("p", 3, 1, 1), ("p", 3, 0, 2), ("p", 3, 1, 1)]
    plan += [("cp", 5, 1, 1)]
    plan += [("g", 5, 7, 3)]
    plan += [("b", 3, 1, 1), ("b", 3, 0, 2), ("b", 3, 1, 1), ("b", 3, 1, 1)]
    plan += [("cp", 5, 1, 1)]
    plan += [("p", 3, 0, 2), ("p", 3, 1, 1), ("p", 3, 1, 1)]
    plan += [("cp", 5, 1, 1)]
    plan += [("top", 7, 5, 3)]
    X0, X1, Z0, Z1 = 2134, 2167, 1954, 1987      # loop bounds for platform centres
    dirs = [(1, 0), (0, 1), (-1, 0), (0, -1)]
    di = 0
    x, z, y = 2134, 1954, 151
    prev_h = None
    out = []
    ncp = 0
    for i, (kind, s, dy, gap) in enumerate(plan):
        h = s // 2
        if prev_h is not None:
            for _ in range(4):
                ddx, ddz = dirs[di]
                dist = prev_h + gap + h + 1
                nx, nz = x + ddx * dist, z + ddz * dist
                if X0 <= nx <= X1 and Z0 <= nz <= Z1:
                    break
                di = (di + 1) % 4
            x, z, y = nx, nz, y + dy
        out.append((kind, x, y, z, s))
        prev_h = h
        if kind == "start":
            cloud(c, x, y, z, s, "white_wool", idx=i)
            c.set(x + 2, y, z + 2, "chefinho:blocos_montar")
            place(c, "parkour_inicio", x, y + 1, z)
            text(c, x, y + 3, z, "§l§bParkour nas Nuvens§r\n§7Pule de nuvem em nuvem até o topo!\n§7Use o gancho nas paredes azuis", "parkour")
            for (ax, az) in ((x - 3, z - 3), (x + 3, z - 3), (x - 3, z + 3), (x + 3, z + 3)):
                c.set(ax, y + 1, az, "white_concrete")
        elif kind == "cp":
            ncp += 1
            cloud(c, x, y, z, s, PASTEL[ncp % 5], idx=i)
            place(c, "parkour_cp_%d" % ncp, x, y + 1, z)
            text(c, x, y + 3, z, "§a§lCHECKPOINT %d" % ncp, "parkour_cp_%d" % ncp)
            for (ax, az) in ((x - 2, z - 2), (x + 2, z + 2)):
                c.set(ax, y + 1, az, "white_wool")
                c.set(ax, y + 2, az, LIGHTS_D[ncp % 3])
        elif kind == "g":
            # high ledge: solid column of cloud from the lower platform's feet level up to the ledge
            cloud(c, x, y, z, s, "white_wool", idx=i)
            c.fill(x - h, y - dy + 1, z - h, x + h, y - 1, z + h, "white_wool")
            ddx, ddz = dirs[di]
            fx = x - ddx * h
            fz = z - ddz * h
            # blue hook face towards the lower platform
            for k in range(-h, h + 1):
                for yy in range(y - dy + 1, y):
                    hx, hz = (fx, z + k) if ddx else (x + k, fz)
                    c.set(hx, yy, hz, "light_blue_concrete" if (yy + k) % 2 else "blue_concrete")
            c.set(x, y - dy + 1, z, LIGHT)
            text(c, fx - ddx * 2, y - dy + 3, fz - ddz * 2, "§b§lUSE O GANCHO! ↑", "gancho")
        elif kind == "s":
            cloud(c, x, y, z, s, "slime", light=False, idx=i)
        elif kind == "b":
            cloud(c, x, y, z, s, "chefinho:blocos_montar", idx=i)
        elif kind == "top":
            cloud(c, x, y, z, s, "white_wool", idx=i)
            c.fill(x - h, y - dy + 1, z - h, x + h, y - 1, z + h, "white_wool")
            ddx, ddz = dirs[di]
            fx, fz = x - ddx * h, z - ddz * h
            for k in range(-h, h + 1):
                for yy in range(y - dy + 1, y):
                    hx, hz = (fx, z + k) if ddx else (x + k, fz)
                    c.set(hx, yy, hz, "light_blue_concrete" if (yy + k) % 2 else "blue_concrete")
            text(c, fx - ddx * 2, y - dy + 3, fz - ddz * 2, "§b§lUSE O GANCHO! ↑", "gancho")
            # confetti border + trophy
            cols = ["red", "yellow", "lime", "light_blue", "pink", "orange", "magenta"]
            for j, (ax, az) in enumerate([(x + a, z - h) for a in range(-h, h + 1)] + [(x + a, z + h) for a in range(-h, h + 1)]
                                         + [(x - h, z + a) for a in range(-h + 1, h)] + [(x + h, z + a) for a in range(-h + 1, h)]):
                c.set(ax, y, az, cols[j % 7] + "_concrete")
            for (ax, az) in ((x - h, z - h), (x + h, z - h), (x - h, z + h), (x + h, z + h)):
                c.fill(ax, y + 1, az, ax, y + 3, az, "white_wool")
                c.set(ax, y + 4, az, LIGHTS_D[(ax + az) % 3])
            c.set(x + 2, y + 1, z, "gold_block")
            c.set(x + 2, y + 2, z, facing("chefinhox:trofeu", "west"))
            for (ax, az, col) in ((x - 2, z - 2, "blue"), (x - 2, z + 2, "light_blue"), (x + 2, z - 2, "orange"),
                                  (x + 2, z + 2, "red")):
                c.set(ax, y + 1, az, col + "_carpet")
            place(c, "parkour_fim", x, y + 1, z)
            text(c, x, y + 4, z, "§6§lVOCÊ CHEGOU AO TOPO!§r\n§7Parabéns, agente!", "parkour_fim")
        else:
            cloud(c, x, y, z, s, PASTEL[i % len(PASTEL)], idx=i)
    c.mark_sky(2105, 1925, 2215, 2035)
    return out


# ============================================================================== checks
def _in_box(x, y, z):
    for (x1, z1, x2, z2, y1, y2, ground) in BOXES.values():
        if x1 <= x <= x2 and z1 <= z <= z2 and y1 <= y <= y2:
            return ground
    return None


def _check(c):
    bad = []
    out = [p for p in c.blocks if _in_box(*p) is None]
    if out:
        bad.append(("blocks outside boxes", len(out), sorted(out)[:10]))
    for m in c.markers:
        x, y, z = m["x"], m["y"], m["z"]
        ground = _in_box(x, y, z)
        if ground is None and m["kind"] != "region":
            bad.append((m["kind"], m["name"], x, y, z, "outside boxes"))
            continue
        if m["kind"] in ("npc", "place"):
            for yy in (y, y + 1):
                if c.get(x, yy, z) not in (None, AIR):
                    bad.append((m["kind"], m["name"], x, y, z, f"blocked by {c.get(x, yy, z)}"))
            below = c.get(x, y - 1, z)
            if below is None:
                if not (ground and y - 1 == F):
                    bad.append((m["kind"], m["name"], x, y, z, "nothing below"))
            elif below == AIR or "carpet" in below or below.startswith("chefinho:"):
                bad.append((m["kind"], m["name"], x, y, z, f"not solid below: {below}"))
        elif m["kind"] == "prova":
            if c.get(x, y, z) != "chefinhox:prova":
                bad.append((m["kind"], m["name"], "no prova block"))
        elif m["kind"] == "nota":
            if c.get(x, y, z) != "chefinhox:nota_" + m["name"]:
                bad.append((m["kind"], m["name"], "no pad"))
        elif m["kind"] == "region" and m["name"] == "laser":
            for xx in range(min(x, m["x2"]), max(x, m["x2"]) + 1):
                for zz in range(min(z, m["z2"]), max(z, m["z2"]) + 1):
                    if c.get(xx, y, zz) not in (None, AIR):
                        bad.append(("laser", x, y, z, "beam blocked"))
            if m["x2"] == x:
                ends = [(x, z - 1), (x, m["z2"] + 1)] if z < m["z2"] else [(x, z + 1), (x, m["z2"] - 1)]
            else:
                ends = [(x - 1, z), (m["x2"] + 1, z)] if x < m["x2"] else [(x + 1, z), (m["x2"] - 1, z)]
            for (ex, ez) in ends:
                if c.get(ex, y, ez) != "chefinhox:laser":
                    bad.append(("laser", x, y, z, "missing emitter", ex, ez))
    # no beam over a checkpoint / place spot
    beams = [m for m in c.markers if m["kind"] == "region" and m["name"] == "laser"]
    for m in c.markers:
        if m["kind"] == "place" and m["name"].startswith("cofre"):
            for b in beams:
                if (min(b["x"], b["x2"]) - 1 <= m["x"] <= max(b["x"], b["x2"]) + 1
                        and min(b["z"], b["z2"]) - 1 <= m["z"] <= max(b["z"], b["z2"]) + 1):
                    bad.append(("laser too close to", m["name"]))
    names = [(m["kind"], m["name"]) for m in c.markers if m["kind"] in ("npc", "place")]
    dup = {n for n in names if names.count(n) > 1}
    if dup:
        bad.append(("duplicate markers", dup))
    assert not bad, "expansao check failed:\n" + "\n".join(map(str, bad))


def build(c):
    rng = random.Random(4242)
    distrito(c, rng)
    arena(c)
    abrigo(c, rng)
    cofre(c)
    parkour(c)
    _check(c)
