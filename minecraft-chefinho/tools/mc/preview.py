"""Quick visual previews of a Canvas (top-down map, horizontal slices, oblique view) as PNG files."""
import colorsys
import zlib

import numpy as np
from PIL import Image

from .voxel import AIR

_COLORS = {"white": (236, 238, 238), "light_gray": (150, 150, 145), "gray": (70, 74, 78), "black": (25, 25, 30),
           "brown": (112, 72, 40), "red": (165, 45, 40), "orange": (225, 110, 20), "yellow": (240, 190, 40),
           "lime": (110, 185, 40), "green": (80, 110, 40), "cyan": (25, 135, 145), "light_blue": (80, 170, 220),
           "blue": (50, 60, 160), "purple": (120, 50, 170), "magenta": (190, 80, 180), "pink": (240, 150, 175)}
_KEY = [("grass_block", (95, 160, 60)), ("leaves", (60, 125, 45)), ("log", (100, 80, 50)), ("oak", (170, 135, 85)),
        ("spruce", (115, 85, 50)), ("birch", (200, 185, 130)), ("dark_oak", (70, 45, 25)), ("cherry", (230, 180, 175)),
        ("planks", (170, 135, 85)), ("quartz", (236, 230, 222)), ("stone_brick", (125, 125, 125)),
        ("brick", (150, 90, 75)), ("cobble", (125, 125, 125)), ("stone", (128, 128, 128)), ("andesite", (135, 137, 135)),
        ("sandstone", (220, 205, 160)), ("sand", (220, 205, 160)), ("dirt", (135, 95, 65)), ("glass", (190, 225, 240)),
        ("water", (60, 110, 220)), ("iron", (215, 215, 215)), ("gold", (245, 205, 60)), ("snow", (245, 250, 250)),
        ("leite", (250, 250, 245)), ("lantern", (250, 220, 120)), ("glowstone", (250, 220, 120)),
        ("froglight", (245, 240, 200)), ("bookshelf", (150, 110, 70)), ("chefinho:", (240, 80, 200)),
        ("path", (150, 125, 70)), ("gravel", (135, 130, 125)), ("ice", (160, 200, 250)), ("hay", (200, 170, 40)),
        ("moss", (90, 110, 45)), ("copper", (190, 105, 80)), ("deepslate", (75, 75, 80)), ("blackstone", (45, 40, 48)),
        ("prismarine", (100, 165, 150)), ("nether_brick", (45, 22, 27)), ("purpur", (170, 125, 170)),
        ("mud", (135, 105, 80)), ("calcite", (225, 225, 220)), ("amethyst", (135, 100, 190)), ("bedrock", (60, 60, 60))]
_cache = {}


def color_of(name):
    c = _cache.get(name)
    if c:
        return c
    n = name.replace("minecraft:", "")
    for k in sorted(_COLORS, key=len, reverse=True):
        if n.startswith(k + "_"):
            c = _COLORS[k]
            break
    else:
        for k, col in _KEY:
            if k in name:
                c = col
                break
        else:
            h = zlib.crc32(name.encode()) % 360
            c = tuple(int(v * 255) for v in colorsys.hsv_to_rgb(h / 360, 0.35, 0.75))
    if "glass" in n and c != (190, 225, 240):
        c = tuple((v + 255) // 2 for v in c)
    _cache[name] = c
    return c


def _region(canvas, box):
    x1, y1, z1, x2, y2, z2 = box or canvas.bounds()
    return x1, y1, z1, x2, y2, z2


def topdown(canvas, path, box=None, scale=3, ymax=None):
    """Top-down map of the highest block per column (optionally only blocks with y <= ymax)."""
    x1, y1, z1, x2, y2, z2 = _region(canvas, box)
    W, H = x2 - x1 + 1, z2 - z1 + 1
    top = np.full((H, W), -999, dtype=np.int32)
    img = np.zeros((H, W, 3), dtype=np.uint8)
    img[:] = (95, 160, 60)
    pal = canvas.palette
    for (x, y, z), i in canvas.blocks.items():
        if x1 <= x <= x2 and z1 <= z <= z2 and y1 <= y <= y2 and (ymax is None or y <= ymax):
            name = pal[i][0]
            if name == AIR:
                continue
            if y > top[z - z1, x - x1]:
                top[z - z1, x - x1] = y
                img[z - z1, x - x1] = color_of(name)
    valid = top > -999
    if valid.any():
        lo, hi = top[valid].min(), top[valid].max()
        shade = np.where(valid, 0.72 + 0.28 * (top - lo) / max(1, hi - lo), 0.6)
        img = (img * shade[..., None]).clip(0, 255).astype(np.uint8)
    Image.fromarray(img).resize((W * scale, H * scale), Image.NEAREST).save(path)


def slice_y(canvas, path, y, box=None, scale=4):
    """Horizontal slice at one y level (floor plans): air = white, unset = light green."""
    x1, _, z1, x2, _, z2 = _region(canvas, box)
    W, H = x2 - x1 + 1, z2 - z1 + 1
    img = np.zeros((H, W, 3), dtype=np.uint8)
    img[:] = (205, 230, 200)
    pal = canvas.palette
    for (x, yy, z), i in canvas.blocks.items():
        if yy == y and x1 <= x <= x2 and z1 <= z <= z2:
            name = pal[i][0]
            img[z - z1, x - x1] = (255, 255, 255) if name == AIR else color_of(name)
    Image.fromarray(img).resize((W * scale, H * scale), Image.NEAREST).save(path)


def oblique(canvas, path, box=None, scale=3, from_south=True):
    """Oblique 3D-ish view: looking north (from the south, default) or looking south, from above."""
    x1, y1, z1, x2, y2, z2 = _region(canvas, box)
    W = x2 - x1 + 1
    D = z2 - z1 + 1
    Hh = y2 - y1 + 1
    img = np.zeros((D + Hh + 2, W, 3), dtype=np.uint8)
    img[:] = (170, 205, 235)
    pal = canvas.palette
    items = [(p, i) for p, i in canvas.blocks.items()
             if x1 <= p[0] <= x2 and y1 <= p[1] <= y2 and z1 <= p[2] <= z2 and pal[i][0] != AIR]
    # painter: far rows first, low blocks first
    items.sort(key=(lambda t: (t[0][2], t[0][1])) if from_south else (lambda t: (-t[0][2], t[0][1])))
    for (x, y, z), i in items:
        col = np.array(color_of(pal[i][0]), dtype=np.float32)
        dz = (z - z1) if from_south else (z2 - z)
        px = (x - x1) if from_south else (x2 - x)
        py = dz + (Hh - (y - y1))
        img[py, px] = (col * 0.75).astype(np.uint8)        # front face
        img[py - 1, px] = col.astype(np.uint8)             # top face
    Image.fromarray(img).resize((W * scale, (D + Hh + 2) * scale), Image.NEAREST).save(path)
