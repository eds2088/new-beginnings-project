"""Item / block / prop models. Everything is built from cubes; icons are rendered from these models."""
import numpy as np
from PIL import Image, ImageDraw

from mc.model import Atlas, Model, mix, rgb, shade

from . import chars as C
from .cast import BABY, PINK, PINK2

GOLD, BCBLUE, WOOD = "#f0c040", "#4aa3e0", "#b9824a"
ORANGE = "#f2a35e"   # silicone nipple


def new(ident, bounds=(2, 2, 0.5)):
    m = Model(ident, Atlas(2), bounds=bounds)
    m.bone("root", (0, 0, 0))
    return m


def bx(m, x, y, z, w, h, d, paint, bone="root", **kw):
    """Cube centred on x/z, starting at y."""
    m.cube(bone, (x - w / 2, y, z - d / 2), (w, h, d), paint if callable(paint) or isinstance(paint, dict) else (lambda f: f.fill(paint, 0.04)), **kw)


def done(m):
    m.atlas.pack()
    return m


# ------------------------------------------------------------------ bottles
def bottle(ident, milk="#fbfbf6", ring=BCBLUE, level=0.8, glow=None, sparkle=None, y=0, m=None, bone="root", scale=1.0):
    own = m is None
    m = m or new(ident)
    s = scale
    glass = (214, 236, 246, 255)

    def body(f):
        f.fill(glass, 0.02)
        fill_h = int(round(f.h * level))
        if fill_h:
            f.rect(0, f.h - fill_h, f.w, fill_h, milk)
            f.hline(f.h - fill_h, shade(milk, 1.08))
        for yy in range(2, f.h - 1, 3):                      # measurement marks
            f.rect(f.w - 3, yy, 2, 1, "#5b8fb0")
        f.vline(1, "#ffffff", 1, f.h - 1)                   # highlight
        if sparkle:
            for (px_, py_) in ((2, 3), (f.w - 4, f.h - 4), (f.w // 2, f.h // 2)):
                f.px(px_, py_, sparkle)
    bx(m, 0, y, 0, 4 * s, 6 * s, 4 * s, {"all": body, "top": lambda f: f.fill(glass), "bottom": lambda f: f.fill(shade(milk, 0.9) if level else glass)}, bone)
    bx(m, 0, y + 6 * s, 0, 3.4 * s, 0.8 * s, 3.4 * s, lambda f: f.fill(glass, 0.02), bone)
    bx(m, 0, y + 6.6 * s, 0, 4.6 * s, 1.4 * s, 4.6 * s, lambda f: f.fill(ring, 0.03).stripes(shade(ring, 0.82), 2, 1, vertical=True), bone)
    bx(m, 0, y + 8 * s, 0, 3 * s, 0.9 * s, 3 * s, lambda f: f.fill(ORANGE, 0.03), bone)
    bx(m, 0, y + 8.9 * s, 0, 2 * s, 1.1 * s, 2 * s, lambda f: f.fill(ORANGE, 0.03), bone)
    bx(m, 0, y + 10 * s, 0, 1.1 * s, 1.0 * s, 1.1 * s, lambda f: f.fill(shade(ORANGE, 1.08), 0.03), bone)
    return done(m) if own else m


BOTTLES = {
    "mamadeira": dict(milk="#fbfbf6", ring=BCBLUE),
    "mamadeira_vazia": dict(milk="#fbfbf6", ring=BCBLUE, level=0.0),
    "mamadeira_dourada": dict(milk="#ffe680", ring=GOLD, sparkle="#ffffff"),
    "mamadeira_velocidade": dict(milk="#8fe3ff", ring="#1e88e5"),
    "mamadeira_superpulo": dict(milk="#a5e887", ring="#43a047"),
    "mamadeira_visao": dict(milk="#c7a6ff", ring="#6a3fd0"),
}


# ------------------------------------------------------------------ tools & weapons
def hammer(ident, head="#e53935", band="#ffd23f", handle=PINK, big=False):
    m = new(ident)
    hw, hh, hl = (5, 5, 9) if big else (3.6, 3.6, 7)
    ln = 11 if big else 9
    bx(m, 0, 0, 0, 1.4, ln, 1.4, lambda f: f.fill(handle, 0.04).stripes(shade(handle, 0.8), 4, 1))
    bx(m, 0, 0, 0, 1.9, 2.4, 1.9, lambda f: f.fill(shade(handle, 0.7)))

    def side(f):
        f.fill(head, 0.04)
        f.rect(0, 0, 2, f.h, band); f.rect(f.w - 2, 0, 2, f.h, band)
        f.rect(f.w // 2 - 1, 0, 2, f.h, shade(head, 1.2) if not big else "#4aa3e0")
    endp = lambda f: f.fill(band, 0.03).ellipse(f.w / 2, f.h / 2, f.w * 0.3, f.h * 0.3, shade(band, 0.85))  # noqa: E731
    m.cube("root", (-hw / 2, ln - 0.5, -hl / 2), (hw, hh, hl), {"all": side, "front": endp, "back": endp})
    return done(m)


def hook_model(ident="gancho", with_grip=True):
    m = new(ident)
    steel = "#c9ced6"
    if with_grip:
        bx(m, 0, 0, 0, 2.2, 5, 2.2, lambda f: f.fill(PINK, 0.04).stripes(shade(PINK, 0.8), 2, 1))
        bx(m, 0, 5, 0, 3.4, 2.4, 3.4, lambda f: f.fill("#d9b48a", 0.08).stripes("#b98f60", 2, 1))        # rope coil
        y = 7.4
    else:
        y = 0
    bx(m, 0, y, 0, 1.2, 3, 1.2, steel)
    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):          # four claws
        bx(m, dx * 1.6, y + 2.2, dz * 1.6, 1 + abs(dx) * 2.2, 1, 1 + abs(dz) * 2.2, steel)
        bx(m, dx * 2.9, y + 0.6, dz * 2.9, 1, 2.2, 1, shade(steel, 0.85))
    return done(m)


def rattle(ident, head="#ffd23f", dots="#e53935", handle=BCBLUE, maraca=False):
    m = new(ident)
    bx(m, 0, 0, 0, 1.4, 6, 1.4, handle)
    bx(m, 0, 0, 0, 3, 1, 3, shade(handle, 0.8))
    if maraca:
        bx(m, 0, 6, 0, 4, 5.5, 4, lambda f: f.fill(head, 0.04).stripes(dots, 3, 1))
        bx(m, 0, 11.5, 0, 2.6, 1, 2.6, head)
    else:
        bx(m, 0, 6, 0, 5.4, 4.4, 5.4, lambda f: f.fill(head, 0.04).dots(dots, 4, 1))
        bx(m, 0, 5.4, 0, 3.6, 5.6, 3.6, lambda f: f.fill(head, 0.04))
    return done(m)


def launcher(ident, body="#7fd3ff", trim="#ffffff", ammo=None, wide=False, bubbles=False):
    m = new(ident)
    w = 5 if wide else 3.6
    bx(m, 0, 3.5, 0, w, w, 10, {"all": lambda f: f.fill(body, 0.04).stripes(trim, 8, 1, vertical=True),
                                "front": lambda f: f.fill("#2a2d37", 0).border(trim, 1), "back": lambda f: f.fill(shade(body, 0.8))})
    bx(m, 0, 0, 2.5, 1.8, 4, 2, shade(body, 0.7))                 # grip
    bx(m, 0, 3.5 + w, 2, 1.2, 1.2, 3, trim)                       # sight
    if ammo == "fralda":
        bx(m, 0, 3.5 + (w - 3) / 2, -6, 3, 3, 2, "#fbfbf6")
    if ammo == "mamadeira":
        bottle("x", m=m, y=3.5 + w, scale=0.5)
    if bubbles:
        bx(m, 0, 3.5 + w, 1, 3, 3.4, 3, lambda f: f.fill((170, 225, 255, 255), 0.03).rect(1, 1, 2, 2, "#ffffff"))   # soap tank
        bx(m, 0, 3, -6, 4.6, 4.6, 0.8, {"front": lambda f: f.fill(trim).rect(2, 2, f.w - 4, f.h - 4, (0, 0, 0, 0)), "back": lambda f: f.fill(trim).rect(2, 2, f.w - 4, f.h - 4, (0, 0, 0, 0))})
    return done(m)


def slingshot(ident):
    m = new(ident)
    bx(m, 0, 0, 0, 1.6, 5, 1.6, WOOD)
    bx(m, -1.8, 4.5, 0, 1.4, 5, 1.4, WOOD, rotation=(0, 0, 20), pivot=(-1, 4.5, 0))
    bx(m, 1.8, 4.5, 0, 1.4, 5, 1.4, WOOD, rotation=(0, 0, -20), pivot=(1, 4.5, 0))
    bx(m, 0, 8, 1.2, 6.5, 0.6, 0.6, "#e53935")
    C.add_pacifier  # noqa: B018  (pacifier ammo drawn as a simple disc below)
    bx(m, 0, 6.6, 1.8, 2.6, 2.6, 0.8, "#6fc3ff")
    bx(m, 0, 7.3, 2.6, 1.2, 1.2, 0.8, GOLD)
    return done(m)


def teddy(ident):
    m = new(ident)
    fur, belly = "#b9783a", "#e8c48a"
    bx(m, 0, 0, 0, 5, 5, 3.6, {"all": lambda f: f.fill(fur, 0.07), "front": lambda f: f.fill(fur, 0.07).ellipse(f.w / 2, f.h / 2, f.w * 0.3, f.h * 0.35, belly)})

    def fc(f):
        f.fill(fur, 0.07)
        f.ellipse(f.w / 2, f.h * 0.68, f.w * 0.26, f.h * 0.2, belly)
        f.px(2, 3, "#15151c"); f.px(f.w - 3, 3, "#15151c"); f.px(f.w // 2, f.h // 2 + 1, "#15151c")
    bx(m, 0, 5, 0, 4.4, 4, 3.6, {"all": lambda f: f.fill(fur, 0.07), "front": fc})
    for x in (-2, 2):
        bx(m, x, 8.4, 0, 1.6, 1.4, 1, fur)
        bx(m, x * 1.55, 2.4, -0.4, 1.6, 2.6, 1.6, fur)
        bx(m, x * 0.9, -0.2, -1.4, 1.8, 1.6, 2.6, fur)
    bx(m, 0, 4.6, -1.9, 2.2, 1, 0.5, "#e53935")      # bow tie
    return done(m)


def bib_boomerang(ident):
    m = new(ident)

    def fr(f):
        f.fill("#fff6d6", 0.03)
        f.border("#59b36a")
    bx(m, -2.5, 0, 0, 3, 8, 0.8, {"all": fr})
    bx(m, 0.5, 5, 0, 8, 3, 0.8, {"all": fr})
    bx(m, 3, 5.6, -0.5, 1.6, 1.6, 0.4, GOLD)
    return done(m)


def simple_tool(ident, kind):
    m = new(ident)
    if kind == "pa":
        bx(m, 0, 4, 0, 1.2, 8, 1.2, "#ffd23f")
        bx(m, 0, 11.5, 0, 3, 1.6, 1.2, "#e53935")
        bx(m, 0, -0.5, 0, 4.2, 5, 1, lambda f: f.fill("#e53935", 0.04).border(shade("#e53935", 0.8)))
    elif kind == "picareta":
        bx(m, 0, 0, 0, 1.3, 11, 1.3, "#4aa3e0")
        bx(m, 0, 9.5, 0, 9, 1.8, 1.6, lambda f: f.fill("#ffd23f", 0.04))
        bx(m, -4.6, 8.3, 0, 1.6, 1.8, 1.4, "#ff8f3d"); bx(m, 4.6, 8.3, 0, 1.6, 1.8, 1.4, "#ff8f3d")
        bx(m, 0, 9.3, 0, 2, 2.2, 2, "#e53935")
    elif kind == "tesoura":
        for sx, col in ((-1, "#ff6fae"), (1, "#4aa3e0")):
            bx(m, sx * 1.6, 0, 0, 2.6, 3, 0.9, {"all": lambda f, col=col: f.fill(col, 0.03).rect(1, 1, f.w - 2, f.h - 2, (0, 0, 0, 0)) if f.w > 3 and f.h > 3 else f.fill(col), "top": col, "bottom": col})
            bx(m, sx * 0.6, 2.6, 0, 1.2, 7.5, 0.6, "#d7dbe2", rotation=(0, 0, sx * 9), pivot=(0, 4, 0))
        bx(m, 0, 3.6, -0.4, 0.9, 0.9, 0.5, "#8a8f9a")
    elif kind == "ferramenta":
        bx(m, 0, 0, 0, 2, 7, 1.6, lambda f: f.fill(BCBLUE, 0.04).rect(0, 2, f.w, 2, "#ffffff"))
        bx(m, 0, 7, 0, 4.6, 1.6, 1.6, "#c9ced6")
        bx(m, -1.8, 8.6, 0, 1.2, 2.4, 1.6, "#c9ced6"); bx(m, 1.8, 8.6, 0, 1.2, 2.4, 1.6, "#c9ced6")
        bx(m, 0, 2.5, -1, 1.2, 1.2, 0.5, GOLD)
    elif kind == "lanterna":
        bx(m, 0, 0, 0, 2.6, 6, 2.6, lambda f: f.fill("#ffd23f", 0.04).rect(0, 2, f.w, 1, "#ff8f3d"))
        bx(m, 0, 6, 0, 4.2, 2.6, 4.2, {"all": lambda f: f.fill("#ff8f3d", 0.04), "top": lambda f: f.fill("#fffbe0").border("#ff8f3d")})
        bx(m, 0, 2.2, -1.5, 1, 1.4, 0.5, "#e53935")
    elif kind == "binoculo":
        for x in (-1.7, 1.7):
            bx(m, x, 0, 0, 2.8, 2.8, 6, {"all": lambda f: f.fill("#7a52c7", 0.04), "front": lambda f: f.fill("#9fe3ff").border("#3a2a66"), "back": lambda f: f.fill("#15151c").border("#3a2a66")})
        bx(m, 0, 0.8, 0, 1.2, 1.2, 2.4, GOLD)
    elif kind == "radio":
        def fr(f):
            f.fill("#3a3f4a", 0.03)
            f.rect(2, 2, f.w - 4, 4, "#8fe38a")
            for yy in range(8, f.h - 2, 2):
                f.rect(2, yy, f.w - 4, 1, "#22262e")
            f.rect(f.w - 5, f.h - 4, 3, 2, "#e53935")
        bx(m, 0, 0, 0, 5, 8, 2.4, {"all": lambda f: f.fill("#3a3f4a", 0.03), "front": fr})
        bx(m, 1.6, 8, 0, 0.8, 5, 0.8, "#c9ced6")
        bx(m, 1.6, 13, 0, 1.3, 1.3, 1.3, "#e53935")
    return done(m)


def disc(ident="chapinha"):
    """Chapinha Baby Corp: a flat round metal plate with the logo and a glowing button."""
    m = new(ident)

    def top(f):
        f.fill((0, 0, 0, 0), 0)
        f.ellipse(f.w / 2, f.h / 2, f.w / 2, f.h / 2, "#d7dbe2")
        f.ellipse(f.w / 2, f.h / 2, f.w / 2 - 2, f.h / 2 - 2, BCBLUE)
        f.ellipse(f.w / 2, f.h / 2, f.w / 2 - 4, f.h / 2 - 4, "#ffffff")
        f.ellipse(f.w / 2, f.h / 2, 2.2, 2.2, "#5ff0ff")
    m.cube("root", (-4, 0, -4), (8, 0, 8), {"top": top, "bottom": top})
    bx(m, 0, 0, 0, 6.6, 1, 6.6, {"all": lambda f: f.fill("#b9bec8", 0.03), "top": lambda f: f.fill((0, 0, 0, 0), 0)})
    m.cube("root", (-4, 1, -4), (8, 0, 8), {"top": top})
    bx(m, 0, 1, 0, 2, 0.8, 2, "#5ff0ff")
    return done(m)


def jar(ident, liquid, cork="#b9824a", sparkle=None, flask=False):
    m = new(ident)
    glass = (214, 236, 246, 255)

    def body(f):
        f.fill(glass, 0.02)
        f.rect(0, f.h // 3, f.w, f.h - f.h // 3, liquid)
        f.vline(1, "#ffffff", 1, f.h - 1)
        if sparkle:
            f.dots(sparkle, 4, 2)
    bx(m, 0, 0, 0, 5 if not flask else 6, 5, 5 if not flask else 6, {"all": body, "bottom": lambda f: f.fill(liquid)})
    bx(m, 0, 5, 0, 2.4, 2.6 if flask else 1.2, 2.4, lambda f: f.fill(glass, 0.02))
    bx(m, 0, 7.6 if flask else 6.2, 0, 2.8, 1.2, 2.8, cork)
    return done(m)


def pouch(ident):
    m = new(ident)
    bx(m, 0, 0, 0, 6, 5, 5, lambda f: f.fill("#8a5a2f", 0.07))
    bx(m, 0, 5, 0, 4, 1, 3.4, "#f0c040")
    bx(m, 0, 6, 0, 5, 1.6, 4.2, lambda f: f.fill("#8a5a2f", 0.07))
    bx(m, 0, 5.2, -2.6, 2, 2, 0.6, "#ffe680")
    return done(m)


def golden_nipple(ident):
    m = new(ident)
    bx(m, 0, 0, 0, 5, 1.4, 5, lambda f: f.fill(GOLD, 0.04).stripes(shade(GOLD, 0.8), 2, 1, vertical=True))
    bx(m, 0, 1.4, 0, 3.4, 1.4, 3.4, GOLD)
    bx(m, 0, 2.8, 0, 2.2, 1.6, 2.2, "#ffe680")
    bx(m, 0, 4.4, 0, 1.2, 1.2, 1.2, "#fff3b0")
    return done(m)


def pacifier_prop(ident, shield="#f0c040", knob="#ffe680", ring="#fff3b0"):
    m = new(ident)
    m.bone("head", (0, 0, 0), parent="root")

    class R:   # minimal rig stand-in so the same pacifier builder is reused
        box = {"head": ((-6, 0, 0), (12, 11, 11))}
        head_y = 0
        pivot = {"head": (0, 0, 0)}
    C.add_pacifier(m, R, shield, knob, ring)
    return done(m)


def backpack_prop(ident, col=PINK, trim="#d94a8c"):
    m = new(ident)
    m.bone("body", (0, 0, 0), parent="root")

    class R:
        body = (8, 10, 5)
        body_y = -3.0
        head_y = 4.0
        diaper = True
        pivot = {"body": (0, 0, 0)}
    C.add_backpack(m, R, col, "#ffffff", "body", trim)
    return done(m)


def stroller(ident="carrinho"):
    m = new(ident, bounds=(3, 3, 1))
    m.bone("body", (0, 0, 0), parent="root")
    col, col2 = "#6fc3ff", "#ffffff"

    def side(f):
        f.fill(col, 0.04)
        f.stripes(col2, 6, 2, vertical=True)
    m.cube("body", (-6, 6, -8), (12, 6, 16), {"all": side, "top": lambda f: f.fill((0, 0, 0, 0), 0), "bottom": lambda f: f.fill(shade(col, 0.8))})
    m.cube("body", (-5, 7, -7), (10, 1, 14), lambda f: f.fill("#fff6d6", 0.03))                     # cushion
    m.cube("body", (-6.5, 12, 1), (13, 5, 7.5), {"all": lambda f: f.fill(col, 0.04).stripes(col2, 4, 2), "front": lambda f: f.fill((0, 0, 0, 0), 0), "bottom": lambda f: f.fill((0, 0, 0, 0), 0)})  # canopy
    m.cube("body", (-6.5, 16.5, -1), (13, 0.6, 2.5), lambda f: f.fill(col2))
    for x in (-5.5, 4.5):                                                                         # handle
        m.cube("body", (x, 10, 8), (1, 8, 1), lambda f: f.fill("#c9ced6"), rotation=(-25, 0, 0), pivot=(x, 10, 8))
    m.cube("body", (-5.5, 16.6, 11.2), (11, 1.2, 1.2), lambda f: f.fill("#3a3f4a"))
    for x in (-6.8, 5.2):
        for z in (-6, 5):
            m.cube("body", (x, 0, z - 2), (1.6, 4, 4), lambda f: f.fill("#3a3f4a", 0.03).rect(1, 1, f.w - 2, f.h - 2, "#c9ced6"))
    m.cube("body", (-6, 4, -7), (12, 2, 14), lambda f: f.fill("#8a8f9a", 0.03))
    return done(m)


def dummy(ident="boneco_treino"):
    m = new(ident, bounds=(2, 3, 1))
    m.bone("body", (0, 0, 0), parent="root")

    def fr(f):
        f.fill("#e53935", 0.05)
        cx, cy = f.w / 2, f.h * 0.55
        f.ellipse(cx, cy, 6, 6, "#ffffff"); f.ellipse(cx, cy, 4, 4, "#e53935"); f.ellipse(cx, cy, 2, 2, "#ffd23f")
    m.cube("body", (-4, 0, -4), (8, 2, 8), lambda f: f.fill("#3a3f4a", 0.04))
    m.cube("body", (-3.5, 2, -3.5), (7, 10, 7), {"all": lambda f: f.fill("#e53935", 0.05).stripes("#ffffff", 8, 1), "front": fr})

    def face_(f):
        f.fill("#fff1d6", 0.04)
        f.rect(3, 4, 2, 3, "#15151c"); f.rect(f.w - 5, 4, 2, 3, "#15151c")
        f.rect(4, 9, f.w - 8, 1, "#15151c"); f.px(3, 8, "#15151c"); f.px(f.w - 4, 8, "#15151c")
    m.cube("body", (-3, 12, -3), (6, 6, 6), {"all": lambda f: f.fill("#fff1d6", 0.04), "front": face_})
    m.cube("body", (-3.5, 17.5, -3.5), (7, 1.5, 7), lambda f: f.fill("#4aa3e0", 0.04))
    return done(m)


def arrow_prop(ident, shaft="#ffd23f", tip="#e53935", fletch="#4aa3e0"):
    """Toy arrow flying toward -Z (suction cup at the front)."""
    m = new(ident)
    m.bone("body", (0, 0, 0), parent="root")
    m.cube("body", (-0.5, -0.5, -5), (1, 1, 10), lambda f: f.fill(shaft, 0.03))
    m.cube("body", (-1.5, -1.5, -7), (3, 3, 1.4), lambda f: f.fill(tip, 0.03))
    m.cube("body", (-1, -1, -5.8), (2, 2, 1), lambda f: f.fill(shade(tip, 0.8)))
    m.cube("body", (-0.3, -1.8, 3), (0.6, 3.6, 2.4), lambda f: f.fill(fletch, 0.03))
    m.cube("body", (-1.8, -0.3, 3), (3.6, 0.6, 2.4), lambda f: f.fill(fletch, 0.03))
    return done(m)


def blob(ident, col, size=4, alpha=255, deco=None):
    m = new(ident)
    m.bone("body", (0, 0, 0), parent="root")
    c = (*rgb(col)[:3], alpha)

    def p(f):
        f.fill(c, 0.03)
        if alpha < 255:
            f.border((*rgb(shade(col, 1.15))[:3], min(255, alpha + 90)))
            f.rect(1, 1, 2, 2, (255, 255, 255, 230))
        if deco:
            deco(f)
    m.cube("body", (-size / 2, -size / 2, -size / 2), (size, size, size), p)
    return done(m)


# ------------------------------------------------------------------ blocks (model space: x,z in -8..8, y 0..16, front = -Z)
def block_models():
    out = {}

    # --- small milk dispenser
    m = new("bloco.galao_leite")
    bx(m, 0, 0, 0, 10, 2, 10, lambda f: f.fill("#4aa3e0", 0.03))
    bottle("x", m=m, y=2, scale=1.25)
    bx(m, 0, 2.5, -3.4, 1.6, 1.4, 2, "#c9ced6")       # tap
    bx(m, 0, 1.4, -4.2, 1, 1.6, 1, "#8a8f9a")
    out["galao_leite"] = done(m)

    # --- retro computer
    m = new("bloco.computador")

    def screen(f):
        f.fill("#e9e4d4", 0.03)
        f.rect(2, 2, f.w - 4, f.h - 5, "#12324a")
        f.rect(3, 3, f.w - 6, f.h - 7, "#1f6f9f")
        cx = f.w // 2
        for (dx, dy) in ((-2, 5), (-1, 5), (1, 5), (2, 5), (-3, 6), (0, 6), (3, 6), (-3, 7), (3, 7), (-2, 8), (2, 8), (-1, 9), (1, 9), (0, 10),
                         (-2, 6), (-1, 6), (1, 6), (2, 6), (-2, 7), (-1, 7), (0, 7), (1, 7), (2, 7), (-1, 8), (0, 8), (1, 8), (0, 9)):
            f.px(cx + dx, dy, "#ff6fae")
        f.rect(f.w - 5, f.h - 2, 2, 1, "#6fe38a")
    bx(m, 0, 3, 1, 12, 10, 8, {"all": lambda f: f.fill("#e9e4d4", 0.03), "front": screen, "back": lambda f: f.fill("#d6d0be", 0.03).stripes("#bdb7a5", 3, 1)})
    bx(m, 0, 1, 1, 6, 2, 5, "#cfc9b8")
    bx(m, 0, 0, 1, 9, 1, 7, "#bdb7a5")

    def keys(f):
        f.fill("#e9e4d4", 0.02)
        for yy in range(1, f.h - 1, 2):
            for xx in range(1, f.w - 1, 2):
                f.px(xx, yy, "#8a8f9a")
    bx(m, 0, 0, -5.5, 11, 1, 4, {"all": lambda f: f.fill("#e9e4d4", 0.03), "top": keys})
    out["computador"] = done(m)

    # --- baby office chair
    m = new("bloco.cadeira")
    seat = lambda f: f.fill("#8fd0ff", 0.04)  # noqa: E731
    bx(m, 0, 4, 0, 10, 2, 10, seat)
    bx(m, 0, 6, 4.2, 10, 8, 1.6, {"all": seat, "front": lambda f: f.fill("#8fd0ff", 0.04).rect(2, 2, f.w - 4, f.h - 4, "#bfe6ff")})
    bx(m, 0, 2, 0, 2, 2, 2, "#8a8f9a")
    bx(m, 0, 0, 0, 9, 1.2, 2, "#3a3f4a"); bx(m, 0, 0, 0, 2, 1.2, 9, "#3a3f4a")
    for x in (-5.4, 5.4):
        bx(m, x, 6, 0, 1.2, 3, 7, "#bfe6ff")
    out["cadeira"] = done(m)

    # --- bench
    m = new("bloco.banco")
    wood = lambda f: f.fill("#c79a5a", 0.06).stripes("#b0844a", 4, 1)  # noqa: E731
    bx(m, 0, 5, -1, 16, 1.6, 8, wood)
    bx(m, 0, 7, 3.6, 16, 6, 1.4, wood, rotation=(-8, 0, 0), pivot=(0, 7, 3.6))
    for x in (-6.5, 6.5):
        bx(m, x, 0, -1, 1.6, 5, 7, "#4a4f5a")
        bx(m, x, 5, 3.6, 1.6, 8, 1.6, "#4a4f5a")
    out["banco"] = done(m)

    # --- high chair
    m = new("bloco.cadeirao")
    wh = lambda f: f.fill("#fff6d6", 0.04)  # noqa: E731
    for x in (-4.5, 4.5):
        for z in (-4.5, 4.5):
            bx(m, x, 0, z, 1.4, 9, 1.4, "#c79a5a")
    bx(m, 0, 9, 0, 10, 1.6, 10, wh)
    bx(m, 0, 10.6, 4.3, 10, 5.4, 1.4, {"all": wh, "front": lambda f: f.fill("#fff6d6", 0.04).ellipse(f.w / 2, f.h / 2, 4, 3, "#ffd23f")})
    bx(m, 0, 12, -5.5, 12, 1.2, 5, lambda f: f.fill("#ff8a80", 0.04))      # tray
    for x in (-5.4, 5.4):
        bx(m, x, 10.6, 0, 1.2, 2.6, 9, wh)
    bx(m, 0, 3.5, -4.5, 9, 1, 1.4, "#c79a5a")
    out["cadeirao"] = done(m)

    # --- crib
    m = new("bloco.berco")
    bx(m, 0, 3, 0, 15, 2, 15, lambda f: f.fill("#ffffff", 0.03))
    bx(m, 0, 5, 0, 13.5, 1.2, 13.5, {"all": lambda f: f.fill("#bfe6ff", 0.04), "top": lambda f: f.fill("#bfe6ff", 0.04).dots("#ffffff", 5, 2)})
    bx(m, 0, 6.2, 4.3, 7, 1.4, 4, lambda f: f.fill("#fff6d6", 0.03))       # pillow
    rail = lambda f: f.fill("#f4f4f2", 0.03)  # noqa: E731
    for x in (-7.2, 7.2):
        for z in (-7.2, 7.2):
            bx(m, x, 0, z, 1.6, 14, 1.6, rail)
    for z in (-7.2, 7.2):
        bx(m, 0, 12.4, z, 13, 1.4, 1.2, rail)
        for x in (-4.5, -1.5, 1.5, 4.5):
            bx(m, x, 5, z, 1, 7.4, 1, rail)
    for x in (-7.2, 7.2):
        bx(m, x, 12.4, 0, 1.2, 1.4, 13, rail)
        for z in (-4.5, -1.5, 1.5, 4.5):
            bx(m, x, 5, z, 1, 7.4, 1, rail)
    bx(m, 0, 13.8, 7.2, 5, 2, 1.2, lambda f: f.fill("#ffd23f", 0.03))      # star/moon ornament
    out["berco"] = done(m)

    # --- formula machine
    m = new("bloco.maquina_formula")

    def panel(f):
        f.fill("#e8edf2", 0.03)
        f.rect(2, 2, 10, 7, "#12324a"); f.rect(3, 3, 8, 5, "#3fd0c0")
        for i, c in enumerate(("#e53935", "#ffd23f", "#6fe38a")):
            f.rect(15 + i * 4, 3, 3, 3, c)
        f.rect(15, 8, 11, 2, "#8a8f9a")
        f.rect(2, f.h - 6, f.w - 4, 4, "#c9ced6")
    bx(m, 0, 0, 1, 16, 10, 13, {"all": lambda f: f.fill("#e8edf2", 0.03).border("#c9ced6"), "front": panel})
    tank = lambda f: f.fill((190, 230, 250, 255), 0.02).rect(0, f.h // 3, f.w, f.h, "#6fc3ff").vline(1, "#ffffff")  # noqa: E731
    bx(m, -4, 10, 2, 5, 6, 5, tank)
    bx(m, 4, 10, 2, 5, 4.5, 5, lambda f: f.fill((190, 230, 250, 255), 0.02).rect(0, f.h // 2, f.w, f.h, "#ffe680").vline(1, "#ffffff"))
    bx(m, 0, 11, 2, 3, 1.2, 1.2, "#8a8f9a")
    bx(m, 0, 4, -6.4, 4, 1, 2.4, "#8a8f9a")           # dispenser spout
    out["maquina_formula"] = done(m)

    # --- filing cabinet
    m = new("bloco.arquivo")

    def drawers(f):
        f.fill("#9aa7b5", 0.03)
        dh = f.h // 3
        for i in range(3):
            y = i * dh
            f.rect(1, y + 1, f.w - 2, dh - 2, "#b9c4d0")
            f.rect(f.w // 2 - 3, y + dh // 2 - 1, 6, 2, "#5a6573")
            f.rect(f.w // 2 - 4, y + 3, 8, 3, "#fff6d6")
    bx(m, 0, 0, 0, 13, 16, 13, {"all": lambda f: f.fill("#9aa7b5", 0.03).border("#7f8b99"), "front": drawers})
    out["arquivo"] = done(m)

    # --- toy chest
    m = new("bloco.bau_brinquedos")

    def cf(f):
        f.fill("#ff8a3d", 0.04)
        f.border("#c65a1a")
        cx, cy = f.w // 2, f.h // 2
        for (dx, dy) in ((0, -3), (-1, -2), (0, -2), (1, -2), (-3, -1), (-2, -1), (-1, -1), (0, -1), (1, -1), (2, -1), (3, -1),
                         (-2, 0), (-1, 0), (0, 0), (1, 0), (2, 0), (-1, 1), (0, 1), (1, 1), (-2, 2), (-1, 2), (1, 2), (2, 2), (-2, 3), (2, 3)):
            f.px(cx + dx, cy + dy, "#ffd23f")
    bx(m, 0, 0, 0, 14, 8, 11, {"all": lambda f: f.fill("#ff8a3d", 0.04).border("#c65a1a"), "front": cf})
    bx(m, 0, 8, 0, 14.6, 3, 11.6, {"all": lambda f: f.fill("#4aa3e0", 0.04).border("#2f6fb0"), "top": lambda f: f.fill("#4aa3e0", 0.04).dots("#ffffff", 6, 2)})
    bx(m, 0, 7, -5.8, 2.4, 2.4, 0.8, "#ffd23f")
    out["bau_brinquedos"] = done(m)

    # --- clue folder
    m = new("bloco.pista")

    def top(f):
        f.fill("#e9c46a", 0.04)
        f.border("#c69a3a")
        f.rect(f.w // 2 - 4, 3, 8, 7, "#ffffff")
        for (dx, dy) in ((-1, 4), (0, 4), (1, 4), (2, 5), (2, 6), (1, 7), (0, 7), (0, 8)):
            f.px(f.w // 2 + dx, dy, "#e53935")
        f.px(f.w // 2, 9, "#e53935")
    bx(m, 0, 0, 0, 11, 1, 8, {"all": lambda f: f.fill("#e9c46a", 0.04), "top": top})
    bx(m, 3, 1, -1, 4, 0.8, 4, {"all": lambda f: f.fill("#3a3f4a"), "top": lambda f: f.fill("#3a3f4a").ellipse(f.w / 2, f.h / 2, 3, 3, "#9fe3ff")})
    bx(m, 6, 1, 1.5, 3, 0.7, 1, "#8a5a2f")
    out["pista"] = done(m)
    return out


# ------------------------------------------------------------------ flat textures
def _img(n=32, bg=(0, 0, 0, 0)):
    return Image.new("RGBA", (n, n), bg)


def _noise(img, amt=0.05, seed=1):
    a = np.array(img).astype(np.float32)
    rs = np.random.RandomState(seed)
    a[..., :3] = np.clip(a[..., :3] * (1 + (rs.rand(*a.shape[:2], 1) - 0.5) * 2 * amt), 0, 255)
    return Image.fromarray(a.astype(np.uint8), "RGBA")


def block_textures():
    """name -> PIL image (32x32) for full-cube blocks."""
    out = {}
    # milk: soft white with gentle waves, slightly translucent
    im = _img(32, (250, 250, 244, 238)); d = ImageDraw.Draw(im)
    for y in range(3, 32, 8):
        for x in range(0, 32):
            yy = y + int(round(1.5 * np.sin(x / 32 * 2 * np.pi * 2 + y)))
            d.point((x, yy % 32), (255, 255, 255, 250))
            d.point((x, (yy + 1) % 32), (238, 240, 236, 238))
    out["leite"] = im
    # Baby Corp logo cube
    im = _img(32, rgb("#8fd0ff")); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 31, 31), outline=rgb("#4aa3e0"), width=2)
    d.ellipse((5, 5, 26, 26), fill=rgb("#ffffff"), outline=rgb("#4aa3e0"), width=2)
    d.rectangle((13, 13, 18, 21), fill=rgb("#4aa3e0")); d.rectangle((12, 11, 19, 12), fill=rgb("#f0c040"))
    d.rectangle((14, 8, 17, 10), fill=rgb(ORANGE)); d.point((15, 7), rgb(ORANGE)); d.point((16, 7), rgb(ORANGE))
    out["bloco_babycorp"] = _noise(im, 0.03)
    # Puppy Co logo cube
    im = _img(32, rgb("#a8232e")); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 31, 31), outline=rgb("#7a1820"), width=2)
    d.ellipse((10, 14, 21, 25), fill=rgb("#ffffff"))
    for (x, y) in ((6, 10), (12, 5), (19, 5), (24, 10)):
        d.ellipse((x - 3, y - 3, x + 2, y + 3), fill=rgb("#ffffff"))
    out["bloco_puppyco"] = _noise(im, 0.03)
    # portal pad
    im = _img(32, rgb("#12324a")); d = ImageDraw.Draw(im)
    for i, c in enumerate(("#1f6f9f", "#3fb0d8", "#5ff0ff", "#c8fbff")):
        d.ellipse((2 + i * 3, 2 + i * 3, 29 - i * 3, 29 - i * 3), outline=rgb(c), width=2)
    d.ellipse((13, 13, 18, 18), fill=rgb("#ffffff"))
    out["portal"] = im
    im2 = _img(32, rgb("#1a3f5a")); d = ImageDraw.Draw(im2)
    d.rectangle((0, 0, 31, 3), fill=rgb("#5ff0ff")); d.rectangle((0, 28, 31, 31), fill=rgb("#12324a"))
    out["portal_lado"] = im2
    # target
    im = _img(32, rgb("#f4f4f2")); d = ImageDraw.Draw(im)
    for r, c in ((15, "#e53935"), (11, "#ffffff"), (7, "#e53935"), (3, "#ffd23f")):
        d.ellipse((16 - r, 16 - r, 15 + r, 15 + r), fill=rgb(c))
    out["alvo"] = _noise(im, 0.03)
    im = _img(32, rgb("#d9b48a")); d = ImageDraw.Draw(im)
    for y in range(0, 32, 4):
        d.line((0, y, 31, y), fill=rgb("#b98f60"))
    out["alvo_lado"] = _noise(im, 0.05)
    # ABC building blocks
    im = _img(32); d = ImageDraw.Draw(im)
    for (x, y, c, c2) in ((0, 0, "#e53935", "#ffd23f"), (16, 0, "#4aa3e0", "#ffffff"), (0, 16, "#6fc35a", "#ffffff"), (16, 16, "#ffd23f", "#e53935")):
        d.rectangle((x, y, x + 15, y + 15), fill=rgb(c), outline=rgb(shade(c, 0.75)))
        d.rectangle((x + 5, y + 4, x + 10, y + 11), outline=rgb(c2))
        d.line((x + 5, y + 8, x + 10, y + 8), fill=rgb(c2))
    out["blocos_montar"] = _noise(im, 0.04)
    # screen pixel
    im = _img(32, rgb("#0c1016")); d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 31, 31), outline=rgb("#161c26"))
    d.line((3, 3, 9, 3), fill=rgb("#1e2733"))
    out["tela"] = im
    return out


def icon2d(kind):
    """Hand-drawn 32x32 icons for flat items."""
    im = _img(32); d = ImageDraw.Draw(im)
    O = (30, 24, 36, 255)
    if kind.startswith("flecha"):
        shaft, tip, fl = {"flecha_brinquedo": ("#ffd23f", "#e53935", "#4aa3e0"), "flecha_espuma": ("#ffffff", "#4aa3e0", "#ff6fae"),
                          "flecha_efeito": ("#c7a6ff", "#6a3fd0", "#5ff0ff")}[kind]
        d.line((6, 25, 23, 8), fill=O, width=5); d.line((6, 25, 23, 8), fill=rgb(shaft), width=3)
        d.ellipse((19, 2, 29, 12), fill=rgb(tip), outline=O)
        d.polygon(((3, 22), (9, 28), (3, 29)), fill=rgb(fl), outline=O)
        d.polygon(((9, 28), (3, 22), (2, 28)), fill=rgb(fl), outline=O)
    elif kind == "manual":
        d.rectangle((6, 3, 26, 28), fill=rgb("#4aa3e0"), outline=O)
        d.rectangle((6, 3, 9, 28), fill=rgb("#2f6fb0"), outline=O)
        d.rectangle((12, 7, 23, 13), fill=rgb("#ffffff"))
        d.rectangle((15, 17, 20, 24), fill=rgb("#fbfbf6"), outline=O); d.rectangle((16, 15, 19, 16), fill=rgb(ORANGE))
    elif kind == "moeda":
        d.ellipse((4, 4, 27, 27), fill=rgb(GOLD), outline=O)
        d.ellipse((8, 8, 23, 23), outline=rgb("#c69a20"))
        d.rectangle((13, 14, 18, 21), fill=rgb("#fff3b0")); d.rectangle((14, 11, 17, 13), fill=rgb(ORANGE))
    elif kind == "documentos":
        d.polygon(((3, 9), (13, 9), (15, 12), (28, 12), (28, 27), (3, 27)), fill=rgb("#e9c46a"), outline=O)
        d.rectangle((7, 6, 24, 20), fill=rgb("#ffffff"), outline=O)
        d.ellipse((13, 12, 19, 18), fill=rgb("#a8232e"))
        for (x, y) in ((11, 10), (15, 8), (19, 10)):
            d.ellipse((x - 1, y - 1, x + 1, y + 1), fill=rgb("#a8232e"))
        d.polygon(((3, 15), (28, 15), (28, 27), (3, 27)), fill=rgb("#f0d080"), outline=O)
        d.rectangle((18, 19, 26, 24), fill=rgb("#e53935"), outline=O)
    return im


def bow_frames():
    """16x16 sprites in the vanilla bow layout (tips bottom-left & top-right, limb bulging to the top-left)."""
    frames = {}
    limb, grip, string = rgb(PINK), rgb("#ffffff"), rgb("#d7dbe2")
    for name, pull in (("standby", 0), ("pulling_0", 1), ("pulling_1", 2), ("pulling_2", 3)):
        im = _img(16); px = im.load()
        cx = cy = 12.0
        for a in range(180, 271, 2):
            x = cx + 11 * np.cos(np.radians(a)); y = cy + 11 * np.sin(np.radians(a))
            for (ox, oy) in ((0, 0), (1, 0), (0, 1)):
                xi, yi = int(round(x)) + ox, int(round(y)) + oy
                if 0 <= xi < 16 and 0 <= yi < 16:
                    px[xi, yi] = grip if 218 <= a <= 232 else limb
        mx = my = 6.5 + pull * 1.4          # nock point (string pulled toward bottom-right)
        for t in np.linspace(0, 1, 24):
            for (ax, ay) in ((1, 12), (12, 1)):
                x = ax + (mx - ax) * t; y = ay + (my - ay) * t
                px[int(round(x)), int(round(y))] = string
        if pull:
            for t in np.linspace(0, 1, 20):   # arrow toward the top-left
                x = mx + (2.5 - mx + pull * 0.6) * t; y = my + (2.5 - my + pull * 0.6) * t
                px[int(round(x)), int(round(y))] = rgb("#ffd23f")
            tx = int(round(2.5 + pull * 0.6)) - 1
            for (ox, oy) in ((0, 0), (1, 0), (0, 1), (1, 1), (-1, 0), (0, -1)):
                if 0 <= tx + ox < 16 and 0 <= tx + oy < 16:
                    px[tx + ox, tx + oy] = rgb("#e53935")
        frames[name] = im
    return frames
