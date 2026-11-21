"""Voxel canvas used to describe the world builds.

Coordinates are world coordinates (x = east, y = up, z = south).
G is the walking level of the flat world: the grass block is at y = G-1,
the first air block (where feet stand) is y = G.

All block names/states are validated against Mojang's official block metadata
(ref/metadata/vanilladata_modules/mojang-blocks.json) the moment they are placed.
"""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
G = -60  # feet level on the flat world (grass block top is y = -61)

_meta = json.load(open(os.path.join(ROOT, "ref/metadata/vanilladata_modules/mojang-blocks.json")))
PROPS = {p["name"]: [v["value"] for v in p["values"]] for p in _meta["block_properties"]}
PROP_TYPE = {p["name"]: p["type"] for p in _meta["block_properties"]}
VANILLA = {b["name"]: [p["name"] for p in b["properties"]] for b in _meta["data_items"]}

# custom blocks of the add-on: name -> {state: [allowed values]}
CARD = ["north", "south", "east", "west"]
CUSTOM = {
    "chefinho:leite": {},
    "chefinho:galao_leite": {"minecraft:cardinal_direction": CARD},
    "chefinho:computador": {"minecraft:cardinal_direction": CARD},
    "chefinho:cadeira": {"minecraft:cardinal_direction": CARD},
    "chefinho:banco": {"minecraft:cardinal_direction": CARD},
    "chefinho:cadeirao": {"minecraft:cardinal_direction": CARD},
    "chefinho:berco": {"minecraft:cardinal_direction": CARD},
    "chefinho:bloco_babycorp": {},
    "chefinho:bloco_puppyco": {},
    "chefinho:maquina_formula": {"minecraft:cardinal_direction": CARD},
    "chefinho:arquivo": {"minecraft:cardinal_direction": CARD},
    "chefinho:bau_brinquedos": {"minecraft:cardinal_direction": CARD},
    "chefinho:portal": {},
    "chefinho:alvo": {},
    "chefinho:pista": {"minecraft:cardinal_direction": CARD},
    "chefinho:blocos_montar": {},
    "chefinho:tela": {},
    # expansão "Missões Extras"
    "chefinhox:nota_vermelha": {"chefinhox:aceso": [False, True]},
    "chefinhox:nota_azul": {"chefinhox:aceso": [False, True]},
    "chefinhox:nota_verde": {"chefinhox:aceso": [False, True]},
    "chefinhox:nota_amarela": {"chefinhox:aceso": [False, True]},
    "chefinhox:laser": {},
    "chefinhox:trofeu": {"minecraft:cardinal_direction": CARD},
    "chefinhox:prova": {"minecraft:cardinal_direction": CARD},
    "chefinhox:tesouro": {"minecraft:cardinal_direction": CARD},
}

AIR = "minecraft:air"
DIRS = {"north": (0, -1), "south": (0, 1), "east": (1, 0), "west": (-1, 0)}
OPP = {"north": "south", "south": "north", "east": "west", "west": "east"}


def _norm(block):
    """block: 'name' | ('name', {states}) -> (name, tuple(sorted states))."""
    if isinstance(block, str):
        name, st = block, {}
    else:
        name, st = block
    if ":" not in name:
        name = "minecraft:" + name
    if name in CUSTOM:
        allowed = CUSTOM[name]
        for k, v in st.items():
            if k not in allowed or v not in allowed[k]:
                raise ValueError(f"bad state {k}={v!r} for {name}")
        full = {k: st.get(k, vals[0]) for k, vals in allowed.items()}
    elif name in VANILLA:
        keys = VANILLA[name]
        for k, v in st.items():
            if k not in keys:
                raise ValueError(f"block {name} has no state {k!r} (has {keys})")
            if v not in PROPS[k] or type(v) is not type(PROPS[k][0]):
                raise ValueError(f"bad value {v!r} for state {k} of {name}; allowed {PROPS[k]}")
        full = {k: st.get(k, _default(name, k)) for k in keys}
    else:
        raise ValueError(f"unknown block {name!r} (not in Mojang 1.26.60 block list)")
    return (name, tuple(sorted(full.items())))


def _default(name, key):
    if key == "persistent_bit":
        return True  # leaves never decay
    if key == "torch_facing_direction":
        return "top"
    if key == "facing_direction":
        return 1 if name.endswith("end_rod") else 2
    if key == "minecraft:corner":
        return "none" if "none" in PROPS[key] else PROPS[key][0]
    return PROPS[key][0]


# ------------------------------------------------------------ block helpers
def stairs(name, asc, top=False):
    """Stairs. `asc` = direction in which you walk UP the stairs (high side)."""
    return (name, {"weirdo_direction": {"east": 0, "west": 1, "south": 2, "north": 3}[asc], "upside_down_bit": bool(top)})


def slab(name, top=False):
    return (name, {"minecraft:vertical_half": "top" if top else "bottom"})


def log(name, axis="y"):
    return (name, {"pillar_axis": axis})


def ladder(facing):
    """Ladder on a wall; `facing` = direction the ladder looks at (away from its wall)."""
    return ("minecraft:ladder", {"facing_direction": {"north": 2, "south": 3, "west": 4, "east": 5}[facing]})


def lantern(hanging=False):
    return ("minecraft:lantern", {"hanging": bool(hanging)})


def trapdoor(name="minecraft:trapdoor", top=False, open_=False, direction=0):
    return (name, {"direction": direction, "open_bit": bool(open_), "upside_down_bit": bool(top)})


def facing(name, d):
    """Custom add-on block (or vanilla block with minecraft:cardinal_direction) looking toward d."""
    return (name, {"minecraft:cardinal_direction": d})


CONNECTING = ("_pane", "_fence", "iron_bars", "glass_pane")


def _connects(name):
    return name.endswith("glass_pane") or name.endswith("_fence") or name == "minecraft:iron_bars"


def _is_wall(name):
    return name.endswith("_wall") and "wall_post_bit" in VANILLA.get(name, [])


NON_SOLID_HINTS = ("pane", "fence", "bars", "door", "slab", "stairs", "carpet", "torch", "lantern", "ladder", "leaves",
                   "glass", "air", "water", "flower", "grass", "rod", "button", "wall", "trapdoor", "light_block",
                   "dandelion", "poppy", "tulip", "orchid", "allium", "daisy", "cornflower", "fern", "sapling", "snow",
                   "chefinho:")


def _solidish(name):
    if name == "minecraft:grass_block":
        return True
    if name.endswith("glass") or name.endswith("stained_glass"):
        return True
    return not any(h in name for h in NON_SOLID_HINTS)


class Canvas:
    def __init__(self):
        self.blocks = {}      # (x,y,z) -> palette index
        self.palette = []     # [(name, states tuple)]
        self._pidx = {}
        self.markers = []     # dicts
        self.sky_chunks = set()

    # -- palette
    def _p(self, block):
        key = _norm(block)
        i = self._pidx.get(key)
        if i is None:
            i = len(self.palette)
            self.palette.append(key)
            self._pidx[key] = i
        return i

    # -- primitives
    def set(self, x, y, z, block):
        if not -64 <= y <= 319:
            raise ValueError(f"y out of range: {y}")
        self.blocks[(int(x), int(y), int(z))] = self._p(block)

    def get(self, x, y, z):
        i = self.blocks.get((x, y, z))
        return None if i is None else self.palette[i][0]

    def fill(self, x1, y1, z1, x2, y2, z2, block):
        i = self._p(block)
        xa, xb = sorted((int(x1), int(x2)))
        ya, yb = sorted((int(y1), int(y2)))
        za, zb = sorted((int(z1), int(z2)))
        if not (-64 <= ya and yb <= 319):
            raise ValueError("y out of range")
        b = self.blocks
        for x in range(xa, xb + 1):
            for y in range(ya, yb + 1):
                for z in range(za, zb + 1):
                    b[(x, y, z)] = i

    def clear(self, x1, y1, z1, x2, y2, z2):
        self.fill(x1, y1, z1, x2, y2, z2, AIR)

    def hollow(self, x1, y1, z1, x2, y2, z2, block, inside=AIR):
        """Box shell (6 faces) with `inside` (default air; None keeps what is there)."""
        xa, xb = sorted((x1, x2)); ya, yb = sorted((y1, y2)); za, zb = sorted((z1, z2))
        if inside is not None and xb - xa > 1 and yb - ya > 1 and zb - za > 1:
            self.fill(xa + 1, ya + 1, za + 1, xb - 1, yb - 1, zb - 1, inside)
        self.fill(xa, ya, za, xb, ya, zb, block)
        self.fill(xa, yb, za, xb, yb, zb, block)
        self.walls(xa, ya, za, xb, yb, zb, block)

    def walls(self, x1, y1, z1, x2, y2, z2, block):
        """Only the 4 vertical faces of the box."""
        xa, xb = sorted((x1, x2)); za, zb = sorted((z1, z2))
        self.fill(xa, y1, za, xb, y2, za, block)
        self.fill(xa, y1, zb, xb, y2, zb, block)
        self.fill(xa, y1, za, xa, y2, zb, block)
        self.fill(xb, y1, za, xb, y2, zb, block)

    def floor(self, x1, z1, x2, z2, y, block):
        self.fill(x1, y, z1, x2, y, z2, block)

    def door(self, x, y, z, face, name="minecraft:wooden_door", hinge=False, open_=False):
        """Two-block door with its lower half at (x,y,z)."""
        for up in (False, True):
            self.set(x, y + (1 if up else 0), z, (name, {
                "minecraft:cardinal_direction": face, "door_hinge_bit": bool(hinge),
                "open_bit": bool(open_), "upper_block_bit": up}))

    def column(self, x, z, y1, y2, block):
        self.fill(x, y1, z, x, y2, z, block)

    def sphere(self, cx, cy, cz, r, block, hollow=False):
        r2 = r * r
        inner = (r - 1) * (r - 1)
        R = int(r + 1)
        for dx in range(-R, R + 1):
            for dy in range(-R, R + 1):
                for dz in range(-R, R + 1):
                    d = dx * dx + dy * dy + dz * dz
                    if d <= r2 and (not hollow or d > inner):
                        self.set(cx + dx, cy + dy, cz + dz, block)

    def cylinder(self, cx, cz, y1, y2, r, block, hollow=False):
        """Vertical cylinder (disc radius r around cx,cz from y1 to y2)."""
        r2 = (r + 0.3) ** 2
        inner = (r - 0.7) ** 2
        R = int(r + 1)
        for dx in range(-R, R + 1):
            for dz in range(-R, R + 1):
                d = dx * dx + dz * dz
                if d <= r2 and (not hollow or d > inner):
                    self.fill(cx + dx, y1, cz + dz, cx + dx, y2, cz + dz, block)

    def tree(self, x, y, z, height=5, logn="minecraft:oak_log", leaves="minecraft:oak_leaves"):
        self.fill(x, y, z, x, y + height - 1, z, log(logn))
        top = y + height - 1
        for dy, r in ((-2, 2), (-1, 2), (0, 1), (1, 1)):
            for dx in range(-r, r + 1):
                for dz in range(-r, r + 1):
                    if abs(dx) == r and abs(dz) == r and r == 2 and (dx + dz + dy) % 2:
                        continue
                    if (dx, dz) == (0, 0) and dy < 1:
                        continue
                    if self.get(x + dx, top + dy, z + dz) in (None, AIR):
                        self.set(x + dx, top + dy, z + dz, leaves)

    # -- markers (NPC spawns, named places, mission points ...)
    def marker(self, kind, name, x, y, z, **data):
        """kind: 'npc' | 'place' | 'text' | 'spawn' | free string. Stored for the scripts."""
        self.markers.append(dict(kind=kind, name=name, x=x, y=y, z=z, **data))

    def mark_sky(self, x1, z1, x2, z2):
        """Chunks that belong to the sky island (informational)."""
        for cx in range(min(x1, x2) >> 4, (max(x1, x2) >> 4) + 1):
            for cz in range(min(z1, z2) >> 4, (max(z1, z2) >> 4) + 1):
                self.sky_chunks.add((cx, cz))

    # -- post-processing
    def finalize(self):
        """Compute connection states of panes / fences / bars / walls."""
        b = self.blocks
        pal = self.palette
        conn_cache = {}
        todo = [(pos, i) for pos, i in b.items() if _connects(pal[i][0]) or _is_wall(pal[i][0])]
        for (x, y, z), i in todo:
            name, st = pal[i]
            st = dict(st)
            wall = _is_wall(name)
            for d, (dx, dz) in DIRS.items():
                j = b.get((x + dx, y, z + dz))
                on = False
                if j is not None:
                    n2 = pal[j][0]
                    on = _solidish(n2) or _connects(n2) and (n2.endswith("_fence") == name.endswith("_fence")) or _is_wall(n2)
                if wall:
                    st[f"wall_connection_type_{d}"] = "short" if on else "none"
                else:
                    st[f"minecraft:connection_{d}"] = bool(on)
            if wall:
                ns = st["wall_connection_type_north"] != "none" and st["wall_connection_type_south"] != "none"
                ew = st["wall_connection_type_east"] != "none" and st["wall_connection_type_west"] != "none"
                others = sum(st[f"wall_connection_type_{d}"] != "none" for d in DIRS)
                st["wall_post_bit"] = not ((ns and others == 2) or (ew and others == 2))
            key = (name, tuple(sorted(st.items())))
            k = conn_cache.get(key)
            if k is None:
                k = self._p((name, st))
                conn_cache[key] = k
            b[(x, y, z)] = k

    def bounds(self):
        xs = [p[0] for p in self.blocks]; ys = [p[1] for p in self.blocks]; zs = [p[2] for p in self.blocks]
        return (min(xs), min(ys), min(zs), max(xs), max(ys), max(zs))
