"""BABY CORP headquarters: a cloud island in the sky (x, z in 1900..2100, feet level BC = 150).

Layout (north is -z):
  * HQ building  x 1960..2040, z 1925..1979, 4 storeys (feet levels 150/156/162/168, roof 174)
  * esplanade + arrival plaza south of it (portal ring around a giant pacifier at 2000, 2046)
  * milk courtyard with the giant bottle west of the HQ
  * baby training centre east of the HQ
"""
import math
import random

from mc.voxel import AIR, DIRS, OPP, facing, ladder, slab, stairs
from content.common_builds import giant_bottle

BC = 150                                   # feet level of the island
X0, X1, Z0, Z1 = 1960, 2040, 1925, 1979    # HQ outer walls
WX, EX = 1985, 2015                        # inner walls between the wings and the centre
FY = [BC, BC + 6, BC + 12, BC + 18]        # feet level of each storey
ROOF = BC + 24                             # feet level on the roof
ELEV = (2010, 1931)                        # elevator cabin centre (same on every floor)

WC = "minecraft:white_concrete"
LG = "minecraft:light_gray_concrete"
LB = "minecraft:light_blue_concrete"
YC = "minecraft:yellow_concrete"
PK = "minecraft:pink_concrete"
QZ = "minecraft:smooth_quartz"
PIL = ("minecraft:quartz_pillar", {"pillar_axis": "y"})
GLB = "minecraft:light_blue_stained_glass"
PANE = "minecraft:light_blue_stained_glass_pane"
SEA = "minecraft:sea_lantern"
FROG = ("minecraft:pearlescent_froglight", {"pillar_axis": "y"})
ROD = "minecraft:end_rod"
WOOL = "minecraft:white_wool"
SNOW = "minecraft:snow"
GOLD = "minecraft:gold_block"
IRON = "minecraft:iron_block"
BARS = "minecraft:iron_bars"
MOSS = "minecraft:moss_block"
AZA = "minecraft:flowering_azalea"
PLANK = "minecraft:birch_planks"
FENCE = "minecraft:birch_fence"
HAY = "minecraft:hay_block"
SLIME = "minecraft:slime"
ORANGE = "minecraft:orange_terracotta"
BELT = "minecraft:gray_glazed_terracotta"
QST = "minecraft:quartz_stairs"
QSL = "minecraft:smooth_quartz_slab"
LOGO = "chefinho:bloco_babycorp"
TELA = "chefinho:tela"
PC = "chefinho:computador"
CHAIR = "chefinho:cadeira"
BENCH = "chefinho:banco"
TOY = "chefinho:blocos_montar"
GALAO = "chefinho:galao_leite"
FLOWERS = ("minecraft:pink_tulip", "minecraft:white_tulip", "minecraft:cornflower", "minecraft:dandelion")


def carpet(color):
    return f"minecraft:{color}_carpet"


def wool(color):
    return f"minecraft:{color}_wool"


# ------------------------------------------------------------------ markers
def npc(c, name, x, y, z, yaw=0, wander=3, **kw):
    c.marker("npc", name, x, y, z, yaw=yaw, wander=wander, **kw)


def place(c, name, x, y, z, **kw):
    c.marker("place", name, x, y, z, **kw)


def label(c, name, x, y, z, txt):
    c.marker("text", name, x, y, z, text=txt)


# ---------------------------------------------------------------- furniture
def desk(c, x, y, z, d, block=QZ, chair=True):
    """1-high desk with a computer on top; the screen looks toward d, the chair sits on that side."""
    c.set(x, y, z, block)
    c.set(x, y + 1, z, facing(PC, d))
    if chair:
        dx, dz = DIRS[d]
        c.set(x + dx, y, z + dz, facing(CHAIR, OPP[d]))


def plant(c, x, y, z):
    c.set(x, y, z, MOSS)
    c.set(x, y + 1, z, AZA)


def table(c, x1, z1, x2, z2, y):
    c.fill(x1, y, z1, x2, y, z2, slab(QSL, top=True))


def sofa(c, x1, z1, x2, z2, y, d):
    """Row of stairs used as a sofa; the sitter looks toward d."""
    c.fill(x1, y, z1, x2, y, z2, stairs(QST, OPP[d]))


def rug(c, x1, z1, x2, z2, y, color):
    c.fill(x1, y, z1, x2, y, z2, carpet(color))


def checker(c, x1, z1, x2, z2, y, a, b, s=2):
    for x in range(x1, x2 + 1):
        for z in range(z1, z2 + 1):
            c.set(x, y, z, a if ((x // s) + (z // s)) % 2 == 0 else b)


def wall(c, x1, z1, x2, z2, n, block=WC, h=5):
    c.fill(x1, FY[n], z1, x2, FY[n] + h - 1, z2, block)


def doorway(c, x1, z1, x2, z2, n, h=3):
    c.fill(x1, FY[n], z1, x2, FY[n] + h - 1, z2, AIR)


def lamp_post(c, x, z, h=3):
    c.fill(x, BC, z, x, BC + h - 1, z, PIL)
    c.set(x, BC + h, z, FROG)
    c.fill(x, BC + h + 1, z, x, BC + h + 2, z, ROD)


# ------------------------------------------------------------------- island
def _box(x, z, x1, z1, x2, z2, r):
    qx = abs(x - (x1 + x2) / 2) - (x2 - x1) / 2 + r
    qz = abs(z - (z1 + z2) / 2) - (z2 - z1) / 2 + r
    return math.hypot(max(qx, 0), max(qz, 0)) + min(max(qx, qz), 0) - r


def _sdf(x, z):
    return min(_box(x, z, 1954, 1918, 2046, 1986, 8),      # HQ
               _box(x, z, 1930, 1930, 1962, 1970, 8),      # milk courtyard
               _box(x, z, 1940, 1962, 1990, 1990, 6),      # west path
               _box(x, z, 1976, 1980, 2024, 2040, 6),      # esplanade
               math.hypot(x - 2000, z - 2046) - 18,        # arrival plaza
               _box(x, z, 2020, 1978, 2050, 1992, 4),      # east path
               _box(x, z, 2042, 1916, 2093, 1998, 10))     # training centre


def _noise(x, z):
    return (1.6 * math.sin(x * 0.45 + 1.3) * math.sin(z * 0.41 + 0.7) + 1.2 * math.sin((x + z) * 0.21)
            + 0.8 * math.sin((x - z) * 0.33 + 2))


def island(c):
    """Puffy cloud platform, 2-6 blocks thick, with an invisible barrier rail on its rim."""
    cells = {}
    for x in range(1902, 2099):
        for z in range(1902, 2099):
            m = 3 + 0.8 * _noise(x, z) - _sdf(x, z)
            if m >= 0:
                cells[(x, z)] = m
    for (x, z), m in cells.items():
        depth = 2 + min(3, int(m / 3)) + (1 if (x * 7 + z * 13) % 5 == 0 else 0)
        v = math.sin(x * 0.17) * math.cos(z * 0.19) + math.sin((x + 2 * z) * 0.07)
        c.set(x, BC - 1, z, SNOW if v > 0.9 else WOOL if v > 0.1 else WC if v > -0.7 else QZ)
        for k in range(2, depth + 1):
            c.set(x, BC - k, z, SNOW if (k == depth and (x + z) % 3 == 0) else WOOL)
        if any((x + dx, z + dz) not in cells for dx in (-1, 0, 1) for dz in (-1, 0, 1)):
            puff = (x * 3 + z * 5) % 7 < 4           # visible cloud rim under the invisible rail
            if puff:
                c.set(x, BC, z, WOOL)
            c.fill(x, BC + (1 if puff else 0), z, x, BC + (2 if puff else 1), z, "minecraft:barrier")
    rnd = random.Random(150)
    for sx, sy, sz in ((1915, 158, 2012), (2082, 142, 2050), (1918, 144, 1918), (1940, 160, 2070),
                       (2070, 164, 2078), (1925, 139, 1975)):
        for _ in range(4):
            r = rnd.choice((3, 4, 4, 5))
            ox, oz = sx + rnd.randint(-5, 5), sz + rnd.randint(-3, 3)
            for dx in range(-8, 9):
                for dy in range(-3, 4):
                    for dz in range(-5, 6):
                        if (dx / (r * 1.5)) ** 2 + (dy / (r * 0.6)) ** 2 + (dz / r) ** 2 <= 1:
                            c.set(ox + dx, sy + dy, oz + dz, SNOW if dy > 1 else WOOL)
    c.mark_sky(1900, 1900, 2100, 2100)


# -------------------------------------------------------------------- plaza
PADS = ((5, 3), (3, 5), (-3, 5), (-5, 3), (-5, -3), (-3, -5), (3, -5), (5, -3))


def plaza(c):
    y = BC - 1
    # esplanade (defence arena) between the HQ entrance and the arrival platform
    for x in range(1984, 2017):
        for z in range(1980, 2034):
            edge = x in (1984, 2016)
            c.set(x, y, z, LB if edge or abs(x - 2000) <= 1 else LG if (x % 8 == 0 or z % 8 == 4) else QZ)
    for z in range(1988, 2033, 8):
        lamp_post(c, 1984, z)
        lamp_post(c, 2016, z)
    for bx in (1979, 2018):                      # flower beds along both sides
        for z in range(1990, 2031):
            for x in range(bx, bx + 4):
                rim = x in (bx, bx + 3) or z in (1990, 2030)
                c.set(x, y, z, LB if rim else MOSS)
                if not rim:
                    c.set(x, BC, z, AZA if z % 5 == 0 else FLOWERS[(x + z) % 4])
    for x in list(range(1963, 1995, 2)) + list(range(2006, 2039, 2)):   # planters along the facade
        c.set(x, y, 1981, MOSS)
        c.set(x, BC, 1981, AZA if x % 4 == 0 else FLOWERS[x % 3])
    # paths to the milk courtyard (west) and the training centre (east)
    c.fill(1945, y, 1983, 1983, y, 1985, LG)
    c.fill(1945, y, 1966, 1947, y, 1985, LG)
    c.fill(2017, y, 1983, 2050, y, 1985, LG)
    # arrival platform
    ax, az = 2000, 2046
    for dx in range(-13, 14):
        for dz in range(-13, 14):
            r = math.hypot(dx, dz)
            if r <= 12.5:
                c.set(ax + dx, y, az + dz, LB if r > 11.5 else LG if 7.5 < r <= 8.5 else QZ)
    for dx, dz in PADS:
        c.set(ax + dx, y, az + dz, "chefinho:portal")
        ox, oz = (1 if dx > 0 else -1), (1 if dz > 0 else -1)
        c.set(ax + dx + ox, y, az + dz + oz, SEA)
        c.fill(ax + dx + ox, BC, az + dz + oz, ax + dx + ox, BC + 1, az + dz + oz, ROD)
    c.marker("region", "portais_saida", ax - 5, y, az - 5, x2=ax + 5, y2=BC + 2, z2=az + 5)
    for dx, dz in ((10, 4), (4, 10), (-4, 10), (-10, 4), (-10, -4), (-4, -10), (4, -10), (10, -4)):
        lamp_post(c, ax + dx, az + dz, h=4)
    for dx, dz in ((11, 11), (-11, 11), (11, -11), (-11, -11)):         # round flower beds
        c.cylinder(ax + dx, az + dz, y, y, 2, MOSS)
        c.cylinder(ax + dx, az + dz, BC, BC, 1, "minecraft:pink_tulip")
        c.set(ax + dx, BC, az + dz, AZA)
    pacifier(c, ax, az)
    place(c, "babycorp_chegada", ax, BC, az + 7, yaw=180)
    label(c, "chegada", ax, BC + 3, az + 5, "§b§lBABY CORP§r\n§fBem-vindo à sede nas nuvens!")
    place(c, "babycorp_defesa", 2000, BC, 2007)
    for i, (x, z) in enumerate(((1978, 1994), (2022, 1994), (1978, 2024), (2022, 2024), (1990, 2036), (2010, 2036))):
        place(c, f"defesa_spawn_{i + 1}", x, BC, z)
    for x, z, yaw in ((1993, 1983, 0), (2007, 1983, 0), (1992, 2030, 180), (2008, 2030, 180)):
        npc(c, "guarda", x, BC, z, yaw=yaw, wander=8)
    for x, z in ((1990, 1990), (2010, 1998), (1995, 2006), (2006, 2014), (1990, 2022), (2003, 2028)):
        npc(c, "funcionario", x, BC, z, yaw=(x * 37) % 360 - 180, wander=8)


def pacifier(c, ax, az):
    """Giant pacifier monument: pedestal, light-blue shield, yellow ring (south) and nipple (north)."""
    c.cylinder(ax, az, BC, BC, 2, LOGO)
    c.cylinder(ax, az, BC + 1, BC + 1, 2, QZ)
    c.fill(ax, BC + 2, az, ax, BC + 2, az, PIL)
    for dx in range(-5, 6):
        for dy in range(-3, 4):
            v = (dx / 5.4) ** 2 + (dy / 3.4) ** 2
            if v <= 1:
                c.set(ax + dx, BC + 6 + dy, az, WC if v > 0.62 else LB)
    for yy in range(BC + 2, BC + 8):                                    # ring handle
        for dx in range(-3, 4):
            if 2.0 <= math.hypot(dx, yy - (BC + 4.5)) <= 3.1:
                c.set(ax + dx, yy, az - 2, YC)
    c.fill(ax, BC + 6, az - 1, ax, BC + 7, az - 1, YC)
    for dz, full in ((1, False), (2, False), (3, True), (4, True), (5, False)):   # nipple
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                if full or dx == 0 or dy == 0:
                    c.set(ax + dx, BC + 6 + dy, az + dz, ORANGE)
    for dx, dz in ((3, 3), (-3, 3), (3, -3), (-3, -3)):
        c.set(ax + dx, BC - 1, az + dz, SEA)


# ----------------------------------------------------------------- HQ shell
def _facade_col(c, x, z, y, pillar):
    if pillar:
        c.fill(x, y, z, x, y + 4, z, WC)
    else:
        c.fill(x, y, z, x, y + 3, z, GLB)
        c.set(x, y + 4, z, WC)


def hq_shell(c):
    """Floor slabs, curtain-wall facade, inner wing walls, entrance, logo wall, roof slab."""
    for n in range(4):
        y = FY[n]
        c.fill(X0, y - 1, Z0, X1, y - 1, Z1, QZ)
        c.walls(X0, y - 1, Z0, X1, y - 1, Z1, LG)
        for x in range(X0, X1 + 1):
            for z in (Z0, Z1):
                _facade_col(c, x, z, y, (x - X0) % 5 == 0)
        for z in range(Z0 + 1, Z1):
            for x in (X0, X1):
                _facade_col(c, x, z, y, (z - Z0) % 6 == 0)
        wall(c, WX, Z0 + 1, WX, Z1 - 1, n)
        wall(c, EX, Z0 + 1, EX, Z1 - 1, n)
    c.fill(X0, ROOF - 1, Z0, X1, ROOF - 1, Z1, QZ)
    c.walls(X0, ROOF - 1, Z0, X1, ROOF - 1, Z1, LG)
    # main entrance (3 wide x 3 high) with a canopy
    c.fill(1997, BC, Z1, 2003, BC + 4, Z1, QZ)
    c.fill(1999, BC, Z1, 2001, BC + 2, Z1, AIR)
    c.fill(1998, BC + 3, Z1, 2002, BC + 3, Z1, LOGO)
    c.fill(1995, BC + 4, Z1 + 1, 2005, BC + 4, Z1 + 3, LB)
    for x in (1995, 2005):
        c.fill(x, BC, Z1 + 3, x, BC + 3, Z1 + 3, PIL)
    for x in (1997, 2003):
        c.set(x, BC + 4, Z1 + 2, SEA)
    # big logo wall above the entrance (floors 2-3), standing proud of the facade
    c.fill(1989, FY[2], Z1, 2011, FY[3] + 4, Z1, WC)
    c.fill(1989, FY[2], Z1 + 1, 2011, FY[3] + 4, Z1 + 1, LB)
    c.fill(1990, FY[2] + 1, Z1 + 1, 2010, FY[3] + 3, Z1 + 1, LOGO)
    label(c, "hq_entrada", 2000, BC + 3, Z1 + 2, "§b§lBABY CORP§r\n§fEntrada principal")


def hq_core(c):
    """Back corridor core: 3-wide staircase (flights alternate rows), elevator cabins, nooks."""
    ex, ez = ELEV
    for n in range(4):
        y = FY[n]
        east = n % 2 == 0
        za, zb = (1926, 1928) if east else (1930, 1932)
        wall(c, 1997, 1929, 2002, 1929, n)
        wall(c, 1997, 1933, 2002, 1933, n)
        c.fill(1997, y + 5, za, 2002, y + 5, zb, AIR)                # hole in the slab above
        for i in range(6):
            x = 1997 + i if east else 2002 - i
            c.fill(x, y + i, za, x, y + i, zb, stairs(QST, "east" if east else "west"))
            if i:
                c.fill(x, y, za, x, y + i - 1, zb, WC)
        xr = 1997 if east else 2002                                   # rail above the low end
        c.fill(xr, y + 6, za, xr, y + 6, zb, PANE)
        for z in (1929, 1933):                                        # windows in the stair walls
            c.fill(1999, y + 1, z, 2000, y + 2, z, GLB)
        # elevator cabin (3x3x3) in a light-gray shaft, door to the south
        c.fill(ex - 2, y, ez - 2, ex + 2, y + 4, ez + 2, LG)
        c.fill(ex - 1, y, ez - 1, ex + 1, y + 2, ez + 1, AIR)
        c.fill(ex, y, ez + 2, ex, y + 1, ez + 2, AIR)
        c.fill(ex - 1, y - 1, ez - 1, ex + 1, y - 1, ez + 1, LB)
        c.set(ex, y + 3, ez, SEA)
        c.set(ex, y + 2, ez + 2, YC)
        c.set(ex - 1, y + 1, ez - 1, SEA)
        place(c, f"elevador_{n}", ex, y, ez, yaw=0)
        label(c, f"elevador_{n}", ex, y + 2, ez + 3, f"§e§lElevador§r\n§7Andar {n}")
        # nooks: benches, plants, milk dispenser
        for x in range(1988, 1992):
            c.set(x, y, 1926, facing(BENCH, "south"))
        plant(c, 1986, y, 1926)
        plant(c, 1993, y, 1926)
        c.set(1986, y, 1930, QZ)
        c.set(1986, y + 1, 1930, facing(GALAO, "east"))
        plant(c, 2014, y, 1926)
        plant(c, 2006, y, 1926)
        rug(c, 1987, 1934, 2013, 1936, y, "light_blue") if n else None


def hq_lights(c):
    """Sea lanterns in every ceiling on a 4-block grid (skips voids and wall tops)."""
    for n in range(4):
        y = FY[n] + 5
        for x in range(X0 + 2, X1, 4):
            for z in range(Z0 + 2, Z1, 4):
                b = c.get(x, y, z)
                if b in (QZ, WC, LG, LB, YC, PK) and c.get(x, y - 1, z) in (None, AIR):
                    c.set(x, y, z, SEA)


# ------------------------------------------------------------------ floor 0
def hall(c):
    """Reception + 2-storey grand hall with the Love Meter screen (Telao do Amor)."""
    y = FY[0]
    for x in range(1986, 2015):
        for z in range(1938, 1979):
            c.set(x, y - 1, z, SEA if (x % 4 == 2 and z % 4 == 0) else LB if x in (1986, 2014) else
                  WC if ((x // 3) + (z // 3)) % 2 else QZ)
    c.fill(1990, y + 5, 1938, 2010, y + 5, 1961, AIR)                 # atrium void
    # screen wall: 21 x 9 screen in a light-gray frame, doors on both sides (both storeys)
    c.fill(1986, y, 1937, 2014, y + 10, 1937, WC)
    c.fill(1989, y, 1937, 2011, y + 10, 1937, LG)
    c.fill(1990, y + 1, 1937, 2010, y + 9, 1937, TELA)
    for x0 in (1986, 2012):
        c.fill(x0, y, 1937, x0 + 2, y + 2, 1937, AIR)
        c.fill(x0, y + 6, 1937, x0 + 2, y + 8, 1937, AIR)
    c.marker("region", "telao", 1990, y + 1, 1937, x2=2010, y2=y + 9, z2=1937, viewer="south")
    place(c, "babycorp_telao", 2000, y, 1949, yaw=180)
    label(c, "telao", 2000, y + 3, 1952, "§d§lTelão do Amor§r\n§fGrande Salão Corporativo")
    for z in (1943, 1949, 1955, 1961):                                # pillars under the balconies
        for x in (1989, 2011):
            c.fill(x, y, z, x, y + 4, z, PIL)
    for x, d in ((1986, "east"), (2014, "west")):                     # benches under the balconies
        for z in list(range(1940, 1946)) + list(range(1953, 1959)):
            c.set(x, y, z, facing(BENCH, d))
        for z in (1939, 1946, 1952, 1959):
            plant(c, x, y, z)
    for x in (1993, 2007):                                            # logo pedestals
        c.set(x, y, 1958, QZ)
        c.set(x, y + 1, 1958, LOGO)
        c.set(x, y + 2, 1958, ROD)
    # reception
    c.fill(1996, y, 1966, 2004, y, 1966, QZ)
    c.fill(1999, y, 1966, 2001, y, 1966, LOGO)
    c.set(1996, y, 1965, QZ)
    c.set(2004, y, 1965, QZ)
    for x in (1998, 2002):
        c.set(x, y + 1, 1966, facing(PC, "north"))
        c.set(x, y, 1965, facing(CHAIR, "south"))
    npc(c, "funcionario", 2000, y, 1964, yaw=0, wander=0, role="recepcao", label="Recepcionista")
    place(c, "babycorp_recepcao", 2000, y, 1970, yaw=180)
    rug(c, 1999, 1973, 2001, 1978, y, "light_blue")
    label(c, "recepcao", 2000, y + 3, 1968, "§b§lRecepção§r\n§7Fale com a recepcionista")
    for x, d in ((1988, "east"), (2012, "west")):                     # waiting benches
        for z in range(1972, 1977):
            c.set(x, y, z, facing(BENCH, d))
        plant(c, x, y, 1977)
        plant(c, x, y, 1963)


def loja(c):
    """Loja Baby Corp (south-west): three counters with their sellers."""
    y = FY[0]
    wall(c, 1961, 1961, 1984, 1961, 0)
    doorway(c, WX, 1968, WX, 1970, 0)
    checker(c, 1961, 1962, 1984, 1978, y - 1, QZ, LB)
    # equipment counter (north wall)
    c.fill(1964, y, 1965, 1974, y, 1965, QZ)
    c.set(1966, y + 1, 1965, facing(PC, "north"))
    gear = (IRON, "minecraft:smithing_table", "chefinho:alvo", "minecraft:fletching_table")
    for i, x in enumerate(range(1963, 1976)):
        c.set(x, y, 1962, PLANK)
        c.set(x, y + 1, 1962, gear[i % 4])
        c.set(x, y + 2, 1962, slab(QSL))
    npc(c, "funcionario", 1969, y, 1964, yaw=0, wander=1, role="loja_equip", label="Vendedor de Equipamentos")
    # clothes counter (west wall): shelves of coloured wool
    c.fill(1964, y, 1969, 1964, y, 1976, QZ)
    cols = ("pink", "light_blue", "yellow", "lime")
    for z in range(1968, 1978):
        for k in range(3):
            c.set(1961, y + k, z, wool(cols[(z + k) % 4]))
    npc(c, "funcionario", 1962, y, 1972, yaw=-90, wander=1, role="loja_roupas", label="Vendedora de Roupas")
    # bottle counter (south wall)
    c.fill(1970, y, 1975, 1981, y, 1975, QZ)
    for x in (1971, 1974, 1977, 1980):
        c.set(x, y + 1, 1975, facing(GALAO, "north"))
    for x in range(1969, 1983):
        c.set(x, y, 1978, WC)
        c.set(x, y + 1, 1978, ORANGE if x % 2 else LB)
    npc(c, "cientista", 1975, y, 1977, yaw=180, wander=1, role="loja_mamadeiras", label="Doutor das Mamadeiras")
    # display island
    rug(c, 1970, 1968, 1979, 1971, y, "yellow")
    for x in (1972, 1975, 1978):
        c.set(x, y, 1969, TOY if x != 1975 else LOGO)
        c.set(x, y, 1970, QZ)
    plant(c, 1984, y, 1962)
    plant(c, 1984, y, 1978)
    plant(c, 1978, y, 1962)
    place(c, "loja_babycorp_hq", 1982, y, 1969, yaw=90)
    label(c, "loja", 1984, y + 3, 1969, "§e§lLoja Baby Corp§r\n§7Equipamentos, roupas e mamadeiras")


def refeitorio(c):
    """Cafeteria (north-west) with a kitchen counter, high chairs and milk dispensers."""
    y = FY[0]
    checker(c, 1961, 1926, 1984, 1960, y - 1, WC, YC)
    doorway(c, WX, 1948, WX, 1950, 0)
    doorway(c, X0, 1947, X0, 1949, 0)                      # to the milk courtyard
    c.fill(1963, y, 1931, 1982, y, 1931, QZ)               # serving counter
    for x in (1965, 1970, 1975, 1980):
        c.set(x, y + 1, 1931, facing(GALAO, "south"))
    for x in (1967, 1978):
        c.set(x, y + 1, 1931, "minecraft:cake")
    for x in range(1962, 1984):                            # kitchen back wall: fridges and cabinets
        fridge = x % 5 < 2
        c.fill(x, y, 1926, x, y + (2 if fridge else 0), 1926, IRON if fridge else QZ)
        if not fridge and x % 5 == 3:
            c.set(x, y + 1, 1926, "minecraft:melon_block")
    npc(c, "funcionario", 1972, y, 1929, yaw=0, wander=2, role="refeitorio", label="Cozinheiro")
    for tz in (1935, 1940, 1954, 1958):
        for tx in (1964, 1971, 1978):
            table(c, tx, tz, tx + 1, tz, y)
            for x in (tx, tx + 1):
                c.set(x, y, tz - 1, facing("chefinho:cadeirao", "south"))
                c.set(x, y, tz + 1, facing("chefinho:cadeirao", "north"))
    for z in (1944, 1952):
        plant(c, 1961, y, z)
        plant(c, 1984, y, z)
    label(c, "refeitorio", 1984, y + 3, 1949, "§6§lRefeitório§r\n§7Hora da mamadeira!")


def fabrica(c):
    """Bottle factory (east wing): two conveyor belts, filling machines, milk tank, shipping."""
    y = FY[0]
    checker(c, 2016, 1926, 2039, 1978, y - 1, LG, "minecraft:smooth_stone")
    wall(c, 2016, 1961, 2039, 1961, 0)
    doorway(c, 2018, 1961, 2037, 1961, 0, h=4)
    doorway(c, EX, 1948, EX, 1950, 0)
    doorway(c, EX, 1968, EX, 1970, 0)
    doorway(c, X1, 1969, X1, 1971, 0)                      # side door toward the training centre
    c.fill(2041, BC - 1, 1969, 2046, BC - 1, 1985, LG)
    wsg = "minecraft:white_stained_glass"
    for bx in (2021, 2034):
        c.fill(bx - 1, y, 1930, bx + 1, y + 3, 1933, IRON)             # bottle-making machine
        c.set(bx, y + 1, 1933, AIR)
        c.set(bx, y + 2, 1933, SEA)
        c.fill(bx - 1, y + 2, 1931, bx + 1, y + 2, 1931, LB)
        c.fill(bx, y + 4, 1931, bx, y + 4, 1932, wsg)
        for z in range(1933, 1974):                                   # conveyor belt with bottles
            c.set(bx, y, z, BELT)
            if z % 3 == 0:
                c.set(bx, y + 1, z, WC)
                c.set(bx, y + 2, z, ORANGE)
        for z in (1943, 1955, 1967):                                  # filling arches fed by glass pipes
            for x in (bx - 1, bx + 1):
                c.fill(x, y, z, x, y + 3, z, LG)
            c.fill(bx - 1, y + 4, z, bx + 1, y + 4, z, IRON)
            c.set(bx, y + 3, z, wsg)
            c.fill(min(bx, 2027), y + 4, z, max(bx, 2028), y + 4, z, wsg) if z != 1967 else None
        c.fill(bx - 1, y, 1974, bx + 1, y, 1974, PLANK)               # packing table
        c.set(bx, y + 1, 1974, TOY)
    c.cylinder(2027, 1929, y, y + 4, 2, "minecraft:glass")            # milk tank
    c.cylinder(2027, 1929, y, y + 3, 1, WC)
    c.fill(2022, y + 4, 1931, 2033, y + 4, 1931, wsg)                 # pipes tank -> machines
    c.fill(2027, y + 4, 1932, 2028, y + 4, 1955, wsg)                 # main milk pipe under the ceiling
    desk(c, 2027, y, 1947, "south")
    desk(c, 2028, y, 1947, "south", chair=False)
    for x, z in ((2025, 1975), (2028, 1976), (2030, 1975), (2017, 1976), (2038, 1964)):   # crates
        c.fill(x, y, z, x + 1, y, z + 1, PLANK)
        c.set(x, y + 1, z, TOY if x % 2 else PLANK)
    for x, z in ((2027, 1939), (2028, 1958), (2027, 1968)):
        npc(c, "funcionario", x, y, z, yaw=(z * 53) % 360 - 180, wander=4)
    label(c, "fabrica", 2016, y + 3, 1949, "§7§lFábrica de Mamadeiras")


def patio_leite(c):
    """Open-air milk refill courtyard (west of the HQ) with the giant bottle."""
    y = BC
    checker(c, 1936, 1936, 1959, 1964, y - 1, WC, LB)
    for x1, z1, x2, z2 in ((1935, 1935, 1959, 1935), (1935, 1935, 1935, 1965), (1935, 1965, 1959, 1965)):
        c.fill(x1, y - 1, z1, x2, y - 1, z2, LG)
        c.fill(x1, y, z1, x2, y + 1, z2, GLB)
    c.fill(1945, y, 1965, 1947, y + 1, 1965, AIR)                     # south gate
    for x, z in ((1935, 1935), (1935, 1965), (1959, 1935), (1959, 1965), (1944, 1965), (1948, 1965),
                 (1935, 1950), (1947, 1935)):
        lamp_post(c, x, z)
    giant_bottle(c, 1946, y, 1948, r=5, body=16, name="estacao_leite_babycorp")
    for x in range(1953, 1958):
        c.set(x, y, 1937, facing(BENCH, "south"))
        c.set(x, y, 1963, facing(BENCH, "north"))
    for z in (1957, 1960):
        c.set(1937, y, z, QZ)
        c.set(1937, y + 1, z, facing(GALAO, "east"))
    for x, z in ((1937, 1937), (1937, 1963), (1958, 1941), (1958, 1955)):
        plant(c, x, y, z)
    c.marker("collect", "chupeta_dourada", 1946, y, 1940)             # hidden behind the giant bottle
    label(c, "patio_leite", 1946, y + 3, 1966, "§f§lÁrea de Recarga de Leite")



# ------------------------------------------------------------------ floor 1
def descanso(c):
    """Balconies around the atrium + rest area (lounge) above the reception."""
    y = FY[1]
    for x in (1989, 2011):                                  # glass balustrades around the atrium void
        c.fill(x, y, 1938, x, y + 1, 1962, PANE)
    c.fill(1989, y, 1962, 2011, y + 1, 1962, PANE)
    for x in (1986, 2014):
        for z in (1941, 1945, 1956, 1960):
            plant(c, x, y, z)
    for x0 in (1990, 2003):                                 # two sofa islands on coloured rugs
        rug(c, x0, 1967, x0 + 7, 1974, y, "yellow" if x0 < 2000 else "pink")
        sofa(c, x0 + 1, 1966, x0 + 6, 1966, y, "south")
        sofa(c, x0 + 1, 1975, x0 + 6, 1975, y, "north")
        table(c, x0 + 3, 1970, x0 + 4, 1971, y)
        c.set(x0 + 1, y, 1969, TOY)
        c.set(x0 + 6, y, 1972, TOY)
        c.set(x0 + 6, y, 1969, TOY)
    c.fill(1999, y, 1976, 2001, y, 1977, TOY)               # toy block pile by the window
    c.fill(2000, y + 1, 1976, 2000, y + 1, 1977, TOY)
    for x in (1987, 1988, 2012, 2013):
        c.set(x, y, 1978, facing(BENCH, "north"))
    for x, z in ((1986, 1978), (2014, 1978), (1986, 1964), (2014, 1964)):
        plant(c, x, y, z)
    c.set(1998, y, 1964, QZ)
    c.set(1998, y + 1, 1964, facing(GALAO, "south"))
    label(c, "descanso", 2000, y + 3, 1965, "§a§lÁrea de Descanso")


def escritorios(c):
    """Open-plan cubicle farm (north-west) + management/accounting offices (south-west)."""
    y = FY[1]
    doorway(c, WX, 1934, WX, 1936, 1)
    doorway(c, WX, 1948, WX, 1950, 1)
    doorway(c, WX, 1968, WX, 1970, 1)
    wall(c, 1961, 1961, 1984, 1961, 1)
    c.fill(1971, y - 1, 1927, 1975, y - 1, 1959, LB)
    seats = []
    papers = ("yellow", "pink", "light_blue")
    for xs in (1967, 1979):
        c.fill(xs, y, 1927, xs, y, 1959, LB)                           # spine partition
        for k in range(8):
            zc = 1928 + 4 * k
            for side, d in ((-1, "west"), (1, "east")):
                c.fill(xs + side, y, zc - 1, xs + 2 * side, y, zc - 1, LG)   # low side partition
                desk(c, xs + side, y, zc, d)
                c.set(xs + side, y, zc + 1, QZ)
                c.set(xs + side, y + 1, zc + 1, carpet(papers[(k + side) % 3]))
                seats.append((xs + 2 * side, zc, -90 if d == "west" else 90))
        c.fill(xs - 2, y, 1959, xs + 2, y, 1959, LG)
    for i in (1, 6, 19, 28):                                           # babies working at their desks
        x, z, yaw = seats[i]
        npc(c, "funcionario", x, y, z, yaw=yaw, wander=0)
    for x, z in ((1973, 1932), (1973, 1946), (1962, 1940), (1983, 1956)):
        npc(c, "funcionario", x, y, z, yaw=(z * 41) % 360 - 180, wander=5)
    c.fill(1972, y, 1926, 1974, y, 1926, IRON)                         # copier
    c.set(1973, y + 1, 1926, facing(PC, "south"))
    c.set(1961, y, 1926, QZ)
    c.set(1961, y + 1, 1926, facing(GALAO, "south"))
    for x, z in ((1961, 1960), (1973, 1960), (1984, 1960), (1984, 1926)):
        plant(c, x, y, z)
    label(c, "escritorios", 1984, y + 3, 1949, "§b§lEscritórios")
    # management (Hendershot) and accounting (Amal)
    checker(c, 1961, 1962, 1984, 1978, y - 1, QZ, LB, s=3)
    c.fill(1973, y, 1962, 1973, y + 3, 1978, GLB)
    c.fill(1973, y, 1968, 1973, y + 2, 1971, AIR)
    c.fill(1966, y, 1970, 1966, y, 1972, QZ)                           # manager desk
    c.set(1966, y + 1, 1971, facing(PC, "west"))
    c.set(1965, y, 1971, facing(CHAIR, "east"))
    for z in (1970, 1972):
        c.set(1968, y, z, facing(CHAIR, "west"))
    for x in range(1962, 1967):
        c.set(x, y, 1962, facing("chefinho:arquivo", "south"))
    c.fill(1968, y, 1962, 1971, y + 1, 1962, "minecraft:bookshelf")
    c.set(1963, y, 1977, GOLD)
    c.set(1963, y + 1, 1977, LOGO)
    npc(c, "hendershot", 1969, y, 1975, yaw=-90, wander=2)
    for x in (1977, 1981):
        desk(c, x, y, 1964, "south")
    for x in range(1975, 1984):
        c.set(x, y, 1978, facing("chefinho:arquivo", "north"))
    c.fill(1984, y, 1974, 1984, y + 1, 1976, "minecraft:bookshelf")
    npc(c, "amal", 1979, y, 1972, yaw=180, wander=2)
    for x, z in ((1961, 1978), (1972, 1962), (1974, 1962), (1984, 1962)):
        plant(c, x, y, z)
    label(c, "gerencia", 1984, y + 3, 1969, "§b§lGerência e Contabilidade")


def sala_staci(c):
    y = FY[1]
    doorway(c, EX, 1934, EX, 1936, 1)
    wall(c, 2016, 1943, 2039, 1943, 1)
    checker(c, 2016, 1926, 2039, 1942, y - 1, WC, PK)
    c.fill(2020, y - 1, 1930, 2030, y - 1, 1938, wool("pink"))         # training mat
    c.fill(2021, y - 1, 1931, 2029, y - 1, 1937, WC)
    c.fill(2022, y - 1, 1932, 2028, y - 1, 1936, wool("pink"))
    c.fill(2033, y, 1931, 2037, y, 1931, QZ)                           # desk
    c.set(2035, y + 1, 1931, facing(PC, "north"))
    c.set(2035, y, 1930, facing(CHAIR, "south"))
    c.set(2037, y + 1, 1931, carpet("pink"))
    gear = (IRON, "chefinho:alvo", TOY, HAY)
    for i, x in enumerate(range(2018, 2031)):                          # gear shelves (north wall)
        c.set(x, y, 1926, PLANK)
        c.set(x, y + 1, 1926, gear[i % 4])
    for x in (2020, 2024, 2028, 2032):                                 # targets and dummies on display
        c.set(x, y, 1942, HAY)
        c.set(x, y + 1, 1942, "chefinho:alvo")
    for z in (1936, 1939):
        c.set(2037, y, z, FENCE)
        c.set(2037, y + 1, z, HAY)
    sofa(c, 2016, 1939, 2016, 1941, y, "east")
    for x, z in ((2016, 1926), (2039, 1926), (2039, 1942), (2016, 1942)):
        plant(c, x, y, z)
    npc(c, "staci", 2027, y, 1934, yaw=90, wander=3)
    place(c, "sala_staci", 2018, y, 1935, yaw=-90)
    label(c, "sala_staci", 2016, y + 3, 1935, "§d§lSala da Staci§r\n§7Chefe de treinamento")


def sala_jimbo(c):
    y = FY[1]
    doorway(c, EX, 1951, EX, 1953, 1)
    wall(c, 2016, 1961, 2039, 1961, 1)
    checker(c, 2016, 1944, 2039, 1960, y - 1, WC, LB, s=3)
    for x, z in ((2021, 1947), (2034, 1957), (2022, 1958)):            # toy block towers
        c.fill(x, y, z, x + 1, y, z + 1, TOY)
        c.set(x, y + 1, z, TOY)
    table(c, 2029, 1946, 2034, 1946, y)                                # snack table
    for x in (2029, 2031, 2034):
        c.set(x, y + 1, 1946, "minecraft:cake")
    c.set(2032, y + 1, 1946, facing(GALAO, "south"))
    for x in (2030, 2033):
        c.set(x, y, 1947, facing("chefinho:cadeirao", "north"))
    c.fill(2036, y, 1944, 2038, y, 1944, "minecraft:melon_block")
    c.set(2037, y + 1, 1944, "minecraft:melon_block")
    desk(c, 2037, y, 1952, "west")
    rug(c, 2028, 1955, 2032, 1959, y, "yellow")
    sofa(c, 2028, 1960, 2032, 1960, y, "north")
    c.set(2030, y, 1957, TOY)
    for x, z in ((2016, 1944), (2039, 1960), (2016, 1960)):
        plant(c, x, y, z)
    npc(c, "jimbo", 2027, y, 1952, yaw=90, wander=3)
    place(c, "sala_jimbo", 2018, y, 1952, yaw=-90)
    label(c, "sala_jimbo", 2016, y + 3, 1952, "§a§lSala do Jimbo§r\n§7Brinquedos e lanchinhos")


def reunioes(c):
    """Two meeting rooms (south-east): long slab table, chairs, presentation screen."""
    y = FY[1]
    wall(c, 2016, 1970, 2039, 1970, 1)
    for i, zt in enumerate((1965, 1974)):
        doorway(c, EX, zt - 1, EX, zt + 1, 1)
        c.fill(2019, y - 1, zt - 2, 2035, y - 1, zt + 3, LB)
        table(c, 2021, zt, 2032, zt + 1, y)
        for x in range(2021, 2033, 2):
            c.set(x, y, zt - 1, facing(CHAIR, "south"))
            c.set(x, y, zt + 2, facing(CHAIR, "north"))
        c.set(2026, y + 1, zt, LOGO)
        c.fill(2039, y, zt - 1, 2039, y, zt + 2, LG)                   # presentation wall
        c.fill(2039, y + 1, zt - 1, 2039, y + 3, zt + 2, TELA)
        plant(c, 2016, y, zt - 3)
        plant(c, 2016, y, zt + 4)
        label(c, f"reuniao_{i + 1}", 2016, y + 3, zt, f"§b§lSala de Reunião {i + 1}")



# ------------------------------------------------------------------ floor 2
ARQ = "chefinho:arquivo"
BAU = "chefinho:bau_brinquedos"


def lobby2(c):
    """Central lobby of the research floor with a scale model of the cloud island."""
    y = FY[2]
    for z in (1934, 1948):
        doorway(c, WX, z, WX, z + 2, 2)
        doorway(c, EX, z, EX, z + 2, 2)
    wall(c, 1986, 1961, 2014, 1961, 2)
    doorway(c, 1999, 1961, 2001, 1961, 2)
    checker(c, 1986, 1937, 2014, 1960, y - 1, QZ, WC, s=3)
    c.walls(1990, y - 1, 1940, 2010, y - 1, 1958, LB)
    c.fill(1997, y, 1946, 2003, y, 1952, WOOL)                         # model: cloud, HQ, bottle, pacifier
    c.fill(1998, y + 1, 1947, 2001, y + 1, 1948, WC)
    c.fill(1999, y + 2, 1947, 2000, y + 2, 1947, LOGO)
    c.fill(2002, y + 1, 1950, 2002, y + 2, 1950, "minecraft:glass")
    c.set(1999, y + 1, 1951, YC)
    for x, d in ((1986, "east"), (2014, "west")):
        for z in list(range(1939, 1946)) + list(range(1953, 1959)):
            c.set(x, y, z, facing(BENCH, d))
        for z in (1938, 1946, 1952, 1959):
            plant(c, x, y, z)
    for x in (1991, 2009):
        for z in (1941, 1957):
            c.fill(x, y, z, x, y + 2, z, PIL)
            c.set(x, y + 3, z, FROG)


def laboratorios(c):
    y = FY[2]
    wall(c, 1961, 1961, 1984, 1961, 2)
    doorway(c, 1976, 1961, 1978, 1961, 2)                              # lab <-> equipment store
    c.fill(1961, y - 1, 1926, 1984, y - 1, 1960, WC)
    for z in (1933, 1945, 1957):
        c.fill(1961, y - 1, z, 1984, y - 1, z, LB)
    liquids = ("minecraft:lime_stained_glass", "minecraft:magenta_stained_glass", "minecraft:orange_stained_glass")
    for i, x in enumerate((1966, 1972, 1978)):                         # formula machines fed by tubes
        c.set(x, y, 1926, facing("chefinho:maquina_formula", "south"))
        c.fill(x - 1, y, 1926, x - 1, y + 3, 1926, liquids[i])
        c.set(x - 1, y + 4, 1926, IRON)
        c.set(x + 1, y, 1926, IRON)
        c.set(x + 1, y + 1, 1926, facing(PC, "south"))
    for i, z in enumerate(range(1931, 1960, 4)):                       # glass tubes with coloured liquid
        c.set(1961, y, z, IRON)
        c.fill(1961, y + 1, z, 1961, y + 3, z, liquids[i % 3])
        c.set(1961, y + 4, z, SEA)
    for z in (1938, 1944, 1955):                                       # lab benches
        for x0 in (1964, 1976):
            c.fill(x0, y, z, x0 + 5, y, z, QZ)
            c.set(x0 + 1, y + 1, z, facing(PC, "south"))
            c.set(x0 + 1, y, z + 1, facing(CHAIR, "north"))
            c.set(x0 + 3, y + 1, z, liquids[(x0 + z) % 3])
            c.set(x0 + 5, y + 1, z, liquids[(x0 + z + 1) % 3])
    c.cylinder(1972, 1950, y, y + 3, 2, "minecraft:glass")             # reactor
    c.cylinder(1972, 1950, y, y + 2, 1, liquids[0])
    c.set(1972, y + 4, 1950, SEA)
    c.set(1963, y, 1959, "chefinho:pista")
    c.marker("pista", "pista_1", 1963, y, 1959)
    npc(c, "simmons", 1973, y, 1934, yaw=0, wander=3)
    npc(c, "cientista", 1972, y, 1929, yaw=180, wander=3, role="formulas", label="Cientista das Fórmulas")
    npc(c, "cientista", 1967, y, 1948, yaw=-90, wander=3)
    npc(c, "cientista", 1980, y, 1958, yaw=180, wander=3)
    place(c, "laboratorio", 1982, y, 1949, yaw=90)
    plant(c, 1984, y, 1926)
    plant(c, 1984, y, 1960)
    label(c, "laboratorio", 1984, y + 3, 1949, "§a§lLaboratórios§r\n§7Pesquisa e Desenvolvimento")


def deposito(c):
    y = FY[2]
    doorway(c, WX, 1968, WX, 1970, 2)
    c.fill(1961, y - 1, 1962, 1984, y - 1, 1978, LG)
    c.fill(X0, y, 1962, X0, y + 3, 1978, WC)                           # windowless store room
    c.fill(1961, y, Z1, 1984, y + 3, Z1, WC)
    crates = (PLANK, TOY, HAY, IRON, PLANK)
    for i, x in enumerate((1963, 1968, 1973, 1981)):                   # shelf racks with crates
        for z in list(range(1964, 1967)) + list(range(1972, 1978)):
            c.set(x, y, z, crates[(i + z) % 5])
            c.set(x, y + 1, z, crates[(i * 2 + z) % 5])
            c.set(x, y + 2, z, slab(QSL))
    c.fill(1976, y, 1976, 1977, y, 1977, PLANK)
    c.set(1976, y + 1, 1977, TOY)
    c.set(1961, y, 1969, facing(BAU, "east"))
    c.marker("bau", "deposito", 1961, y, 1969)
    label(c, "deposito", 1984, y + 3, 1969, "§7§lDepósito de Equipamentos")


def seguranca(c):
    y = FY[2]
    c.fill(1986, y - 1, 1962, 2014, y - 1, 1978, LG)
    c.fill(1986, y - 1, 1969, 2014, y - 1, 1969, YC)
    c.fill(1991, y, 1978, 2009, y, 1978, LG)                           # monitor wall + console
    c.fill(1992, y + 1, 1978, 2008, y + 4, 1978, TELA)
    c.fill(1996, y, 1974, 2004, y, 1974, QZ)
    for x in (1997, 2000, 2003):
        c.set(x, y + 1, 1974, facing(PC, "north"))
        c.set(x, y, 1973, facing(CHAIR, "south"))
    c.fill(1992, y, 1962, 1992, y + 4, 1967, BARS)                     # holding cell
    c.fill(1986, y, 1967, 1992, y + 4, 1967, BARS)
    c.door(1992, y, 1964, "east", name="minecraft:iron_door")
    c.fill(1986, y, 1962, 1988, y, 1962, facing(BENCH, "south"))
    for x in (1998, 2002):                                             # scanner arch at the entrance
        c.fill(x, y, 1963, x, y + 2, 1963, LG)
    c.fill(1998, y + 3, 1963, 2002, y + 3, 1963, YC)
    for z in list(range(1962, 1967)) + list(range(1973, 1978)):        # lockers
        c.fill(2014, y, z, 2014, y + 1, z, IRON)
    c.fill(EX, y, 1968, EX, y + 4, 1970, BARS)                         # barred security door
    c.fill(EX, y, 1969, EX, y + 1, 1969, AIR)
    npc(c, "guarda", 1995, y, 1970, yaw=180, wander=3)
    npc(c, "guarda", 2008, y, 1966, yaw=90, wander=3)
    place(c, "seguranca", 2000, y, 1966, yaw=0)
    label(c, "seguranca", 2000, y + 3, 1960, "§c§lSetor de Segurança")


def arquivos(c):
    y = FY[2]
    wall(c, 2016, 1961, 2039, 1961, 2)
    c.fill(2016, y - 1, 1962, 2039, y - 1, 1978, LG)
    c.fill(X1, y, 1962, X1, y + 3, 1978, WC)                           # no windows: it is secret
    c.fill(2016, y, Z1, 2039, y + 3, Z1, WC)
    for zr, d in ((1963, "south"), (1966, "north"), (1967, "south"), (1972, "north"), (1973, "south"),
                  (1978, "north")):
        c.fill(2020, y, zr, 2036, y + 1, zr, facing(ARQ, d))
    c.set(2039, y, 1969, facing(BAU, "west"))
    c.marker("bau", "arquivos", 2039, y, 1969)
    c.marker("collect", "chupeta_dourada", 2038, y, 1977)              # behind the last cabinet row
    place(c, "arquivos_secretos", 2018, y, 1969, yaw=-90)
    label(c, "arquivos", 2014, y + 3, 1969, "§8§lArquivos Secretos§r\n§7Acesso restrito")


def bercario(c):
    y = FY[2]
    c.fill(2016, y - 1, 1926, 2039, y - 1, 1960, WC)
    stars = ("yellow", "pink", "light_blue", "lime")
    for k, x in enumerate((2019, 2025, 2031, 2037)):                   # 8 cribs with hanging mobiles
        for j, z in enumerate((1927, 1932)):
            c.set(x, y, z, facing("chefinho:berco", "south"))
            c.set(x, y + 4, z, ("minecraft:iron_chain", {"pillar_axis": "y"}))
            c.set(x, y + 3, z, wool(stars[(k + j) % 4]))
            c.set(x - 2, y, z, QZ)
            c.set(x - 2, y + 1, z, carpet(("pink", "yellow", "light_blue")[(k + j) % 3]))
    rug(c, 2018, 1943, 2026, 1946, y, "pink")
    rug(c, 2029, 1943, 2037, 1946, y, "light_blue")
    rug(c, 2020, 1953, 2035, 1958, y, "yellow")
    for x, z, col in ((2021, 1944, "light_blue"), (2024, 1945, "yellow"), (2031, 1944, "pink"),
                      (2035, 1945, "lime"), (2023, 1955, "pink"), (2032, 1956, "light_blue")):
        c.set(x, y, z, wool(col))                                      # soft play cubes
    for x, z in ((2027, 1955), (2028, 1956), (2033, 1944)):
        c.set(x, y, z, TOY)
    c.set(2027, y + 1, 1955, TOY)
    c.set(2038, y, 1952, QZ)                                           # little slide
    c.set(2038, y, 1953, stairs(QST, "north"))
    table(c, 2037, 1959, 2039, 1959, y)                                # changing table
    c.set(2038, y + 1, 1959, facing(GALAO, "north"))
    desk(c, 2017, y, 1940, "east")                                     # nurse desk
    for x, z in ((2016, 1926), (2016, 1960), (2039, 1941), (2016, 1946)):
        plant(c, x, y, z)
    for x, z in ((2022, 1938), (2030, 1939), (2035, 1937)):
        npc(c, "bebe", x, y, z, yaw=(x * 29) % 360 - 180, wander=2)
    label(c, "bercario", 2016, y + 3, 1949, "§d§lBerçário")



# ------------------------------------------------------- floor 3 (executive)
def portrait(c, x, y, z0, hair, eye, mouth, style):
    """5 x 4 wool pixel-art baby portrait on a golden plinth, hanging in front of a wall."""
    c.fill(x, y, z0, x, y, z0 + 4, GOLD)
    rows = (("HHHHH", "SSHSS", "HSSSH")[style], "SESES", "SSSSS", "SSMSS")
    for r, row in enumerate(rows):
        for k, ch in enumerate(row):
            c.set(x, y + 4 - r, z0 + k, wool({"H": hair, "S": "pink", "E": eye, "M": mouth}[ch]))


def galeria(c):
    """Executive corridor: portrait gallery, trophies, posted guards."""
    y = FY[3]
    doorway(c, WX, 1948, WX, 1950, 3)
    doorway(c, EX, 1940, EX, 1942, 3)
    doorway(c, EX, 1953, EX, 1955, 3)
    checker(c, 1986, 1934, 2014, 1978, y - 1, QZ, WC, s=3)
    c.fill(1998, y - 1, 1938, 2002, y - 1, 1976, LB)
    for x in (1997, 2003):
        c.fill(x, y - 1, 1938, x, y - 1, 1976, YC)
    faces = (("yellow", "black", "yellow", 1), ("brown", "light_blue", "white", 0), ("black", "black", "yellow", 2),
             ("white", "light_blue", "light_blue", 0), ("yellow", "light_blue", "white", 2),
             ("brown", "black", "yellow", 1), ("black", "light_blue", "white", 0), ("lime", "black", "yellow", 1))
    for i, z0 in enumerate((1939, 1954, 1962, 1970)):
        portrait(c, 1986, y, z0, *faces[i])
    for i, z0 in enumerate((1945, 1958, 1965, 1972)):
        portrait(c, 2014, y, z0, *faces[4 + i])
    for z in (1944, 1957, 1968):                                       # golden trophies on the centre line
        c.set(2000, y, z, QZ)
        c.set(2000, y + 1, z, GOLD)
        c.set(2000, y + 2, z, ROD)
    c.fill(1993, y, 1978, 2007, y + 4, 1978, LB)                       # feature wall behind the facade logo
    c.fill(1995, y + 1, 1978, 2005, y + 3, 1978, LOGO)
    for x in (1993, 2007):
        c.fill(x, y, 1978, x, y + 4, 1978, GOLD)
    sofa(c, 1996, 1976, 2004, 1976, y, "north")
    for x, z in ((1987, 1977), (2013, 1977), (1987, 1937), (2013, 1937), (1987, 1952), (2013, 1951)):
        plant(c, x, y, z)
    npc(c, "guarda", 1988, y, 1946, yaw=-90, wander=0)
    npc(c, "guarda", 2012, y, 1957, yaw=90, wander=0)
    label(c, "galeria", 2000, y + 3, 1939, "§6§lAndar Executivo§r\n§7Galeria dos Chefes")


def presidente(c):
    """Office of Mega Fat CEO Baby: the whole west wing, gold everywhere."""
    y = FY[3]
    wall(c, 1961, 1961, 1984, 1961, 3)
    doorway(c, 1968, 1961, 1977, 1961, 3, h=4)
    for x in range(1961, 1985):
        for z in range(1926, 1979):
            c.set(x, y - 1, z, GOLD if (x % 4 == 0 and z % 4 == 0) else WC if (x + z) % 2 else QZ)
    rug(c, 1976, 1948, 1984, 1950, y, "yellow")
    rug(c, 1971, 1936, 1975, 1950, y, "yellow")
    c.fill(1968, y, 1933, 1978, y, 1933, QZ)                           # huge desk
    for x in (1968, 1978):
        c.fill(x, y, 1931, x, y, 1933, GOLD)
    for x in (1971, 1975):
        c.set(x, y + 1, 1933, facing(PC, "north"))
    c.set(1973, y + 1, 1933, LOGO)
    c.set(1973, y, 1931, facing(CHAIR, "south"))                       # golden throne
    c.fill(1972, y, 1930, 1974, y + 2, 1930, GOLD)
    c.set(1973, y + 3, 1930, GOLD)
    for z in (1930, 1938, 1946, 1954, 1966, 1974):                     # gold-capped columns, trophies
        c.set(1961, y, z, GOLD)
        c.fill(1961, y + 1, z, 1961, y + 3, z, PIL)
        c.set(1961, y + 4, z, GOLD)
        if z > 1934:
            c.set(1963, y, z + 4, QZ)
            c.set(1963, y + 1, z + 4, GOLD)
    c.set(1965, y, 1927, QZ)                                           # golden baby statue
    c.fill(1965, y + 1, 1927, 1965, y + 3, 1927, GOLD)
    c.set(1964, y + 2, 1927, GOLD)
    c.set(1966, y + 2, 1927, GOLD)
    for x, z in ((1973, 1941), (1973, 1955), (1973, 1970)):            # chandeliers
        c.fill(x - 1, y + 4, z, x + 1, y + 4, z, GOLD)
        c.fill(x, y + 4, z - 1, x, y + 4, z + 1, GOLD)
        c.set(x, y + 4, z, FROG)
    c.fill(1980, y, 1926, 1983, y + 2, 1926, "minecraft:bookshelf")
    desk(c, 1982, y, 1956, "west")                                     # Magnus' assistant desk
    # private lounge (south)
    rug(c, 1967, 1967, 1978, 1973, y, "yellow")
    sofa(c, 1968, 1966, 1977, 1966, y, "south")
    sofa(c, 1968, 1974, 1977, 1974, y, "north")
    table(c, 1971, 1969, 1974, 1971, y)
    c.set(1972, y + 1, 1970, "minecraft:cake")
    c.set(1973, y + 1, 1970, facing(GALAO, "south"))
    for x in (1962, 1963, 1982, 1983):
        c.fill(x, y, 1962, x, y + 2, 1962, "minecraft:bookshelf")
    for x, z in ((1984, 1962), (1961, 1978), (1984, 1978), (1984, 1946), (1984, 1952), (1961, 1926)):
        plant(c, x, y, z)
    npc(c, "mega_fat", 1975, y, 1931, yaw=0, wander=2)
    npc(c, "magnus", 1980, y, 1941, yaw=180, wander=3)
    place(c, "sala_presidente", 1982, y, 1946, yaw=90)
    label(c, "sala_presidente", 1984, y + 3, 1949, "§6§lSala do Presidente§r\n§eMega Fat CEO Baby")


def conselho(c):
    """Board room (north-east)."""
    y = FY[3]
    wall(c, 2016, 1947, 2039, 1947, 3)
    c.fill(2018, y - 1, 1930, 2037, y - 1, 1940, LB)
    table(c, 2021, 1934, 2034, 1936, y)
    for x in range(2022, 2035, 2):
        c.set(x, y, 1933, facing(CHAIR, "south"))
        c.set(x, y, 1937, facing(CHAIR, "north"))
    c.set(2020, y, 1935, facing(CHAIR, "east"))
    c.set(2027, y + 1, 1935, LOGO)
    c.set(2031, y + 1, 1935, facing(GALAO, "west"))
    c.fill(2039, y, 1932, 2039, y, 1938, LG)
    c.fill(2039, y + 1, 1932, 2039, y + 3, 1938, TELA)
    for x in (2018, 2019, 2020):
        c.set(x, y, 1926, facing(ARQ, "south"))
    for x, z in ((2016, 1926), (2039, 1926), (2039, 1946), (2016, 1946)):
        plant(c, x, y, z)
    label(c, "conselho", 2016, y + 3, 1941, "§6§lSala do Conselho")


def sala_chefinho(c):
    """Boss Baby's corner office (south-east): window walls east and south."""
    y = FY[3]
    checker(c, 2016, 1948, 2039, 1978, y - 1, QZ, LB, s=3)
    c.fill(2029, y, 1971, 2036, y, 1971, QZ)                           # big desk with golden ends
    c.set(2029, y, 1971, GOLD)
    c.fill(2036, y, 1972, 2036, y, 1974, QZ)
    c.set(2036, y, 1974, GOLD)
    c.set(2032, y + 1, 1971, facing(PC, "south"))
    c.set(2034, y + 1, 1971, LOGO)
    c.set(2030, y + 1, 1971, carpet("yellow"))
    c.set(2032, y, 1972, facing(CHAIR, "north"))                       # executive chair
    c.fill(2031, y, 1974, 2033, y + 1, 1974, GOLD)
    for x in (2031, 2034):
        c.set(x, y, 1969, facing(CHAIR, "south"))
    for x in range(2018, 2023):                                        # files and books (north wall)
        c.set(x, y, 1948, facing(ARQ, "south"))
    c.fill(2025, y, 1948, 2030, y + 2, 1948, "minecraft:bookshelf")
    c.set(2033, y, 1948, QZ)
    c.set(2033, y + 1, 1948, facing(GALAO, "south"))
    rug(c, 2019, 1962, 2025, 1970, y, "light_blue")                    # meeting corner
    sofa(c, 2018, 1963, 2018, 1969, y, "east")
    sofa(c, 2020, 1971, 2024, 1971, y, "north")
    table(c, 2021, 1965, 2022, 1967, y)
    c.set(2037, y, 1950, TOY)
    c.fill(2038, y, 1949, 2038, y + 1, 1949, TOY)
    for x, z in ((2039, 1977), (2017, 1977)):                          # golden lamps
        c.set(x, y, z, GOLD)
        c.set(x, y + 1, z, FROG)
    for x, z in ((2016, 1948), (2039, 1948), (2016, 1960), (2028, 1978)):
        plant(c, x, y, z)
    place(c, "sala_chefinho", 2018, y, 1954, yaw=-90)
    label(c, "sala_chefinho", 2016, y + 3, 1954, "§b§lSala do Poderoso Chefinho")


def telhado(c):
    """Roof: parapet, stair hut, stork landing pad, AC units, antenna, garden, logo cube, toy chest."""
    y = ROOF
    c.walls(X0, y, Z0, X1, y, Z1, QZ)
    c.walls(X0, y + 1, Z0, X1, y + 1, Z1, PANE)
    c.walls(1993, y, 1925, 2003, y + 3, 1933, WC)                      # stair hut
    c.fill(1993, y + 4, 1925, 2003, y + 4, 1933, LG)
    c.fill(1993, y, 1930, 1993, y + 2, 1932, AIR)
    c.fill(1996, y + 1, 1933, 2000, y + 2, 1933, GLB)
    c.set(1995, y + 4, 1929, SEA)
    c.set(2001, y + 4, 1927, SEA)
    c.fill(2004, y, 1929, 2004, y + 4, 1929, ladder("east"))
    c.marker("collect", "chupeta_dourada", 1998, y + 5, 1929)          # on top of the stair hut
    label(c, "telhado", 1992, y + 2, 1931, "§7§lTelhado")
    c.cylinder(2022, 1950, y - 1, y - 1, 6, YC)                        # stork landing pad
    c.cylinder(2022, 1950, y - 1, y - 1, 5, LB)
    c.fill(2020, y - 1, 1948, 2020, y - 1, 1952, WC)
    c.fill(2024, y - 1, 1948, 2024, y - 1, 1952, WC)
    c.fill(2020, y - 1, 1950, 2024, y - 1, 1950, WC)
    for x, z in ((1964, 1929), (1970, 1929), (1976, 1929), (2030, 1929)):   # AC units
        c.fill(x, y, z, x + 2, y + 1, z + 1, IRON)
        c.fill(x, y + 2, z, x + 2, y + 2, z + 1, slab(QSL))
    c.fill(2036, y, 1928, 2036, y + 1, 1928, IRON)                     # antenna
    c.fill(2036, y + 2, 1928, 2036, y + 6, 1928, BARS)
    c.fill(2036, y + 7, 1928, 2036, y + 8, 1928, ROD)
    c.fill(1964, y - 1, 1958, 1978, y - 1, 1974, MOSS)                 # roof garden
    for x in range(1964, 1979):
        for z in range(1958, 1975):
            if (x * 7 + z * 3) % 5 == 0:
                c.set(x, y, z, AZA if (x + z) % 3 == 0 else FLOWERS[(x + z) % 3])
    for x in range(1968, 1975):
        c.set(x, y, 1956, facing(BENCH, "south"))
    for cx in (1998,):                                                 # giant logo cube on stilts
        for x in (cx, cx + 4):
            for z in (1972, 1976):
                c.fill(x, y, z, x, y + 1, z, PIL)
        c.fill(cx, y + 2, 1972, cx + 4, y + 6, 1976, LOGO)
        c.set(cx + 2, y + 2, 1974, SEA)
    for x, z in ((X0, Z0), (X1, Z0), (X0, Z1), (X1, Z1), (1980, Z1), (2020, Z1)):
        c.set(x, y + 1, z, FROG)
        c.set(x, y + 2, z, ROD)
    c.set(2037, y, 1976, facing(BAU, "west"))
    c.marker("bau", "babycorp_telhado", 2037, y, 1976)



# ---------------------------------------------------------- training centre
def treino(c):
    """Baby training centre east of the HQ: archery, hammer yard, hook tower, obstacle course."""
    y = BC
    c.fill(2051, y - 1, 1983, 2069, y - 1, 1985, LG)                   # paths
    c.fill(2067, y - 1, 1942, 2069, y - 1, 1985, LG)
    c.fill(2050, y - 1, 1986, 2052, y - 1, 1991, LG)
    for z in (1982, 1986):                                             # entrance arch
        c.fill(2048, y, z, 2048, y + 3, z, PIL)
    c.fill(2048, y + 4, 1982, 2048, y + 4, 1986, LB)
    c.set(2048, y + 4, 1984, LOGO)
    label(c, "treino", 2049, y + 3, 1984, "§c§lCentro de Treinamento de Bebês")
    npc(c, "guarda", 2066, y, 1972, yaw=90, wander=4, role="instrutor", label="Instrutor de Treino")
    # pavilion with benches and milk
    c.fill(2052, y - 1, 1958, 2062, y - 1, 1968, LB)
    for x in (2052, 2062):
        for z in (1958, 1968):
            c.fill(x, y, z, x, y + 3, z, PIL)
    c.fill(2052, y + 4, 1958, 2062, y + 4, 1968, WC)
    c.walls(2052, y + 4, 1958, 2062, y + 4, 1968, LB)
    c.set(2057, y + 4, 1963, SEA)
    for x in range(2054, 2061):
        c.set(x, y, 1959, facing(BENCH, "south"))
    c.set(2053, y, 1963, QZ)
    c.set(2053, y + 1, 1963, facing(GALAO, "east"))
    c.fill(2055, y, 1967, 2059, y, 1967, PLANK)
    c.set(2057, y + 1, 1967, TOY)
    # (a) archery range: shooting line z=1950, targets 8..16 blocks north
    c.fill(2050, y - 1, 1932, 2064, y - 1, 1951, WC)
    c.fill(2050, y - 1, 1950, 2064, y - 1, 1950, YC)
    for i, x in enumerate((2051, 2054, 2057, 2060, 2063)):
        z = 1942 - 2 * i
        c.fill(x, y - 1, z, x, y - 1, 1949, LB)
        c.set(x, y, z, HAY)
        c.set(x, y + 1, z, "chefinho:alvo")
    c.fill(2049, y, 1931, 2065, y + 3, 1931, HAY)                      # backstop
    for x in (2049, 2065):
        c.fill(x, y, 1932, x, y, 1949, FENCE)
        lamp_post(c, x, 1950)
    c.marker("region", "treino_arco_alvos", 2050, y, 1933, x2=2064, y2=y + 2, z2=1943)
    place(c, "treino_arco", 2057, y, 1950, yaw=180)
    label(c, "treino_arco", 2057, y + 3, 1951, "§e§lTiro ao Alvo")
    # (b) hammer yard with 4 training dummies
    c.fill(2074, y - 1, 1950, 2088, y - 1, 1964, LG)
    c.walls(2074, y - 1, 1950, 2088, y - 1, 1964, YC)
    c.walls(2074, y, 1950, 2088, y, 1964, FENCE)
    c.fill(2074, y, 1955, 2074, y, 1959, AIR)
    for x, z in ((2078, 1954), (2084, 1954), (2078, 1960), (2084, 1960)):
        c.fill(x - 1, y - 1, z - 1, x + 1, y - 1, z + 1, wool("pink"))
        c.set(x, y - 1, z, HAY)
        c.marker("dummy", "boneco_treino", x, y, z)
    for x, z in ((2074, 1950), (2088, 1950), (2074, 1964), (2088, 1964)):
        lamp_post(c, x, z)
    place(c, "treino_martelo", 2081, y, 1957, yaw=0)
    label(c, "treino_martelo", 2075, y + 3, 1957, "§6§lPátio do Martelo")
    # (c) grappling-hook tower: ledges 4 blocks apart on alternating sides, ladder inside
    tx, tz = 2080, 1932
    for x in range(tx - 8, tx + 9):                                    # soft landing
        for z in range(tz - 8, tz + 9):
            c.set(x, y - 1, z, SLIME if (x + z) % 2 else HAY)
    c.fill(tx - 2, y, tz - 2, tx + 2, y + 17, tz + 2, WC)
    c.fill(tx - 1, y, tz - 1, tx + 1, y + 16, tz + 1, AIR)
    c.fill(tx - 1, y - 1, tz - 1, tx + 1, y - 1, tz + 1, SLIME)
    for yy in range(y + 3, y + 17, 4):
        c.walls(tx - 2, yy, tz - 2, tx + 2, yy, tz + 2, LB)
        c.set(tx + 2, yy + 1, tz + 2, SEA)
        c.set(tx - 2, yy + 1, tz - 2, SEA)
    c.fill(tx, y, tz - 1, tx, y + 17, tz - 1, ladder("south"))
    c.fill(tx, y, tz + 2, tx, y + 1, tz + 2, AIR)                      # door at the base
    for (ax, az, bx, bz), yy in (((tx - 1, tz + 3, tx + 1, tz + 6), y + 3), ((tx + 3, tz - 1, tx + 6, tz + 1), y + 7),
                                 ((tx - 1, tz - 6, tx + 1, tz - 3), y + 11), ((tx - 6, tz - 1, tx - 3, tz + 1), y + 14)):
        c.fill(ax, yy, az, bx, yy, bz, LB)
        ex, ez = (tx + 7 * ((ax + bx) // 2 - tx > 0) - 7 * ((ax + bx) // 2 - tx < 0),
                  tz + 7 * ((az + bz) // 2 - tz > 0) - 7 * ((az + bz) // 2 - tz < 0))
        c.set(ex - (ex > tx) + (ex < tx), yy, ez - (ez > tz) + (ez < tz), YC)   # yellow tip = hook target
    c.fill(tx - 3, y + 17, tz - 3, tx + 3, y + 17, tz + 3, LB)         # top platform
    c.walls(tx - 3, y + 17, tz - 3, tx + 3, y + 17, tz + 3, YC)
    c.set(tx, y + 17, tz - 1, ladder("south"))
    for dx, dz in ((-3, -3), (3, -3), (-3, 3), (3, 3)):
        c.set(tx + dx, y + 18, tz + dz, FROG)
        c.set(tx + dx, y + 19, tz + dz, ROD)
    place(c, "treino_gancho_base", tx, y, tz + 10, yaw=180)
    place(c, "treino_gancho_topo", tx + 2, y + 18, tz + 1, yaw=0)
    c.marker("collect", "chupeta_dourada", tx - 2, y + 18, tz - 2)     # on top of the tower
    label(c, "treino_gancho", tx, y + 3, tz + 9, "§b§lTorre do Gancho§r\n§7Suba com o gancho, desça pela escada")
    # (d) obstacle course for small babies (west -> east)
    c.fill(2052, y - 1, 1989, 2090, y - 1, 1993, LB)
    for z in (1988, 1994):
        c.fill(2052, y - 1, z, 2090, y - 1, z, WC)
        c.fill(2054, y, z, 2088, y, z, FENCE)
    for x in (2056, 2060, 2064):                                       # low hurdles
        c.fill(x, y, 1989, x, y, 1993, slab(QSL))
    cols = ("lime", "yellow", "pink")
    for i, x in enumerate(range(2068, 2074)):                          # tunnel (2 blocks of headroom)
        for z in (1989, 1993):
            c.fill(x, y, z, x, y + 1, z, wool(cols[i % 3]))
        c.fill(x, y + 2, 1989, x, y + 2, 1993, wool(cols[i % 3]))
        c.set(x, y - 1, 1991, SEA)
    c.fill(2076, y - 1, 1989, 2085, y - 1, 1993, HAY)                  # balance beam over hay
    c.fill(2077, y, 1991, 2084, y, 1991, PLANK)
    c.set(2076, y, 1991, slab(QSL))
    c.set(2085, y, 1991, slab(QSL))
    for z in (1988, 1994):                                             # finish arch
        c.fill(2088, y, z, 2088, y + 3, z, PIL)
    c.fill(2088, y + 4, 1988, 2088, y + 4, 1994, YC)
    place(c, "treino_pista_inicio", 2053, y, 1991, yaw=-90)
    place(c, "treino_pista_fim", 2089, y, 1991, yaw=-90)
    label(c, "treino_pista", 2053, y + 3, 1991, "§a§lPista de Obstáculos")


def verify(c):
    """Every npc/place marker needs 2 free cells and a solid block below (seated NPCs may sit on a chair)."""
    bad = []
    for m in c.markers:
        if m["kind"] not in ("npc", "place") or m["x"] < 1800:
            continue
        x, y, z = m["x"], m["y"], m["z"]
        feet = c.get(x, y, z)
        seated = m["kind"] == "npc" and m.get("wander") == 0 and feet == CHAIR
        if not ((feet in (None, AIR) or seated) and c.get(x, y + 1, z) in (None, AIR)
                and c.get(x, y - 1, z) not in (None, AIR)):
            bad.append((m["kind"], m["name"], x, y, z, feet, c.get(x, y + 1, z), c.get(x, y - 1, z)))
    if bad:
        raise AssertionError("blocked markers: %r" % bad)


def build(c):
    island(c)
    plaza(c)
    hq_shell(c)
    hq_core(c)
    hall(c)
    loja(c)
    refeitorio(c)
    fabrica(c)
    patio_leite(c)
    for f in (descanso, escritorios, sala_staci, sala_jimbo, reunioes,
              lobby2, laboratorios, deposito, seguranca, arquivos, bercario,
              galeria, presidente, conselho, sala_chefinho, telhado, treino):
        f(c)
    hq_lights(c)
    verify(c)
