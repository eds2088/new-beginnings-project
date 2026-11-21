"""Expansão "Missões Extras": modelos, itens, blocos, entidades (definições geradas para os pacotes)."""
from PIL import Image, ImageDraw

from mc.model import Atlas, Model, rgb, shade

from . import chars as C
from . import props as P
from .cast import BABY

NS = "chefinhox:"
GOLD = "#f0c040"


# ------------------------------------------------------------------ entity models
def robo():
    """Robô-cão gigante da Puppy Co (o chefão final)."""
    m = Model("x.robo", Atlas(2), bounds=(6, 6, 2))
    metal, dark, red = "#9aa3b0", "#4a5160", "#e53935"
    m.bone("root", (0, 0, 0))
    m.bone("body", (0, 14, 0), parent="root")
    m.bone("head", (0, 20, -12), parent="body")
    m.bone("jaw", (0, 16, -16), parent="head")
    m.bone("tail", (0, 20, 12), parent="body")
    for n, x, z in (("leg0", -6, 9), ("leg1", 6, 9), ("leg2", -6, -9), ("leg3", 6, -9)):
        m.bone(n, (x, 12, z), parent="root")

        def leg(f):
            f.fill(metal, 0.05); f.rect(0, f.h // 2, f.w, 2, dark); f.rect(0, f.h - 3, f.w, 3, "#2a2f38")
        m.cube(n, (x - 2.5, 0, z - 2.5), (5, 12, 5), {"all": leg, "top": lambda f: f.fill(dark)})
        m.cube(n, (x - 3, 0, z - 3.5), (6, 2, 7), lambda f: f.fill("#2a2f38", 0.04))

    def side(f):
        f.fill(metal, 0.05)
        f.border(dark, 1)
        for x in range(3, f.w - 3, 6):
            f.px(x, 2, "#d7dbe2"); f.px(x, f.h - 3, "#d7dbe2")           # rivets
        cx, cy = f.w // 2, f.h // 2
        f.rect(cx - 5, cy - 4, 10, 8, "#ffffff")                        # Puppy Co paw logo
        f.ellipse(cx, cy + 1, 3, 2.5, red)
        for dx in (-3, -1, 1, 3):
            f.px(cx + dx, cy - 3, red)

    def back(f):
        f.fill(metal, 0.05); f.border(dark)
        f.rect(f.w // 2 - 4, 3, 8, f.h - 6, dark)
        for y in range(5, f.h - 5, 3):
            f.rect(f.w // 2 - 3, y, 6, 1, "#ffb300")
    m.cube("body", (-8, 12, -12), (16, 12, 24), {"all": side, "top": back, "bottom": lambda f: f.fill(dark)})
    m.cube("body", (-3, 24, -4), (6, 3, 8), lambda f: f.fill(red, 0.05))                           # back fin
    m.cube("body", (-1, 27, -2), (2, 5, 2), lambda f: f.fill("#c9ced6"))                          # antenna
    m.cube("body", (-1.5, 32, -2.5), (3, 3, 3), lambda f: f.fill("#ff5252"))

    def face(f):
        f.fill(metal, 0.04)
        f.border(dark)
        w, h = f.w, f.h
        f.rect(2, 3, 5, 4, "#2a0000"); f.rect(w - 7, 3, 5, 4, "#2a0000")
        f.rect(3, 4, 3, 2, "#ff1744"); f.rect(w - 6, 4, 3, 2, "#ff1744")
        f.rect(w // 2 - 2, h - 5, 4, 3, "#2a2f38")
    m.cube("head", (-6, 16, -24), (12, 10, 12), {"all": lambda f: f.fill(metal, 0.04).border(dark), "front": face})
    m.cube("head", (-4.5, 26, -20), (3, 5, 4), lambda f: f.fill(dark))                             # ears
    m.cube("head", (1.5, 26, -20), (3, 5, 4), lambda f: f.fill(dark))
    m.cube("jaw", (-4, 13, -26), (8, 3, 8), {"all": lambda f: f.fill(dark, 0.04), "top": lambda f: f.fill("#2a0000").dots("#ffffff", 3, 1)})
    m.cube("tail", (-1.5, 20, 12), (3, 3, 9), lambda f: f.fill(metal, 0.05).stripes(dark, 3, 1, vertical=True), rotation=(30, 0, 0), pivot=(0, 21, 12))
    m.atlas.pack()
    return m


def ursinho():
    """O Ursinho Fujão: ursinho de pelúcia gigante que ganhou vida."""
    m = Model("x.ursinho", Atlas(2), bounds=(2, 3, 1))
    fur, belly = "#b9783a", "#e8c48a"
    fp = lambda f: f.fill(fur, 0.08)  # noqa: E731
    m.bone("root", (0, 0, 0))
    m.bone("body", (0, 6, 0), parent="root")
    m.bone("head", (0, 14, 0), parent="body")
    for n, x in (("leg0", -2.2), ("leg1", 2.2)):
        m.bone(n, (x, 4, 0), parent="root")
        m.cube(n, (x - 1.8, 0, -2), (3.6, 4, 4), {"all": fp, "bottom": lambda f: f.fill(belly)})
    for n, x in (("arm0", -5), ("arm1", 5)):
        m.bone(n, (x, 12, 0), parent="body")
        m.cube(n, (x - 1.5, 6.5, -1.5), (3, 6, 3), fp)
    m.cube("body", (-4, 4, -3), (8, 9, 6), {"all": fp, "front": lambda f: f.fill(fur, 0.08).ellipse(f.w / 2, f.h / 2 + 1, f.w * 0.32, f.h * 0.36, belly)})

    def face(f):
        f.fill(fur, 0.07)
        w, h = f.w, f.h
        f.ellipse(w / 2, h * 0.7, w * 0.25, h * 0.2, belly)
        f.rect(3, 5, 2, 3, "#15151c"); f.rect(w - 5, 5, 2, 3, "#15151c")
        f.px(3, 5, "#ffffff"); f.px(w - 5, 5, "#ffffff")
        f.rect(w // 2 - 1, int(h * 0.62), 2, 2, "#15151c")
        f.rect(w // 2 - 2, int(h * 0.62) + 3, 4, 1, "#7a2630")
    m.cube("head", (-4, 13, -3.5), (8, 7, 7), {"all": fp, "front": face})
    m.cube("head", (-4.5, 19, -1), (2.5, 2.5, 1.5), lambda f: f.fill(fur).rect(1, 1, f.w - 2, f.h - 2, belly))
    m.cube("head", (2, 19, -1), (2.5, 2.5, 1.5), lambda f: f.fill(fur).rect(1, 1, f.w - 2, f.h - 2, belly))
    m.cube("body", (-2, 12, -3.6), (4, 1.4, 1), lambda f: f.fill("#4aa3e0"))              # blue bow tie
    m.cube("body", (-0.6, 11.7, -3.9), (1.2, 2, 1), lambda f: f.fill("#2f6fb0"))
    m.atlas.pack()
    return m


def gerador():
    m = Model("x.gerador", Atlas(2), bounds=(2, 3, 1))
    m.bone("root", (0, 0, 0))
    m.bone("anel", (0, 16, 0), parent="root")
    m.cube("root", (-6, 0, -6), (12, 3, 12), lambda f: f.fill("#4a5160", 0.04).border("#2a2f38"))

    def core(f):
        f.fill("#7a1f2a", 0.04)
        f.rect(1, 1, f.w - 2, f.h - 2, "#e53935")
        for y in range(2, f.h - 2, 3):
            f.rect(2, y, f.w - 4, 1, "#ff8a80")
    m.cube("root", (-3, 3, -3), (6, 18, 6), {"all": core, "top": lambda f: f.fill("#ffeb3b")})
    for (x, z) in ((-5, -5), (3, -5), (-5, 3), (3, 3)):
        m.cube("root", (x, 3, z), (2, 16, 2), lambda f: f.fill("#9aa3b0"))
    m.cube("anel", (-7, 15, -7), (14, 2, 2), lambda f: f.fill("#ffb300"))
    m.cube("anel", (-7, 15, 5), (14, 2, 2), lambda f: f.fill("#ffb300"))
    m.cube("anel", (-7, 15, -5), (2, 2, 10), lambda f: f.fill("#ffb300"))
    m.cube("anel", (5, 15, -5), (2, 2, 10), lambda f: f.fill("#ffb300"))
    m.atlas.pack()
    return m


# ------------------------------------------------------------------ item models
def relogio():
    m = P.new("ix.relogio")
    P.bx(m, 0, 0, 0, 3, 12, 1, "#4aa3e0")                       # strap
    P.bx(m, 0, 3, -0.6, 7, 6, 2, lambda f: f.fill(GOLD, 0.03))

    def face(f):
        f.fill("#12324a", 0)
        f.rect(1, 1, f.w - 2, f.h - 2, "#1f6f9f")
        f.rect(f.w // 2 - 1, 2, 2, f.h // 2 - 1, "#ffffff")
        f.rect(f.w // 2, f.h // 2, f.w // 2 - 2, 2, "#ffd23f")
        f.px(2, 2, "#ff6fae")
    P.bx(m, 0, 3.6, -1.9, 5.6, 4.8, 0.5, {"front": face, "all": lambda f: f.fill("#1f6f9f")})
    P.bx(m, 4, 5.5, -0.6, 1.2, 1.2, 1.2, "#e53935")
    return P.done(m)


def camera():
    m = P.new("ix.camera")

    def front(f):
        f.fill("#ff6fae", 0.03)
        f.ellipse(f.w / 2, f.h / 2 + 0.5, 3.4, 3.4, "#2a2d37")
        f.ellipse(f.w / 2, f.h / 2 + 0.5, 2.2, 2.2, "#4fc3f7")
        f.px(int(f.w / 2) - 1, int(f.h / 2) - 1, "#ffffff")
        f.rect(1, 1, 3, 2, "#fff9c4")
    P.bx(m, 0, 0, 0, 10, 7, 5, {"all": lambda f: f.fill("#ff6fae", 0.03).hline(f.h - 2, "#ffffff"), "front": front})
    P.bx(m, 3, 7, 0, 2.4, 1.2, 2, "#e53935")
    P.bx(m, -2.5, 7, 0, 3, 1.4, 2.5, "#2a2d37")
    P.bx(m, 0, -1.5, 3.2, 8, 1.5, 0.5, lambda f: f.fill("#ffffff"))   # photo coming out
    return P.done(m)


def detector():
    m = P.new("ix.detector")
    P.bx(m, 0, 0, 0, 1.4, 10, 1.4, "#3a3f4a")
    P.bx(m, 0, 8, 1, 2.4, 3, 2.4, lambda f: f.fill("#ffd23f").rect(0, 1, f.w, 1, "#e53935"))
    P.bx(m, 0, -1, -2.5, 7, 1, 7, {"all": lambda f: f.fill("#ffb300"), "top": lambda f: f.fill("#ffb300").ellipse(f.w / 2, f.h / 2, 2.4, 2.4, "#fff3b0").border("#c69a20")})

    def screen(f):
        f.fill("#2a2d37")
        f.rect(1, 1, f.w - 2, f.h - 2, "#8fe38a")
        for i in range(3):
            f.rect(2 + i * 2, f.h - 2 - i, 1, i + 1, "#2e7d32")
    P.bx(m, 0, 5, -1.2, 3.4, 3, 0.6, {"front": screen, "all": lambda f: f.fill("#2a2d37")})
    return P.done(m)


def chip():
    m = P.new("ix.chip")

    def top(f):
        f.fill("#2e7d32", 0.04)
        f.rect(2, 2, f.w - 4, f.h - 4, "#1b5e20")
        f.rect(f.w // 2 - 2, f.h // 2 - 2, 4, 4, "#2a2d37")
        for x in range(1, f.w - 1, 2):
            f.px(x, 0, GOLD); f.px(x, f.h - 1, GOLD)
        f.ellipse(f.w / 2, f.h / 2, 1.2, 1.2, "#ff1744")
    P.bx(m, 0, 0, 0, 9, 1.2, 7, {"all": lambda f: f.fill("#1b5e20"), "top": top})
    return P.done(m)


def mamadeira_arcoiris():
    m = P.new("ix.mamadeira_arcoiris")
    P.bottle("x", m=m, milk="#ff8ad8", ring="#9b6bff", sparkle="#ffffff")
    # repaint the milk with rainbow stripes (simple overlay: add thin coloured bands as tiny cubes)
    for i, c in enumerate(("#e53935", "#ffb300", "#fdd835", "#43a047", "#1e88e5")):
        P.bx(m, 0, 0.4 + i * 0.9, 0, 4.15, 0.8, 4.15, lambda f, c=c: f.fill(c))
    return P.done(m)


def coroa_wear(m, r):
    C.B(m, r, "head")
    o, s = r.box["head"]
    top = r.head_y + s[1]
    g = lambda f: f.fill(GOLD, 0.05).hline(f.h - 1, shade(GOLD, 0.75))  # noqa: E731
    w = s[0] - 1
    m.cube("head", (-w / 2, top - 0.5, -w / 2), (w, 2.2, w), {"all": g, "top": lambda f: f.fill((0, 0, 0, 0), 0)}, inflate=0.3)
    for (x, z) in ((-w / 2, -w / 2), (w / 2 - 1.4, -w / 2), (-w / 2, w / 2 - 1.4), (w / 2 - 1.4, w / 2 - 1.4), (-0.7, -w / 2), (-0.7, w / 2 - 1.4), (-w / 2, -0.7), (w / 2 - 1.4, -0.7)):
        m.cube("head", (x, top + 1.7, z), (1.4, 2, 1.4), lambda f: f.fill(GOLD, 0.05), inflate=0.3)
    for (x, c) in ((-2.6, "#e53935"), (-0.7, "#1e88e5"), (1.2, "#43a047")):
        m.cube("head", (x, top + 0.2, -w / 2 - 0.55), (1.4, 1.4, 0.4), lambda f, c=c: f.fill(c).px(0, 0, "#ffffff"))


def oculos_wear(m, r):
    C.B(m, r, "head")
    o, s = r.box["head"]
    z = o[2] - 0.45
    y = r.head_y + s[1] * 0.42
    w = s[0]
    lens = lambda f: f.fill("#15151c", 0).rect(0, 0, f.w, 1, "#2a2d37").px(1, 1, "#7fd3ff")  # noqa: E731
    m.cube("head", (-w * 0.44, y, z), (w * 0.38, s[1] * 0.26, 0.5), {"all": lambda f: f.fill("#15151c"), "front": lens})
    m.cube("head", (w * 0.06, y, z), (w * 0.38, s[1] * 0.26, 0.5), {"all": lambda f: f.fill("#15151c"), "front": lens})
    m.cube("head", (-w * 0.08, y + s[1] * 0.15, z), (w * 0.16, 0.6, 0.5), lambda f: f.fill("#15151c"))
    m.cube("head", (-w / 2 - 0.4, y + s[1] * 0.15, z), (0.5, 0.6, s[2] * 0.6), lambda f: f.fill("#15151c"))
    m.cube("head", (w / 2 - 0.1, y + s[1] * 0.15, z), (0.5, 0.6, s[2] * 0.6), lambda f: f.fill("#15151c"))


def capa_wear(m, r):
    C.add_cape(m, r, "#1e88e5", "#ffd23f")
    bd = r.body[2]
    m.cube("body", (-2, r.body_y + 3, bd / 2 + 1.5), (4, 4, 0.4),
           {"back": lambda f: f.fill("#ffd23f").ellipse(f.w / 2, f.h / 2, 2.6, 2.6, "#ffffff").rect(f.w // 2 - 1, f.h // 2 - 2, 2, 4, "#1e88e5")})


WEARABLES = [("coroa", "head", "Coroa do Chefinho", 3, coroa_wear),
             ("oculos_espiao", "head", "Óculos de Espião", 2, oculos_wear),
             ("capa_heroi", "chest", "Capa de Herói Baby Corp", 4, capa_wear)]


def wearable_model(wid, builder):
    m = Model("x.roupa." + wid, Atlas(2), bounds=(2, 3, 1))
    builder(m, BABY)
    m.atlas.pack()
    return m


# ------------------------------------------------------------------ block models / textures
def trofeu():
    m = P.new("x.bloco.trofeu")
    g = lambda f: f.fill(GOLD, 0.05)  # noqa: E731
    P.bx(m, 0, 0, 0, 10, 2, 10, lambda f: f.fill("#5d4037", 0.05))
    P.bx(m, 0, 2, 0, 7, 2, 7, lambda f: f.fill("#4e342e").rect(1, 0, f.w - 2, f.h, "#ffd23f") if f.h > 1 else f.fill("#4e342e"))
    P.bx(m, 0, 4, 0, 2.4, 4, 2.4, g)
    P.bx(m, 0, 8, 0, 8, 2, 8, g)
    P.bx(m, 0, 10, 0, 9, 5, 9, {"all": lambda f: f.fill(GOLD, 0.05).ellipse(f.w / 2, f.h / 2, 2, 2, "#fff3b0"), "top": lambda f: f.fill("#c69a20")})
    P.bx(m, -5.6, 10.5, 0, 1.4, 3.5, 3, g); P.bx(m, 5.6, 10.5, 0, 1.4, 3.5, 3, g)
    return P.done(m)


def prova():
    m = P.new("x.bloco.prova")

    def top(f):
        f.fill((0, 0, 0, 0), 0)
        f.ellipse(f.w * 0.35, f.h * 0.5, f.w * 0.3, f.h * 0.4, "#4fc3f7")         # blue puddle
        f.rect(int(f.w * 0.55), int(f.h * 0.25), int(f.w * 0.35), int(f.h * 0.45), "#fff8e1")
        f.rect(int(f.w * 0.58), int(f.h * 0.3), int(f.w * 0.28), 1, "#e53935")
    m.cube("root", (-7, 0.1, -6), (14, 0, 12), {"top": top})
    P.bx(m, -2, 0, 2, 3, 2.4, 3, lambda f: f.fill((200, 235, 250, 255)).rect(0, f.h // 2, f.w, f.h, "#4fc3f7"))   # small bottle
    P.bx(m, 4, 0, -3, 5, 0.6, 2.5, lambda f: f.fill("#ffd23f"))   # numbered evidence tag
    P.bx(m, 4, 0.6, -3, 1.4, 1.6, 1.4, lambda f: f.fill("#2a2d37"))
    return P.done(m)


def tesouro():
    m = P.new("x.bloco.tesouro")

    def front(f):
        f.fill("#8d5a2b", 0.06)
        f.border("#5d3a1a")
        f.stripes("#6d4420", 4, 1)
        f.rect(f.w // 2 - 2, 2, 4, 5, GOLD)
        f.rect(f.w // 2 - 1, 4, 2, 2, "#5d3a1a")
    P.bx(m, 0, 0, 0, 14, 8, 10, {"all": lambda f: f.fill("#8d5a2b", 0.06).border("#5d3a1a").stripes("#6d4420", 4, 1), "front": front})
    P.bx(m, 0, 8, 0, 14.4, 4, 10.4, {"all": lambda f: f.fill("#8d5a2b", 0.06).border(GOLD), "top": lambda f: f.fill("#8d5a2b", 0.06).border(GOLD).rect(f.w // 2 - 1, 0, 2, f.h, GOLD)})
    P.bx(m, -3, 12, 0, 3, 1.4, 3, GOLD); P.bx(m, 2.5, 12, 1, 3, 1.4, 3, "#ffe680")      # coins on top
    return P.done(m)


def laser():
    m = P.new("x.bloco.laser")

    def face(f):
        f.fill("#3a3f4a", 0.04)
        f.border("#2a2f38")
        f.ellipse(f.w / 2, f.h / 2, 4, 4, "#7a1f2a")
        f.ellipse(f.w / 2, f.h / 2, 2.5, 2.5, "#ff1744")
        f.px(int(f.w / 2) - 1, int(f.h / 2) - 1, "#ffcdd2")
    P.bx(m, 0, 0, 0, 16, 16, 16, {"all": face, "top": lambda f: f.fill("#3a3f4a", 0.04).border("#a8232e"), "bottom": lambda f: f.fill("#2a2f38")})
    return P.done(m)


NOTAS = {"vermelha": "#e53935", "azul": "#1e88e5", "verde": "#43a047", "amarela": "#fdd835"}
NOTA_SIMBOLO = {"vermelha": "♥", "azul": "★", "verde": "♣", "amarela": "●"}


def nota_textures(cor, hexc):
    out = {}
    for aceso in (False, True):
        base = rgb(hexc) if aceso else rgb(shade(hexc, 0.55))
        im = Image.new("RGBA", (32, 32), base)
        d = ImageDraw.Draw(im)
        d.rectangle((0, 0, 31, 31), outline=(255, 255, 255, 255) if aceso else rgb(shade(hexc, 0.35)), width=2)
        inner = (255, 255, 255, 255) if aceso else rgb(shade(hexc, 0.8))
        if cor == "vermelha":
            d.ellipse((8, 9, 16, 17), fill=inner); d.ellipse((15, 9, 23, 17), fill=inner); d.polygon(((8, 14), (23, 14), (16, 24)), fill=inner)
        elif cor == "azul":
            import math
            pts = [(16 + (9 if i % 2 == 0 else 4) * math.sin(i * math.pi / 5), 16 - (9 if i % 2 == 0 else 4) * math.cos(i * math.pi / 5)) for i in range(10)]
            d.polygon(pts, fill=inner)
        elif cor == "verde":
            for (x, y) in ((16, 11), (11, 17), (21, 17)):
                d.ellipse((x - 4, y - 4, x + 4, y + 4), fill=inner)
            d.rectangle((15, 17, 17, 25), fill=inner)
        else:
            d.ellipse((8, 8, 24, 24), fill=inner)
        if aceso:
            for (x, y) in ((4, 4), (27, 6), (5, 26), (26, 27)):
                d.point((x, y), (255, 255, 255, 255))
        out[aceso] = im
    side = Image.new("RGBA", (32, 32), rgb(shade(hexc, 0.45)))
    ImageDraw.Draw(side).rectangle((0, 0, 31, 3), fill=rgb(shade(hexc, 0.7)))
    out["lado"] = side
    return out


# ------------------------------------------------------------------ items (registry)
ITEMS = [
    # id, name, description, components, icon factory, stack
    ("relogio", "Relógio de Missões", "Use para ver as 10 Missões Extras, começar uma missão e viajar até ela.", {"chefinhox:usar": {"tipo": "relogio"}}, relogio, 1),
    ("camera", "Câmera Instantânea", "Mire num personagem (ou na mamadeira gigante) e use para tirar uma foto.", {"chefinhox:usar": {"tipo": "camera"}}, camera, 1),
    ("detector", "Detector de Tesouros", "Segure na mão: ele apita mais rápido perto de um tesouro enterrado.", {}, detector, 1),
    ("chip_robo", "Chip do Robô", "Chave para enfrentar o Robô Gigante do Francis na arena.", {}, chip, 1),
    ("mamadeira_arcoiris", "Mamadeira Arco-Íris", "Velocidade, pulo e brilho por 30 segundos, com confete!", "food", mamadeira_arcoiris, 16),
]


def item_json(iid, comps, stack):
    c = {"minecraft:icon": {"textures": {"default": "chefinhox_" + iid}},
         "minecraft:display_name": {"value": f"item.chefinhox:{iid}.name"},
         "minecraft:max_stack_size": {"value": stack}}
    if comps == "food":
        c.update({"minecraft:food": {"nutrition": 6, "saturation_modifier": 0.8, "can_always_eat": True, "using_converts_to": "chefinho:mamadeira_vazia"},
                  "minecraft:use_modifiers": {"use_duration": 1.6, "movement_modifier": 0.35}, "minecraft:use_animation": {"value": "drink"}})
    else:
        c.update(comps)
    return c
