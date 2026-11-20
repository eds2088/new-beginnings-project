"""Concrete player model, wearables and NPC cast built with content.chars."""
from mc.model import Atlas, Model, shade

from . import chars as C
from .chars import BLACK, WHITE, Rig, face

BABY = Rig("baby")
PINK, PINK2 = "#ff6fae", "#ffb3d4"
NAVY, GRAY, BCBLUE = "#22335c", "#70757f", "#4aa3e0"
PLAYER_SCALE = 0.58


# ------------------------------------------------------------------ player
def player_model(skin_name):
    """Third-person baby geometry (with selectable hair + backpack bones) and first-person arm geometry
    sharing one atlas. Returns (tp_model, fp_model)."""
    skin = C.SKINS[skin_name]
    atlas = Atlas(2)
    m = Model("bebe", atlas, bounds=(2, 3, 1))
    eyes = {"clara": "#4a7fb5", "rosada": "#5b8f4a", "morena": "#6b4423", "parda": "#4a2f1a", "escura": "#3a2416"}[skin_name]
    brows = {"clara": "#b08a4a", "rosada": "#7a5230", "morena": "#3a2616", "parda": "#2a1a10", "escura": "#1a1010"}[skin_name]
    C.base(m, BABY, skin, face(skin, eyes, brows))
    for i, h in enumerate(C.HAIRS):
        if h:
            m.bone(f"cabelo{i}", BABY.pivot["head"], parent="head")
            h[1](m, BABY, f"cabelo{i}")
    m.bone("mochila1", BABY.pivot["body"], parent="body")
    C.add_backpack(m, BABY, PINK, WHITE, "mochila1", "#d94a8c")
    m.bone("mochila2", BABY.pivot["body"], parent="body")
    C.add_backpack(m, BABY, "#4aa3e0", WHITE, "mochila2", "#2f6fb0")
    fp = Model("bebe_fp", atlas, bounds=(2, 3, 1))
    sk = lambda f: f.fill(skin, 0.035)  # noqa: E731
    for bn, piv, par in (("root", (0, 0, 0), None), ("waist", (0, 12, 0), "root"), ("body", (0, 24, 0), "waist"),
                         ("head", (0, 24, 0), "body"), ("rightArm", (-5, 22, 0), "body"), ("leftArm", (5, 22, 0), "body"),
                         ("rightItem", (-6, 15, 1), "rightArm"), ("leftItem", (6, 15, 1), "leftArm"),
                         ("rightLeg", (-1.9, 12, 0), "root"), ("leftLeg", (1.9, 12, 0), "root")):
        fp.bone(bn, piv, parent=par)
    fp.cube("rightArm", (-8, 12, -2), (4, 12, 4), sk)
    fp.cube("leftArm", (4, 12, -2), (4, 12, 4), sk)
    atlas.pack()
    return m, fp


# ------------------------------------------------------------------ wearables
def _jacket(col, shirt=WHITE, tie=BLACK, trim=None, buttons=None, watch=False):
    def b(m, r):
        C.add_top(m, r, col, 1.0, front=C.suit_front(col, shirt, tie, buttons), cuff=trim or shirt)
        C.add_collar(m, r, shirt)
        if tie:
            C.add_tie3d(m, r, tie)
        if watch:
            C.add_watch(m, r)
    return b


def _stars(col, star):
    def p(f):
        f.fill(col, 0.04)
        f.dots(star, 6, 2)
    return p


def _badge_front(col, badge="#ffd23f", belt=None):
    def p(f):
        f.fill(col, 0.04)
        f.rect(f.w - 6, 2, 3, 3, badge)
        f.vline(f.w // 2, shade(col, 0.75))
        if belt:
            f.rect(0, f.h - 3, f.w, 2, belt); f.rect(f.w // 2 - 1, f.h - 3, 3, 2, badge)
    return p


def _labcoat(m, r):
    def fr(f):
        f.fill(WHITE, 0.03)
        f.vline(f.w // 2, "#c9ced6")
        f.rect(f.w // 2 - 3, 0, 6, 3, "#8fd0ff")       # blue shirt at the neck
        f.rect(2, f.h // 2, 4, 4, "#e4e7ec"); f.rect(3, f.h // 2 - 2, 1, 3, "#e0453a"); f.rect(4, f.h // 2 - 2, 1, 3, "#3a6fe0")
        for y in range(4, f.h - 1, 4):
            f.px(f.w // 2 + 2, y, "#9aa0aa")
    C.add_top(m, r, WHITE, 1.0, front=fr, y0=r.body_y - (0.5 if r.diaper else -1), infl=0.45)
    C.add_collar(m, r, "#e9ecf0")


def _dino_body(m, r):
    def fr(f):
        f.fill("#4caf50", 0.05)
        f.ellipse(f.w / 2, f.h * 0.55, f.w * 0.3, f.h * 0.42, "#ffe082")
    C.add_top(m, r, "#4caf50", 1.0, front=fr, y0=r.body_y - 1, infl=0.5)
    bd = r.body[2]
    for i, (y, s) in enumerate(((r.body_y + 6, 2.0), (r.body_y + 3, 1.8))):
        m.cube("body", (-0.8, y, bd / 2 + 0.5), (1.6, s, 1.6), lambda f: f.fill("#ff8f3d", 0.05))
    m.cube("body", (-1.5, r.body_y - 0.5, bd / 2 + 0.3), (3, 3, 3.5), lambda f: f.fill("#4caf50", 0.05))      # tail
    m.cube("body", (-1.0, r.body_y - 0.5, bd / 2 + 3.8), (2, 2, 2.5), lambda f: f.fill("#43a047", 0.05))


def _bib(m, r):
    C.B(m, r, "body")
    bd = r.body[2]

    def fr(f):
        f.fill("#fff6d6", 0.03)
        f.border("#59b36a")
        f.ellipse(f.w / 2, f.h / 2 + 1, 3, 3, "#ffd23f")        # little duck
        f.px(f.w // 2 + 2, f.h // 2, "#ff8f3d")
    m.cube("body", (-3.2, r.head_y - 6, -bd / 2 - 0.7), (6.4, 6, 0.6), {"all": lambda f: f.fill("#fff6d6"), "front": fr})
    m.cube("body", (-4.2, r.head_y - 0.9, -bd / 2 - 0.5), (8.4, 0.9, bd + 1.0), lambda f: f.fill("#59b36a"))


def _slippers(m, r):
    C.add_shoes(m, r, "#f7f7fa", sole="#f7b6cf", h=2.4, toe=1.6)
    for bn, x in (("rightLeg", -3.4), ("leftLeg", 0.6)):
        m.cube(bn, (x, 2.4, -3.4), (0.9, 2.6, 0.7), lambda f: f.fill("#f7f7fa").rect(0, 1, 1, 3, "#f7b6cf"))
        m.cube(bn, (x + 1.9, 2.4, -3.4), (0.9, 2.6, 0.7), lambda f: f.fill("#f7f7fa").rect(0, 1, 1, 3, "#f7b6cf"))


WEARABLES = [
    # id, slot, pt-BR name, protection, builder(m, r), set id
    ("terno_paleto", "chest", "Paletó do Chefinho", 5, _jacket(BLACK, watch=True), "chefinho"),
    ("terno_calca", "legs", "Calça Social do Chefinho", 4, lambda m, r: C.add_pants(m, r, BLACK), "chefinho"),
    ("terno_sapatos", "feet", "Sapatos Sociais do Chefinho", 2, lambda m, r: C.add_shoes(m, r, "#141418", sole="#3a3a44"), "chefinho"),
    ("staci_camiseta", "chest", "Camiseta da Staci", 3,
     lambda m, r: C.add_top(m, r, WHITE, 0.4, front=C.shirt_front(WHITE, collar="#ffd9ea"), cuff=PINK2), "staci"),
    ("staci_tutu", "legs", "Tutu Rosa da Staci", 3, lambda m, r: C.add_skirt(m, r, PINK, PINK2, "#e0408a"), "staci"),
    ("staci_sapatilhas", "feet", "Sapatilhas da Staci", 2, lambda m, r: C.add_shoes(m, r, "#b9bcc6", sole="#8d909b", strap=PINK), "staci"),
    ("jimbo_fralda", "legs", "Fralda com Alfinete do Jimbo", 3, lambda m, r: C.add_diaper(m, r, WHITE, pin="#f0c040", infl=0.35), "jimbo"),
    ("jimbo_babador", "chest", "Babador do Jimbo", 2, _bib, "jimbo"),
    ("func_camisa", "chest", "Camisa de Funcionário Baby Corp", 3,
     lambda m, r: (C.add_top(m, r, "#dfeeff", 0.45, front=C.shirt_front("#dfeeff", collar=WHITE, detail=lambda f: f.rect(f.w - 6, 3, 4, 3, BCBLUE))),
                   C.add_tie3d(m, r, NAVY)), "funcionario"),
    ("func_short", "legs", "Short de Funcionário Baby Corp", 3, lambda m, r: C.add_pants(m, r, NAVY, length=0.45), "funcionario"),
    ("exec_paleto", "chest", "Paletó Executivo", 5, _jacket(GRAY, WHITE, "#c0392b", buttons="#d8d8d8"), "executivo"),
    ("exec_calca", "legs", "Calça Executiva", 4, lambda m, r: C.add_pants(m, r, GRAY), "executivo"),
    ("seg_colete", "chest", "Uniforme de Segurança", 6,
     lambda m, r: C.add_top(m, r, NAVY, 0.5, front=_badge_front(NAVY, belt="#15151c"), cuff="#15151c"), "seguranca"),
    ("seg_calca", "legs", "Calça de Segurança", 4, lambda m, r: C.add_pants(m, r, "#1b2747", stripe="#ffd23f"), "seguranca"),
    ("seg_quepe", "head", "Quepe de Segurança", 3, lambda m, r: C.add_cap(m, r, NAVY, badge="#ffd23f"), "seguranca"),
    ("jaleco", "chest", "Jaleco de Cientista Bebê", 3, _labcoat, "cientista"),
    ("pijama_camisa", "chest", "Pijama de Estrelas (cima)", 2,
     lambda m, r: C.add_top(m, r, "#7fb2ff", 1.0, front=_stars("#7fb2ff", "#fff3a0"), back=_stars("#7fb2ff", "#fff3a0"), cuff=WHITE), "pijama"),
    ("pijama_calca", "legs", "Pijama de Estrelas (baixo)", 2, lambda m, r: C.add_pants(m, r, "#7fb2ff", shoe_gap=0.5), "pijama"),
    ("pantufas", "feet", "Pantufas de Coelhinho", 1, _slippers, "pijama"),
    ("dino_capuz", "head", "Capuz de Dinossauro", 2, lambda m, r: C.add_dino_hood(m, r), "dino"),
    ("dino_corpo", "chest", "Fantasia de Dinossauro", 3, _dino_body, "dino"),
    ("dino_pernas", "legs", "Patas de Dinossauro", 2, lambda m, r: C.add_pants(m, r, "#43a047", shoe_gap=0), "dino"),
    ("tina_terninho", "chest", "Terninho da Tina", 5, _jacket(BLACK, WHITE, "#ffd23f"), "tina"),
    ("fralda_protecao", "legs", "Fralda de Proteção", 5,
     lambda m, r: C.add_diaper(m, r, "#cfe8ff", pin="#4aa3e0", infl=0.45, pattern="#4aa3e0"), "especial"),
    ("cobertor", "chest", "Cobertor de Defesa", 4, lambda m, r: C.add_cape(m, r, "#8ed1ff", "#ffffff"), "especial"),
    ("chupeta_especial", "head", "Chupeta Especial Baby Corp", 1, lambda m, r: C.add_pacifier(m, r, "#6fc3ff", "#ffd23f", WHITE), "chupeta"),
    ("chupeta_teleporte", "head", "Chupeta de Teletransporte", 1, lambda m, r: C.add_pacifier(m, r, "#9b6bff", "#5ff0ff", "#e8dcff"), "chupeta"),
]
SLOT_BONES = {"head": ("head",), "chest": ("body", "rightArm", "leftArm"), "legs": ("body", "rightLeg", "leftLeg"), "feet": ("rightLeg", "leftLeg")}


def wearable_model(wid, builder):
    m = Model("roupa." + wid, Atlas(2), bounds=(2, 3, 1))
    builder(m, BABY)
    m.atlas.pack()
    return m


# ------------------------------------------------------------------ NPCs
def _npc(rig, skin, facekw, hair=None, clothes=(), extra=None, diaper=None):
    def build(ident):
        r = Rig(rig)
        m = Model("npc." + ident, Atlas(2), bounds=(3, 4, 1.5))
        sk = C.SKINS.get(skin, skin)
        C.base(m, r, sk, face(sk, **facekw), diaper=diaper)
        for c in clothes:
            c(m, r)
        if hair:
            hair(m, r)
        if extra:
            extra(m, r)
        m.atlas.pack()
        return m, r
    return build


def _suit(col, shirt=WHITE, tie=BLACK, shoes="#141418", trim=None, buttons=None, vest=None):
    def b(m, r):
        C.add_top(m, r, col, 1.0, front=C.suit_front(col, vest or shirt, tie, buttons), cuff=trim or shirt)
        C.add_collar(m, r, shirt)
        if tie:
            C.add_tie3d(m, r, tie)
        C.add_pants(m, r, col)
        C.add_shoes(m, r, shoes, sole="#33333c")
    return b


def _casual(top, pants, shoes="#444a58", sleeve=0.4, length=1.0, front=None, sleeve_col=None, collar=None):
    def b(m, r):
        C.add_top(m, r, top, sleeve, front=front or C.shirt_front(top, collar=collar), sleeve_col=sleeve_col)
        C.add_pants(m, r, pants, length=length)
        C.add_shoes(m, r, shoes, sole=shade(shoes, 0.6))
    return b


def _onesie(col, trim=WHITE, detail=None):
    def b(m, r):
        C.add_top(m, r, col, 0.5, front=C.shirt_front(col, collar=trim, detail=detail), y0=r.body_y - 1, infl=0.55, cuff=trim)
    return b


def _hair(fn, *a, **k):
    return lambda m, r: fn(m, r, *a, **k)


def _cat_ears(col):
    def b(m, r):
        C.hair_cap(m, r, col, top=2.4, back=0.7, fringe=1.2)
        top = r.head_y + r.head[1]
        for x in (-3.6, 1.6):
            m.cube("head", (x, top + 0.3, -1), (2, 2.4, 2), lambda f: f.fill(col, 0.07))
            m.cube("head", (x + 0.5, top + 2.7, -0.5), (1, 1, 1), lambda f: f.fill(col, 0.07))
    return b


def _walker(m, r):
    """Mega Fat CEO Baby's baby walker ring."""
    y = r.body_y + 1
    w = r.body[0] + 7
    p = lambda f: f.fill("#f4d35e", 0.04)  # noqa: E731
    m.cube("waist", (-w / 2, y, -w / 2), (w, 2, 2), p); m.cube("waist", (-w / 2, y, w / 2 - 2), (w, 2, 2), p)
    m.cube("waist", (-w / 2, y, -w / 2), (2, 2, w), p); m.cube("waist", (w / 2 - 2, y, -w / 2), (2, 2, w), p)
    for x in (-w / 2, w / 2 - 1.5):
        for z in (-w / 2, w / 2 - 1.5):
            m.cube("waist", (x, 0, z), (1.5, y, 1.5), lambda f: f.fill("#9aa0aa"))


def _sideburns(m, r):
    o, s = r.box["head"]
    for x in (o[0] - 0.3, o[0] + s[0] - 0.7):
        m.cube("head", (x, r.head_y + 2, -1.5), (1, 4, 2), lambda f: f.fill("#5a3a22", 0.06))


LAB = lambda m, r: (_labcoat(m, r), C.add_pants(m, r, "#3b4a66", length=0.5) if not r.diaper else None, C.add_shoes(m, r, "#e8e8ee"))  # noqa: E731
SEC = lambda m, r: (C.add_top(m, r, NAVY, 0.5, front=_badge_front(NAVY, belt="#15151c")), C.add_pants(m, r, "#1b2747", stripe="#ffd23f"),  # noqa: E731
                    C.add_shoes(m, r, "#15151c"), C.add_cap(m, r, NAVY, badge="#ffd23f"))
WORKER = lambda m, r: (C.add_top(m, r, "#dfeeff", 0.45, front=C.shirt_front("#dfeeff", collar=WHITE)), C.add_tie3d(m, r, NAVY),  # noqa: E731
                       C.add_pants(m, r, NAVY, length=0.45), C.add_shoes(m, r, "#2a2a33"))

# id: (pt-BR name, [variants: builder], client scale, collision (w,h), kind)
#   kind: baby | kid | adult  (used for behaviour + family tags)
NPCS = {
    "chefinho": ("Poderoso Chefinho", [_npc("baby", "clara", dict(eyes="#3f9a5c", brows="#b08a4a", mouth="smirk", serious=True),
                                            _hair(C.hair_tuft, "#f2d06b"), [_suit(BLACK)], C.add_watch)], 1.0, "baby"),
    "staci": ("Staci", [_npc("baby", "rosada", dict(eyes="#5b3a22", brows="#17171c", lashes=True),
                             _hair(C.hair_staci), [lambda m, r: C.add_top(m, r, WHITE, 0.4, front=C.shirt_front(WHITE, collar="#ffd9ea"), cuff=PINK2),
                                                    lambda m, r: C.add_skirt(m, r, PINK, PINK2, "#e0408a"),
                                                    lambda m, r: C.add_shoes(m, r, "#b9bcc6", sole="#8d909b", strap=PINK)])], 1.0, "baby"),
    "jimbo": ("Jimbo", [_npc("big", "clara", dict(eyes="#4f9a4a", brows="#d98a40", mouth="open", teeth=True),
                             _hair(C.hair_cap, "#e8964a", top=1.6, back=0.35, fringe=0, sides=0, infl=0.25),
                             [lambda m, r: C.add_diaper(m, r, WHITE, pin="#f0c040", infl=0.2)])], 1.12, "baby"),
    "trigemeo": ("Trigêmeo", [_npc("baby", "clara", dict(eyes="#6b4423", brows="#5a3a22"), _hair(C.hair_cap, "#6a4226", top=2.4, fringe=1.2),
                                   [_onesie("#9fd0f5", WHITE)])], 1.0, "baby"),
    "mega_fat": ("Mega Fat CEO Baby", [_npc("big", "clara", dict(eyes="#4a7fb5", brows="#c9a45a", mouth="frown", serious=True),
                                            _hair(C.hair_tuft, "#e9d48a"), [_suit(NAVY, WHITE, "#f0c040")], _walker)], 1.3, "baby"),
    "magnus": ("Magnus", [_npc("baby", "clara", dict(eyes="#3f9a5c", brows="#a8421f"), _hair(C.hair_cap, "#c0492a", top=2.2, back=0.4, fringe=0.8, sides=0.2),
                               [_suit("#7a5230", WHITE, "#3a2616", trim=WHITE)])], 1.0, "baby"),
    "hendershot": ("Hendershot", [_npc("baby", "parda", dict(eyes="#4a2f1a", brows="#7a2f1a", lashes=True), _hair(C.hair_curly, "#8a3a22"),
                                       [_suit(BLACK, WHITE, "#ffd23f", trim=WHITE)])], 1.0, "baby"),
    "simmons": ("Simmons", [_npc("baby", "morena", dict(eyes="#4a2f1a", brows="#3a2616", lashes=True, glasses="#22222a"),
                                 _hair(C.hair_bun, "#3a2616"), [LAB])], 1.0, "baby"),
    "amal": ("Amal", [_npc("baby", "parda", dict(eyes="#3a2416", brows="#1a1010"), _hair(C.hair_cap, "#1d1a1c"), [WORKER])], 1.0, "baby"),
    "funcionario": ("Funcionário Baby Corp", [
        _npc("baby", "clara", dict(eyes="#4a7fb5", brows="#6b4a2f"), _hair(C.hair_cap, "#8a5a2f"), [WORKER]),
        _npc("baby", "escura", dict(eyes="#3a2416", brows="#1a1010", lashes=True), _hair(C.hair_curly, "#1d1a1c"), [WORKER]),
        _npc("baby", "morena", dict(eyes="#6b4423", brows="#3a2616"), _hair(C.hair_pigtails, "#2a1d16", "#4aa3e0"), [WORKER]),
        _npc("baby", "rosada", dict(eyes="#5b8f4a", brows="#b5482a"), _hair(C.hair_cap, "#d9763a", top=2.4), [WORKER])], 1.0, "baby"),
    "cientista": ("Cientista Baby Corp", [
        _npc("baby", "clara", dict(eyes="#4a7fb5", brows="#6b4a2f", glasses="#22222a"), _hair(C.hair_cap, "#b9bcc6", top=2.0, fringe=0), [LAB]),
        _npc("baby", "parda", dict(eyes="#4a2f1a", brows="#1a1010", glasses="#c0392b", lashes=True), _hair(C.hair_bun, "#1d1a1c"), [LAB])], 1.0, "baby"),
    "guarda": ("Guarda Baby Corp", [
        _npc("baby", "morena", dict(eyes="#4a2f1a", brows="#2a1a10", mouth="flat", serious=True), None, [SEC]),
        _npc("baby", "clara", dict(eyes="#4a7fb5", brows="#6b4a2f", mouth="flat", serious=True), None, [SEC])], 1.0, "baby"),
    "tina": ("Tina Templeton", [_npc("baby", "clara", dict(eyes="#4a7fb5", brows="#8a3a22", lashes=True), _hair(C.hair_pigtails, "#9a4528", "#ffd23f"),
                                     [_suit(BLACK, WHITE, "#ffd23f")])], 1.0, "baby"),
    "bebe": ("Bebê", [
        _npc("baby", "clara", dict(eyes="#4a7fb5", brows="#b08a4a", mouth="open"), _hair(C.hair_cap, "#e8c460", top=2.0, fringe=1.0), [_onesie("#ffe082", WHITE)]),
        _npc("baby", "escura", dict(eyes="#3a2416", brows="#1a1010"), _hair(C.hair_curly, "#1d1a1c"), [_onesie("#ff8a80", WHITE)]),
        _npc("baby", "morena", dict(eyes="#6b4423", brows="#3a2616", lashes=True), _hair(C.hair_pigtails, "#3a2616", PINK), [_onesie("#b39ddb", WHITE)]),
        _npc("baby", "rosada", dict(eyes="#5b8f4a", brows="#b5482a"), None, [])], 1.0, "baby"),
    "tim": ("Tim Templeton", [_npc("kid", "clara", dict(eyes="#4a7fb5", brows="#5a3a22"), _hair(C.hair_cap, "#6a4226", top=2.6, fringe=2.0),
                                   [_casual(WHITE, "#3f66a8", "#2f5fb5", sleeve=0.7, length=0.5, sleeve_col="#f6cf3f")])], 0.74, "kid"),
    "tabitha": ("Tabitha Templeton", [_npc("kid", "clara", dict(eyes="#7b52b5", brows="#5a3a22", lashes=True, glasses="#8a3a8a"),
                                           _hair(C.hair_cap, "#6a4226", top=2.6, back=0.85, fringe=1.6, sides=0.8), [_casual("#b085e0", "#3b4a66", "#e8e8ee", sleeve=1.0)])], 0.74, "kid"),
    "danny": ("Danny Petrosky", [_npc("kid", "morena", dict(eyes="#4a2f1a", brows="#1a1010", mouth="open", teeth=True), _hair(C.hair_curly, "#1d1a1c"),
                                      [_casual("#e0453a", "#4a5d3a", "#f4f4f2", length=0.5)])], 0.74, "kid"),
    "janice": ("Janice Templeton", [_npc("adult_f", "clara", dict(eyes="#4a7fb5", brows="#5a3a22", lashes=True, lip="#c0392b", blush=False),
                                         _hair(C.hair_bun, "#6b4a2f"), [_casual("#b79be0", "#3f66a8", "#3f66a8", sleeve=0.6, length=0.8, collar=WHITE)])], 0.9375, "adult"),
    "ted": ("Ted Templeton", [_npc("adult", "clara", dict(eyes="#6b4423", brows="#5a3a22", glasses="#22222a", blush=False), _hair(C.hair_cap, "#6a4226", top=2.2, fringe=1.0),
                                   [_casual("#a8d8a0", "#6b6f78", "#15151c", sleeve=1.0, front=C.suit_front("#a8d8a0", WHITE, None, buttons="#e8e8e8"))])], 0.9375, "adult"),
    "gigi": ("Vovó Gigi", [_npc("adult_f", "clara", dict(eyes="#4a7fb5", brows="#b9bcc6", old=True, glasses="#8a8f9a", blush=False), _hair(C.hair_bun, "#c9ccd6"),
                                [_casual("#3fa7a0", "#5a4a3a", "#3a2a1a", sleeve=1.0)])], 0.9, "adult"),
    "marsha": ("Marsha Krinkle", [_npc("adult_f", "clara", dict(eyes="#3f9a5c", brows="#b08a4a", lashes=True, lip="#d0304a", blush=False),
                                       _hair(C.hair_cap, "#f2d06b", top=2.6, back=0.9, fringe=1.4, sides=0.85), [_suit("#d0304a", WHITE, None, shoes="#d0304a")])], 0.9375, "adult"),
    "francis": ("Francis Francis", [_npc("slim", "clara", dict(eyes="#4a7fb5", brows="#c9a45a", mouth="smirk", glasses="#111116", blush=False),
                                         _hair(C.hair_cap, "#ecd27a", top=3.0, back=0.5, fringe=2.2, sides=0.3), [_suit("#4a4d57", WHITE, "#c0392b", vest="#7a1f2a")])], 0.9375, "adult"),
    "eugene": ("Eugene Francis", [_npc("adult", "clara", dict(eyes="#4a4d57", brows="#3a2616", mouth="flat", serious=True, blush=False), None,
                                       [_suit("#2a2d37", WHITE, "#2a2d37")])], 1.12, "adult"),
    "bootsy": ("Bootsy Calico", [_npc("slim", "clara", dict(eyes="#c9a400", brows="#8a5a2f", mouth="open", teeth=True, glasses="#3a2a1a", blush=False),
                                      _cat_ears("#b9783a"), [_suit("#c79a2a", WHITE, BLACK, shoes="#5a3a1a")])], 0.9375, "adult"),
    "estes": ("Frederic Estes", [_npc("adult", "clara", dict(eyes="#6b6f78", brows="#d8dae0", old=True, mouth="frown", moustache="#d8dae0", blush=False),
                                      _hair(C.hair_cap, "#d8dae0", top=1.6, back=0.6, fringe=0, sides=0.5), [_suit("#6b4a3a", "#f0e6c8", "#8a2a2a", buttons="#d8c060")])], 0.9, "adult"),
    "armstrong": ("Dr. Erwin Armstrong", [_npc("slim", "clara", dict(eyes="#4a7fb5", brows="#5a3a22", glasses="#e8e8ee", mouth="smile", blush=False),
                                               _hair(C.hair_cap, "#6a4226", top=2.4, fringe=1.2), [_casual("#f4f4f2", "#7a7d88", "#3a2a1a", sleeve=1.0, front=C.suit_front("#7a5230", "#f4f4f2", None))], _sideburns)], 0.85, "adult"),
    "morador": ("Morador", [
        _npc("adult", "morena", dict(eyes="#4a2f1a", brows="#1a1010", blush=False), _hair(C.hair_cap, "#1d1a1c"), [_casual("#e07a3a", "#3f4a66")]),
        _npc("adult_f", "clara", dict(eyes="#3f9a5c", brows="#8a3a22", lashes=True, lip="#c0392b", blush=False), _hair(C.hair_cap, "#b5482a", top=2.6, back=0.9, sides=0.85), [_casual("#f2c94c", "#5a3a6a", "#f4f4f2")]),
        _npc("adult", "escura", dict(eyes="#3a2416", brows="#1a1010", moustache="#1a1010", blush=False), None, [_casual("#4aa3e0", "#3a3a44", sleeve=1.0)]),
        _npc("adult_f", "parda", dict(eyes="#4a2f1a", brows="#1a1010", lashes=True, blush=False), _hair(C.hair_bun, "#1d1a1c"), [_casual("#e86a9a", "#f4f4f2", "#e86a9a", length=0.7)]),
        _npc("adult", "clara", dict(eyes="#4a7fb5", brows="#b9bcc6", old=True, blush=False), _hair(C.hair_cap, "#c9ccd6", top=1.8, fringe=0), [_casual("#7a9a5a", "#6b5a4a", sleeve=1.0)])], 0.9375, "adult"),
    "guarda_puppyco": ("Guarda da Puppy Co", [_npc("adult", "morena", dict(eyes="#4a2f1a", brows="#1a1010", mouth="frown", serious=True, blush=False), None,
                                                   [lambda m, r: C.add_top(m, r, "#a8232e", 1.0, front=_badge_front("#a8232e", "#ffffff", belt="#15151c")),
                                                    lambda m, r: C.add_pants(m, r, "#2a2d37"), lambda m, r: C.add_shoes(m, r, "#15151c"),
                                                    lambda m, r: C.add_cap(m, r, "#a8232e", badge="#ffffff")])], 0.9375, "adult"),
}


# ------------------------------------------------------------------ animals
def quadruped(ident, body_col, belly, ear_col, kind="dog", spot=None, eye="#15151c", collar=None):
    m = Model("npc." + ident, Atlas(2), bounds=(2, 2, 0.5))
    m.bone("root", (0, 0, 0))
    m.bone("body", (0, 5, 0), parent="root")
    m.bone("head", (0, 7, -4), parent="body")
    for n, x, z in (("leg0", -2, 3), ("leg1", 2, 3), ("leg2", -2, -3), ("leg3", 2, -3)):
        m.bone(n, (x, 4, z), parent="root")
        m.cube(n, (x - 1, 0, z - 1), (2, 4, 2), {"all": lambda f: f.fill(body_col, 0.06), "bottom": lambda f: f.fill(belly)})
    m.bone("tail", (0, 7, 5), parent="body")
    p = lambda f: f.fill(body_col, 0.07)  # noqa: E731

    def side(f):
        f.fill(body_col, 0.07)
        if spot:
            f.ellipse(f.w * 0.6, f.h * 0.4, 3, 2, spot)
        f.rect(0, f.h - 2, f.w, 2, belly)
    m.cube("body", (-3, 3.5, -5), (6, 5, 10), {"all": p, "right": side, "left": side, "bottom": lambda f: f.fill(belly)})
    if collar:
        m.cube("body", (-3, 3.5, -5.2), (6, 5, 1.2), lambda f: f.fill(collar), inflate=0.25)

    def fc(f):
        f.fill(body_col, 0.05)
        w, h = f.w, f.h
        f.rect(2, h // 2 - 2, 2, 2, "#ffffff"); f.rect(w - 4, h // 2 - 2, 2, 2, "#ffffff")
        f.px(3, h // 2 - 1, eye); f.px(w - 4, h // 2 - 1, eye)
        f.rect(w // 2 - 3, h // 2 + 1, 6, h // 2 - 1, belly)
        f.rect(w // 2 - 1, h // 2 + 1, 2, 2, "#2a1a1a" if kind == "dog" else "#ff8fa8")
        if kind == "cat":
            f.hline(h // 2 + 2, "#ffffff", 0, 2); f.hline(h // 2 + 2, "#ffffff", w - 2, w)
    m.cube("head", (-3, 5.5, -9.5), (6, 6, 5), {"all": p, "front": fc})
    if kind == "dog":
        m.cube("head", (-1.5, 5.5, -11), (3, 2.5, 1.5), lambda f: f.fill(belly, 0.04))          # snout
        m.cube("head", (-4.2, 6.5, -8.5), (1.2, 4, 3), lambda f: f.fill(ear_col, 0.06))        # floppy ears
        m.cube("head", (3, 6.5, -8.5), (1.2, 4, 3), lambda f: f.fill(ear_col, 0.06))
        m.cube("tail", (-0.75, 6.5, 5), (1.5, 1.5, 4), p, rotation=(35, 0, 0), pivot=(0, 7, 5))
    else:
        m.cube("head", (-3, 11.5, -8), (2, 2, 1.5), lambda f: f.fill(ear_col, 0.06))           # pointy ears
        m.cube("head", (1, 11.5, -8), (2, 2, 1.5), lambda f: f.fill(ear_col, 0.06))
        m.cube("tail", (-0.6, 7, 5), (1.2, 1.2, 6), p, rotation=(55, 0, 0), pivot=(0, 7, 5))
    m.atlas.pack()
    return m


def all_npc_models():
    """-> {id: [(model, rig)]} including animals."""
    out = {nid: [v(f"{nid}{i if len(d[1]) > 1 else ''}") for i, v in enumerate(d[1])] for nid, d in NPCS.items()}
    out["filhote"] = [(quadruped("filhote0", "#d9a25a", "#fff1d6", "#8a5a2f", "dog", spot="#8a5a2f", collar="#c0392b"), None),
                      (quadruped("filhote1", "#f4f4f2", "#ffffff", "#2a2a33", "dog", spot="#2a2a33", collar="#c0392b"), None)]
    out["gatinho"] = [(quadruped("gatinho0", "#f0a030", "#fff1d6", "#d98020", "cat", spot="#d98020", eye="#2a7a2a"), None),
                      (quadruped("gatinho1", "#8a8f9a", "#e8e8ee", "#6b6f78", "cat", spot="#6b6f78", eye="#c9a400"), None)]
    return out


ANIMALS = {"filhote": ("Filhote da Puppy Co", 0.8), "gatinho": ("Gatinho do Bootsy", 0.7)}
