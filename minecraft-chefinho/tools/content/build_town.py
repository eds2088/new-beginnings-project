"""Overworld of the map: Bairro Templeton, Parque Infantil, Cidade, Puppy Co and Area de Aventuras.

Everything stands on the flat world (feet level G, grass block at G-1).  `build(c)` fills the canvas and
registers the markers used by the scripts.  Layout (x = east, z = south):

    Aventura (x -220..-80)  |  Bairro Templeton (x -75..60)  |  Cidade (x 62..215)  |  Puppy Co (x 225..300)
                            |  Parque Infantil (z 18..72)    |

A single east-west road (centre line z = 10) links the four areas.
"""
import math
import random

from mc.voxel import AIR, G, facing, ladder, lantern, log, slab, stairs
from content.common_builds import giant_bottle

F = G - 1                      # the grass layer (ground blocks are placed here)
YAW = {"south": 0, "west": 90, "north": 180, "east": -90}
LOPP = {"f": "b", "b": "f", "l": "r", "r": "l"}
FLOWERS = ["poppy", "dandelion", "red_tulip", "oxeye_daisy", "cornflower", "pink_tulip"]
PANE = "glass_pane"
GLASS = "glass"
LIGHT = "sea_lantern"
WARM = "glowstone"
ASPHALT = "gray_concrete"
SIDEWALK = "smooth_stone"
CURB = "light_gray_concrete"
PAVE = "polished_andesite"


# ---------------------------------------------------------------------------------------------- helpers
class Frame:
    """Local frame for buildings.  u runs along the facade, v goes inward from the front wall (v = 0).

    Local directions: 'f' (out of the facade), 'b' (inward), 'l' (-u) and 'r' (+u)."""
    _DIRS = {
        "north": dict(f="north", b="south", r="east", l="west"),
        "south": dict(f="south", b="north", r="east", l="west"),
        "west": dict(f="west", b="east", r="south", l="north"),
        "east": dict(f="east", b="west", r="south", l="north"),
    }

    def __init__(self, c, ox, oz, front="north", mirror_w=None):
        self.c, self.ox, self.oz, self.front, self.mw = c, ox, oz, front, mirror_w
        self.dirs = dict(self._DIRS[front])
        if mirror_w is not None:
            self.dirs["l"], self.dirs["r"] = self.dirs["r"], self.dirs["l"]

    def p(self, u, v):
        if self.mw is not None:
            u = self.mw - 1 - u
        fr = self.front
        if fr == "north":
            return self.ox + u, self.oz + v
        if fr == "south":
            return self.ox + u, self.oz - v
        if fr == "west":
            return self.ox + v, self.oz + u
        return self.ox - v, self.oz + u

    def set(self, u, y, v, b):
        x, z = self.p(u, v)
        self.c.set(x, y, z, b)

    def get(self, u, y, v):
        x, z = self.p(u, v)
        return self.c.get(x, y, z)

    def fill(self, u1, y1, v1, u2, y2, v2, b):
        xa, za = self.p(u1, v1)
        xb, zb = self.p(u2, v2)
        self.c.fill(xa, y1, za, xb, y2, zb, b)

    def clear(self, u1, y1, v1, u2, y2, v2):
        self.fill(u1, y1, v1, u2, y2, v2, AIR)

    def d(self, k):
        return self.dirs[k]

    def st(self, name, asc, top=False):
        return stairs(name, self.dirs[asc], top)

    def seat(self, u, y, v, look, name="oak_stairs"):
        self.set(u, y, v, stairs(name, self.dirs[LOPP[look]]))

    def fc(self, name, d):
        return facing(name, self.dirs[d])

    def lad(self, d):
        return ladder(self.dirs[d])

    def door(self, u, y, v, d="f", name="minecraft:wooden_door"):
        x, z = self.p(u, v)
        self.c.door(x, y, z, self.dirs[d], name)

    def marker(self, kind, name, u, y, v, **data):
        x, z = self.p(u, v)
        self.c.marker(kind, name, x, y, z, **data)

    def npc(self, name, u, y, v, look="f", wander=3, **data):
        x, z = self.p(u, v)
        self.c.marker("npc", name, x, y, z, yaw=YAW[self.dirs[look]], wander=wander, **data)


def npc(c, name, x, y, z, yaw=0, wander=3, **data):
    c.marker("npc", name, x, y, z, yaw=yaw, wander=wander, **data)


def lamp(c, x, z, y=G, h=4):
    """Street lamp: stone post with a sea lantern head."""
    c.fill(x, y, z, x, y + h - 2, z, "stone_brick_wall")
    c.set(x, y + h - 1, z, LIGHT)
    c.set(x, y + h, z, slab("smooth_stone_slab"))


def trail_lamp(c, x, z, y=G):
    """Rustic lamp for parks / forest: fence post with a lantern on top."""
    c.fill(x, y, z, x, y + 1, z, "oak_fence")
    c.set(x, y + 2, z, lantern(False))


def taxi(c, x, z, name, label, pole=(2, 2)):
    """3x3 fast-travel pad (yellow/black) centred on (x, z) + a small glowing pole next to it."""
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            c.set(x + dx, F, z + dz, "yellow_concrete" if (dx + dz) % 2 == 0 else "black_concrete")
    for y in (G, G + 1):
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c.set(x + dx, y, z + dz, AIR)
    if pole:
        px, pz = x + pole[0], z + pole[1]
        c.fill(px, G, pz, px, G + 1, pz, "stone_brick_wall")
        c.set(px, G + 2, pz, "yellow_concrete")
        c.set(px, G + 3, pz, WARM)
    c.marker("taxi", name, x, G, z, label=label)


def car(c, x1, z1, heading, col, y=G):
    """Decorative car (3 wide, 6 long, 3 high).  (x1, z1) = lowest corner of its footprint."""
    if heading == "north":
        f = Frame(c, x1, z1, "north")
    elif heading == "south":
        f = Frame(c, x1, z1 + 5, "south")
    elif heading == "west":
        f = Frame(c, x1, z1, "west")
    else:
        f = Frame(c, x1 + 5, z1, "east")
    body, roof = col + "_concrete", col + "_carpet"
    f.fill(0, y, 0, 2, y, 5, body)
    for v in (1, 4):
        f.set(0, y, v, "black_concrete")
        f.set(2, y, v, "black_concrete")
    f.set(0, y, 0, LIGHT)
    f.set(2, y, 0, LIGHT)
    tail = "red_concrete" if col != "red" else "orange_concrete"
    f.set(0, y, 5, tail)
    f.set(2, y, 5, tail)
    f.fill(0, y + 1, 2, 2, y + 1, 4, GLASS)
    f.set(1, y + 1, 3, body)
    f.fill(0, y + 2, 2, 2, y + 2, 4, roof)
    f.fill(0, y + 1, 0, 2, y + 2, 1, AIR)
    f.fill(0, y + 1, 5, 2, y + 2, 5, AIR)


def plant(c, x, y, z, leaves="azalea_leaves_flowered"):
    """Potted plant that does not need soil: terracotta pot + a leaf block."""
    c.set(x, y, z, "hardened_clay")
    c.set(x, y + 1, z, leaves)


def flowers(c, cells, rng, density=0.6, kinds=FLOWERS):
    """Scatter flowers on natural grass cells (skips cells that are already used)."""
    for (x, z) in cells:
        if rng.random() < density and c.get(x, G, z) is None and c.get(x, F, z) is None:
            c.set(x, G, z, rng.choice(kinds))


def bed(c, cells, wool, foot=None, slab_name="spruce_slab"):
    """Bed from wool: first cell is the pillow, the others the blanket; `foot` gets a wooden slab."""
    x, y, z = cells[0]
    c.set(x, y, z, "white_wool")
    for (x, y, z) in cells[1:]:
        c.set(x, y, z, wool + "_wool")
    if foot:
        c.set(foot[0], foot[1], foot[2], slab(slab_name))


def gable(f, u1, v1, u2, v2, y, st, wall, axis="u", ridge=None, over=1):
    """Gable roof (frame coords) over the box u1..u2 x v1..v2.  y = level of the eave row, which
    overhangs the walls by one block; `axis` = direction of the ridge; gable ends are filled with `wall`."""
    if axis == "u":
        n = v2 - v1 + 3
        for i in range(n // 2):
            va, vb = v1 - 1 + i, v2 + 1 - i
            f.fill(u1 - over, y + i, va, u2 + over, y + i, va, f.st(st, "b"))
            f.fill(u1 - over, y + i, vb, u2 + over, y + i, vb, f.st(st, "f"))
            if i > 0 and vb - va > 1:
                f.fill(u1, y + i, va + 1, u1, y + i, vb - 1, wall)
                f.fill(u2, y + i, va + 1, u2, y + i, vb - 1, wall)
        if n % 2 and ridge:
            vm = v1 - 1 + n // 2
            f.fill(u1 - over, y + n // 2, vm, u2 + over, y + n // 2, vm, ridge)
    else:
        n = u2 - u1 + 3
        for i in range(n // 2):
            ua, ub = u1 - 1 + i, u2 + 1 - i
            f.fill(ua, y + i, v1 - over, ua, y + i, v2 + over, f.st(st, "r"))
            f.fill(ub, y + i, v1 - over, ub, y + i, v2 + over, f.st(st, "l"))
            if i > 0 and ub - ua > 1:
                f.fill(ua + 1, y + i, v1, ub - 1, y + i, v1, wall)
                f.fill(ua + 1, y + i, v2, ub - 1, y + i, v2, wall)
        if n % 2 and ridge:
            um = u1 - 1 + n // 2
            f.fill(um, y + n // 2, v1 - over, um, y + n // 2, v2 + over, ridge)


def pool(c, cells, y, rim, bottom=None):
    """Flat enclosed water pool: water on `cells` at level y, every neighbour (8-connected) gets `rim`."""
    cells = set(cells)
    for (x, z) in cells:
        c.set(x, y, z, "water")
        if bottom:
            c.set(x, y - 1, z, bottom)
    for (x, z) in cells:
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                n = (x + dx, z + dz)
                if n not in cells:
                    c.set(n[0], y, n[1], rim)
                    if bottom:
                        c.set(n[0], y - 1, n[1], bottom)


def disc(cx, cz, r):
    r2 = (r + 0.3) ** 2
    R = int(r + 1)
    return [(cx + dx, cz + dz) for dx in range(-R, R + 1) for dz in range(-R, R + 1) if dx * dx + dz * dz <= r2]


def road_x(c, x1, x2, zc=10, half=2, walk=2, dash=True):
    """East-west road centred on zc: asphalt zc-half..zc+half, sidewalks of width `walk` on both sides."""
    c.fill(x1, F, zc - half, x2, F, zc + half, ASPHALT)
    c.fill(x1, F, zc - half - 1, x2, F, zc - half - 1, CURB)
    c.fill(x1, F, zc + half + 1, x2, F, zc + half + 1, CURB)
    if walk > 1:
        c.fill(x1, F, zc - half - walk, x2, F, zc - half - 2, SIDEWALK)
        c.fill(x1, F, zc + half + 2, x2, F, zc + half + walk, SIDEWALK)
    if dash:
        for x in range(x1, x2 + 1):
            if x % 4 < 2:
                c.set(x, F, zc, "yellow_concrete")


def road_z(c, z1, z2, xc, half=2, walk=2, dash=True):
    """North-south road centred on xc."""
    c.fill(xc - half, F, z1, xc + half, F, z2, ASPHALT)
    c.fill(xc - half - 1, F, z1, xc - half - 1, F, z2, CURB)
    c.fill(xc + half + 1, F, z1, xc + half + 1, F, z2, CURB)
    if walk > 1:
        c.fill(xc - half - walk, F, z1, xc - half - 2, F, z2, SIDEWALK)
        c.fill(xc + half + 2, F, z1, xc + half + walk, F, z2, SIDEWALK)
    if dash:
        for z in range(z1, z2 + 1):
            if z % 4 < 2:
                c.set(xc, F, z, "yellow_concrete")


# ---------------------------------------------------------------------------------- 1. Bairro Templeton
def casa_templeton(c):
    """The Templeton family house: lot x -16..16, z -36..4, front door facing south (the street)."""
    idf = Frame(c, 0, 0, "north")                     # identity frame (u = x, v = z)
    SID, TRIM, FEN = "birch_planks", "white_concrete", "birch_fence"
    x1, x2, z1, z2 = -14, 14, -22, -8
    y2, yc = G + 4, G + 9                              # upper floor block / ceiling block

    c.fill(x1, G, z1, x2, yc - 1, z2, AIR)
    c.fill(x1, F, z1, 6, F, z2, "oak_planks")
    c.fill(6, F, z1, x2, F, z2, SIDEWALK)
    c.fill(x1, y2, z1, x2, y2, z2, "spruce_planks")
    c.fill(x1, yc, z1, x2, yc, z2, SID)
    c.walls(x1, G, z1, x2, yc - 1, z2, SID)
    c.walls(x1, y2, z1, x2, y2, z2, TRIM)
    for x in (x1, x2):
        for z in (z1, z2):
            c.fill(x, G, z, x, yc, z, TRIM)
    c.fill(6, G, z1 + 1, 6, y2 - 1, z2 - 1, SID)       # wall between house and garage

    # ---- openings, ground floor
    def win(xa, ya, za, xb, yb, zb):
        c.fill(xa, ya, za, xb, yb, zb, PANE)
    win(-12, G + 1, z2, -8, G + 2, z2)
    win(-5, G + 1, z2, -3, G + 2, z2)
    win(3, G + 1, z2, 4, G + 2, z2)
    win(-11, G + 1, z1, -7, G + 2, z1)
    win(x1, G + 1, -19, x1, G + 2, -17)
    win(x2, G + 1, -17, x2, G + 2, -14)
    c.fill(-1, G, z2, 1, G + 2, z2, TRIM)              # door frame
    c.door(0, G, z2, "south")
    c.set(0, G + 3, z2, WARM)                          # porch light
    c.fill(8, G, z2, 12, G + 2, z2, AIR)               # open garage door
    c.fill(7, G + 3, z2, 13, G + 3, z2, TRIM)
    c.door(5, G, z1, "north")                          # back door
    # ---- openings, upper floor
    for (xa, xb) in ((-11, -9), (-3, 0), (6, 8), (10, 12)):
        win(xa, G + 6, z2, xb, G + 7, z2)
    for (xa, xb) in ((-11, -8), (-5, -3), (11, 12)):
        win(xa, G + 6, z1, xb, G + 7, z1)
    win(x1, G + 6, -13, x1, G + 7, -11)
    win(x1, G + 6, -20, x1, G + 7, -18)
    win(x2, G + 6, -13, x2, G + 7, -11)

    # ---- ground floor: kitchen (north-west)
    for x in range(-13, -2):
        for z in range(-21, -15):
            c.set(x, F, z, "white_concrete" if (x + z) % 2 else CURB)
    c.fill(-13, G, -15, -9, G + 3, -15, SID)           # partition kitchen / living room
    c.fill(-12, G, -21, -5, G, -21, "smooth_quartz")   # counter along the back wall
    c.fill(-13, G, -21, -13, G + 1, -21, "iron_block")  # fridge
    c.set(-8, G, -21, "polished_blackstone")           # stove
    c.set(-8, G + 1, -21, ("heavy_weighted_pressure_plate", {}))
    c.set(-6, G + 1, -21, facing("chefinho:galao_leite", "south"))
    c.fill(-13, G, -20, -13, G, -17, "smooth_quartz")
    c.set(-13, G + 1, -18, "cake")
    c.set(-13, G, -16, "crafting_table")
    c.fill(-8, G, -18, -7, G, -17, slab("oak_slab", top=True))      # table
    c.set(-9, G, -18, stairs("oak_stairs", "west"))
    c.set(-9, G, -17, stairs("oak_stairs", "west"))
    c.set(-6, G, -17, stairs("oak_stairs", "east"))
    c.set(-6, G, -18, facing("chefinho:cadeirao", "west"))
    c.set(-8, y2, -18, WARM)
    c.set(-4, y2, -19, WARM)

    # ---- ground floor: living room (south-west)
    c.fill(-13, G, -13, -13, G, -11, "dark_oak_planks")            # TV unit on the west wall
    c.fill(-13, G + 1, -13, -13, G + 2, -11, "black_concrete")     # TV
    c.fill(-11, G, -14, -9, G, -10, "light_blue_carpet")           # rug
    c.set(-10, G, -12, slab("spruce_slab", top=True))              # coffee table
    for z in (-13, -12, -11):
        c.set(-7, G, z, stairs("quartz_stairs", "east"))           # sofa looking at the TV
    c.set(-7, G, -14, "quartz_block")
    c.set(-7, G, -10, "quartz_block")
    c.set(-10, G, -9, stairs("quartz_stairs", "south"))            # armchair
    c.fill(-12, G, -14, -11, G + 1, -14, "bookshelf")
    c.set(-13, G, -9, "oak_fence")                                 # floor lamp
    c.set(-13, G + 1, -9, lantern(False))
    plant(c, -4, G, -9)
    for (x, z) in ((-9, -12), (-4, -12), (-12, -19), (-12, -10), (4, -10), (-1, -16), (8, -20), (12, -13), (-12, -15)):
        c.set(x, y2, z, WARM)

    # ---- entry hall + stairs along the back wall
    c.set(4, G, -9, facing("chefinho:banco", "north"))
    c.set(5, G, -9, facing("chefinho:banco", "north"))
    c.fill(2, G, -9, 2, G + 1, -9, "bookshelf")
    for i, x in enumerate(range(-1, 4)):
        c.fill(x, G + i, -21, x, G + i, -20, stairs("oak_stairs", "east"))
        if i:
            c.fill(x, G, -21, x, G + i - 1, -20, "oak_planks")
    c.fill(-1, y2, -21, 2, y2, -20, AIR)               # stairwell opening
    c.fill(6, G, -12, 6, G + 2, -11, AIR)              # doorway to the garage
    c.set(1, y2, -12, WARM)
    c.set(3, y2, -17, WARM)

    # ---- garage
    car(c, 9, -19, "south", "cyan")
    c.set(13, G, -20, "crafting_table")
    c.set(13, G, -19, "smithing_table")
    c.fill(13, G + 2, -21, 13, G + 2, -18, slab("spruce_slab", top=True))
    c.fill(7, G, -21, 8, G, -21, "oak_planks")
    c.set(7, G + 1, -21, "chefinho:blocos_montar")
    c.set(7, G, -20, "hay_block")
    c.fill(13, G, -10, 13, G + 1, -9, "black_concrete")           # spare tyres
    c.set(10, y2, -16, LIGHT)
    c.set(10, y2, -11, LIGHT)

    # ---- upper floor: partitions
    c.fill(-13, y2 + 1, -16, 13, yc - 1, -16, SID)
    c.fill(9, y2 + 1, -21, 9, yc - 1, -17, SID)
    c.fill(-6, y2 + 1, -15, -6, yc - 1, -9, SID)
    c.fill(3, y2 + 1, -15, 3, yc - 1, -9, SID)
    for (x, z) in ((-10, -16), (-2, -16), (6, -16), (9, -19)):
        c.fill(x, y2 + 1, z, x, y2 + 3, z, AIR)
    c.fill(-1, y2 + 1, -19, 3, y2 + 1, -19, FEN)       # railing round the stairwell
    c.fill(-2, y2 + 1, -21, -2, y2 + 1, -19, FEN)
    for (x, z) in ((-8, -19), (6, -18), (-10, -12), (-2, -12), (8, -12), (11, -19), (-12, -20), (1, -18), (-12, -10),
                   (-8, -14), (-4, -10), (1, -14), (5, -10), (12, -10), (12, -14), (12, -17)):
        c.set(x, yc, z, WARM)
    yu = y2 + 1                                        # feet level upstairs
    plant(c, -13, yu, -21)
    c.fill(-9, yu, -21, -7, yu, -21, "bookshelf")
    c.fill(5, yu, -21, 7, yu, -21, facing("chefinho:banco", "south"))

    # nursery of the Boss Baby (x -13..-7, z -15..-9)
    for x in range(-12, -8):
        for z in range(-13, -9):
            c.set(x, yu, z, "light_blue_carpet" if (x + z) % 2 else "white_carpet")
    c.set(-13, yu, -10, facing("chefinho:berco", "east"))
    c.set(-13, yu + 3, -10, lantern(True))
    c.set(-8, yu, -14, "smooth_quartz")                 # low desk + computer
    c.set(-8, yu + 1, -14, facing("chefinho:computador", "west"))
    c.set(-9, yu, -14, facing("chefinho:cadeira", "east"))
    c.set(-7, yu, -15, "chefinho:bloco_babycorp")       # the briefcase safe
    c.fill(-13, yu, -15, -13, yu, -14, "bookshelf")     # dresser with toys on top
    c.set(-13, yu + 1, -15, "chefinho:blocos_montar")
    c.set(-13, yu + 1, -14, "yellow_wool")
    c.set(-7, yu, -9, "chefinho:blocos_montar")
    c.set(-13, yu, -12, stairs("quartz_stairs", "west"))  # nursing chair
    c.set(-7, yu, -11, "pink_wool")                     # plush toys
    c.set(-7, yu + 1, -11, "white_wool")
    c.marker("place", "quarto_chefinho", -10, yu, -15)

    # Tim's bedroom (x -5..2, z -15..-9)
    bed(c, [(-5, yu, -9), (-5, yu, -10), (-5, yu, -11)], "blue", foot=(-5, yu, -12))
    c.set(-4, yu, -9, "spruce_planks")                  # night stand
    c.set(-4, yu + 1, -9, lantern(False))
    for x in range(-3, 1):
        for z in range(-13, -10):
            c.set(x, yu, z, "yellow_carpet" if (x + z) % 2 else "red_carpet")
    c.set(2, yu, -15, facing("chefinho:bau_brinquedos", "west"))
    c.marker("bau", "quarto_tim", 2, yu, -15)
    c.set(2, yu, -9, "chefinho:blocos_montar")
    c.set(1, yu, -9, "chefinho:blocos_montar")
    c.set(2, yu, -10, "chefinho:blocos_montar")
    c.set(2, yu + 1, -9, "chefinho:blocos_montar")
    c.set(2, yu, -13, slab("oak_slab", top=True))       # desk
    c.set(2, yu, -12, slab("oak_slab", top=True))
    c.set(1, yu, -13, stairs("oak_stairs", "west"))
    c.fill(-5, yu, -15, -4, yu + 1, -15, "bookshelf")
    c.set(-5, yu, -14, "lime_wool")                     # Lam-Lam and friends
    c.set(0, yu, -15, "red_wool")
    c.set(0, yu + 1, -15, "white_wool")
    c.marker("place", "quarto_tim", -2, yu, -14)

    # parents' bedroom (x 4..13, z -15..-9)
    bed(c, [(13, yu, -13), (12, yu, -13), (11, yu, -13)], "red", foot=(10, yu, -13))
    bed(c, [(13, yu, -12), (12, yu, -12), (11, yu, -12)], "red", foot=(10, yu, -12))
    for z in (-14, -11):
        c.set(13, yu, z, "spruce_planks")
        c.set(13, yu + 1, z, lantern(False))
    c.fill(4, yu, -12, 4, yu + 2, -9, "dark_oak_planks")            # wardrobe
    c.fill(7, yu, -13, 9, yu, -11, "white_carpet")
    c.set(9, yu, -9, slab("spruce_slab", top=True))                 # dressing table
    c.set(10, yu, -9, slab("spruce_slab", top=True))
    c.set(8, yu, -9, stairs("quartz_stairs", "west"))
    plant(c, 13, yu, -9)
    c.set(4, yu, -15, stairs("quartz_stairs", "west"))

    # bathroom (x 10..13, z -21..-17)
    for x in range(10, 14):
        for z in range(-21, -16):
            c.set(x, y2, z, "white_concrete" if (x + z) % 2 else "light_blue_concrete")
    c.set(11, yu, -21, stairs("quartz_stairs", "west"))             # bathtub
    c.set(12, yu, -21, slab("quartz_slab"))
    c.set(13, yu, -21, stairs("quartz_stairs", "east"))
    c.set(13, yu, -17, stairs("quartz_stairs", "east"))             # toilet
    c.set(13, yu, -19, "smooth_quartz")                             # wash basin
    c.set(10, yu, -17, "light_blue_carpet")

    # ---- roof + chimney
    gable(idf, x1, z1, x2, z2, yc, "deepslate_tile_stairs", SID, axis="u", ridge=slab("deepslate_tile_slab"))
    c.fill(-11, yc + 1, -19, -10, yc + 9, -18, "brick_block")
    # front cross gable above the entrance (wall dormer with an attic window)
    c.fill(-5, yc, z2 + 1, 5, yc, z2 + 1, AIR)
    for u in range(-5, 6):
        h = yc + 5 - abs(u)
        blk = (slab("deepslate_tile_slab") if u == 0 else
               stairs("deepslate_tile_stairs", "east" if u < 0 else "west"))
        for z in range(z2 + 1, -16, -1):
            if z == z2 + 1 or (z == z2 and h > yc) or (z < z2 and h > yc + (z2 + 1 - z)):
                c.set(u, h, z, blk)
        if abs(u) <= 4:
            c.fill(u, yc + 1, z2, u, max(yc + 1, h - 1), z2, SID if abs(u) < 4 else blk)
    c.fill(0, yc + 2, z2, 0, yc + 3, z2, PANE)
    c.fill(-1, yc + 2, z2, -1, yc + 2, z2, PANE)
    c.fill(1, yc + 2, z2, 1, yc + 2, z2, PANE)

    # ---- porch
    c.fill(-6, F, -7, 5, F, -5, "spruce_planks")
    for x in (-6, -2, 2, 5):
        c.fill(x, G, -5, x, G + 2, -5, "quartz_pillar")
    c.fill(-7, G + 3, -7, 6, G + 3, -4, slab("deepslate_tile_slab"))
    for x in (-5, -4, -3, 3, 4):
        c.set(x, G, -5, FEN)
    for x in (-6, 5):
        c.fill(x, G, -7, x, G, -6, FEN)
    c.set(3, G, -7, stairs("spruce_stairs", "north"))               # Gigi's rocking chair
    plant(c, -5, G, -7)

    # ---- front garden: path, driveway, picket fence, flowers
    c.fill(-1, F, -4, 1, F, 5, PAVE)
    c.fill(8, F, -7, 12, F, 5, SIDEWALK)
    for x in list(range(-16, -1)) + list(range(2, 8)) + list(range(13, 17)):
        c.set(x, G, 2, FEN)
    for x in (-16, 16):
        c.fill(x, G, -36, x, G, 2, FEN)
    c.fill(-16, G, -36, 16, G, -36, FEN)
    c.set(-15, G, -15, ("birch_fence_gate", {"minecraft:cardinal_direction": "south"}))
    c.set(15, G, -15, ("birch_fence_gate", {"minecraft:cardinal_direction": "south"}))
    rng = random.Random(11)
    flowers(c, [(x, -4) for x in range(-6, 6)], rng, 0.9)
    flowers(c, [(x, z) for x in (-2, 2) for z in range(-3, 2)], rng, 0.8)
    flowers(c, [(x, 1) for x in range(-15, -2)], rng, 0.5)
    c.tree(-11, G, -1, 5)
    for (x, z) in ((-13, -6), (-9, -4), (6, -5)):
        c.set(x, G, z, "azalea_leaves_flowered")
    c.set(-2, G, 3, FEN)                                            # mail box
    c.set(-2, G + 1, 3, "light_blue_wool")

    # ---- backyard: milk station, trampoline, dog house, barbecue
    giant_bottle(c, 8, G, -30, r=3, body=9, name="estacao_leite_casa")
    c.fill(5, F, -27, 11, F, -24, PAVE)                              # paved access to the bottle
    c.fill(4, F, -23, 6, F, -23, PAVE)
    c.fill(-5, F, -31, -1, F, -27, "blue_concrete")                  # trampoline
    c.fill(-4, F, -30, -2, F, -28, "slime")
    c.fill(-14, G, -35, -12, G + 1, -33, "spruce_planks")            # dog house (hiding spot)
    c.fill(-13, G, -34, -13, G + 1, -33, AIR)
    c.fill(-15, G + 2, -35, -11, G + 2, -33, slab("spruce_slab"))
    c.set(-13, G + 2, -34, "spruce_planks")
    c.set(-11, G, -33, "bone_block")
    c.set(-13, F, -34, WARM)
    npc(c, "trigemeo", -13, G, -34, yaw=0, wander=0, label="Trigêmeo 3")
    c.set(2, G, -24, "polished_blackstone")                         # barbecue
    c.set(2, G + 1, -24, ("heavy_weighted_pressure_plate", {}))
    c.tree(-10, G, -27, 6)
    flowers(c, [(x, -35) for x in range(-9, 4)], rng, 0.8)
    for (x, z) in ((-15, -23), (13, -24), (0, -34)):
        trail_lamp(c, x, z)

    # ---- markers
    c.marker("place", "spawn", 0, G, 4)
    c.marker("place", "casa_chefinho", 0, G, -10)
    c.marker("text", "placa_casa", 0, G + 3, -5, text="§l§eCasa dos Templeton")
    npc(c, "chefinho", 3, G, 0, yaw=0, wander=3)
    npc(c, "tim", -7, G, -1, yaw=0, wander=5)
    npc(c, "janice", -10, G, -19, yaw=0, wander=4)
    npc(c, "ted", -5, G, -12, yaw=90, wander=4)
    npc(c, "gigi", 3, G, -6, yaw=0, wander=2)


def casa_vizinha(c, ox, oz, front, W, D, wall, roof, carpet, wool, ridge="u", mirror=False, path=8):
    """Simple furnished one-storey neighbour house; (ox, oz) = world position of the front-left corner."""
    f = Frame(c, ox, oz, front, mirror_w=W if mirror else None)
    yc = G + 4
    du = W // 2
    f.fill(0, G, 0, W - 1, yc - 1, D - 1, AIR)
    f.fill(0, F, 0, W - 1, F, D - 1, "oak_planks")
    f.fill(0, G, 0, W - 1, yc - 1, 0, wall)
    f.fill(0, G, D - 1, W - 1, yc - 1, D - 1, wall)
    f.fill(0, G, 0, 0, yc - 1, D - 1, wall)
    f.fill(W - 1, G, 0, W - 1, yc - 1, D - 1, wall)
    f.fill(0, yc, 0, W - 1, yc, D - 1, "birch_planks")
    for u in (0, W - 1):
        for v in (0, D - 1):
            f.fill(u, G, v, u, yc, v, "white_concrete")
    # door, windows
    f.door(du, G, 0, "f")
    f.set(du, G + 2, 0, "white_concrete")
    for u in (2, W - 5):
        f.fill(u, G + 1, 0, u + 2, G + 2, 0, PANE)
    for u in (3, W - 5):
        f.fill(u, G + 1, D - 1, u + 1, G + 2, D - 1, PANE)
    for u in (0, W - 1):
        f.fill(u, G + 1, D // 2 - 1, u, G + 2, D // 2, PANE)
    # roof, chimney, canopy over the door
    rs, rl = roof + "_stairs", slab(roof + "_slab")
    gable(f, 0, 0, W - 1, D - 1, yc, rs, wall, axis=ridge, ridge=rl)
    f.fill(W - 4, yc + 1, D - 4, W - 4, yc + (D if ridge == "u" else W) // 2 + 2, D - 4, "brick_block")
    f.fill(du - 1, G + 3, -1, du + 1, G + 3, -1, rl)
    f.fill(du, F, -path, du + 1, F, -1, PAVE)
    # living corner (front left)
    for v in (2, 3, 4):
        f.seat(1, G, v, "r", "birch_stairs")
    f.fill(2, G, 1, 4, G, 5, carpet + "_carpet")
    f.set(5, G, 2, "dark_oak_planks")
    f.set(5, G, 3, "dark_oak_planks")
    f.fill(5, G + 1, 2, 5, G + 2, 3, "black_concrete")
    f.fill(1, G, 1, 1, G + 1, 1, "bookshelf")
    # bedroom nook (back left) behind a partition
    f.fill(1, G, 6, 4, yc - 1, 6, wall)
    xb, zb = f.p(1, D - 2)
    xm, zm = f.p(1, D - 3)
    xe, ze = f.p(1, D - 4) if D >= 12 else (None, None)
    cells = [(xb, G, zb), (xm, G, zm)] + ([(xe, G, ze)] if xe is not None else [])
    bed(c, cells, wool)
    f.set(2, G, D - 2, "spruce_planks")
    f.set(2, G + 1, D - 2, lantern(False))
    f.fill(4, G, D - 2, 5, G + 2, D - 2, "dark_oak_planks")
    # kitchen (back right) + table
    f.fill(W - 6, G, D - 2, W - 2, G, D - 2, "smooth_quartz")
    f.fill(W - 2, G, D - 5, W - 2, G, D - 3, "smooth_quartz")
    f.fill(W - 2, G, D - 2, W - 2, G + 1, D - 2, "iron_block")
    f.set(W - 4, G, D - 2, "polished_blackstone")
    f.set(W - 2, G + 1, D - 4, "cake")
    f.fill(W - 5, G, 3, W - 4, G, 4, slab("oak_slab", top=True))
    f.seat(W - 6, G, 3, "r")
    f.seat(W - 6, G, 4, "r")
    f.seat(W - 3, G, 3, "l")
    f.seat(W - 3, G, 4, "l")
    x, z = f.p(W - 2, 1)
    plant(c, x, G, z)
    for (u, v) in ((3, 3), (W - 4, 3), (3, D - 3), (W - 4, D - 3), (du, D // 2), (du, 2), (du, D - 3), (2, D // 2),
                   (W - 3, D // 2)):
        f.set(u, yc, v, WARM)
    return f


def bairro(c):
    rng = random.Random(7)
    # Rua Templeton + lamps
    road_x(c, -75, 60)
    for x in range(-66, 60, 24):
        lamp(c, x, 5)
    for x in range(-54, 60, 24):
        lamp(c, x, 15)
    # path to the adventure area (west)
    c.fill(-88, F, 9, -76, F, 11, "grass_path")

    casa_templeton(c)
    taxi(c, 4, 4, "bairro", "Bairro Templeton", pole=(2, -1))
    c.marker("text", "placa_bairro", 0, G + 3, 6, text="§l§bBairro Templeton§r\n§7Rua Templeton")

    # neighbours: A (yellow), B (blue), C (pink) on the north side, D (green) on the south side
    casa_vizinha(c, -42, -4, "south", 15, 11, "yellow_terracotta", "brick", "red", "red", ridge="u", path=9)
    casa_vizinha(c, -70, -5, "south", 17, 12, "light_blue_terracotta", "stone_brick", "white", "blue",
                 ridge="v", mirror=True, path=10)
    casa_vizinha(c, 26, -4, "south", 15, 11, "pink_terracotta", "spruce", "magenta", "pink", ridge="u",
                 mirror=True, path=9)
    casa_vizinha(c, -70, 22, "north", 17, 11, "lime_terracotta", "dark_oak", "yellow", "lime", ridge="v", path=7)

    # driveways with cars, hedges, trees, flowers
    c.fill(-25, F, -8, -21, F, 5, SIDEWALK)                 # driveway of house A
    car(c, -24, -6, "south", "orange")
    c.fill(42, F, -8, 46, F, 5, SIDEWALK)                   # driveway of house C
    car(c, 43, -6, "south", "blue")
    for (x1, x2) in ((-46, -24), (-74, -50), (22, 46)):
        for x in range(x1, x2 + 1):
            if c.get(x, F, 2) is None:
                c.set(x, G, 2, "oak_leaves" if x % 5 else "azalea_leaves_flowered")
        flowers(c, [(x, z) for x in range(x1 + 1, x2) for z in range(-2, 2)], rng, 0.18)
    for (x, z, h, kind) in ((-47, -9, 6, "oak"), (-24, -12, 5, "birch"), (-51, 0, 5, "birch"), (-76, -10, 6, "oak"),
                            (21, -10, 6, "oak"), (50, -2, 6, "oak"), (56, -12, 5, "cherry"),
                            (46, -18, 6, "oak"), (-49, 24, 6, "oak"), (-74, 36, 5, "birch"), (-47, 36, 5, "cherry"),
                            (48, 22, 6, "oak"), (55, 30, 5, "birch"), (47, 36, 6, "cherry"), (56, 44, 6, "oak"),
                            (-58, -24, 6, "oak"), (-34, -22, 5, "cherry"), (32, -22, 6, "birch")):
        c.tree(x, G, z, h, f"minecraft:{kind}_log", f"minecraft:{kind}_leaves")
    flowers(c, [(x, z) for x in range(-72, -50) for z in range(17, 21)], rng, 0.2)

    # little bus-stop style shelter + bench for the neighbours (east end of the street)
    c.fill(55, F, 3, 59, F, 5, SIDEWALK)
    for x in (55, 59):
        c.fill(x, G, 3, x, G + 2, 3, "stone_brick_wall")
    c.fill(55, G + 3, 3, 59, G + 3, 4, slab("smooth_stone_slab"))
    for x in (57, 58):
        c.set(x, G, 3, facing("chefinho:banco", "south"))
    c.set(56, G + 3, 3, LIGHT)

    # Marsha's reporting spot: camera on a tripod + spotlight
    c.set(18, G, 4, "oak_fence")
    c.set(18, G + 1, 4, "black_concrete")
    c.set(20, G, 3, "stone_brick_wall")
    c.set(20, G + 1, 3, LIGHT)

    npc(c, "danny", 14, G, 13, yaw=180, wander=8)
    npc(c, "marsha", 19, G, 6, yaw=90, wander=5)
    npc(c, "morador", -35, G, 1, yaw=0, wander=8, label="Vizinha Dona Lúcia")
    npc(c, "morador", -60, G, 14, yaw=180, wander=8, label="Vizinho Seu Jorge")
    npc(c, "morador", 33, G, 1, yaw=0, wander=8, label="Vizinha Dona Marta")


# ------------------------------------------------------------------------------------ 2. Parque infantil
def parque(c):
    """Fenced children's park south of Rua Templeton: x -40..40, z 18..72."""
    rng = random.Random(21)
    X1, X2, Z1, Z2 = -40, 40, 18, 72
    FEN, PATH = "oak_fence", "smooth_sandstone"

    # ---- fence + gates
    c.fill(X1, G, Z1, X2, G, Z1, FEN)
    c.fill(X1, G, Z2, X2, G, Z2, FEN)
    c.fill(X1, G, Z1, X1, G, Z2, FEN)
    c.fill(X2, G, Z1, X2, G, Z2, FEN)
    c.fill(-2, G, Z1, 2, G, Z1, AIR)                       # main gate with a wooden arch
    for x in (-3, 3):
        c.fill(x, G, Z1, x, G + 3, Z1, log("oak_log"))
    c.fill(-3, G + 4, Z1, 3, G + 4, Z1, log("oak_log", "x"))
    c.set(-2, G + 3, Z1, lantern(True))
    c.set(2, G + 3, Z1, lantern(True))
    for xa in (-27, 26):                                   # side gates
        c.fill(xa, G, Z1, xa + 1, G, Z1, AIR)
        for x in (xa - 1, xa + 2):
            c.fill(x, G, Z1, x, G + 1, Z1, log("oak_log"))
            c.set(x, G + 2, Z1, lantern(False))
    c.fill(X1, G, 44, X1, G, 46, AIR)                      # west gate
    for z in (43, 47):
        c.fill(X1, G, z, X1, G + 1, z, log("oak_log"))
    c.marker("text", "placa_parque", 0, G + 5, Z1, text="§l§6Parque Infantil§r\n§7Brinque à vontade!")

    # ---- paths
    c.fill(-1, F, 15, 1, F, 39, PATH)
    for (x, z) in disc(0, 45, 7):
        if (x, z) not in set(disc(0, 45, 4)):
            c.set(x, F, z, PATH)
    c.fill(-38, F, 44, -8, F, 46, PATH)
    c.fill(-46, F, 44, -39, F, 46, "grass_path")
    c.fill(8, F, 44, 38, F, 46, PATH)
    c.fill(-1, F, 52, 1, F, 70, PATH)
    c.fill(-27, F, 15, -26, F, 21, PATH)
    c.fill(26, F, 15, 27, F, 22, PATH)
    c.fill(13, F, 22, 27, F, 23, PATH)
    # centre: old oak in a round flower bed
    c.tree(0, G, 45, 8)
    for dx in (-1, 0, 1):
        for dz in (-1, 0, 1):
            for dy in (5, 6):
                if c.get(dx * 3, G + dy, 45 + dz * 3) is None:
                    c.set(dx * 3, G + dy, 45 + dz * 3, "oak_leaves")
    flowers(c, [p for p in disc(0, 45, 3) if p != (0, 45)], rng, 0.85)

    # ---- playground on sand (north-west)
    c.fill(-36, F, 22, -6, F, 41, "sand")
    c.fill(-36, F, 22, -6, F, 22, log("oak_log", "x"))
    c.fill(-36, F, 41, -6, F, 41, log("oak_log", "x"))
    c.fill(-36, F, 22, -36, F, 41, log("oak_log", "z"))
    c.fill(-6, F, 22, -6, F, 41, log("oak_log", "z"))
    c.fill(-27, F, 22, -26, F, 22, PATH)

    def tower(xa, za, post, decks, roof_y, roof_a, roof_b):
        """5x5 play tower: coloured corner posts, plank decks (y of the deck block) with fence railings."""
        xb, zb = xa + 4, za + 4
        for y in decks:
            c.fill(xa, y, za, xb, y, zb, "spruce_planks")
            for x in range(xa, xb + 1):
                for z in range(za, zb + 1):
                    if x in (xa, xb) or z in (za, zb):
                        c.set(x, y + 1, z, FEN)
        for x in (xa, xb):
            for z in (za, zb):
                c.fill(x, G, z, x, roof_y - 1, z, post)
        c.fill(xa, roof_y, za, xb, roof_y, zb, roof_a)
        c.fill(xa + 1, roof_y + 1, za + 1, xb - 1, roof_y + 1, zb - 1, roof_a)
        c.set(xa + 2, roof_y + 2, za + 2, roof_b)

    # tower A (low) with ladder, small slide and a hide-out underneath
    tower(-31, 27, "red_concrete", [G + 2], G + 7, "yellow_concrete", "red_concrete")
    c.fill(-29, G, 27, -29, G + 1, 27, "spruce_planks")
    c.fill(-29, G, 26, -29, G + 2, 26, ladder("north"))
    c.set(-29, G + 3, 27, AIR)
    for z in (28, 29, 30):                                  # hide-out walls (open to the east)
        c.fill(-31, G, z, -31, G + 1, z, "blue_concrete")
    for x in (-30, -28):
        c.fill(x, G, 27, x, G + 1, 27, "blue_concrete")
    c.fill(-30, G, 31, -28, G + 1, 31, "blue_concrete")
    c.fill(-30, F, 28, -28, F, 30, "lime_concrete")
    c.set(-29, G + 2, 29, WARM)
    npc(c, "trigemeo", -29, G, 29, yaw=-90, wander=0, label="Trigêmeo 1")
    for z in (29, 30):                                      # slide to the west
        c.set(-31, G + 3, z, AIR)
        for i, x in enumerate((-32, -33, -34)):
            c.set(x, G + 2 - i, z, stairs("acacia_stairs", "east"))
    c.fill(-32, G, 28, -32, G + 1, 28, FEN)
    # rope bridge A -> B
    c.fill(-26, G + 2, 27, -20, G + 2, 31, slab("spruce_slab", top=True))
    c.fill(-26, G + 3, 27, -20, G + 3, 27, FEN)
    c.fill(-26, G + 3, 31, -20, G + 3, 31, FEN)
    c.fill(-27, G + 3, 28, -27, G + 3, 30, AIR)
    # tower B (high): two decks, inside ladder, climbing wall and the big slide
    tower(-19, 27, "blue_concrete", [G + 2, G + 6], G + 11, "red_concrete", "yellow_concrete")
    c.fill(-19, G + 3, 28, -19, G + 3, 30, AIR)
    c.fill(-17, G + 3, 27, -17, G + 6, 27, "lime_concrete")
    c.fill(-17, G + 3, 28, -17, G + 6, 28, ladder("south"))
    for i, z in enumerate((28, 29, 30)):                    # climbing wall on the east face
        c.fill(-15, G, z, -15, G + 2, z, ("lime_concrete", "yellow_concrete", "red_concrete")[i])
        c.fill(-14, G, z, -14, G + 2, z, ladder("east"))
        c.set(-15, G + 3, z, AIR)
    c.set(-17, G + 2, 29, WARM)
    c.set(-16, G + 6, 30, WARM)
    for x in (-18, -17):                                    # big slide to the south
        c.set(x, G + 7, 31, AIR)
        for i, z in enumerate(range(32, 39)):
            c.set(x, G + 6 - i, z, stairs("acacia_stairs", "north"))
    for z, h in ((33, 4), (35, 2)):
        c.fill(-19, G, z, -19, G + h, z, FEN)
        c.fill(-16, G, z, -16, G + h, z, FEN)
    c.marker("collect", "chupeta_dourada", -16, G + 7, 29)

    # swings
    for x in (-35, -25):
        c.fill(x, G, 36, x, G + 3, 36, log("oak_log"))
    c.fill(-35, G + 4, 36, -25, G + 4, 36, log("oak_log", "x"))
    for x in (-33, -30, -27):
        c.set(x, G, 36, slab("spruce_slab", top=True))
        c.fill(x, G + 1, 36, x, G + 3, 36, "iron_chain")
    # see-saw
    c.set(-13, G, 24, slab("oak_slab"))
    c.set(-12, G, 24, slab("oak_slab", top=True))
    c.set(-11, G, 24, FEN)
    c.set(-11, G + 1, 24, slab("oak_slab"))
    c.set(-10, G + 1, 24, slab("oak_slab", top=True))
    c.set(-9, G + 2, 24, slab("oak_slab"))
    # merry-go-round
    for (x, z) in disc(-10, 36, 2):
        c.set(x, G, z, slab("smooth_stone_slab"))
    c.fill(-10, G, 36, -10, G + 1, 36, FEN)
    c.set(-10, G + 2, 36, "yellow_concrete")
    # spring riders (little animals to sit on)
    for (x, z, col) in ((-22, 24, "pink"), (-19, 24, "lime"), (-33, 24, "light_blue")):
        c.set(x, G, z, stairs("quartz_stairs", "north"))
        c.set(x, G, z - 1, col + "_wool")

    # ---- sandbox (north-east of the gate)
    c.fill(6, F, 26, 12, F, 32, log("oak_log", "x"))
    c.fill(7, F, 27, 11, F, 31, "sand")
    for x in range(6, 13):
        for z in range(26, 33):
            if x in (6, 12) or z in (26, 32):
                c.set(x, G, z, slab("spruce_slab"))
    c.set(9, G, 26, AIR)
    c.set(8, G, 28, "chefinho:blocos_montar")
    c.set(10, G, 30, "chefinho:blocos_montar")
    c.set(11, G, 31, "chefinho:blocos_montar")
    c.set(11, G + 1, 31, "chefinho:blocos_montar")
    c.set(7, G, 31, "composter")
    npc(c, "bebe", 8, G, 30, yaw=-90, wander=6)
    npc(c, "bebe", 10, G, 28, yaw=90, wander=6)

    # ---- pond with island and foot bridge (east)
    water = [(x, z) for x in range(14, 36) for z in range(27, 42)
             if ((x - 25) / 9.5) ** 2 + ((z - 34) / 6.2) ** 2 <= 1.0 and (x - 20) ** 2 + (z - 34) ** 2 > 3.3]
    pool(c, water, F, "grass_block")
    c.tree(20, G, 34, 5, "minecraft:birch_log", "minecraft:birch_leaves")
    for z in range(27, 42):
        if (26, z) in set(water) or (27, z) in set(water):
            c.fill(26, G, z, 27, G, z, slab("spruce_slab"))
    for (x, z) in ((17, 31), (22, 38), (30, 32), (31, 37), (23, 30), (33, 35)):
        if (x, z) in set(water):
            c.set(x, G, z, "waterlily")
    c.marker("collect", "chupeta_dourada", 19, G, 33)
    npc(c, "bebe", 37, G, 38, yaw=90, wander=6, role="choro")

    # ---- picnic area (south-east)
    def picnic(x, z):
        c.fill(x, G, z, x + 2, G, z, slab("spruce_slab", top=True))
        c.fill(x, G, z - 1, x + 2, G, z - 1, stairs("spruce_stairs", "north"))
        c.fill(x, G, z + 1, x + 2, G, z + 1, stairs("spruce_stairs", "south"))
    picnic(8, 54)
    picnic(18, 60)
    picnic(8, 65)
    for x in range(24, 27):
        for z in range(51, 54):
            c.set(x, G, z, "red_carpet" if (x + z) % 2 else "white_carpet")
    c.set(27, G, 52, "cake")
    c.set(23, G, 52, "melon_block")

    # garden shed in the corner; the toy chest hides behind it
    c.fill(31, F, 62, 36, F, 67, "spruce_planks")
    c.fill(31, G, 62, 36, G + 2, 67, "spruce_planks")
    c.fill(32, G, 63, 35, G + 2, 66, AIR)
    c.fill(30, G + 3, 61, 37, G + 3, 68, slab("dark_oak_slab"))
    c.set(33, G + 3, 64, WARM)
    c.door(33, G, 62, "north")
    c.fill(34, G + 1, 62, 35, G + 1, 62, PANE)
    c.set(35, G, 66, "crafting_table")
    c.fill(32, G, 66, 33, G, 66, "hay_block")
    c.set(35, G, 63, "composter")
    c.fill(29, G, 68, 30, G + 1, 71, "oak_leaves")
    c.fill(38, G, 61, 39, G + 1, 62, "oak_leaves")
    c.set(33, G, 70, facing("chefinho:bau_brinquedos", "north"))
    c.marker("bau", "parque", 33, G, 70)
    c.set(36, G, 71, lantern(False))

    # leaf igloo in the north-east corner (hiding spot)
    for dx in range(-3, 4):
        for dz in range(-3, 4):
            for dy in range(0, 4):
                d = dx * dx + dz * dz + dy * dy
                if 4.5 < d <= 10.5:
                    c.set(35 + dx, G + dy, 23 + dz, "oak_leaves")
    c.fill(32, G, 23, 33, G + 1, 23, AIR)
    c.set(35, G + 2, 23, lantern(True))
    npc(c, "trigemeo", 35, G, 23, yaw=90, wander=0, label="Trigêmeo 2")

    # ---- tricycle track (south-west): sand loop with obstacles
    track = set()
    for x in range(-38, -2):
        for z in range(50, 71):
            o = ((x + 20) / 16.3) ** 2 + ((z - 60.5) / 8.8) ** 2
            i = ((x + 20) / 12.3) ** 2 + ((z - 60.5) / 4.8) ** 2
            if o <= 1.0 < i:
                track.add((x, z))
                c.set(x, F, z, "sand")
    for z in range(50, 58):                                 # start / finish line + arch
        if (-20, z) in track:
            c.set(-20, F, z, "white_concrete" if z % 2 else "black_concrete")
    zs = sorted(z for (x, z) in track if x == -20 and z < 60)
    for z in (zs[0] - 1, zs[-1] + 1):
        c.fill(-20, G, z, -20, G + 2, z, FEN)
    for z in range(zs[0] - 1, zs[-1] + 2):
        c.set(-20, G + 3, z, "white_concrete" if z % 2 else "black_concrete")
    zs2 = sorted(z for (x, z) in track if x == -12 and z > 60)   # bump on the south straight
    for z in zs2:
        c.set(-12, G, z, slab("smooth_sandstone_slab"))
        c.set(-26, G, z, slab("smooth_sandstone_slab"))
    for (x, z) in ((-33, 58), (-34, 62), (-6, 59), (-7, 63)):    # slalom cones
        if (x, z) in track:
            c.set(x, G, z, FEN)
            c.set(x, G + 1, z, "orange_carpet")
    for (x, z) in ((-27, 60), (-13, 61)):                        # tyre stacks in the infield
        c.fill(x, G, z, x, G + 1, z, "black_concrete")
    c.tree(-20, G, 63, 5, "minecraft:cherry_log", "minecraft:cherry_leaves")
    npc(c, "bebe", -22, G, 60, yaw=180, wander=6, role="choro")

    # ---- benches, trees, lamps, flowers
    for (x, z, d) in ((2, 26, "west"), (2, 27, "west"), (-2, 33, "east"), (-2, 34, "east"), (-14, 43, "south"),
                      (-15, 43, "south"), (16, 47, "north"), (17, 47, "north"), (2, 58, "west"), (2, 59, "west"),
                      (-5, 39, "west"), (-5, 38, "west"), (30, 43, "south"), (31, 43, "south")):
        c.set(x, G, z, facing("chefinho:banco", d))
    for (x, z, h, kind) in ((-37, 20, 6, "oak"), (15, 20, 5, "birch"), (36, 30, 6, "oak"), (12, 40, 5, "cherry"),
                            (36, 49, 6, "oak"), (14, 50, 5, "birch"), (22, 67, 6, "oak"), (4, 69, 5, "cherry"),
                            (-37, 49, 6, "oak"), (-5, 68, 5, "birch"), (-37, 69, 6, "oak"), (28, 57, 5, "birch"),
                            (-3, 20, 5, "cherry"), (37, 44, 5, "cherry"), (-22, 47, 5, "birch")):
        if kind == "cherry" and z in (44,):
            z = 41
        c.tree(x, G, z, h, f"minecraft:{kind}_log", f"minecraft:{kind}_leaves")
    for (x, z) in ((3, 22), (-3, 30), (7, 39), (-7, 51), (7, 51), (-7, 39), (-20, 43), (-33, 47), (20, 43), (33, 47),
                   (3, 62), (-3, 70), (-37, 40), (-7, 23), (14, 57), (24, 63), (-37, 60), (-3, 56), (38, 25)):
        trail_lamp(c, x, z)
    flowers(c, [(x, z) for x in range(4, 39) for z in range(48, 71)], rng, 0.05)
    flowers(c, [(x, z) for x in range(-18, -8) for z in range(57, 65)], rng, 0.25)
    flowers(c, [(x, z) for x in range(4, 38) for z in range(19, 22)], rng, 0.15)

    c.marker("place", "parque", 0, G, 21)
    taxi(c, 5, 20, "parque", "Parque Infantil", pole=(2, -1))
    npc(c, "morador", 3, G, 28, yaw=90, wander=3, label="Papai Carlos")
    npc(c, "morador", -3, G, 35, yaw=-90, wander=3, label="Mamãe Bia")


# ------------------------------------------------------------------------------------------- 3. Cidade
def shell(f, W, D, nfl, wall, floor="smooth_stone", trim=None, glass=GLASS, H=5, faces="fblr",
          shopfront=True, light=LIGHT, roof="smooth_stone", ww=2, gap=2, sill=1, wh=2):
    """Generic multi-storey box in frame coords (u 0..W-1, v 0..D-1): floors every H blocks, windows on
    the given faces, lights in every ceiling, flat roof with parapet.  Returns the y of the roof block."""
    top = F + nfl * H
    f.fill(0, G, 0, W - 1, top + 1, D - 1, AIR)
    for k in range(nfl):
        yb = F + k * H
        f.fill(0, yb, 0, W - 1, yb, D - 1, floor)
        f.fill(0, yb + 1, 0, W - 1, yb + H - 1, 0, wall)
        f.fill(0, yb + 1, D - 1, W - 1, yb + H - 1, D - 1, wall)
        f.fill(0, yb + 1, 0, 0, yb + H - 1, D - 1, wall)
        f.fill(W - 1, yb + 1, 0, W - 1, yb + H - 1, D - 1, wall)
        if k:
            band = trim or wall
            f.fill(0, yb, 0, W - 1, yb, 0, band)
            f.fill(0, yb, D - 1, W - 1, yb, D - 1, band)
            f.fill(0, yb, 0, 0, yb, D - 1, band)
            f.fill(W - 1, yb, 0, W - 1, yb, D - 1, band)
        y1, y2 = yb + 1 + sill, yb + sill + wh
        for face in faces:
            if face == "f" and k == 0 and shopfront:
                continue
            L = W if face in "fb" else D
            n = (L - 4 + gap) // (ww + gap)
            a = (L - (n * (ww + gap) - gap)) // 2
            for _ in range(n):
                if face == "f":
                    f.fill(a, y1, 0, a + ww - 1, y2, 0, glass)
                elif face == "b":
                    f.fill(a, y1, D - 1, a + ww - 1, y2, D - 1, glass)
                elif face == "l":
                    f.fill(0, y1, a, 0, y2, a + ww - 1, glass)
                else:
                    f.fill(W - 1, y1, a, W - 1, y2, a + ww - 1, glass)
                a += ww + gap
    f.fill(0, top, 0, W - 1, top, D - 1, roof)
    par = trim or wall
    f.fill(0, top + 1, 0, W - 1, top + 1, 0, par)
    f.fill(0, top + 1, D - 1, W - 1, top + 1, D - 1, par)
    f.fill(0, top + 1, 0, 0, top + 1, D - 1, par)
    f.fill(W - 1, top + 1, 0, W - 1, top + 1, D - 1, par)
    if trim:
        for u in (0, W - 1):
            for v in (0, D - 1):
                f.fill(u, G, v, u, top + 1, v, trim)
    for k in range(1, nfl + 1):
        for u in range(2, W - 1, 4):
            for v in range(2, D - 1, 4):
                f.set(u, F + k * H, v, light)
    return top


def stairwell(f, u0, v0, nfl, H=5, st="stone_brick_stairs", under="stone_bricks", rail="oak_fence"):
    """Switch-back stairs linking nfl floors.  Lane A = v0..v0+1 (walk up towards +u, steps u0..u0+H-1),
    lane B = v0+2..v0+3 (walk up towards -u).  Landings are needed at u0-1 and u0+H on every floor."""
    for k in range(nfl - 1):
        yb = G + k * H
        even = k % 2 == 0
        lane = v0 if even else v0 + 2
        f.fill(u0, yb + H - 1, lane, u0 + H - 1, yb + H - 1, lane + 1, AIR)        # opening in the floor above
        f.fill(u0, yb + H, lane, u0 + H - 1, yb + H + 2, lane + 1, AIR)
        for i in range(H):
            u = u0 + i if even else u0 + H - 1 - i
            f.fill(u, yb + i, lane, u, yb + i, lane + 1, f.st(st, "r" if even else "l"))
            if i:
                f.fill(u, yb, lane, u, yb + i - 1, lane + 1, under)
        ue = u0 - 1 if even else u0 + H                                             # guard at the low end
        f.fill(ue, yb + H, lane, ue, yb + H, lane + 1, rail)
        last = k == nfl - 2
        for vr, other_lane in ((lane - 1, not even), (lane + 2, even)):             # railings along the opening
            if other_lane and not last:
                continue                                                            # the next flight is there
            for u in range(u0, u0 + H):
                if f.get(u, yb + H, vr) in (None, AIR):
                    f.set(u, yb + H, vr, rail)


def pixel(f, u0, ytop, v, rows, pal):
    """Pixel art on a facade plane: rows from top to bottom, '.' = keep."""
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch != ".":
                f.set(u0 + i, ytop - j, v, pal[ch])


def truck(c, x1, z1, heading, body, stripe, L=8, logo=None, top=None):
    """Decorative truck / van (3 wide, L long, 3 high + optional gear on the roof)."""
    if heading == "north":
        f = Frame(c, x1, z1, "north")
    elif heading == "south":
        f = Frame(c, x1, z1 + L - 1, "south")
    elif heading == "west":
        f = Frame(c, x1, z1, "west")
    else:
        f = Frame(c, x1 + L - 1, z1, "east")
    y = G
    f.fill(0, y, 0, 2, y, L - 1, body + "_concrete")
    for v in (1, L - 2):
        f.set(0, y, v, "black_concrete")
        f.set(2, y, v, "black_concrete")
    f.set(0, y, 0, LIGHT)
    f.set(2, y, 0, LIGHT)
    f.fill(0, y + 1, 0, 2, y + 1, 0, GLASS)
    f.fill(0, y + 1, 1, 2, y + 2, 1, body + "_concrete")
    f.set(0, y + 1, 1, GLASS)
    f.set(2, y + 1, 1, GLASS)
    f.fill(0, y + 2, 0, 2, y + 2, 0, body + "_carpet")
    f.fill(0, y + 1, 2, 2, y + 1, L - 1, stripe + "_concrete")
    f.fill(0, y + 2, 2, 2, y + 2, L - 1, body + "_concrete")
    if logo:
        f.set(0, y + 2, L // 2, logo)
        f.set(2, y + 2, L // 2, logo)
    if top == "ladder":
        f.fill(1, y + 3, 2, 1, y + 3, L - 2, "iron_bars")
        f.set(1, y + 3, 1, "light_blue_stained_glass")
    elif top == "dish":
        f.set(1, y + 3, L - 3, "stone_brick_wall")
        f.fill(0, y + 4, L - 4, 2, y + 4, L - 2, slab("smooth_quartz_slab"))
        f.set(1, y + 4, L - 3, LIGHT)
    return f


def tube(c, x, z, glass, y=G, h=2):
    """Glowing lab tube: iron base, coloured glass, sea lantern cap."""
    c.set(x, y, z, "iron_block")
    c.fill(x, y + 1, z, x, y + h, z, glass)
    c.set(x, y + h + 1, z, LIGHT)


def toy(i):
    return ("chefinho:blocos_montar", "yellow_wool", "light_blue_wool", "chefinho:blocos_montar", "pink_wool",
            "lime_wool", "red_wool", "chefinho:blocos_montar", "white_wool", "magenta_wool")[i % 10]


def loja_babycorp(c):
    """Toy / baby store with the Baby Corp sign (north side of the main road, x 66..90)."""
    f = Frame(c, 66, 2, "south")
    W, D = 25, 23
    top = shell(f, W, D, 2, "white_concrete", floor="birch_planks", trim="light_blue_concrete", faces="fb")
    # shop front: display windows, open entrance, sign and awning
    f.fill(2, G, 0, 9, G + 2, 0, GLASS)
    f.fill(15, G, 0, 22, G + 2, 0, GLASS)
    f.fill(11, G, 0, 13, G + 2, 0, AIR)
    f.fill(1, G + 3, 0, 23, G + 3, 0, "light_blue_concrete")
    f.fill(8, G + 4, 0, 16, G + 4, 0, "chefinho:bloco_babycorp")
    for u in range(1, 24):
        f.set(u, G + 3, -1, "light_blue_wool" if u % 2 else "white_wool")
    for (u, col) in ((3, None), (5, "yellow"), (7, None), (8, "lime"), (16, None), (18, "light_blue"), (20, None),
                     (21, "magenta")):
        f.set(u, G, 1, "chefinho:blocos_montar" if col is None else col + "_wool")
    f.set(5, G + 1, 1, "pink_wool")
    f.set(20, G + 1, 1, "chefinho:blocos_montar")
    f.set(18, G + 1, 1, "white_wool")
    # shelves along the side walls + gondolas
    for v in range(3, 13):
        for u in (1, 23):
            f.set(u, G, v, "birch_planks")
            f.set(u, G + 1, v, toy(v + u))
            f.set(u, G + 2, v, slab("birch_slab", top=True))
            f.set(u, G + 3, v, toy(v * 3 + u))
    for (ua, ub) in ((6, 7), (17, 18)):
        f.fill(ua, G, 5, ub, G, 10, "birch_planks")
        for v in range(5, 11):
            f.set(ua, G + 1, v, toy(v + ua))
            f.set(ub, G + 1, v, toy(v * 2 + ub))
    # giant teddy bear greeting the customers
    f.fill(15, G, 3, 15, G + 2, 3, "brown_wool")
    f.set(14, G + 1, 3, "brown_wool")
    f.set(16, G + 1, 3, "brown_wool")
    # three counters: equipamentos, mamadeiras, roupas
    for (ua, ub) in ((2, 6), (10, 14), (18, 22)):
        f.fill(ua, G, 14, ub, G, 14, "smooth_quartz")
    f.set(12, G + 1, 14, f.fc("chefinho:galao_leite", "f"))
    f.set(3, G + 1, 14, "chefinho:alvo")
    f.set(21, G + 1, 14, "pink_wool")
    f.fill(1, G, 18, 5, G + 1, 18, "iron_block")
    f.set(2, G + 1, 18, "chefinho:alvo")
    f.set(4, G + 1, 18, "chefinho:alvo")
    f.set(3, G + 2, 18, "chefinho:bloco_babycorp")
    for i, u in enumerate(range(9, 14)):
        f.set(u, G, 18, "smooth_quartz")
        f.set(u, G + 1, 18, "white_stained_glass" if i % 2 else "light_blue_stained_glass")
    for i, u in enumerate(range(20, 24)):
        f.set(u, G, 17, "oak_fence")
        f.set(u, G + 1, 17, ("pink", "light_blue", "yellow", "lime")[i] + "_carpet")
    f.npc("funcionario", 4, G, 16, "f", wander=1, role="loja_equip", label="Equipamentos")
    f.npc("cientista", 12, G, 16, "f", wander=1, role="loja_mamadeiras", label="Mamadeiras")
    f.npc("funcionario", 20, G, 15, "f", wander=1, role="loja_roupas", label="Roupas")
    f.marker("place", "loja_babycorp", 12, G, 3)
    f.marker("text", "placa_loja", 12, G + 6, -1, text="§l§bLoja Baby Corp§r\n§7Equipamentos, roupas e mamadeiras")
    # stairs + upper floor (play area and stock)
    stairwell(f, 15, 20, 2)
    y2 = G + 5
    for u in range(3, 10):
        for v in range(3, 10):
            f.set(u, y2, v, ("yellow", "light_blue", "pink", "lime")[(u // 2 + v // 2) % 4] + "_carpet")
    f.fill(4, y2, 12, 5, y2 + 1, 13, "chefinho:blocos_montar")
    f.fill(18, y2, 3, 22, y2, 3, "oak_planks")
    f.fill(21, y2, 4, 22, y2 + 1, 5, "oak_planks")
    f.set(19, y2 + 1, 3, "chefinho:blocos_montar")
    for v in range(8, 16):
        f.set(23, y2, v, "birch_planks")
        f.set(23, y2 + 1, v, toy(v))
    f.fill(12, y2, 8, 13, y2, 9, "brown_wool")
    f.set(12, y2 + 1, 8, "brown_wool")
    f.fill(11, y2, 3, 13, y2, 3, f.fc("chefinho:banco", "b"))
    # roof: big sign and giant toy cubes
    f.fill(10, top + 2, 0, 14, top + 3, 0, "chefinho:bloco_babycorp")
    f.fill(3, top + 1, 4, 4, top + 2, 5, "chefinho:blocos_montar")
    f.fill(19, top + 1, 8, 21, top + 3, 10, "chefinho:blocos_montar")
    return f


def bife_do_ted(c):
    """Butcher shop + diner 'Bife do Ted' (x 96..118)."""
    f = Frame(c, 96, 2, "south")
    W, D = 23, 19
    top = shell(f, W, D, 2, "brick_block", floor="white_concrete", trim="white_concrete", faces="fb")
    for u in range(1, W - 1):
        for v in range(1, D - 1):
            if (u + v) % 2:
                f.set(u, F, v, "red_concrete")
    f.fill(2, G, 0, 8, G + 2, 0, GLASS)
    f.fill(14, G, 0, 20, G + 2, 0, GLASS)
    f.fill(10, G, 0, 12, G + 2, 0, AIR)
    for u in range(1, W - 1):
        f.set(u, G + 3, -1, "red_wool" if u % 2 else "white_wool")
    pixel(f, 7, G + 9, 0, ["..PPPPP..", ".PRRRRRP.", "PRWWWWWRP", "PRRRWRRRP", ".PRRWRRP.", "..PPPPP.."],
          {"R": "red_concrete", "W": "white_concrete", "P": "pink_concrete"})
    f.marker("text", "placa_bife", 11, G + 5, -1, text="§l§cBife do Ted§r\n§7Açougue e Lanchonete")
    # butcher counter (left) with cuts of meat, cold room behind
    f.fill(2, G, 6, 8, G, 6, "smooth_quartz")
    for i, u in enumerate(range(2, 9)):
        f.set(u, G + 1, 6, ("red_carpet", "pink_carpet", "white_carpet")[i % 3])
    f.fill(1, G, 12, 8, G + 3, 12, "iron_block")
    f.fill(4, G, 12, 5, G + 2, 12, AIR)
    f.fill(1, F, 13, 8, F, 17, "packed_ice")
    for (u, v) in ((2, 15), (4, 16), (6, 14), (7, 16)):
        f.set(u, G + 3, v, "iron_chain")
        f.set(u, G + 2, v, "red_terracotta")
    f.set(4, G + 4, 15, LIGHT)
    f.npc("morador", 5, G, 8, "f", wander=2, role="acougue", label="Açougueiro Zé")
    # diner (right): booths, bar with stools, grill
    for v in (3, 7, 11):
        f.fill(20, G, v, 21, G, v, f.st("acacia_stairs", "f"))
        f.fill(20, G, v + 1, 21, G, v + 1, slab("oak_slab", top=True))
        f.fill(20, G, v + 2, 21, G, v + 2, f.st("acacia_stairs", "b"))
    f.fill(11, G, 12, 17, G, 12, "smooth_quartz")
    for u in (12, 14, 16):
        f.set(u, G, 10, f.st("quartz_stairs", "f"))
    f.set(13, G + 1, 12, "cake")
    f.fill(10, G, 17, 13, G, 17, "polished_blackstone")
    f.fill(10, G + 1, 17, 13, G + 1, 17, "heavy_weighted_pressure_plate")
    f.fill(14, G, 17, 14, G + 1, 17, "iron_block")
    f.set(12, G + 3, 17, slab("smooth_stone_slab", top=True))
    plant(c, *[f.p(13, 2)[0], G, f.p(13, 2)[1]])
    # upper floor: party room
    stairwell(f, 15, 15, 2)
    y2 = G + 5
    for (u, v) in ((4, 4), (4, 10), (10, 5), (16, 5)):
        f.fill(u, y2, v, u + 1, y2, v + 1, slab("oak_slab", top=True))
        f.seat(u - 1, y2, v, "r")
        f.seat(u + 2, y2, v + 1, "l")
    f.fill(2, y2, 16, 6, y2, 16, "red_wool")
    f.fill(2, y2 + 1, 17, 6, y2 + 2, 17, "black_concrete")
    f.fill(1, top + 1, -1, W - 2, top + 1, -1, slab("brick_slab"))
    return f


def biblioteca(c):
    """Public library (x 66..92, z 18..40) hiding the secret Baby Corp laboratory behind its back wall."""
    f = Frame(c, 66, 18, "north")
    W, D = 27, 23
    top = shell(f, W, D, 2, "stone_bricks", floor="spruce_planks", trim="smooth_quartz", faces="flr", shopfront=True,
                light=WARM)
    # classical entrance
    f.fill(11, G, 0, 15, G + 3, 0, "smooth_quartz")
    f.fill(12, G, 0, 14, G + 2, 0, AIR)
    for u in (9, 17):
        f.fill(u, G, -1, u, G + 3, -1, "quartz_pillar")
    f.fill(8, G + 4, -1, 18, G + 4, -1, "smooth_quartz")
    f.fill(10, G + 5, -1, 16, G + 5, -1, slab("smooth_quartz_slab"))
    for (ua, ub) in ((3, 6), (20, 23)):
        f.fill(ua, G + 1, 0, ub, G + 2, 0, GLASS)
    f.marker("text", "placa_biblioteca", 13, G + 6, -2, text="§l§eBiblioteca Municipal§r\n§7Silêncio, por favor...")
    # book stacks left and right of the central aisle
    for v in (5, 9, 13):
        f.fill(1, G, v, 7, G + 2, v, "bookshelf")
        f.fill(19, G, v, 25, G + 2, v, "bookshelf")
    f.fill(1, G, 22, 25, G + 3, 22, "bookshelf")           # the back wall is one big book case
    f.fill(1, G, 17, 6, G + 2, 17, "bookshelf")
    # reading tables
    for v in (7, 12):
        f.fill(12, G, v, 14, G, v, slab("spruce_slab", top=True))
        f.fill(12, G, v - 1, 14, G, v - 1, f.st("spruce_stairs", "f"))
        f.fill(12, G, v + 1, 14, G, v + 1, f.st("spruce_stairs", "b"))
        f.set(13, G + 1, v, lantern(False))
    # librarian desk + kids corner
    f.fill(17, G, 2, 20, G, 2, "spruce_planks")
    f.set(18, G + 1, 2, f.fc("chefinho:computador", "b"))
    f.set(18, G, 3, f.fc("chefinho:cadeira", "f"))
    for u in range(2, 7):
        for v in range(1, 4):
            f.set(u, G, v, "lime_carpet" if (u + v) % 2 else "yellow_carpet")
    f.set(1, G, 1, "chefinho:blocos_montar")
    f.set(1, G, 3, f.st("birch_stairs", "l"))
    # the hidden passage: behind the last book case (u 20..25, v 19) a 2-wide gap leads to the opening
    f.fill(20, G, 19, 25, G + 2, 19, "bookshelf")
    f.fill(23, G, 22, 24, G + 2, 22, AIR)                                 # 3 blocks high
    f.fill(23, G + 3, 22, 24, G + 3, 22, "chefinho:bloco_babycorp")       # the visible hint
    for (u, v) in ((16, 18), (17, 19), (18, 20), (19, 21), (21, 21)):
        f.set(u, G, v, "cyan_carpet")
    f.set(23, F, 21, LIGHT)
    f.set(24, F, 21, LIGHT)
    f.marker("place", "lab_secreto_entrada", 22, G, 21)
    # upper floor with atrium
    stairwell(f, 3, 19, 2, st="spruce_stairs", under="spruce_planks")
    y2 = G + 5
    f.fill(10, y2 - 1, 5, 16, y2 - 1, 14, AIR)
    for u in range(9, 18):
        for v in range(4, 16):
            if u in (9, 17) or v in (4, 15):
                f.set(u, y2, v, "oak_fence")
    for v in (3, 8, 13):
        f.fill(1, y2, v, 6, y2 + 2, v, "bookshelf")
        f.fill(20, y2, v, 25, y2 + 2, v, "bookshelf")
    f.fill(10, y2, 19, 12, y2, 19, f.st("birch_stairs", "b"))
    f.fill(14, y2, 19, 16, y2, 19, f.st("birch_stairs", "b"))
    f.set(13, y2, 19, "spruce_planks")
    f.set(13, y2 + 1, 19, lantern(False))
    f.fill(19, y2, 21, 25, y2 + 2, 21, "bookshelf")

    # ---------------- the laboratory wing behind the library (v 23..40), one tall storey, no windows
    LW, LF, LC = "white_concrete", "white_concrete", "cyan_concrete"
    yc = G + 4
    f.fill(0, F, 23, W - 1, yc + 1, 40, "stone_bricks")
    f.fill(1, G, 23, 25, yc - 1, 39, AIR)
    f.fill(1, F, 23, 25, F, 39, LF)
    f.fill(1, yc, 23, 25, yc, 39, LW)
    f.fill(0, yc + 1, 23, W - 1, yc + 1, 40, "smooth_stone")
    f.fill(1, yc + 2, 24, 25, yc + 2, 39, AIR)
    # corridor (v 23..24) with a glass wall towards the lab (v 25)
    f.fill(1, G, 25, 25, yc - 1, 25, LW)
    f.fill(6, G + 1, 25, 22, G + 2, 25, "light_blue_stained_glass")
    f.fill(3, G, 25, 4, G + 2, 25, AIR)
    f.fill(1, F, 24, 25, F, 24, LC)
    for u in range(3, 25, 4):
        f.set(u, yc, 23, LIGHT)
        f.set(u, F, 23, LIGHT)
    f.fill(1, G, 23, 22, yc - 1, 23, AIR)
    # lab room (u 1..25, v 26..39)
    for u in range(1, 26):
        for v in range(26, 40):
            if u % 4 == 1 or v % 4 == 2:
                f.set(u, F, v, LC)
            if u % 4 == 3 and v % 4 == 0:
                f.set(u, yc, v, LIGHT)
    f.fill(1, G + 3, 26, 25, G + 3, 26, LC)
    f.fill(1, G + 3, 39, 25, G + 3, 39, LC)
    for (u, d) in ((9, "f"), (17, "f")):
        f.set(u, G, 39, f.fc("chefinho:maquina_formula", d))
    for i, u in enumerate((6, 8, 10, 16, 18, 20)):
        x, z = f.p(u, 39) if i % 3 != 1 else f.p(u, 38)
        if i % 3 != 1:
            tube(c, x, z, ("lime", "cyan", "magenta", "orange", "yellow", "light_blue")[i] + "_stained_glass")
    for i, v in enumerate((29, 32, 35)):
        x, z = f.p(1, v)
        tube(c, x, z, ("lime", "magenta", "yellow")[i] + "_stained_glass")
        x, z = f.p(25, v)
        tube(c, x, z, ("orange", "cyan", "pink")[i] + "_stained_glass")
    # big central vat
    x, z = f.p(13, 33)
    c.cylinder(x, z, G, G + 3, 2, "light_blue_stained_glass")
    c.cylinder(x, z, G, G + 3, 1, "white_stained_glass")
    c.fill(x, G, z, x, G + 3, z, LIGHT)
    c.cylinder(x, z, F, F, 2, "iron_block")
    # benches with computer, milk and test tubes
    f.fill(8, G, 27, 20, G, 27, "smooth_quartz")
    f.fill(12, G, 27, 14, G, 27, AIR)
    f.set(9, G + 1, 27, f.fc("chefinho:computador", "b"))
    f.set(9, G, 28, f.fc("chefinho:cadeira", "f"))
    f.set(17, G + 1, 27, f.fc("chefinho:computador", "b"))
    f.set(17, G, 28, f.fc("chefinho:cadeira", "f"))
    f.set(19, G + 1, 27, f.fc("chefinho:galao_leite", "b"))
    for u in (8, 11, 15, 20):
        f.set(u, G + 1, 27, "end_rod")
    f.fill(3, G, 37, 4, G, 38, "smooth_quartz")
    f.set(3, G + 1, 38, f.fc("chefinho:galao_leite", "r"))
    f.set(4, G + 1, 38, "end_rod")
    f.fill(22, G, 29, 23, G + 2, 29, "polished_blackstone")              # server rack
    f.set(22, G + 1, 29, LIGHT)
    f.set(22, G, 36, "chefinho:pista")
    f.marker("pista", "pista_3", 22, G, 36)
    f.marker("place", "lab_secreto", 6, G, 29)
    f.npc("cientista", 13, G, 29, "f", wander=3, role="lab", label="Cientista do Laboratório")
    f.marker("text", "placa_lab", 13, G + 3, 30, text="§l§bLaboratório Secreto§r\n§7Fórmula Baby Corp")
    # roof clutter so the wing looks like a plain store room from outside
    for u in (5, 20):
        f.fill(u, yc + 2, 30, u + 2, yc + 2, 32, "iron_block")
        f.set(u + 1, yc + 3, 31, "iron_bars")
    return f


def lavanderia(c):
    """Toy laundromat 'Lava-Bebê' (x 98..118, z 18..34)."""
    f = Frame(c, 98, 18, "north")
    W, D = 21, 17
    top = shell(f, W, D, 2, "light_blue_concrete", floor="white_concrete", trim="white_concrete", faces="fb")
    f.fill(2, G, 0, 7, G + 2, 0, GLASS)
    f.fill(13, G, 0, 18, G + 2, 0, GLASS)
    f.fill(9, G, 0, 11, G + 2, 0, AIR)
    for u in range(1, W - 1):
        f.set(u, G + 3, -1, "cyan_wool" if u % 2 else "white_wool")
    f.marker("text", "placa_lavanderia", 10, G + 5, -1, text="§l§3Lava-Bebê§r\n§7Lavanderia de brinquedos")
    for u in range(1, W - 1):
        for v in range(1, D - 1):
            if (u + v) % 2:
                f.set(u, F, v, "light_blue_concrete")
    # rows of washing machines: white box, glass porthole with a plush toy spinning inside
    for i, v in enumerate(range(3, 14, 2)):
        for u in (1, W - 2):
            f.set(u, G, v, "iron_block")
            f.set(u, G + 1, v, "light_blue_stained_glass")
            f.set(u, G + 2, v, slab("smooth_quartz_slab"))
            f.set(u, G, v + 1, "white_concrete")
    # the giant washing machine at the back
    f.fill(8, G, 13, 12, G + 3, 15, "white_concrete")
    f.fill(9, G + 1, 13, 11, G + 2, 13, "light_blue_stained_glass")
    f.fill(9, G + 1, 14, 11, G + 2, 14, "pink_wool")
    f.set(10, G + 1, 14, "brown_wool")
    f.set(12, G + 3, 13, LIGHT)
    # folding tables, baskets, waiting bench
    f.fill(8, G, 6, 12, G, 6, slab("smooth_quartz_slab", top=True))
    f.set(9, G + 1, 6, "white_carpet")
    f.set(11, G + 1, 6, "pink_carpet")
    for (u, v, lvl) in ((7, 9, 6), (13, 9, 3), (6, 3, 8)):
        f.set(u, G, v, ("composter", {"composter_fill_level": lvl}))
    f.fill(9, G, 9, 11, G, 9, f.fc("chefinho:banco", "f"))
    # upper floor: drying room with clothes lines
    stairwell(f, 13, 1, 2)
    y2 = G + 5
    for v in (7, 10, 13):
        for u in (3, 17):
            f.fill(u, y2, v, u, y2 + 1, v, "oak_fence")
        for i, u in enumerate(range(4, 17)):
            f.set(u, y2 + 1, v, ("white", "pink", "light_blue", "yellow", "lime")[(i + v) % 5] + "_carpet")
            f.set(u, y2, v, AIR)
    # soap bubbles on the roof
    for (u, v, r, y) in ((6, 6, 2, top + 4), (13, 10, 1.5, top + 3), (10, 4, 1, top + 6)):
        x, z = f.p(u, v)
        c.sphere(x, y, z, r, "white_stained_glass", hollow=True)
    return f


def torre_escritorios(c):
    """Five-storey office tower (x 110..132, z -46..-24), entrance on the avenue."""
    f = Frame(c, 132, -46, "east")
    W, D = 23, 23
    top = shell(f, W, D, 5, "light_gray_concrete", floor="smooth_stone", trim="gray_concrete",
                glass="light_blue_stained_glass", ww=3, gap=1, sill=0, wh=3)
    # lobby
    f.fill(9, G, 0, 13, G + 3, 0, "gray_concrete")
    f.fill(10, G, 0, 12, G + 2, 0, AIR)
    f.fill(8, G + 3, -1, 14, G + 3, -1, slab("smooth_stone_slab", top=True))
    f.fill(9, G, 8, 13, G, 8, "smooth_quartz")
    f.set(11, G + 1, 8, f.fc("chefinho:computador", "b"))
    f.set(11, G, 9, f.fc("chefinho:cadeira", "f"))
    for v in (3, 4, 5):
        f.seat(2, G, v, "r", "quartz_stairs")
    for (u, v) in ((2, 2), (20, 2), (2, 7)):
        x, z = f.p(u, v)
        plant(c, x, G, z, "oak_leaves")
    f.fill(18, G, 4, 20, G, 6, "gray_carpet")
    f.fill(4, G, 21, 6, G + 2, 21, "iron_block")               # lift doors (decoration)
    f.set(5, G + 3, 21, LIGHT)
    f.marker("text", "placa_torre", 11, G + 5, -1, text="§l§7Torre Central§r\n§7Escritórios")
    stairwell(f, 13, 17, 5)
    # office floors
    for k in range(1, 5):
        y = G + 5 * k
        for (u, v) in ((3, 4), (3, 9), (9, 4), (9, 9), (15, 4)):
            f.fill(u, y, v, u + 2, y, v, slab("oak_slab", top=True))
            f.seat(u + 1, y, v + 1, "f")
            f.set(u, y + 1, v, "end_rod" if (u + v + k) % 2 else lantern(False))
        f.fill(2, y, 15, 4, y, 16, "light_gray_carpet" if k % 2 else "cyan_carpet")
        x, z = f.p(1, 20)
        plant(c, x, y, z, "oak_leaves")
        if k % 2:
            f.fill(17, y, 9, 19, y, 12, slab("spruce_slab", top=True))
            for v in (9, 10, 11, 12):
                f.seat(16, y, v, "r", "quartz_stairs")
                f.seat(20, y, v, "l", "quartz_stairs")
        else:
            for v in (9, 10, 11):
                f.seat(20, y, v, "l", "quartz_stairs")
            f.fill(17, y, 9, 18, y, 11, "red_carpet")
    # roof access (ladder + hatch), helipad and the collectible
    yt = G + 20
    f.fill(0, yt, 12, 0, top + 1, 12, "gray_concrete")
    f.fill(1, yt, 12, 1, top, 12, f.lad("r"))
    for (u, v) in disc(11, 9, 5):
        f.set(u, top, v, "gray_concrete")
    f.fill(9, top, 6, 9, top, 12, "white_concrete")
    f.fill(13, top, 6, 13, top, 12, "white_concrete")
    f.fill(10, top, 9, 12, top, 9, "white_concrete")
    f.marker("collect", "chupeta_dourada", 11, top + 1, 9)
    for (u, v) in ((2, 2), (20, 2), (2, 20), (20, 20)):
        f.set(u, top + 1, v, LIGHT)
    return f


def bombeiros(c):
    """Fire station (x 104..132, z -76..-54) with two bays, a fire truck and a hose tower."""
    f = Frame(c, 132, -76, "east")
    W, D = 23, 23
    top = shell(f, W, D, 2, "red_concrete", floor="smooth_stone", trim="white_concrete", faces="blr")
    for ua in (2, 9):                                           # two open bays
        f.fill(ua, G, 0, ua + 4, G + 2, 0, AIR)
        f.fill(ua, G + 3, 0, ua + 4, G + 3, 0, "white_concrete")
    f.fill(17, G, 0, 19, G + 3, 0, "white_concrete")
    f.fill(18, G, 0, 18, G + 1, 0, AIR)
    for (ua, ub) in ((3, 6), (10, 13), (17, 20)):
        f.fill(ua, G + 6, 0, ub, G + 7, 0, GLASS)
    f.fill(1, G, 15, 15, G + 3, 15, "red_concrete")             # back wall of the garage
    f.fill(15, G, 1, 15, G + 3, 15, "red_concrete")
    f.fill(15, G, 4, 15, G + 2, 5, AIR)
    f.fill(7, G, 15, 8, G + 2, 15, AIR)
    f.fill(1, F, 1, 14, F, 14, "light_gray_concrete")
    f.fill(1, F, 7, 14, F, 7, "yellow_concrete")
    truck(c, 121, -73, "east", "red", "white", L=9, top="ladder")
    f.fill(1, G, 12, 1, G + 1, 14, "red_concrete")              # hose reels
    f.set(1, G + 2, 13, "yellow_concrete")
    # office / kitchen on the right, lockers at the back
    f.fill(17, G, 6, 20, G, 6, "smooth_quartz")
    f.set(18, G + 1, 6, f.fc("chefinho:computador", "f"))
    f.set(18, G, 7, f.fc("chefinho:cadeira", "f"))
    f.fill(16, G, 21, 21, G + 1, 21, "iron_block")
    f.fill(2, G, 21, 6, G + 1, 21, "iron_block")
    f.fill(2, G, 18, 4, G, 18, f.fc("chefinho:banco", "b"))
    f.fill(10, G, 18, 12, G, 19, slab("oak_slab", top=True))
    f.set(11, G + 1, 18, "cake")
    f.marker("text", "placa_bombeiros", 8, G + 5, -1, text="§l§cCorpo de Bombeiros")
    # the pole: a ladder through the ceiling
    y2 = G + 5
    f.fill(20, G, 10, 20, y2 - 1, 10, "iron_block")
    f.fill(20, G, 11, 20, y2 - 1, 11, f.lad("b"))
    f.set(20, y2, 12, "oak_fence")
    f.set(19, y2, 11, "oak_fence")
    # dormitory upstairs
    for i, u in enumerate((2, 5, 8, 11)):
        x1, z1 = f.p(u, 2)
        x2, z2 = f.p(u, 3)
        x3, z3 = f.p(u, 4)
        bed(c, [(x1, y2, z1), (x2, y2, z2), (x3, y2, z3)], "red")
    f.fill(3, y2, 12, 6, y2, 14, "red_carpet")
    f.fill(3, y2, 19, 6, y2, 19, f.st("quartz_stairs", "b"))
    f.fill(10, y2, 16, 12, y2, 17, slab("oak_slab", top=True))
    f.fill(1, y2, 21, 1, y2 + 1, 21, "bookshelf")
    # hose tower at the back-left corner
    f.fill(0, top + 1, 17, 5, top + 8, 22, "red_concrete")
    f.fill(1, top + 1, 18, 4, top + 7, 21, AIR)
    f.fill(0, top + 9, 17, 5, top + 9, 22, "white_concrete")
    for y in (top + 3, top + 6):
        f.fill(2, y, 17, 3, y, 17, GLASS)
        f.fill(0, y, 19, 0, y, 20, GLASS)
    f.set(2, top + 8, 19, "gold_block")
    f.set(2, top + 7, 19, "iron_chain")
    # dalmatian mascot in front
    x, z = f.p(21, -3)
    c.fill(x, G, z, x, G, z + 1, "white_wool")
    c.set(x, G + 1, z, "white_wool")
    c.set(x, G, z + 2, "black_concrete")
    return f


def canal8(c):
    """TV station Canal 8 (x 148..176, z -42..-14): lobby, news studio, antenna and dish on the roof."""
    f = Frame(c, 148, -42, "west")
    W, D = 29, 29
    top = shell(f, W, D, 3, "white_concrete", floor="smooth_stone", trim="blue_concrete", faces="fblr")
    f.fill(11, G, 0, 17, G + 3, 0, "blue_concrete")
    f.fill(13, G, 0, 15, G + 2, 0, AIR)
    f.fill(3, G + 1, 0, 8, G + 2, 0, GLASS)
    f.fill(20, G + 1, 0, 25, G + 2, 0, GLASS)
    f.fill(10, G + 5, 0, 18, G + 13, 0, "blue_concrete")
    pixel(f, 12, G + 12, 0, [".YYY.", "Y...Y", "Y...Y", ".YYY.", "Y...Y", "Y...Y", ".YYY."], {"Y": "yellow_concrete"})
    f.marker("text", "placa_canal8", 14, G + 4, -1, text="§l§9Canal 8§r\n§7Notícias com Marsha Krinkle")
    # lobby
    f.fill(1, G, 9, 27, G + 3, 9, "white_concrete")
    f.fill(13, G, 9, 15, G + 2, 9, AIR)
    f.fill(19, G, 5, 23, G, 5, "smooth_quartz")
    for u in (3, 4, 5):
        f.seat(u, G, 2, "b", "quartz_stairs")
    f.fill(3, G, 4, 5, G, 6, "blue_carpet")
    for (u, v) in ((1, 1), (27, 1), (9, 8), (19, 8)):
        x, z = f.p(u, v)
        plant(c, x, G, z, "oak_leaves")
    # news studio: desk, big screen, cameras, green screen, control desk
    f.fill(1, F, 10, 27, F, 27, "gray_concrete")
    f.fill(9, G, 24, 19, G, 24, "blue_concrete")
    f.fill(9, G + 1, 24, 19, G + 1, 24, slab("smooth_quartz_slab"))
    f.fill(8, G, 25, 8, G, 26, "blue_concrete")
    f.fill(20, G, 25, 20, G, 26, "blue_concrete")
    f.fill(10, G + 1, 27, 18, G + 3, 27, "black_concrete")
    pixel(f, 11, G + 3, 27, ["LLL.CCC", "LWL.CWC", "LLL.CCC"],
          {"L": "light_blue_concrete", "W": "white_concrete", "C": "cyan_concrete"})
    for u in (12, 16):
        f.seat(u, G, 25, "f", "quartz_stairs")
    for (u, v) in ((10, 17), (14, 15), (18, 17)):
        f.set(u, G, v, "oak_fence")
        f.set(u, G + 1, v, "black_concrete")
    f.fill(1, G, 12, 1, G + 3, 20, "lime_concrete")
    f.fill(2, F, 12, 5, F, 20, "lime_concrete")
    f.fill(23, G, 13, 26, G, 13, "smooth_quartz")
    f.set(24, G + 1, 13, f.fc("chefinho:computador", "f"))
    f.set(24, G, 12, f.fc("chefinho:cadeira", "b"))
    for u in range(8, 21, 4):
        f.set(u, G + 3, 20, "end_rod")
    stairwell(f, 20, 1, 3)
    # upper floors: newsroom desks / dressing room
    for k in (1, 2):
        y = G + 5 * k
        for (u, v) in ((3, 12), (3, 18), (10, 12), (10, 18), (17, 14), (22, 20)):
            f.fill(u, y, v, u + 2, y, v, slab("oak_slab", top=True))
            f.seat(u + 1, y, v + 1, "f")
        f.fill(4, y, 3, 8, y, 6, "blue_carpet" if k == 1 else "magenta_carpet")
        for u in (4, 5, 6):
            f.seat(u, y, 2, "b", "quartz_stairs")
        x, z = f.p(1, 26)
        plant(c, x, y, z, "oak_leaves")
    # roof: ladder from the top floor, antenna mast, satellite dish
    yt = G + 10
    f.fill(28, yt, 22, 28, top + 1, 22, "blue_concrete")
    f.fill(27, yt, 22, 27, top, 22, f.lad("l"))
    x, z = f.p(8, 20)
    c.fill(x, top + 1, z, x, top + 12, z, "iron_bars")
    for y in (top + 4, top + 8):
        c.fill(x - 1, y, z, x + 1, y, z, "iron_bars")
        c.fill(x, y, z - 1, x, y, z + 1, "iron_bars")
    c.set(x, top + 13, z, "red_concrete")
    c.fill(x - 1, top + 1, z - 1, x + 1, top + 1, z + 1, "smooth_stone")
    c.set(x, top + 1, z, LIGHT)
    x, z = f.p(20, 8)
    c.fill(x, top + 1, z, x, top + 2, z, "stone_brick_wall")
    for (dx, dz) in disc(0, 0, 2):
        c.set(x + dx, top + 3, z + dz, slab("smooth_quartz_slab"))
    c.set(x, top + 3, z, LIGHT)
    f.marker("collect", "chupeta_dourada", 9, top + 1, 22)
    return f


def apartamentos(c):
    """Four-storey apartment block (x 148..172, z -76..-50) with balconies."""
    f = Frame(c, 148, -76, "west")
    W, D = 27, 25
    top = shell(f, W, D, 4, "orange_terracotta", floor="oak_planks", trim="white_concrete", faces="fblr",
                shopfront=False, light=WARM)
    f.fill(12, G, 0, 14, G + 3, 0, "white_concrete")
    f.fill(13, G, 0, 13, G + 1, 0, AIR)
    f.door(13, G, 0, "f")
    f.fill(12, G + 3, -1, 14, G + 3, -1, slab("brick_slab", top=True))
    f.marker("text", "placa_apartamentos", 13, G + 5, -1, text="§l§6Edifício Girassol§r\n§7Apartamentos")
    for k in range(1, 4):                                       # balconies with flowers
        y = F + 5 * k
        for ua in (3, 19):
            f.fill(ua, y, -2, ua + 4, y, -1, slab("smooth_stone_slab", top=True))
            f.fill(ua, y + 1, -2, ua + 4, y + 1, -2, "oak_fence")
            f.fill(ua, y + 1, -1, ua, y + 1, -1, "oak_fence")
            f.fill(ua + 4, y + 1, -1, ua + 4, y + 1, -1, "oak_fence")
            f.fill(ua + 2, y + 1, 0, ua + 2, y + 2, 0, AIR)
            f.set(ua + 1, y + 1, -1, "azalea_leaves_flowered")
    stairwell(f, 11, 19, 4, st="oak_stairs", under="oak_planks")
    for k in range(4):
        y = G + 5 * k
        # stair hall at the back (v 17..23), central corridor (u 12..14) and one flat on each side
        f.fill(1, y, 16, 25, y + 3, 16, "white_concrete")
        f.fill(12, y, 16, 14, y + 2, 16, AIR)
        for u, ua in ((11, 1), (15, 16)):
            f.fill(u, y, 1, u, y + 3, 15, "white_concrete")
            f.fill(u, y, 6, u, y + 2, 6, AIR)
            for a in (1, 2, 3):                                 # sofa + rug
                f.seat(ua + a, y, 14, "f", "birch_stairs")
            f.fill(ua + 1, y, 11, ua + 3, y, 12, ("red", "light_blue", "lime", "yellow")[k] + "_carpet")
            f.fill(ua, y, 9, ua, y, 10, "dark_oak_planks") if ua == 1 else f.fill(ua + 9, y, 9, ua + 9, y, 10,
                                                                                    "dark_oak_planks")
            xa, za = f.p(ua + 9, 2)                             # bed + night stand
            xb, zb = f.p(ua + 9, 3)
            xc, zc = f.p(ua + 9, 4)
            bed(c, [(xa, y, za), (xb, y, zb), (xc, y, zc)], ("blue", "pink", "lime", "red")[(k + ua) % 4])
            f.set(ua + 8, y, 2, "spruce_planks")
            f.set(ua + 8, y + 1, 2, lantern(False))
            f.fill(ua + 5, y, 15, ua + 8, y, 15, "smooth_quartz")    # kitchen + table
            f.fill(ua + 9, y, 15, ua + 9, y + 1, 15, "iron_block")
            f.fill(ua + 4, y, 2, ua + 5, y, 3, slab("oak_slab", top=True))
            f.seat(ua + 3, y, 2, "r")
            f.seat(ua + 6, y, 3, "l")
            x, z = f.p(ua, 1)
            plant(c, x, y, z)
        if k:
            f.fill(12, y, 1, 14, y, 1, f.fc("chefinho:banco", "b"))
    # ground floor lobby: letter boxes and a bench
    f.fill(1, G, 23, 4, G + 1, 23, "iron_block")
    f.fill(20, G, 23, 22, G, 23, f.fc("chefinho:banco", "f"))
    x, z = f.p(25, 23)
    plant(c, x, G, z)
    return f


def centro_acorn(c):
    """School 'Centro Acorn' (building x 156..184, z 44..70) with a fenced school yard on the avenue."""
    f = Frame(c, 156, 44, "west")
    W, D = 27, 29
    top = shell(f, W, D, 2, "smooth_sandstone", floor="birch_planks", trim="green_concrete", faces="fblr",
                shopfront=False)
    f.fill(11, G, 0, 15, G + 3, 0, "green_concrete")
    f.fill(12, G, 0, 14, G + 2, 0, AIR)
    f.fill(9, G + 5, 0, 17, G + 9, 0, "smooth_sandstone")
    pixel(f, 11, G + 10, 0, ["..S..", ".BBB.", "BBBBB", "OOOOO", ".OOO.", "..O.."],
          {"S": "green_concrete", "B": "brown_concrete", "O": "orange_terracotta"})
    f.marker("text", "placa_acorn", 13, G + 4, -2, text="§l§2Centro Acorn§r\n§7Escola para bebês avançados")
    # central hall (u 11..15) with classrooms left and right
    for u in (10, 16):
        f.fill(u, G, 1, u, G + 3, 20, "smooth_sandstone")
        f.fill(u, G, 8, u, G + 2, 9, AIR)
    f.fill(11, F, 1, 15, F, 27, "lime_concrete")
    for side, ua in (("l", 1), ("r", 17)):
        f.fill(ua + 1, G + 1, 19, ua + 6, G + 2, 19, "black_concrete" if side == "l" else "green_concrete")
        f.fill(ua, G, 20, ua + 8, G + 3, 20, "smooth_sandstone")
        f.fill(ua + 1, G + 1, 20, ua + 6, G + 2, 20, "black_concrete" if side == "l" else "green_concrete")
        f.fill(ua + 1, G + 1, 19, ua + 6, G + 2, 19, AIR)
        for v in (5, 9, 13):
            for u in (ua + 1, ua + 4, ua + 7):
                f.set(u, G, v, slab("birch_slab", top=True))
                f.set(u, G, v - 1, f.fc("chefinho:cadeira", "b"))
        f.fill(ua + 3, G, 17, ua + 5, G, 17, "spruce_planks")
        f.set(ua + 4, G + 1, 17, "chefinho:blocos_montar")
        f.fill(ua + 1, G, 1, ua + 2, G + 1, 1, "bookshelf")
    # back rooms: nap room (left) and toy room (right)
    for u in (10, 16):
        f.fill(u, G, 21, u, G + 3, 27, "smooth_sandstone")
        f.fill(u, G, 23, u, G + 2, 24, AIR)
    for i, v in enumerate((22, 24, 26)):
        x1, z1 = f.p(1, v)
        x2, z2 = f.p(2, v)
        bed(c, [(x1, G, z1), (x2, G, z2)], ("light_blue", "pink", "lime")[i])
        x1, z1 = f.p(8, v)
        x2, z2 = f.p(7, v)
        bed(c, [(x1, G, z1), (x2, G, z2)], ("yellow", "light_blue", "pink")[i])
    for u in range(18, 25):
        for v in range(22, 25):
            f.set(u, G, v, ("yellow", "lime", "pink", "light_blue")[(u + v) % 4] + "_carpet")
    f.fill(25, G, 22, 25, G + 1, 24, "chefinho:blocos_montar")
    f.set(21, G, 23, "chefinho:blocos_montar")
    stairwell(f, 18, 26, 2)
    y2 = G + 5
    f.fill(3, y2, 4, 8, y2, 5, slab("spruce_slab", top=True))
    for u in range(3, 9):
        f.seat(u, y2, 3, "b")
        f.seat(u, y2, 6, "f")
    f.fill(18, y2, 3, 24, y2, 8, "lime_carpet")
    f.fill(25, y2, 3, 25, y2 + 2, 8, "bookshelf")
    f.fill(18, y2, 14, 23, y2, 14, "smooth_quartz")
    for i, u in enumerate((18, 20, 22)):
        f.set(u, y2 + 1, 14, ("lime", "cyan", "magenta")[i] + "_stained_glass")
    # school yard (v -8..-1): fence, gate, hopscotch, little slide, flag
    for u in range(0, W):
        f.set(u, G, -8, "oak_fence")
    for v in range(-8, 0):
        f.set(0, G, v, "oak_fence")
        f.set(W - 1, G, v, "oak_fence")
    f.fill(12, G, -8, 14, G, -8, AIR)
    f.fill(1, F, -7, W - 2, F, -1, "smooth_stone")
    f.fill(12, F, -8, 14, F, -1, PAVE)
    for i, v in enumerate(range(-7, -1)):
        f.set(5, F, v, ("red", "yellow", "lime", "light_blue", "magenta", "orange")[i] + "_concrete")
        if i % 2:
            f.set(6, F, v, ("red", "yellow", "lime", "light_blue", "magenta", "orange")[5 - i] + "_concrete")
    f.fill(21, G, -6, 22, G + 1, -6, "yellow_concrete")
    f.set(21, G + 1, -5, f.st("acacia_stairs", "f"))
    f.set(22, G + 1, -5, f.st("acacia_stairs", "f"))
    f.set(21, G, -4, f.st("acacia_stairs", "f"))
    f.set(22, G, -4, f.st("acacia_stairs", "f"))
    f.set(21, G, -5, "yellow_concrete")
    f.set(22, G, -5, "yellow_concrete")
    f.fill(21, G, -7, 21, G + 1, -7, f.lad("f")) if False else None
    f.fill(2, G, -6, 2, G + 5, -6, "stone_brick_wall")
    f.fill(3, G + 4, -6, 4, G + 5, -6, "lime_wool")
    f.fill(17, G, -2, 18, G, -2, f.fc("chefinho:banco", "f"))
    f.npc("armstrong", 13, G, -4, "f", wander=3, label="Dr. Armstrong")
    f.npc("tabitha", 9, G, -5, "f", wander=4)
    f.npc("tina", 16, G, -6, "f", wander=3)
    return f


def sorveteria(c):
    """Ice-cream parlour / bakery 'Doce Bebê' (x 182..204, z -14..2) with a giant cone on the roof."""
    f = Frame(c, 182, 2, "south")
    W, D = 23, 17
    top = shell(f, W, D, 2, "pink_concrete", floor="white_concrete", trim="white_concrete", faces="fb")
    f.fill(2, G, 0, 8, G + 2, 0, GLASS)
    f.fill(14, G, 0, 20, G + 2, 0, GLASS)
    f.fill(10, G, 0, 12, G + 2, 0, AIR)
    for u in range(1, W - 1):
        f.set(u, G + 3, -1, "pink_wool" if u % 2 else "white_wool")
        for v in range(1, D - 1):
            if (u + v) % 2:
                f.set(u, F, v, "pink_concrete")
    f.marker("text", "placa_sorveteria", 11, G + 5, -1, text="§l§dDoce Bebê§r\n§7Sorvetes e bolos")
    # counter with cakes and ice-cream tubs
    f.fill(4, G, 11, 18, G, 11, "smooth_quartz")
    for i, u in enumerate(range(5, 18, 2)):
        f.set(u, G + 1, 11, "cake" if i % 2 == 0 else ("pink", "brown", "white", "lime")[i % 4] + "_wool")
    f.fill(4, G, 15, 9, G + 1, 15, "iron_block")
    f.fill(12, G, 15, 18, G, 15, "smooth_quartz")
    f.set(14, G + 1, 15, "cake")
    # tables
    for (u, v) in ((3, 3), (3, 7), (18, 3), (18, 7), (10, 6)):
        f.set(u, G, v, "oak_fence")
        f.set(u, G + 1, v, "pink_carpet" if (u + v) % 2 else "white_carpet")
        f.seat(u - 1, G, v, "r", "quartz_stairs")
        f.seat(u + 1, G, v, "l", "quartz_stairs")
    stairwell(f, 2, 13, 2)
    y2 = G + 5
    for (u, v) in ((12, 4), (12, 9), (18, 4), (18, 9)):
        f.fill(u, y2, v, u + 1, y2, v, slab("birch_slab", top=True))
        f.seat(u, y2, v - 1, "b", "quartz_stairs")
        f.seat(u + 1, y2, v + 1, "f", "quartz_stairs")
    f.fill(3, y2, 3, 7, y2, 7, "pink_carpet")
    # the giant ice-cream cone
    x, z = f.p(11, 8)
    for i in range(4):
        c.fill(x - i, top + 1 + i, z - i, x + i, top + 1 + i, z + i, "smooth_sandstone")
    c.sphere(x, top + 7, z, 3, "pink_wool")
    c.sphere(x, top + 11, z, 2.3, "white_wool")
    c.set(x, top + 14, z, "red_concrete")
    return f


def praca(c):
    """Central plaza (x 122..158, z -8..28) with the fountain at (140, 10)."""
    c.fill(122, F, -8, 158, F, 28, PAVE)
    for (x, z) in disc(140, 10, 12):
        d = math.hypot(x - 140, z - 10)
        if 9.5 < d <= 12.3 or d <= 6.3:
            c.set(x, F, z, SIDEWALK)
    for i in range(-18, 19):
        if abs(i) > 12:
            c.set(140 + i, F, 10, SIDEWALK)
            c.set(140, F, 10 + i, SIDEWALK)
    # fountain: round basin, quartz column and a golden rattle on top
    water = [p for p in disc(140, 10, 4) if p not in set(disc(140, 10, 1))]
    pool(c, water, G, "smooth_quartz", bottom="smooth_stone")
    c.fill(140, G, 10, 140, G + 3, 10, "quartz_pillar")
    for (dx, dz) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        c.set(140 + dx, G + 1, 10 + dz, slab("smooth_quartz_slab"))
    c.set(140, G + 4, 10, LIGHT)
    for (dx, dy, dz) in ((0, 5, 0), (1, 5, 0), (-1, 5, 0), (0, 5, 1), (0, 5, -1), (0, 6, 0), (0, 4, 1), (0, 4, -1),
                         (1, 4, 0), (-1, 4, 0)):
        c.set(140 + dx, G + dy, 10 + dz, "gold_block")
    # benches around the fountain
    for (dx, dz, d) in ((-8, -1, "east"), (-8, 1, "east"), (8, -1, "west"), (8, 1, "west"), (-1, -8, "south"),
                        (1, -8, "south"), (-1, 8, "north"), (1, 8, "north")):
        c.set(140 + dx, G, 10 + dz, facing("chefinho:banco", d))
    # trees in grass squares, lamps
    for (x, z, kind) in ((127, -3, "oak"), (153, -3, "cherry"), (127, 23, "cherry")):
        c.fill(x - 1, F, z - 1, x + 1, F, z + 1, "grass_block")
        c.tree(x, G, z, 6, f"minecraft:{kind}_log", f"minecraft:{kind}_leaves")
        for (dx, dz) in ((-1, -1), (1, 1), (-1, 1), (1, -1)):
            c.set(x + dx, G, z + dz, FLOWERS[(x + dx + z + dz) % len(FLOWERS)])
    for (x, z) in ((131, 1), (149, 1), (131, 19), (146, 22), (123, 10 - 6), (123, 16), (157, 4), (157, 16),
                   (134, -7), (146, -7), (134, 27), (146, 27)):
        lamp(c, x, z)
    # chess corner where Estes sits (north-east) and a popcorn kiosk (south-west)
    for (x, z) in ((148, -5), (152, -6)):
        c.set(x, G, z, "smooth_stone")
        c.set(x, G + 1, z, "black_carpet" if x % 4 else "white_carpet")
        c.set(x - 1, G, z, facing("chefinho:banco", "east"))
        c.set(x + 1, G, z, facing("chefinho:banco", "west"))
    npc(c, "estes", 150, G, -4, yaw=0, wander=2, label="Sr. Estes")
    c.fill(126, G, 15, 128, G, 17, "red_concrete")
    c.fill(127, G, 16, 127, G + 2, 16, AIR)
    c.set(127, G, 16, AIR)
    c.set(128, G, 16, "smooth_quartz")
    for (x, z) in ((126, 15), (128, 15), (126, 17), (128, 17)):
        c.fill(x, G + 1, z, x, G + 2, z, "oak_fence")
    for x in range(125, 130):
        for z in range(14, 19):
            c.set(x, G + 3, z, "red_wool" if (x + z) % 2 else "white_wool")
    c.set(127, G + 3, 16, WARM)
    c.set(126, G + 1, 16, "yellow_wool")
    # public milk station
    giant_bottle(c, 152, G, 18, r=3, body=9, name="estacao_leite_cidade")
    c.marker("place", "cidade_praca", 140, G, 17)
    taxi(c, 126, 6, "cidade", "Centro da Cidade", pole=(-2, -2))
    c.marker("text", "placa_cidade", 124, G + 4, 10, text="§l§eCentro da Cidade§r\n§7Praça da Fonte")


def feira(c):
    """Street market stalls on the south avenue (x 118..131, z 36..66) and the parking lot (east)."""
    cols = ("red", "yellow", "lime", "light_blue")
    goods = ("melon_block", "hay_block", "pumpkin", "cake")
    for i, z in enumerate((36, 44, 52, 60)):
        c.fill(124, G, z, 124, G, z + 4, "oak_planks")
        c.fill(125, G, z, 128, G, z, "oak_planks")
        c.fill(125, G, z + 4, 128, G, z + 4, "oak_planks")
        for (x, zz) in ((124, z), (124, z + 4), (129, z), (129, z + 4)):
            c.fill(x, G, zz, x, G + 2, zz, "oak_fence")
        for x in range(123, 131):
            for zz in range(z - 1, z + 6):
                c.set(x, G + 3, zz, (cols[i] if (zz - z) % 2 else "white") + "_wool")
        c.set(124, G + 1, z + 1, goods[i])
        c.set(124, G + 1, z + 3, goods[(i + 1) % 4])
        c.set(126, G + 1, z, goods[(i + 2) % 4])
        c.set(126, G + 3, z + 2, WARM)
    c.fill(118, F, 34, 131, F, 68, "grass_path")
    c.fill(160, F, 20, 212, F, 36, "light_gray_concrete")
    for x in range(164, 212, 6):
        c.fill(x, F, 21, x, F, 26, "white_concrete")
        c.fill(x, F, 30, x, F, 35, "white_concrete")
    car(c, 166, 21, "north", "red")
    car(c, 178, 21, "north", "white")
    car(c, 196, 21, "south", "lime")
    car(c, 172, 30, "south", "yellow")
    car(c, 190, 30, "north", "blue")
    car(c, 202, 30, "south", "purple")


def cidade(c):
    rng = random.Random(33)
    # roads: Rua Templeton widens into the main road; avenue north-south; road on to Puppy Co
    road_x(c, 61, 121, half=4, walk=3)
    road_x(c, 159, 226, half=4, walk=3)
    road_z(c, -80, -9, 140, half=4, walk=3)
    road_z(c, 29, 100, 140, half=4, walk=3)
    for (xa, xb) in ((116, 119), (161, 164)):                 # zebra crossings
        for z in range(6, 15, 2):
            c.fill(xa, F, z, xb, F, z, "white_concrete")
    for (za, zb) in ((-15, -12), (31, 34)):
        for x in range(136, 145, 2):
            c.fill(x, F, za, x, F, zb, "white_concrete")
    for x in range(68, 120, 12):
        lamp(c, x, 5)
        lamp(c, x + 6, 15)
    for x in range(164, 226, 12):
        lamp(c, x, 5)
        lamp(c, x + 6, 15)
    for z in list(range(-76, -12, 12)) + list(range(38, 98, 12)):
        lamp(c, 135, z)
        lamp(c, 145, z + 6)

    praca(c)
    loja_babycorp(c)
    bife_do_ted(c)
    biblioteca(c)
    lavanderia(c)
    torre_escritorios(c)
    bombeiros(c)
    canal8(c)
    apartamentos(c)
    centro_acorn(c)
    sorveteria(c)
    feira(c)

    # parked cars + the Canal 8 van and the fire engine apron
    car(c, 70, 6, "east", "red")
    car(c, 102, 6, "west", "white")
    car(c, 84, 12, "west", "yellow")
    car(c, 108, 12, "east", "lime")
    car(c, 170, 6, "east", "blue")
    car(c, 194, 12, "west", "orange")
    car(c, 136, -34, "north", "purple")
    car(c, 142, -66, "south", "red")
    car(c, 136, 48, "south", "cyan")
    car(c, 142, 82, "north", "white")
    truck(c, 142, -30, "north", "white", "blue", L=8, top="dish")

    # alley between the library and the laundromat: bins, crates and the hidden toy chest
    c.fill(93, F, 18, 97, F, 57, "gravel")
    for (x, z) in ((93, 24), (97, 30), (93, 38)):
        c.fill(x, G, z, x, G, z + 1, "green_concrete")
        c.set(x, G + 1, z, slab("smooth_stone_slab"))
        c.set(x, G + 1, z + 1, slab("smooth_stone_slab"))
    c.fill(93, G, 50, 95, G + 1, 50, "oak_planks")
    c.fill(93, G, 51, 93, G, 52, "oak_planks")
    c.fill(93, G, 57, 97, G + 2, 57, "stone_bricks")
    c.set(96, G, 55, facing("chefinho:bau_brinquedos", "north"))
    c.marker("bau", "cidade", 96, G, 55)
    c.set(97, G, 56, lantern(False))
    c.set(95, G + 2, 18, lantern(True))
    c.fill(93, G + 3, 18, 97, G + 3, 18, slab("stone_brick_slab", top=True))
    c.marker("collect", "chupeta_dourada", 79, G, 61)          # behind the lab wing
    c.fill(76, F, 59, 82, F, 62, "gravel")
    for (x, z) in ((76, 60), (82, 61)):
        c.fill(x, G, z, x, G + 1, z, "oak_planks")

    # greenery in the empty lots
    spots = [(70, -30), (80, -36), (92, -28), (100, -26), (72, -50), (88, -54), (96, -44), (68, -70), (84, -70),
             (180, -30), (190, -40), (204, -30), (184, -56), (200, -60), (210, -48), (180, -72), (196, -76),
             (70, 66), (84, 74), (100, 44), (104, 62), (72, 86), (92, 90), (110, 80), (124, 78), (120, 92),
             (150, 78), (164, 84), (180, 78), (196, 70), (208, 84), (192, 92), (160, 96), (206, 50), (198, 44),
             (208, -8), (212, -20), (64, -14), (63, 44), (176, -8), (166, -6)]
    for i, (x, z) in enumerate(spots):
        kind = ("oak", "birch", "oak", "cherry")[i % 4]
        c.tree(x, G, z, 5 + i % 3, f"minecraft:{kind}_log", f"minecraft:{kind}_leaves")
    flowers(c, [(x, z) for x in range(160, 180) for z in range(-12, 1)], rng, 0.2)
    c.fill(168, G, -4, 169, G, -4, facing("chefinho:banco", "south"))

    # people
    npc(c, "morador", 133, G, 2, yaw=-90, wander=8, label="Dona Neide")
    npc(c, "morador", 146, G, 20, yaw=90, wander=8, label="Seu Antônio")
    npc(c, "morador", 78, G, 4, yaw=0, wander=8)
    npc(c, "morador", 107, G, 16, yaw=180, wander=8, label="Carteiro Beto")
    npc(c, "morador", 146, G, -30, yaw=90, wander=10)
    npc(c, "morador", 134, G, 50, yaw=-90, wander=8, label="Feirante Rosa")
    npc(c, "morador", 186, G, 4, yaw=0, wander=8)
    npc(c, "morador", 130, G, 16, yaw=-90, wander=3, label="Pipoqueiro Juca")
    c.marker("text", "placa_cidade_oeste", 62, G + 4, 10, text="§l§eBem-vindo à Cidade!")


# ------------------------------------------------------------------------------------------ 4. Puppy Co
def puppyco(c):
    """Puppy Co headquarters (x 225..300, z -45..45): fenced forecourt, guard booth, kennel hall,
    factory hall and a three-storey tower with Francis Francis's office on the top floor."""
    RED, WH, GR = "red_nether_brick", "white_concrete", "light_gray_concrete"
    LOGO = "chefinho:bloco_puppyco"
    X1, X2, Z1, Z2 = 227, 299, -44, 44

    # ---- ground, perimeter fence, gate
    c.fill(X1, F, Z1, X2, F, Z2, GR)
    c.fill(X1, F, 6, 249, F, 14, ASPHALT)
    for x in range(X1 + 1, 249, 4):
        c.fill(x, F, 10, x + 1, F, 10, "yellow_concrete")

    def fence(xa, za, xb, zb):
        c.fill(xa, G, za, xb, G, zb, "gray_concrete")
        c.fill(xa, G + 1, za, xb, G + 2, zb, "iron_bars")
    fence(X1, Z1, X2, Z1)
    fence(X1, Z2, X2, Z2)
    fence(X1, Z1, X1, Z2)
    fence(X2, Z1, X2, Z2)
    for x in range(X1, X2 + 1, 8):
        for z in (Z1, Z2):
            c.fill(x, G, z, x, G + 3, z, RED)
            c.set(x, G + 4, z, slab("smooth_quartz_slab"))
    for z in range(Z1, Z2 + 1, 8):
        for x in (X1, X2):
            c.fill(x, G, z, x, G + 3, z, RED)
            c.set(x, G + 4, z, slab("smooth_quartz_slab"))
    c.fill(X1, G, 4, X1 + 1, G + 6, 5, RED)                      # gate pillars and beam with the logo
    c.fill(X1, G, 15, X1 + 1, G + 6, 16, RED)
    c.fill(X1, G, 6, X1, G + 4, 14, AIR)
    c.fill(X1, G + 5, 6, X1, G + 6, 14, WH)
    c.fill(X1, G + 5, 9, X1, G + 6, 11, LOGO)
    c.set(X1, G + 4, 6, lantern(True))
    c.set(X1, G + 4, 14, lantern(True))
    for x in (X1, X1 + 1):
        for z in (4, 5, 15, 16):
            c.set(x, G + 7, z, LIGHT)
    c.marker("place", "puppyco_entrada", 224, G, 10)
    c.marker("text", "placa_puppyco", 226, G + 4, 10, text="§l§cPuppy Co§r\n§7Cuidado com os guardas!")
    taxi(c, 220, 20, "puppyco", "Puppy Co", pole=(2, -2))
    c.fill(219, F, 18, 221, F, 18, SIDEWALK)

    # ---- guard booth just inside the gate
    c.fill(230, F, 17, 234, F, 21, "smooth_stone")
    c.fill(230, G, 17, 234, G + 3, 21, WH)
    c.fill(231, G, 18, 233, G + 3, 20, AIR)
    c.fill(230, G + 4, 17, 234, G + 4, 21, RED)
    c.fill(229, G + 4, 16, 235, G + 4, 16, slab("smooth_quartz_slab"))
    c.fill(232, G, 17, 232, G + 1, 17, AIR)
    c.fill(230, G + 1, 19, 230, G + 2, 19, GLASS)
    c.fill(234, G + 1, 19, 234, G + 2, 19, GLASS)
    c.fill(231, G + 1, 17, 231, G + 2, 17, GLASS)
    c.set(232, G + 4, 19, LIGHT)
    c.set(233, G, 20, "smooth_quartz")
    c.set(233, G + 1, 20, facing("chefinho:computador", "west"))
    c.set(232, G, 20, facing("chefinho:cadeira", "east"))
    for z in (7, 8, 9, 10, 11, 12, 13):                          # raised barrier arm
        c.set(229, G + 4, z, "red_concrete" if z % 2 else WH)
    c.fill(229, G, 14, 229, G + 4, 14, "stone_brick_wall")

    # ---- forecourt: mascot statue, delivery vans, lamps, flag poles
    c.fill(236, G, -4, 240, G, 0, RED)                           # pedestal
    c.fill(236, G + 1, -3, 239, G + 2, -1, "white_wool")         # puppy body
    c.fill(239, G + 3, -3, 240, G + 4, -1, "white_wool")         # head
    c.set(241, G + 3, -2, "black_concrete")                      # nose
    c.set(239, G + 5, -3, "brown_wool")
    c.set(239, G + 5, -1, "brown_wool")
    c.fill(235, G + 2, -2, 235, G + 3, -2, "white_wool")         # tail
    for (x, z) in ((236, -3), (236, -1), (238, -3), (238, -1)):
        c.set(x, G + 1, z, "white_wool")
    c.set(238, G + 2, -4, LOGO)
    for i, z in enumerate((24, 30, 36)):
        truck(c, 232, z, "east", "red", "white", L=8, logo=LOGO)
        c.fill(231, F, z - 2, 241, F, z - 2, WH)
    c.fill(231, F, 40, 241, F, 40, WH)
    for (x, z) in ((230, 2), (246, 2), (246, 18), (238, 22), (230, -10), (246, -10), (230, -40), (246, -40),
                   (238, -26), (246, 40), (230, 42), (262, -40), (282, -40), (262, 44 - 1), (282, 43), (297, 10),
                   (297, -20), (297, 34)):
        lamp(c, x, z)
    for z in (-7, 3):
        c.fill(244, G, z, 244, G + 7, z, "stone_brick_wall")
        c.fill(245, G + 6, z, 246, G + 7, z, "red_wool")

    # ---- puppy training yard (north part of the forecourt)
    c.fill(229, F, -42, 247, F, -14, "grass_block")
    for z in (-18, -24):                                         # jump bars
        c.set(232, G, z, "oak_fence")
        c.set(236, G, z, "oak_fence")
        c.fill(233, G, z, 235, G, z, slab("smooth_quartz_slab"))
    for x in (240, 244):                                         # hoops
        c.fill(x, G, -22, x, G + 3, -20, "red_concrete")
        c.fill(x, G + 1, -21, x, G + 2, -21, AIR)
        c.set(x, G, -21, AIR)
    c.fill(239, G, -32, 245, G + 2, -30, "white_wool")           # tunnel
    c.fill(239, G, -31, 245, G + 1, -31, AIR)
    for i, x in enumerate((231, 236, 241)):                      # dog houses
        c.fill(x, G, -41, x + 2, G + 1, -39, RED)
        c.fill(x + 1, G, -40, x + 1, G + 1, -39, AIR)
        c.fill(x, G + 2, -41, x + 2, G + 2, -39, WH)
        c.set(x + 1, G + 3, -40, WH)
    c.marker("collect", "chupeta_dourada", 237, G, -40)
    c.set(246, G, -36, "bone_block")
    c.set(233, G, -34, "bone_block")
    for (x, z) in ((234, -28), (242, -26), (238, -36), (244, -16)):
        c.marker("enemy", "filhote", x, G, z)
    c.marker("enemy", "guarda_puppyco", 233, G, 8)
    c.marker("enemy", "guarda_puppyco", 242, G, 12)

    # ---- the building (frame: u = z + 22, v = x - 250; front looks west)
    f = Frame(c, 250, -22, "west")
    W, D = 65, 45
    TA, TB = 23, 41                                              # tower between these two walls
    f.fill(0, F, 0, W - 1, F, D - 1, "smooth_stone")
    f.fill(0, G, 0, W - 1, G + 18, D - 1, AIR)
    for (ua, va, ub, vb) in ((0, 0, W - 1, 0), (0, D - 1, W - 1, D - 1), (0, 0, 0, D - 1), (W - 1, 0, W - 1, D - 1)):
        f.fill(ua, G, va, ub, G + 5, vb, GR)
        f.fill(ua, G + 5, va, ub, G + 5, vb, WH)
        f.fill(ua, G + 6, va, ub, G + 7, vb, RED)
    f.fill(1, G + 6, 1, W - 2, G + 6, D - 2, "smooth_stone")
    # tower shell
    for u in (TA, TB):
        f.fill(u, G, 0, u, G + 16, D - 1, RED)
    for v in (0, D - 1):
        f.fill(TA, G, v, TB, G + 16, v, RED)
    f.fill(TA, G + 11, 0, TB, G + 11, D - 1, WH)
    f.fill(TA, G + 6, 0, TB, G + 6, D - 1, WH)
    f.fill(TA + 1, G + 6, 1, TB - 1, G + 6, D - 2, "smooth_stone")
    f.fill(TA + 1, G + 11, 1, TB - 1, G + 11, D - 2, "smooth_stone")
    f.fill(TA, G + 16, 0, TB, G + 16, D - 1, "smooth_stone")
    for (ua, va, ub, vb) in ((TA, 0, TB, 0), (TA, D - 1, TB, D - 1), (TA, 0, TA, D - 1), (TB, 0, TB, D - 1)):
        f.fill(ua, G + 17, va, ub, G + 17, vb, WH)
    # windows: wings (high strip), tower (every floor)
    for a in list(range(2, 21, 3)) + list(range(43, 62, 3)):
        f.fill(a, G + 2, 0, a + 1, G + 3, 0, GLASS)
        f.fill(a, G + 2, D - 1, a + 1, G + 3, D - 1, GLASS)
    for v in range(3, D - 3, 4):
        f.fill(0, G + 2, v, 0, G + 3, v + 1, GLASS)
        f.fill(W - 1, G + 2, v, W - 1, G + 3, v + 1, GLASS)
    for y in (G + 8, G + 13):
        for a in range(25, 39, 3):
            f.fill(a, y, 0, a + 1, y + 1, 0, GLASS)
            f.fill(a, y, D - 1, a + 1, y + 1, D - 1, GLASS)
        for v in range(4, D - 3, 5):
            for u in (TA, TB):
                f.fill(u, y, v, u, y + 1, v + 1, GLASS)
    f.fill(27, G + 13, 0, 37, G + 14, 0, GLASS)                  # panorama window of the boss
    # entrance + logo wall on the facade
    f.fill(31, G, 0, 33, G + 3, 0, AIR)
    f.fill(26, G + 1, 0, 29, G + 3, 0, GLASS)
    f.fill(35, G + 1, 0, 38, G + 3, 0, GLASS)
    f.fill(28, G + 4, 0, 36, G + 6, 0, WH)
    f.fill(29, G + 4, 0, 35, G + 6, 0, LOGO)
    f.fill(30, G + 4, -1, 34, G + 4, -1, slab("smooth_quartz_slab", top=True))
    # paw billboard on the roof
    f.fill(26, G + 18, 2, 38, G + 28, 2, WH)
    pixel(f, 28, G + 27, 2, ["..RR.RR..", "..RR.RR..", "RR.....RR", "RR.RRR.RR", "..RRRRR..", ".RRRRRRR.", "..RR.RR.."],
          {"R": "red_concrete"})
    f.fill(26, G + 17, 2, 26, G + 17, 2, WH)
    f.fill(38, G + 17, 2, 38, G + 17, 2, WH)
    f.fill(27, G + 18, 3, 37, G + 18, 3, LIGHT)
    # chimneys of the factory wing
    for u in (50, 58):
        x, z = f.p(u, 36)
        for y in range(G + 7, G + 17):
            c.cylinder(x, z, y, y, 1, "red_concrete" if (y // 2) % 2 else WH)
        c.fill(x, G + 7, z, x, G + 16, z, "black_concrete")
    # lights: ceiling grid everywhere, pendant lamps (chain + lantern) in the tall ground floor rooms
    for u in range(3, W - 2, 5):
        for v in range(3, D - 2, 5):
            if not TA <= u <= TB:
                f.set(u, G + 6, v, LIGHT)
                f.fill(u, G + 4, v, u, G + 5, v, "iron_chain")
                f.set(u, G + 3, v, lantern(True))
    for u in (26, 32, 38):
        for v in range(3, D - 2, 5):
            f.set(u, G + 6, v, LIGHT)
            if not (u == 38 and v > 24):
                f.fill(u, G + 4, v, u, G + 5, v, "iron_chain")
                f.set(u, G + 3, v, lantern(True))
    for y in (G + 11, G + 16):
        for u in (25, 28, 32, 36, 39):
            for v in range(2, D - 1, 4):
                f.set(u, y, v, LIGHT)

    # ---- lobby (tower ground floor, v 1..22)
    f.fill(TA + 1, F, 1, TB - 1, F, 22, WH)
    for u in range(TA + 1, TB):
        for v in range(1, 23):
            if (u + v) % 2 == 0:
                f.set(u, F, v, GR)
    f.fill(TA + 1, G, 23, TB - 1, G + 5, 23, RED)
    f.fill(35, G, 23, 36, G + 2, 23, AIR)
    f.fill(29, G, 12, 35, G, 12, "smooth_quartz")                # reception desk
    f.fill(29, G, 13, 29, G, 14, "smooth_quartz")
    f.fill(35, G, 13, 35, G, 14, "smooth_quartz")
    f.set(32, G + 1, 12, f.fc("chefinho:computador", "b"))
    f.set(32, G, 13, f.fc("chefinho:cadeira", "f"))
    f.fill(28, G, 17, 36, G + 4, 17, WH)                         # logo wall behind the reception
    f.fill(30, G + 1, 17, 34, G + 3, 17, LOGO)
    f.fill(28, G, 17, 28, G + 4, 17, RED)
    f.fill(36, G, 17, 36, G + 4, 17, RED)
    for v in (3, 4, 5, 6):
        f.seat(25, G, v, "r", "quartz_stairs")
        f.seat(39, G, v, "l", "quartz_stairs")
    for (u, v) in ((25, 1), (39, 1), (25, 8), (39, 8), (25, 21), (30, 21)):
        x, z = f.p(u, v)
        plant(c, x, G, z, "oak_leaves")
    f.fill(31, G, 2, 33, G, 9, "red_carpet")
    f.fill(TA, G, 10, TA, G + 2, 11, AIR)                        # doors to the kennel / factory halls
    f.fill(TB, G, 10, TB, G + 2, 11, AIR)
    f.marker("enemy", "guarda_puppyco", 28, G, 6)
    f.marker("enemy", "guarda_puppyco", 37, G, 15)

    # ---- back of the tower, ground floor: storage room (u 24..31) and stair hall (u 33..40)
    f.fill(32, G, 24, 32, G + 5, 43, RED)
    f.fill(32, G, 26, 32, G + 2, 27, AIR)
    for (u, v, h) in ((24, 30, 2), (25, 30, 1), (24, 36, 3), (25, 36, 2), (26, 36, 1), (30, 40, 2), (31, 40, 1),
                      (24, 42, 2), (27, 43, 1), (28, 43, 3), (29, 43, 2), (31, 33, 2), (31, 34, 1)):
        f.fill(u, G, v, u, G + h - 1, v, "oak_planks" if (u + v) % 3 else "hay_block")
    f.fill(24, G, 26, 24, G + 2, 28, "iron_block")
    f.set(25, G, 43, f.fc("chefinho:bau_brinquedos", "f"))
    f.marker("bau", "puppyco", 25, G, 43)
    f.fill(26, G, 41, 26, G + 1, 42, "oak_planks")
    # stairs: ground -> 2nd floor (7 steps towards the back) and 2nd -> 3rd (5 steps back to the front)
    for i in range(7):
        f.fill(39, G + i, 28 + i, 40, G + i, 28 + i, f.st("stone_brick_stairs", "b"))
        if i:
            f.fill(39, G, 28 + i, 40, G + i - 1, 28 + i, "stone_bricks")
    f.fill(39, G + 6, 28, 40, G + 6, 33, AIR)
    f.fill(38, G + 7, 28, 38, G + 7, 33, "iron_bars")
    f.fill(39, G + 7, 27, 40, G + 7, 27, "iron_bars")
    for i in range(5):
        f.fill(36, G + 7 + i, 34 - i, 37, G + 7 + i, 34 - i, f.st("stone_brick_stairs", "f"))
        if i:
            f.fill(36, G + 7, 34 - i, 37, G + 6 + i, 34 - i, "stone_bricks")
    f.fill(36, G + 11, 31, 37, G + 11, 34, AIR)
    for u in (35, 38):
        f.fill(u, G + 12, 31, u, G + 12, 34, "iron_bars")
    f.fill(36, G + 12, 35, 37, G + 12, 35, "iron_bars")

    # ---- 2nd floor: corridor (u 31..33) with four offices, break room at the back
    y2 = G + 7
    f.fill(TA + 1, y2, 23, TB - 1, y2 + 3, 23, RED)
    f.fill(31, y2, 23, 33, y2 + 2, 23, AIR)
    for u in (30, 34):
        f.fill(u, y2, 1, u, y2 + 3, 22, WH)
        for v in (5, 16):
            f.fill(u, y2, v, u, y2 + 2, v, AIR)
    for u1, u2 in ((24, 29), (35, 40)):
        f.fill(u1, y2, 11, u2, y2 + 3, 11, WH)
        for v0 in (2, 13):
            ud = u1 + 1 if u1 == 24 else u2 - 1
            f.fill(ud, y2, v0 + 2, ud, y2, v0 + 4, "smooth_quartz")
            f.set(ud, y2 + 1, v0 + 3, f.fc("chefinho:computador", "r" if u1 == 24 else "l"))
            f.set(ud + (1 if u1 == 24 else -1), y2, v0 + 3, f.fc("chefinho:cadeira", "l" if u1 == 24 else "r"))
            f.fill(u1, y2, v0 + 7, u1 + 1, y2 + 1, v0 + 7, "bookshelf") if u1 == 24 else f.fill(
                u2 - 1, y2, v0 + 7, u2, y2 + 1, v0 + 7, "bookshelf")
            x, z = f.p(u1 if u1 == 24 else u2, v0 - 1 + (0 if v0 == 2 else 0))
            plant(c, x, y2, z, "oak_leaves")
    f.fill(31, y2, 1, 33, y2, 1, f.fc("chefinho:banco", "b"))
    f.fill(24, y2, 30, 26, y2, 31, slab("oak_slab", top=True))   # break room
    for u in (24, 25, 26):
        f.seat(u, y2, 29, "b", "quartz_stairs")
        f.seat(u, y2, 32, "f", "quartz_stairs")
    f.fill(24, y2, 42, 27, y2, 43, "smooth_quartz")
    f.set(24, y2 + 1, 43, f.fc("chefinho:galao_leite", "f"))
    f.fill(28, y2, 43, 28, y2 + 1, 43, "iron_block")
    f.marker("enemy", "guarda_puppyco", 32, y2, 12)

    # ---- 3rd floor: Eugene's ante-room (v 22..43) and the office of Francis Francis (v 1..20)
    y3 = G + 12
    f.fill(TA + 1, y3, 21, TB - 1, y3 + 3, 21, RED)
    f.fill(31, y3, 21, 33, y3 + 2, 21, AIR)
    f.fill(TA + 1, y3 - 1, 1, TB - 1, y3 - 1, 20, "dark_oak_planks")
    f.fill(30, y3 - 1, 2, 34, y3 - 1, 19, "red_concrete")
    f.fill(29, y3, 6, 35, y3, 6, "dark_oak_planks")              # the boss desk
    f.set(32, y3 + 1, 6, f.fc("chefinho:computador", "f"))
    f.set(32, y3, 5, f.fc("chefinho:cadeira", "b"))
    f.set(29, y3 + 1, 6, lantern(False))
    f.set(35, y3 + 1, 6, lantern(False))
    f.set(24, y3, 4, f.fc("chefinho:arquivo", "r"))              # the cabinet with the secret documents
    f.set(24, y3, 3, f.fc("chefinho:arquivo", "r"))
    f.set(24, y3, 5, f.fc("chefinho:arquivo", "r"))
    f.marker("place", "puppyco_documentos", 24, y3, 4)
    f.fill(24, y3 + 1, 3, 24, y3 + 1, 5, slab("dark_oak_slab", top=True))
    f.fill(40, y3, 3, 40, y3 + 2, 8, "bookshelf")
    f.fill(40, y3, 12, 40, y3, 14, "gold_block")                 # trophies
    f.set(40, y3 + 1, 13, LOGO)
    f.fill(24, y3 + 1, 12, 24, y3 + 2, 15, LOGO)                 # portraits
    f.fill(25, y3, 17, 27, y3, 19, "red_wool")                   # bed of the boss' favourite puppy
    f.fill(26, y3, 18, 26, y3, 18, "white_wool")
    for u in (37, 38, 39):
        f.seat(u, y3, 19, "f", "quartz_stairs")
    x, z = f.p(24, 1)
    plant(c, x, y3, z, "oak_leaves")
    x, z = f.p(40, 1)
    plant(c, x, y3, z, "oak_leaves")
    f.marker("place", "puppyco_sala_francis", 32, y3, 17)
    f.npc("francis", 32, y3, 9, "b", wander=2, label="Francis Francis")
    f.fill(24, y3, 26, 26, y3, 26, "smooth_quartz")              # Eugene's desk + waiting bench
    f.set(25, y3 + 1, 26, f.fc("chefinho:computador", "b"))
    f.fill(24, y3, 36, 24, y3, 39, f.fc("chefinho:banco", "r"))
    f.fill(28, y3 - 1, 22, 34, y3 - 1, 43, "red_concrete")
    x, z = f.p(40, 42)
    plant(c, x, y3, z, "oak_leaves")
    f.npc("eugene", 32, y3, 25, "b", wander=3, label="Eugene Francis")
    f.marker("enemy", "guarda_puppyco", 30, y3, 38)

    # ---- kennel hall (u 1..22): central aisle (u 10..13) with pens on both sides
    f.fill(1, F, 1, TA - 1, F, D - 2, WH)
    f.fill(10, F, 1, 13, F, D - 2, GR)
    for (ua, ub, ug) in ((1, 9, 9), (14, 22, 14)):
        for v in list(range(2, D - 2, 5)):
            if ua == 14 and 7 <= v <= 12:
                continue
            f.fill(ua, G, v, ub, G + 1, v, "iron_bars")
        for v in range(2, D - 2):
            if ua == 14 and 8 <= v <= 11:
                continue
            f.fill(ug, G, v, ug, G + 1, v, "iron_bars")
            if v % 5 == 4:
                f.fill(ug, G, v, ug, G + 1, v, AIR)                # pen door
                um = ua + 2 if ua == 1 else ub - 2
                f.fill(um, G, v, um + 1, G, v, "red_carpet")
                f.set(ua + 5 if ua == 1 else ub - 5, G, v + 1, "bone_block")
                f.set(ua if ua == 1 else ub, G, v - 1, "hay_block")
    f.fill(14, G, 7, 22, G + 1, 7, "iron_bars")
    f.fill(14, G, 12, 22, G + 1, 12, "iron_bars")
    f.fill(15, F, 8, 22, F, 11, GR)
    for v in (6, 20, 30, 40):
        f.marker("enemy", "filhote", 11 + (v // 10) % 2 * 2, G, v)
    f.marker("collect", "chupeta_dourada", 3, G, 40)
    f.marker("text", "placa_canil", 12, G + 3, 10, text="§l§cCanil§r\n§7Filhotes em treinamento")

    # ---- factory hall (u 42..63): two conveyor lines with machines, crates and a control desk
    f.fill(TB + 1, F, 1, W - 2, F, D - 2, "gray_concrete")
    f.fill(TB + 1, F, 9, W - 2, F, 12, "yellow_concrete")
    f.fill(TB + 1, F, 10, W - 2, F, 11, "gray_concrete")
    for i, u in enumerate((48, 57)):
        f.fill(u, G, 15, u, G, 39, "smooth_stone")
        f.fill(u, G + 1, 15, u, G + 1, 39, "black_carpet")
        for v in range(16, 39, 3):
            f.set(u, G + 1, v, ("bone_block", "red_wool", "white_wool")[(v + i) % 3])
        f.fill(u - 1, G, 22, u + 1, G + 3, 26, "iron_block")     # machine
        f.fill(u, G + 1, 22, u, G + 1, 26, AIR)
        f.fill(u - 1, G + 2, 23, u + 1, G + 2, 25, "red_concrete")
        f.set(u - 1, G + 2, 24, GLASS)
        f.set(u + 1, G + 2, 24, GLASS)
        f.set(u, G + 4, 24, "polished_blackstone")
        f.set(u, G + 5, 24, "polished_blackstone")
        f.set(u, G + 1, 24, LIGHT)
        f.fill(u - 1, G, 40, u + 1, G + 1, 42, "oak_planks")     # crates at the end of the line
        f.set(u, G + 2, 41, "oak_planks")
    f.fill(52, G, 4, 54, G, 4, "smooth_quartz")                  # control desk
    f.set(53, G + 1, 4, f.fc("chefinho:computador", "b"))
    f.set(53, G, 5, f.fc("chefinho:cadeira", "f"))
    for (u, v, h) in ((62, 3, 2), (63, 3, 3), (63, 4, 1), (43, 40, 2), (43, 41, 3), (44, 42, 1), (62, 20, 2),
                      (63, 21, 1)):
        f.fill(u, G, v, u, G + h - 1, v, "oak_planks" if (u + v) % 2 else "hay_block")
    f.marker("collect", "chupeta_dourada", 63, G, 30) if False else None
    f.marker("text", "placa_fabrica", 52, G + 3, 12, text="§l§cFábrica§r\n§7Linha de montagem")
    # glowing floor tiles along the aisles
    for v in range(3, D - 2, 4):
        f.set(11, F, v, LIGHT)
        f.set(12, F, v + 2, LIGHT)
        for u in (4, 19, 44, 52, 53, 61):
            if f.get(u, G, v) in (None, AIR):
                f.set(u, F, v, LIGHT)
    for (u, v) in ((26, 3), (38, 3), (26, 10), (38, 10), (26, 20), (38, 20), (32, 15), (28, 33), (28, 38), (35, 26),
                   (35, 38), (37, 41), (30, 26)):
        f.set(u, F, v, LIGHT)
    return f


# -------------------------------------------------------------------------------- 5. Area de aventuras
def trail(pts, cells, w=1):
    """Collect the cells of a poly-line trail (half width w) into the set `cells`."""
    for (xa, za), (xb, zb) in zip(pts, pts[1:]):
        n = max(abs(xb - xa), abs(zb - za), 1)
        for i in range(n + 1):
            x = round(xa + (xb - xa) * i / n)
            z = round(za + (zb - za) * i / n)
            for dx in range(-w, w + 1):
                for dz in range(-w, w + 1):
                    if abs(dx) + abs(dz) <= w + (1 if w > 1 else 0):
                        cells.add((x + dx, z + dz))


def labirinto(c, x0, z0, rng):
    """Hedge maze, 31x31 blocks (10x10 cells, corridors 2 wide), toy chest in the central clearing."""
    N = 10
    walls = {(a, b) for a in range(31) for b in range(31) if a % 3 == 0 or b % 3 == 0}
    seen = {(4, 4)}
    stack = [(4, 4)]
    while stack:
        i, j = stack[-1]
        nb = [(i + di, j + dj) for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1))
              if 0 <= i + di < N and 0 <= j + dj < N and (i + di, j + dj) not in seen]
        if not nb:
            stack.pop()
            continue
        ni, nj = rng.choice(nb)
        if ni != i:
            a = 3 * max(i, ni)
            walls -= {(a, 3 * j + 1), (a, 3 * j + 2)}
        else:
            b = 3 * max(j, nj)
            walls -= {(3 * i + 1, b), (3 * i + 2, b)}
        seen.add((ni, nj))
        stack.append((ni, nj))
    walls -= {(a, b) for a in range(13, 18) for b in range(13, 18)}        # central clearing
    walls -= {(16, 0), (17, 0)}                                             # entrance (north side)
    walls -= {(13, 30), (14, 30)}                                           # back exit (south side)
    for (a, b) in walls:
        c.fill(x0 + a, G, z0 + b, x0 + a, G + 2, z0 + b, "oak_leaves")
        if a % 6 == 0 and b % 6 == 0:
            c.set(x0 + a, G + 2, z0 + b, WARM)
        elif a % 3 == 0 and b % 3 == 0 and (a + b) % 4 == 2:
            c.set(x0 + a, G + 2, z0 + b, "azalea_leaves_flowered")
    for a in range(1, 30):
        for b in range(1, 30):
            if (a, b) not in walls:
                c.set(x0 + a, F, z0 + b, "grass_path" if (a + b) % 7 else "coarse_dirt")
    cx, cz = x0 + 15, z0 + 15
    c.fill(cx - 2, F, cz - 2, cx + 2, F, cz + 2, "smooth_sandstone")
    c.set(cx, F, cz, WARM)
    c.set(cx, G, cz - 1, facing("chefinho:bau_brinquedos", "south"))
    c.marker("bau", "labirinto", cx, G, cz - 1)
    for (dx, dz) in ((-2, -2), (2, -2), (-2, 2), (2, 2)):
        trail_lamp(c, cx + dx, cz + dz)
    c.marker("place", "labirinto_centro", cx, G, cz + 1)
    c.marker("text", "placa_labirinto_centro", cx, G + 2, cz, text="§l§aCentro do Labirinto")
    c.marker("collect", "chupeta_dourada", x0 + 28, G, z0 + 28)
    for (a, b) in ((16, -1), (17, -1), (13, 31), (14, 31)):
        c.set(x0 + a, F, z0 + b, "grass_path")
    for a in (15, 18):
        c.fill(x0 + a, G, z0 - 1, x0 + a, G + 3, z0 - 1, log("oak_log"))
    c.fill(x0 + 15, G + 4, z0 - 1, x0 + 18, G + 4, z0 - 1, log("oak_log", "x"))
    c.set(x0 + 16, G + 3, z0 - 1, lantern(True))
    c.marker("text", "placa_labirinto", x0 + 16, G + 5, z0 - 1, text="§l§aLabirinto§r\n§7Ache o baú no centro!")


def ruinas(c, rng):
    """Ruins of the old toy factory: x -204..-174, z 44..70."""
    xa, xb, za, zb = -204, -174, 44, 70
    mats = ["stone_bricks", "stone_bricks", "mossy_stone_bricks", "cracked_stone_bricks", "cobblestone"]
    for x in range(xa, xb + 1):
        for z in range(za, zb + 1):
            r = rng.random()
            c.set(x, F, z, "cobblestone" if r < 0.3 else "mossy_cobblestone" if r < 0.5 else "gravel" if r < 0.65
                  else "stone_bricks" if r < 0.8 else "grass_block")

    def wall(x1, z1, x2, z2, base, amp, gaps=()):
        n = max(abs(x2 - x1), abs(z2 - z1))
        for i in range(n + 1):
            x = x1 + (x2 - x1) * i // max(n, 1)
            z = z1 + (z2 - z1) * i // max(n, 1)
            if any(a <= i <= b for a, b in gaps):
                continue
            h = max(1, int(round(base + amp * math.sin(i * 0.55 + x1) + rng.uniform(-0.8, 0.8))))
            for y in range(G, G + h):
                if G + 1 <= y <= G + 2 and i % 5 in (2, 3) and h >= 4:
                    continue                                    # empty window frames
                c.set(x, y, z, rng.choice(mats))
    wall(xa, za, xb, za, 3.5, 1.8, gaps=((14, 17),))            # north wall with the entrance
    wall(xa, zb, xb, zb, 3.0, 2.0, gaps=((22, 24),))
    wall(xa, za, xa, zb, 3.5, 1.5)
    wall(xb, za, xb, zb, 2.5, 2.0, gaps=((9, 11),))
    wall(-188, za + 1, -188, zb - 1, 3.0, 1.5, gaps=((5, 7), (17, 19)))
    # broken chimney
    c.fill(-203, G, 45, -201, G + 9, 47, "brick_block")
    c.fill(-202, G, 46, -202, G + 9, 46, AIR)
    for (x, y, z) in ((-203, G + 9, 45), (-201, G + 9, 45), (-201, G + 8, 45), (-203, G + 9, 47), (-201, G + 9, 47),
                      (-201, G + 8, 47), (-201, G + 7, 47)):
        c.set(x, y, z, AIR)
    for (x, z) in ((-200, 49), (-199, 47), (-198, 50)):
        c.set(x, G, z, "brick_block")
    # rusty conveyor, old machine, forgotten toys
    c.fill(-200, G, 56, -191, G, 56, "smooth_stone")
    for x in range(-200, -190, 2):
        c.set(x, G + 1, 56, "black_carpet")
    c.fill(-197, G, 60, -194, G + 2, 62, "iron_block")
    c.fill(-196, G + 1, 60, -195, G + 1, 60, AIR)
    c.set(-196, G + 3, 61, "polished_blackstone")
    for (x, z) in ((-199, 52), (-193, 58), (-190, 66), (-201, 66), (-184, 50), (-178, 62)):
        c.set(x, G, z, "chefinho:blocos_montar")
    c.set(-193, G + 1, 58, "chefinho:blocos_montar")
    for (x, z) in ((-203, 68), (-189, 45), (-175, 69), (-187, 69)):
        c.fill(x, G, z, x, G + 1, z, "web")
    for (x, z) in ((-198, 65), (-192, 48), (-182, 66), (-180, 47), (-195, 53)):
        c.set(x, G, z, "moss_carpet")
    # the old office (east part) keeps a piece of roof; the clue lies inside
    c.fill(-186, G, 54, -176, G + 3, 54, "stone_bricks")
    c.fill(-186, G, 62, -176, G + 3, 62, "mossy_stone_bricks")
    c.fill(-182, G, 54, -181, G + 2, 54, AIR)
    c.fill(-187, G + 4, 53, -175, G + 4, 63, slab("spruce_slab"))
    for (x, z) in ((-187, 53), (-186, 53), (-175, 63), (-176, 63), (-180, 58), (-181, 59), (-177, 55)):
        c.set(x, G + 4, z, AIR)
    c.fill(-186, G, 55, -186, G + 2, 61, "bookshelf")
    c.fill(-180, G, 60, -178, G, 60, "spruce_planks")
    c.set(-179, G + 1, 60, lantern(False))
    c.set(-183, G + 3, 58, lantern(True))
    c.set(-178, G + 3, 56, lantern(True))
    c.set(-184, F, 60, WARM)
    c.set(-179, G, 57, "chefinho:pista")
    c.marker("pista", "pista_2", -179, G, 57)
    trail_lamp(c, -190, 50)
    trail_lamp(c, -198, 68)
    trail_lamp(c, -182, 67)
    c.marker("text", "placa_ruinas", -188, G + 4, 43, text="§l§7Ruínas da Fábrica de Brinquedos")
    c.marker("enemy", "gatinho", -196, G, 51)
    c.marker("enemy", "filhote", -192, G, 66)


def casas_na_arvore(c):
    """Tree-house course: five giant trees with platforms at different heights, rope bridges and ladders."""
    trees = {"A": (-150, -36, 5), "B": (-166, -46, 7), "C": (-184, -38, 10), "D": (-176, -62, 8), "E": (-152, -60, 4)}

    def big_tree(x, z, deck):
        top = G + deck + 7
        c.fill(x, G, z, x + 1, top, z + 1, log("oak_log"))
        for (dx, dz) in ((-1, 0), (2, 1), (0, 2), (1, -1)):       # roots
            c.set(x + dx, G, z + dz, log("oak_log"))
        for dx in range(-5, 7):
            for dz in range(-5, 7):
                for dy in range(-2, 4):
                    d = (dx - 0.5) ** 2 + (dz - 0.5) ** 2 + (dy * 1.5) ** 2
                    if d <= 27 and c.get(x + dx, top + dy, z + dz) is None:
                        c.set(x + dx, top + dy, z + dz, "oak_leaves")
        y = G + deck                                             # deck block level
        for dx in range(-4, 6):
            for dz in range(-4, 6):
                d = (dx - 0.5) ** 2 + (dz - 0.5) ** 2
                if d <= 16.5 and not (0 <= dx <= 1 and 0 <= dz <= 1):
                    c.set(x + dx, y, z + dz, "spruce_planks")
                    if d > 10:
                        c.set(x + dx, y + 1, z + dz, "oak_fence")
        c.set(x + 2, y + 1, z, lantern(False))
        c.set(x - 1, y + 1, z + 1, lantern(False))

    def bridge(a, b):
        (xa, za, da), (xb, zb, db) = trees[a], trees[b]
        xa, za, xb, zb = xa + 0.5, za + 0.5, xb + 0.5, zb + 0.5
        L = math.hypot(xb - xa, zb - za)
        ux, uz = (xb - xa) / L, (zb - za) / L
        n = int(L * 2)
        for i in range(n + 1):
            t = i / n
            d = t * L
            if d < 3.0 or d > L - 3.0:
                continue
            h = da + (db - da) * (d - 3.0) / (L - 6.0)
            for off in (-0.5, 0.5):
                x = int(math.floor(xa + ux * d - uz * off))
                z = int(math.floor(za + uz * d + ux * off))
                yb = G + int(math.floor(h + 1e-6))
                top = (h - math.floor(h + 1e-6)) >= 0.5
                for yy in (yb, yb + 1, yb + 2):
                    if c.get(x, yy, z) in ("minecraft:oak_fence", "minecraft:oak_leaves"):
                        c.set(x, yy, z, AIR)
                if c.get(x, yb, z) != "minecraft:spruce_planks":
                    c.set(x, yb, z, slab("spruce_slab", top=top))

    for (x, z, d) in trees.values():
        big_tree(x, z, d)
    for a, b in (("A", "B"), ("B", "C"), ("C", "D"), ("D", "E")):
        bridge(a, b)
    # ladders: tree A (from the ground), tree E (from the ground), tree C up to the crow's nest
    for key in ("A", "E"):
        x, z, d = trees[key]
        c.fill(x, G, z + 2, x, G + d, z + 2, ladder("south"))
        c.set(x, G + d + 1, z + 3, AIR)
    x, z, d = trees["C"]
    y = G + d + 5                                                # crow's nest above the main deck
    for dx in range(-2, 4):
        for dz in range(-2, 4):
            if not (0 <= dx <= 1 and 0 <= dz <= 1):
                c.set(x + dx, y, z + dz, "spruce_planks")
                if dx in (-2, 3) or dz in (-2, 3):
                    c.set(x + dx, y + 1, z + dz, "oak_fence")
                    c.set(x + dx, y + 2, z + dz, AIR)
                else:
                    c.fill(x + dx, y + 1, z + dz, x + dx, y + 2, z + dz, AIR)
    c.fill(x, G + d + 1, z + 2, x, y, z + 2, ladder("south"))
    c.set(x - 1, y + 1, z, lantern(False))
    c.marker("collect", "chupeta_dourada", x + 2, y + 1, z + 1)
    # the club house on tree D
    x, z, d = trees["D"]
    y = G + d
    c.fill(x - 3, y + 1, z - 3, x + 4, y + 3, z - 3, "spruce_planks")
    c.fill(x - 3, y + 1, z - 3, x - 3, y + 3, z + 1, "spruce_planks")
    c.fill(x - 3, y + 4, z - 4, x + 4, y + 4, z + 1, slab("dark_oak_slab"))
    c.fill(x - 1, y + 2, z - 3, x, y + 2, z - 3, AIR)
    c.set(x - 2, y + 1, z - 2, "chefinho:blocos_montar")
    c.set(x + 3, y + 1, z - 2, facing("chefinho:banco", "south"))
    c.set(x + 2, y + 3, z - 2, lantern(True))
    c.marker("text", "placa_arvores", -150, G + 3, -30, text="§l§2Casas na Árvore§r\n§7Suba e atravesse as pontes!")
    return trees


def morro(c, rng):
    """Rocky hill (~10 high) around (-196, 4) with a cave room that keeps the golden dust chest."""
    cx, cz, R, H = -196, 4, 17, 10
    hmap = {}
    for x in range(cx - R, cx + R + 1):
        for z in range(cz - R, cz + R + 1):
            d = math.hypot(x - cx, z - cz) / R
            if d >= 1:
                continue
            h = int(round(H * (1 - d ** 1.5) + 0.45 * math.sin(x * 0.9) * math.cos(z * 0.8)))
            if h <= 0:
                continue
            hmap[(x, z)] = h
            c.fill(x, G, z, x, G + h - 1, z, "stone")
            r = rng.random()
            c.set(x, G + h - 1, z, "stone" if r < 0.35 else "andesite" if r < 0.7 else "cobblestone" if r < 0.85
                  else "mossy_cobblestone")
            c.set(x, F, z, "stone")
    # tunnel from the east + treasure room
    c.fill(-190, G, 3, cx + R, G + 2, 5, AIR)
    c.fill(-202, G, -2, -191, G + 3, 10, AIR)
    c.fill(-202, F, -2, -178, F, 10, "stone")
    for x in range(-190, cx + R + 1):
        for z in (2, 6):
            if (x, z) not in hmap or hmap[(x, z)] < 3:
                c.fill(x, G, z, x, G + 2, z, "cobblestone")
        if (x, 4) not in hmap or hmap[(x, 4)] < 4:
            c.fill(x, G + 3, 2, x, G + 3, 6, "cobblestone")
    for (x, z) in ((-180, 2), (-180, 6)):
        c.set(x, G + 3, z, "cobblestone")
        c.set(x + 1, G + 2, z, lantern(False)) if False else None
    c.set(-179, G + 2, 3, lantern(True))
    c.set(-179, G + 2, 5, lantern(True))
    for x in (-184, -188):
        c.set(x, G + 3, 4, WARM)
    for (x, y, z, b) in ((-203, G + 1, 1, "gold_ore"), (-203, G + 2, 6, "gold_ore"), (-196, G + 4, 0, WARM),
                         (-199, G + 4, 6, WARM), (-193, G + 4, 7, WARM), (-196, G + 2, -3, "gold_ore"),
                         (-194, G + 1, 11, "gold_ore"), (-200, G + 2, 11, "raw_gold_block"), (-203, G, 4, "raw_gold_block"),
                         (-203, G + 1, 4, "raw_gold_block"), (-203, G + 2, 3, "gold_ore"), (-198, G + 3, -3, "gold_ore")):
        c.set(x, y, z, b)
    c.fill(-202, G, 3, -202, G, 5, "smooth_sandstone")
    c.set(-202, G, 2, "raw_gold_block")
    c.set(-202, G, 6, "raw_gold_block")
    c.set(-202, G + 1, 2, lantern(False))
    c.set(-202, G + 1, 6, lantern(False))
    c.set(-201, G, 4, facing("chefinho:bau_brinquedos", "east"))
    c.marker("bau", "po_de_ouro", -201, G, 4)
    c.set(-202, G + 1, 4, "gold_block")
    for (x, z) in ((-193, -1), (-192, 9), (-199, -1)):
        c.set(x, G, z, "raw_gold_block")
        c.set(x, G + 1, z, lantern(False))
    for (x, z) in ((-196, 4), (-193, 4), (-199, 9), (-197, -1)):
        c.set(x, F, z, WARM)
    c.marker("place", "tesouro_po_de_ouro", -198, G, 4)
    c.marker("text", "placa_caverna", -178, G + 4, 4, text="§l§6Caverna do Pó de Ouro")
    # summit: flag and a collectible
    top = G + hmap[(cx, cz)]
    c.fill(cx, top, cz, cx, top + 4, cz, "oak_fence")
    c.fill(cx + 1, top + 3, cz, cx + 2, top + 4, cz, "yellow_wool")
    c.marker("collect", "chupeta_dourada", cx - 1, G + hmap[(cx - 1, cz + 1)], cz + 1)
    c.set(cx + 1, G + hmap[(cx + 1, cz - 1)], cz - 1, lantern(False))
    return hmap


def toca_bootsy(c):
    """Bootsy Calico's lair: a giant cat-shaped house (x -154..-138, z 72..88), face looking north."""
    xa, xb, za, zb = -154, -138, 72, 88
    Y, O, WHT, BLK, PNK = "yellow_concrete", "orange_concrete", "white_concrete", "black_concrete", "pink_concrete"
    top = G + 10
    c.fill(xa, F, za, xb, F, zb, O)
    for x in range(xa, xb + 1):
        if (x - xa) % 4 < 2:
            c.fill(x, F, za, x, F, zb, Y)
    c.fill(xa, G, za, xb, top, zb, AIR)
    for y in range(G, top + 1):
        col = O if (y - G) % 4 == 3 else Y
        c.walls(xa, y, za, xb, y, zb, col)
    c.fill(xa, top, za, xb, top, zb, Y)
    for (x1, y1, x2, y2) in ((xa, G, xa + 3, G + 2), (xb - 4, G + 6, xb, G + 9)):          # calico patches
        c.fill(x1, y1, zb, x2, y2, zb, WHT)
    c.fill(xa, G + 4, 78, xa, G + 7, 83, BLK)
    c.fill(xb, G + 1, 75, xb, G + 4, 79, WHT)
    c.fill(xb, G + 5, 82, xb, G + 8, 86, O)
    # ears
    for x0 in (xa, xb - 4):
        for i, (w0, w1) in enumerate(((0, 4), (0, 4), (1, 3), (1, 3), (2, 2))):
            c.fill(x0 + w0, top + 1 + i, za, x0 + w1, top + 1 + i, za + 2, O)
        c.fill(x0 + 1, top + 1, za, x0 + 3, top + 2, za, PNK)
        c.set(x0 + 2, top + 3, za, PNK)
    # face: glowing eyes, nose, mouth (= the door), whiskers, cheeks
    for x0 in (xa + 3, xb - 5):
        c.fill(x0, G + 6, za, x0 + 2, G + 7, za, "verdant_froglight")
        c.fill(x0 + 1, G + 6, za, x0 + 1, G + 7, za, BLK)
    c.fill(-147, G + 4, za, -145, G + 4, za, PNK)
    c.set(-146, G + 3, za, PNK)
    c.fill(-147, G, za, -145, G + 2, za, AIR)
    c.fill(-150, G + 2, za, -148, G + 4, za, WHT)
    c.fill(-144, G + 2, za, -142, G + 4, za, WHT)
    for y in (G + 3, G + 4):
        for i in (1, 2, 3):
            c.set(-150 - i, y, za - 1, ("end_rod", {"facing_direction": 4}))
            c.set(-142 + i, y, za - 1, ("end_rod", {"facing_direction": 5}))
    # paws and tail
    for x0 in (-152, -142):
        c.fill(x0, G, za - 2, x0 + 2, G, za - 1, WHT)
    for i, (y, z) in enumerate(((G + 2, zb + 1), (G + 2, zb + 2), (G + 2, zb + 3), (G + 3, zb + 4), (G + 4, zb + 4),
                                (G + 5, zb + 4), (G + 6, zb + 4), (G + 7, zb + 4), (G + 8, zb + 3), (G + 9, zb + 3),
                                (G + 10, zb + 2))):
        c.set(-146, y, z, O if i % 3 else WHT)
        c.set(-145, y, z, O if i % 3 else WHT)
    # windows on the sides
    for z in (76, 84):
        c.fill(xa, G + 1, z, xa, G + 2, z + 1, "lime_stained_glass")
        c.fill(xb, G + 1, z, xb, G + 2, z + 1, "lime_stained_glass")
    # ---- inside: one tall room
    for (x, z) in ((-150, 76), (-142, 76), (-150, 84), (-142, 84), (-146, 80)):
        c.set(x, top, z, WARM)
    for z in (74, 80, 86):                                           # glowing spots in the walls
        c.set(xa, G + 3, z, WARM)
        c.set(xb, G + 3, z, WARM)
    for x in (-151, -141):
        c.set(x, G + 3, zb, WARM)
    c.fill(-146, G + 7, 80, -146, G + 9, 80, "iron_chain")           # chandelier
    c.fill(-147, G + 6, 79, -145, G + 6, 81, WARM)
    for (x, z) in ((-153, 73), (-139, 73), (-153, 87), (-139, 87)):
        c.set(x, G, z, WARM)
        c.set(x, G + 1, z, "orange_carpet")
    c.fill(-148, G, 85, -144, G, 87, O)                              # throne on a dais
    c.fill(-147, G + 1, 87, -145, G + 3, 87, "magenta_wool")
    c.set(-146, G + 1, 86, stairs("quartz_stairs", "south"))
    c.set(-147, G + 1, 86, "magenta_wool")
    c.set(-145, G + 1, 86, "magenta_wool")
    c.sphere(-151, G + 2, 84, 2, "magenta_wool")                     # giant ball of yarn
    c.fill(-141, G, 81, -141, G + 6, 81, log("oak_log"))             # cat tree
    for (y, x1, z1, x2, z2) in ((G + 2, -142, 80, -140, 82), (G + 4, -141, 80, -139, 81), (G + 6, -142, 81, -140, 82)):
        c.fill(x1, y, z1, x2, y, z2, slab("spruce_slab", top=True))
    c.fill(-141, G, 81, -141, G + 6, 81, log("oak_log"))
    c.set(-141, G + 7, 81, "white_wool")
    c.fill(-153, G, 76, -152, G, 79, "smooth_quartz")                # evil-plan desk + stolen milk
    c.set(-153, G + 1, 77, facing("chefinho:computador", "east"))
    c.set(-151, G, 77, facing("chefinho:cadeira", "west"))
    c.set(-153, G + 1, 79, facing("chefinho:galao_leite", "east"))
    c.fill(-140, G, 74, -139, G, 75, slab("smooth_stone_slab"))      # litter box and bowls
    c.set(-140, G, 77, "white_carpet")
    c.set(-139, G, 77, "light_blue_carpet")
    for (x, z, col) in ((-150, 74, "pink"), (-143, 85, "light_blue"), (-152, 81, "lime")):   # cat beds
        c.set(x, G, z, col + "_wool")
        c.set(x + 1, G, z, col + "_carpet")
    c.fill(-147, G, 74, -145, G, 78, "magenta_carpet")
    c.set(-146, G, 78, "bone_block")
    npc(c, "bootsy", -146, G, 82, yaw=180, wander=2, label="Bootsy Calico")
    c.marker("place", "toca_bootsy", -146, G, 68)
    c.marker("text", "placa_bootsy", -146, G + 5, 70, text="§l§6Toca do Bootsy Calico§r\n§7Miau... entre se tiver coragem!")
    for (x, z) in ((-150, 68), (-142, 67), (-158, 74), (-134, 76), (-158, 86), (-134, 88), (-150, 94), (-141, 93)):
        c.marker("enemy", "gatinho", x, G, z)
    trail_lamp(c, -149, 70)
    trail_lamp(c, -143, 70)
    trail_lamp(c, -157, 80)
    trail_lamp(c, -135, 82)


def aventura(c):
    """Adventure area west of the neighbourhood: x -220..-80, z -80..100."""
    rng = random.Random(55)
    # ---- trails
    cells = set()
    hub = (-140, 10)
    trail([(-88, 10), (-112, 10), hub], cells, 1)
    trail([hub, (-148, -8), (-150, -28)], cells, 1)                        # to the tree houses
    trail([hub, (-160, 6), (-177, 4)], cells, 1)                           # to the cave
    trail([hub, (-160, 26), (-182, 36), (-188, 43)], cells, 1)             # to the ruins
    trail([hub, (-144, 40), (-146, 69)], cells, 1)                         # to Bootsy's lair
    trail([(-112, 10), (-111, 29)], cells, 1)                              # to the maze
    trail([(-114, 61), (-116, 68), (-132, 72), (-144, 69)], cells, 1)      # maze back exit -> Bootsy
    trail([(-150, -62), (-152, -72), (-180, -74), (-196, -60), (-200, -30), (-198, -14)], cells, 1)  # north loop
    for d in disc(hub[0], hub[1], 6):
        cells.add(d)
    for (x, z) in cells:
        if c.get(x, F, z) is None:
            c.set(x, F, z, "grass_path" if (x * 7 + z * 13) % 11 else "coarse_dirt")
    # hub clearing: log benches round a glowing "camp fire", sign post
    c.set(hub[0], F, hub[1], WARM)
    for (dx, dz) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        c.set(hub[0] + dx, G, hub[1] + dz, slab("cobblestone_slab"))
    c.fill(hub[0] - 4, G, hub[1] - 2, hub[0] - 4, G, hub[1] + 2, log("oak_log", "z"))
    c.fill(hub[0] - 2, G, hub[1] + 4, hub[0] + 2, G, hub[1] + 4, log("oak_log", "x"))
    c.fill(hub[0] + 4, G, hub[1] - 6, hub[0] + 4, G + 2, hub[1] - 6, log("oak_log"))
    c.set(hub[0] + 4, G + 3, hub[1] - 6, lantern(False))
    c.marker("text", "placa_trilhas", hub[0] + 4, G + 4, hub[1] - 6,
             text="§l§2Trilhas§r\n§7Norte: casas na árvore · Oeste: caverna\n§7Sul: toca do Bootsy · Leste: labirinto")
    # entrance arch
    for z in (7, 13):
        c.fill(-84, G, z, -84, G + 4, z, log("oak_log"))
    c.fill(-84, G + 5, 7, -84, G + 5, 13, log("oak_log", "z"))
    c.set(-84, G + 4, 8, lantern(True))
    c.set(-84, G + 4, 12, lantern(True))
    c.marker("place", "aventura_entrada", -87, G, 10)
    c.marker("text", "placa_aventura", -84, G + 6, 10, text="§l§2Área de Aventuras§r\n§7Labirinto, ruínas, caverna e mais!")
    taxi(c, -83, 16, "aventura", "Área de Aventuras", pole=(-2, 2))
    c.fill(-84, F, 12, -82, F, 14, "grass_path")

    # ---- set pieces
    labirinto(c, -128, 30, rng)
    ruinas(c, rng)
    trees = casas_na_arvore(c)
    hmap = morro(c, rng)
    toca_bootsy(c)

    # ---- forest
    boxes = [(-131, 26, -95, 64), (-207, 41, -171, 73), (-214, -14, -177, 22), (-160, 64, -132, 96),
             (-148, 2, -132, 18), (-90, 4, -80, 20)]
    for (x, z, d) in trees.values():
        boxes.append((x - 7, z - 7, x + 8, z + 8))
    near = set()
    for (x, z) in cells:
        for dx in range(-3, 4):
            for dz in range(-3, 4):
                near.add((x + dx, z + dz))

    def free(x, z, m=0):
        if (x, z) in near:
            return False
        return not any(x1 - m <= x <= x2 + m and z1 - m <= z <= z2 + m for (x1, z1, x2, z2) in boxes)
    placed = []
    tries = 0
    while len(placed) < 190 and tries < 6000:
        tries += 1
        x, z = rng.randint(-217, -84), rng.randint(-77, 97)
        if not free(x, z, 2) or any((x - px) ** 2 + (z - pz) ** 2 < 49 for px, pz in placed):
            continue
        placed.append((x, z))
        r = rng.random()
        if z < -18:
            kind = "spruce" if r < 0.55 else "oak" if r < 0.85 else "birch"
        elif z > 50 or (x > -135 and z > 20):
            kind = "cherry" if r < 0.4 else "birch" if r < 0.7 else "oak"
        else:
            kind = "oak" if r < 0.5 else "birch" if r < 0.8 else "spruce"
        c.tree(x, G, z, rng.randint(5, 8) if kind != "cherry" else rng.randint(5, 6),
               f"minecraft:{kind}_log", f"minecraft:{kind}_leaves")
    # undergrowth: flowers, ferns, mushrooms, boulders, fallen logs
    for _ in range(900):
        x, z = rng.randint(-218, -82), rng.randint(-78, 98)
        if not free(x, z, 1) or c.get(x, G, z) is not None or c.get(x, F, z) is not None:
            continue
        r = rng.random()
        c.set(x, G, z, "short_grass" if r < 0.45 else "fern" if r < 0.6 else rng.choice(FLOWERS) if r < 0.92
              else "brown_mushroom" if r < 0.96 else "red_mushroom")
    for _ in range(26):
        x, z = rng.randint(-215, -86), rng.randint(-75, 95)
        if not free(x, z, 3) or any((x - px) ** 2 + (z - pz) ** 2 < 16 for px, pz in placed):
            continue
        if rng.random() < 0.6:
            c.set(x, G, z, "mossy_cobblestone")
            c.set(x + 1, G, z, "cobblestone")
            c.set(x, G, z + 1, "andesite")
            c.set(x, G + 1, z, "cobblestone" if rng.random() < 0.5 else "moss_carpet")
        else:
            c.fill(x, G, z, x + 2, G, z, log("oak_log", "x"))
            c.set(x + 1, G + 1, z, "moss_carpet")
    # lamps along the trails
    done = []
    for (x, z) in sorted(cells):
        if (x * 3 + z * 5) % 9 or any((x - px) ** 2 + (z - pz) ** 2 < 100 for px, pz in done):
            continue
        for (dx, dz) in ((2, 0), (-2, 0), (0, 2), (0, -2)):
            p = (x + dx, z + dz)
            if p not in cells and c.get(p[0], G, p[1]) is None and c.get(p[0], F, p[1]) is None:
                trail_lamp(c, p[0], p[1])
                done.append(p)
                break
    # ---- creatures of the forest
    for (x, z) in ((-120, -20), (-170, -14), (-205, -44), (-128, 76)):
        c.marker("enemy", "gatinho", x, G, z)
    for (x, z) in ((-104, -50), (-166, 28), (-212, 30), (-100, 84)):
        c.marker("enemy", "filhote", x, G, z)


# ------------------------------------------------------------------------------------------- validation
def _check_markers(c):
    """Every npc / place / taxi / enemy marker must stand on something with two free blocks above."""
    bad = []
    for m in c.markers:
        if m["kind"] not in ("npc", "place", "taxi", "enemy", "collect"):
            continue
        x, y, z = m["x"], m["y"], m["z"]
        if m["name"] == "puppyco_documentos":
            if c.get(x, y, z) != "chefinho:arquivo":
                bad.append((m["kind"], m["name"], x, y, z, "not at the cabinet"))
            continue
        for yy in ((y, y + 1) if m["kind"] != "collect" else (y,)):
            if c.get(x, yy, z) not in (None, AIR):
                bad.append((m["kind"], m["name"], x, y, z, f"blocked by {c.get(x, yy, z)}"))
        below = c.get(x, y - 1, z)
        if below in (AIR,) or (below is None and y - 1 != F):
            bad.append((m["kind"], m["name"], x, y, z, "nothing below"))
    for m in c.markers:
        if m["kind"] in ("bau", "pista"):
            want = "chefinho:bau_brinquedos" if m["kind"] == "bau" else "chefinho:pista"
            if c.get(m["x"], m["y"], m["z"]) != want:
                bad.append((m["kind"], m["name"], m["x"], m["y"], m["z"], f"expected {want}"))
    assert not bad, "bad markers:\n" + "\n".join(map(str, bad))


def build(c):
    bairro(c)
    parque(c)
    cidade(c)
    puppyco(c)
    aventura(c)
    _check_markers(c)
