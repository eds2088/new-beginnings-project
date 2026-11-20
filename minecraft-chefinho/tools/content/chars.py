"""Character rigs, clothes and hair shared by the player model, wearable attachables and NPCs."""
from mc.model import Atlas, Model, mix, rgb, shade

SKINS = {  # tone name -> (base, shadow/blush mix)
    "clara": "#f6cfae", "rosada": "#f0b99a", "morena": "#c98d62", "parda": "#a56b43", "escura": "#6e452b",
}
SKIN_ORDER = ["clara", "rosada", "morena", "parda", "escura"]
WHITE, BLACK = "#f4f4f2", "#1c1c22"


class Rig:
    def __init__(self, kind="baby"):
        self.kind = kind
        d = {
            "baby": ((12, 11, 11), (8, 10, 5), (3, 8, 3), (4, 8, 4)),
            "big": ((13, 12, 12), (11, 11, 7), (4, 9, 4), (5, 8, 5)),      # Jimbo / Mega Fat
            "kid": ((9, 9, 9), (7, 9, 4), (3, 9, 3), (3.5, 9, 4)),
            "adult": ((8, 8, 8), (8, 12, 4), (4, 12, 4), (4, 12, 4)),
            "adult_f": ((8, 8, 8), (7, 12, 4), (3, 12, 4), (3.5, 12, 4)),
            "slim": ((8, 8, 8), (7, 13, 3.5), (3, 13, 3), (3.5, 13, 3.5)),
        }[kind]
        self.head, self.body, self.arm, self.leg = d
        self.leg_h = self.leg[1]
        self.body_y = self.leg_h
        self.head_y = self.body_y + self.body[1]
        self.height = self.head_y + self.head[1]
        bw, ad = self.body[0], self.arm[2]
        aw, ah = self.arm[0], self.arm[1]
        lw, ld = self.leg[0], self.leg[2]
        self.box = {
            "head": ((-self.head[0] / 2, self.head_y, -self.head[2] / 2), self.head),
            "body": ((-bw / 2, self.body_y, -self.body[2] / 2), self.body),
            "rightArm": ((-bw / 2 - aw, self.head_y - ah, -ad / 2), self.arm),
            "leftArm": ((bw / 2, self.head_y - ah, -ad / 2), self.arm),
            "rightLeg": ((-lw, 0, -ld / 2), self.leg),
            "leftLeg": ((0, 0, -ld / 2), self.leg),
        }
        self.pivot = {
            "root": (0, 0, 0), "waist": (0, self.body_y, 0), "body": (0, self.head_y, 0), "head": (0, self.head_y, 0),
            "rightArm": (-(bw / 2 + aw / 2), self.head_y - 1, 0), "leftArm": (bw / 2 + aw / 2, self.head_y - 1, 0),
            "rightLeg": (-lw / 2, self.leg_h, 0), "leftLeg": (lw / 2, self.leg_h, 0),
            "rightItem": (-(bw / 2 + aw / 2), self.head_y - ah + 2, -1), "leftItem": (bw / 2 + aw / 2, self.head_y - ah + 2, -1),
        }
        self.parent = {"waist": "root", "body": "waist", "head": "body", "rightArm": "body", "leftArm": "body",
                       "rightLeg": "root", "leftLeg": "root", "rightItem": "rightArm", "leftItem": "leftArm"}
        self.diaper = kind in ("baby", "big")


def B(m, r, name, parent=None):
    """Ensure bone exists. Entity models get the full hierarchy, attachables flat bones with equal pivots."""
    if name not in m.bones:
        base = parent or name
        m.bone(name, r.pivot.get(name, r.pivot.get(base, (0, 0, 0))), parent=parent)
    return name


# ------------------------------------------------------------------ faces
def face(skin, eyes="#4a7fb5", brows="#6b4a2f", mouth="smile", blush=True, glasses=None, lashes=False, serious=False,
         moustache=None, old=False, teeth=False, lip=None):
    sk = rgb(skin)

    def paint(f):
        f.fill(sk, 0.03)
        w, h = f.w, f.h
        ew = max(2, round(w * 0.17))
        eh = max(2, round(h * 0.19))
        ey = round(h * 0.50)
        lx = round(w * 0.20)
        rx = w - lx - ew
        for x0 in (lx, rx):
            f.rect(x0, ey, ew, eh, "#ffffff")
            ix = x0 + (ew - max(1, ew // 2)) // 2
            f.rect(ix, ey, max(1, ew // 2), eh, eyes)
            f.rect(ix, ey + max(0, eh // 2 - 1), max(1, ew // 2), max(1, eh // 2), "#15151c")
            f.px(ix, ey, "#ffffff")
            if lashes:
                f.px(x0 - 1 if x0 == lx else x0 + ew, ey, "#15151c")
        by = ey - max(2, round(h * 0.09))
        for i in range(ew):
            off = 0
            if serious:
                off = 1 if (i >= ew // 2) else 0
            f.px(lx + i, by + off, brows)
            f.px(rx + ew - 1 - i, by + off, brows)
        if blush:
            bl = mix(sk, "#ff7f8f", 0.45)
            f.rect(lx - 2, ey + eh + 1, 2, 2, bl)
            f.rect(rx + ew, ey + eh + 1, 2, 2, bl)
        f.rect(w // 2 - 1, ey + eh, 2, 1, shade(sk, 0.86))
        my = min(h - 2, ey + eh + max(2, round(h * 0.12)))
        mw = max(2, round(w * 0.2))
        mx = w // 2 - mw // 2
        mc = lip or "#8c3b3b"
        if mouth == "smile":
            f.rect(mx, my, mw, 1, mc)
            f.px(mx - 1, my - 1, mc); f.px(mx + mw, my - 1, mc)
        elif mouth == "open":
            f.rect(mx, my - 1, mw, 2, "#7a2630")
            if teeth:
                f.rect(mx + 1, my - 1, max(1, mw - 2), 1, "#ffffff")
        elif mouth == "smirk":
            f.rect(mx, my, mw, 1, mc); f.px(mx + mw, my - 1, mc)
        elif mouth == "frown":
            f.rect(mx, my - 1, mw, 1, mc)
            f.px(mx - 1, my, mc); f.px(mx + mw, my, mc)
        else:
            f.rect(mx, my, mw, 1, mc)
        if moustache:
            f.rect(mx - 1, my - 2, mw + 2, 1, moustache)
        if old:
            f.px(lx - 1, ey + eh, shade(sk, 0.8)); f.px(rx + ew, ey + eh, shade(sk, 0.8))
            f.hline(max(0, by - 2), shade(sk, 0.9), lx, lx + ew)
            f.hline(max(0, by - 2), shade(sk, 0.9), rx, rx + ew)
        if glasses:
            g = glasses
            for x0 in (lx, rx):
                f.rect(x0 - 1, ey - 1, ew + 2, 1, g); f.rect(x0 - 1, ey + eh, ew + 2, 1, g)
                f.rect(x0 - 1, ey - 1, 1, eh + 2, g); f.rect(x0 + ew, ey - 1, 1, eh + 2, g)
            f.rect(lx + ew + 1, ey, rx - lx - ew - 2, 1, g)
    return paint


def side_ear(skin):
    def paint(f):
        f.fill(skin, 0.03)
        f.rect(f.w // 2 - 1, f.h // 2, 2, max(2, f.h // 5), shade(skin, 0.86))
    return paint


def base(m, r, skin, facep, diaper=None, full_hierarchy=True, ears=True):
    """Naked body (skin cubes). Returns the model."""
    if full_hierarchy:
        for bn in ("root", "waist", "body", "head", "rightArm", "leftArm", "rightLeg", "leftLeg", "rightItem", "leftItem"):
            if bn not in m.bones:
                m.bone(bn, r.pivot[bn], parent=r.parent.get(bn))
    sk = lambda f: f.fill(skin, 0.035)  # noqa: E731
    o, s = r.box["head"]
    m.cube("head", o, s, {"all": sk, "front": facep, "right": side_ear(skin), "left": side_ear(skin)})
    o, s = r.box["body"]

    def belly(f):
        f.fill(skin, 0.03)
        f.px(f.w // 2, int(f.h * 0.62), shade(skin, 0.82))
    m.cube("body", o, s, {"all": sk, "front": belly})
    for bn in ("rightArm", "leftArm", "rightLeg", "leftLeg"):
        o, s = r.box[bn]
        m.cube(bn, o, s, sk)
    if diaper if diaper is not None else r.diaper:
        add_diaper(m, r)
    return m


def add_diaper(m, r, col=WHITE, pin=None, infl=0.0, pattern=None):
    B(m, r, "body")
    bw, bd = r.body[0], r.body[2]
    o = (-bw / 2 - 0.5 - infl, r.body_y - 1 - infl, -bd / 2 - 0.5 - infl)
    s = (bw + 1 + 2 * infl, 5 + 2 * infl, bd + 1 + 2 * infl)

    def front(f):
        f.fill(col, 0.03)
        f.hline(0, shade(col, 0.88)); f.hline(1, shade(col, 0.94))
        f.rect(0, 2, 3, 3, shade(col, 0.8)); f.rect(f.w - 3, 2, 3, 3, shade(col, 0.8))  # tape tabs
        if pattern:
            f.dots(pattern, 4, 2)
        if pin:
            f.rect(f.w // 2 - 2, 3, 4, 2, pin); f.px(f.w // 2 - 2, 3, shade(pin, 0.7))

    def other(f):
        f.fill(col, 0.03)
        f.hline(0, shade(col, 0.88))
        if pattern:
            f.dots(pattern, 4, 2)
    m.cube("body", o, s, {"all": other, "front": front})


# ------------------------------------------------------------------ clothes (rig-aware)
def torso_box(r, infl=0.3, y0=None):
    o, s = r.box["body"]
    y0 = (r.body_y + (3.5 if r.diaper else 0)) if y0 is None else y0
    return (o[0], y0, o[2]), (s[0], r.head_y - y0, s[2])


def add_top(m, r, col, sleeve=1.0, front=None, back=None, infl=0.3, y0=None, sleeve_col=None, cuff=None):
    B(m, r, "body")
    o, s = torso_box(r, infl, y0)
    plain = lambda f: f.fill(col, 0.04)  # noqa: E731
    m.cube("body", o, s, {"all": plain, "front": front or plain, "back": back or plain}, inflate=infl)
    if sleeve > 0:
        sc = sleeve_col or col
        for bn in ("rightArm", "leftArm"):
            B(m, r, bn)
            ao, as_ = r.box[bn]
            ln = as_[1] * sleeve
            oo = (ao[0], ao[1] + as_[1] - ln, ao[2])

            def sl(f, sc=sc):
                f.fill(sc, 0.04)
                if cuff:
                    f.rect(0, f.h - 2, f.w, 2, cuff)
            m.cube(bn, oo, (as_[0], ln, as_[2]), sl, inflate=infl - 0.05)


def add_pants(m, r, col, length=1.0, hip=True, infl=0.25, stripe=None, shoe_gap=1.5):
    for bn in ("rightLeg", "leftLeg"):
        B(m, r, bn)
        lo, ls = r.box[bn]
        ln = (ls[1] - shoe_gap) * length
        oo = (lo[0], ls[1] - ln, lo[2])

        def lp(f):
            f.fill(col, 0.04)
            if stripe:
                f.vline(f.w // 2, stripe)
        m.cube(bn, oo, (ls[0], ln, ls[2]), {"all": lambda f: f.fill(col, 0.04), "right": lp, "left": lp}, inflate=infl)
    if hip:
        B(m, r, "body")
        bw, bd = r.body[0], r.body[2]
        if r.diaper:
            o = (-bw / 2 - 0.5, r.body_y - 1, -bd / 2 - 0.5)
            s = (bw + 1, 5, bd + 1)
        else:
            o = (-bw / 2, r.body_y, -bd / 2)
            s = (bw, 2.5, bd)

        def hipf(f):
            f.fill(col, 0.04)
            f.hline(0, shade(col, 0.75))
        m.cube("body", o, s, {"all": lambda f: f.fill(col, 0.04), "front": hipf, "back": hipf}, inflate=infl + 0.1)


def add_shoes(m, r, col, sole=None, h=2.0, toe=0.8, strap=None):
    for bn in ("rightLeg", "leftLeg"):
        B(m, r, bn)
        lo, ls = r.box[bn]

        def sh(f):
            f.fill(col, 0.04)
            if sole:
                f.hline(f.h - 1, sole)
            if strap:
                f.hline(0, strap)
        m.cube(bn, (lo[0], 0, lo[2] - toe), (ls[0], h, ls[2] + toe), {"all": sh, "top": lambda f: f.fill(col, 0.04),
                                                                     "bottom": lambda f: f.fill(sole or shade(col, 0.6))}, inflate=0.3)


def add_skirt(m, r, col, col2=None, waist=None):
    """Flared 3-layer tutu / skirt on the body bone."""
    B(m, r, "body")
    col2 = col2 or shade(col, 1.12)
    bw, bd = r.body[0], r.body[2]
    y = r.body_y + (1.5 if r.diaper else 0)

    def ruffle(c):
        def p(f):
            f.fill(c, 0.05)
            f.stripes(shade(c, 0.9), 3, 1, vertical=True)
            f.hline(f.h - 1, shade(c, 1.12))
        return p
    m.cube("body", (-bw / 2 - 0.6, y + 2.6, -bd / 2 - 0.6), (bw + 1.2, 1.2, bd + 1.2), lambda f: f.fill(waist or shade(col, 0.85)))
    m.cube("body", (-bw / 2 - 1.5, y + 1.6, -bd / 2 - 1.5), (bw + 3, 1.4, bd + 3), {"all": ruffle(col), "top": lambda f: f.fill(col)})
    m.cube("body", (-bw / 2 - 2.6, y + 0.5, -bd / 2 - 2.6), (bw + 5.2, 1.3, bd + 5.2), {"all": ruffle(col2), "top": lambda f: f.fill(col2)})
    m.cube("body", (-bw / 2 - 3.6, y - 0.6, -bd / 2 - 3.6), (bw + 7.2, 1.2, bd + 7.2), {"all": ruffle(col), "top": lambda f: f.fill(col), "bottom": lambda f: f.fill(shade(col, 0.8))})


def suit_front(jacket, shirt=WHITE, tie=BLACK, buttons=None, lapel=None):
    lapel = lapel or shade(jacket, 1.35 if sum(rgb(jacket)[:3]) < 200 else 0.8)

    def p(f):
        f.fill(jacket, 0.04)
        w, h = f.w, f.h
        c = w // 2
        vh = max(3, int(h * 0.55))
        for y in range(vh):                      # V-shaped shirt opening
            half = max(0, int((vh - y) * (w * 0.22) / vh))
            f.rect(c - half, y, half * 2, 1, shirt)
            f.px(c - half - 1, y, lapel); f.px(c + half, y, lapel)
        if tie:
            f.rect(c - 1, 0, 2, 2, shade(tie, 1.25))      # knot
            f.rect(c - 1, 2, 2, max(2, vh - 3), tie)
        else:
            f.rect(c - 2, 0, 1, 2, shade(shirt, 0.85)); f.rect(c + 1, 0, 1, 2, shade(shirt, 0.85))
        if buttons:
            for y in range(vh + 1, h - 1, 3):
                f.px(c, y, buttons)
        f.vline(c, shade(jacket, 0.8), vh, h)
    return p


def shirt_front(col, detail=None, collar=None, logo=None):
    def p(f):
        f.fill(col, 0.04)
        w, h = f.w, f.h
        if collar:
            f.rect(w // 2 - 3, 0, 6, 1, collar); f.rect(w // 2 - 1, 1, 2, 1, collar)
        if logo:
            lw = max(4, w // 3)
            f.rect(w // 2 - lw // 2, h // 2 - 2, lw, 4, logo[0])
            f.rect(w // 2 - lw // 2 + 1, h // 2 - 1, lw - 2, 2, logo[1])
        if detail:
            detail(f)
    return p


def add_tie3d(m, r, col, length=None):
    B(m, r, "body")
    zf = -r.body[2] / 2 - 0.45
    ln = length or (r.body[1] * 0.5)
    m.cube("body", (-0.9, r.head_y - 1.4, zf - 0.35), (1.8, 1.4, 0.5), lambda f: f.fill(shade(col, 1.3)))
    m.cube("body", (-0.7, r.head_y - 1.2 - ln, zf - 0.25), (1.4, ln, 0.4), lambda f: f.fill(col))


def add_collar(m, r, col):
    B(m, r, "body")
    bw, bd = r.body[0], r.body[2]
    m.cube("body", (-bw / 2 + 0.6, r.head_y - 1.0, -bd / 2 - 0.55), (bw / 2 - 1.3, 1.5, 0.6), lambda f: f.fill(col), rotation=(0, 0, 14))
    m.cube("body", (0.7, r.head_y - 1.0, -bd / 2 - 0.55), (bw / 2 - 1.3, 1.5, 0.6), lambda f: f.fill(col), rotation=(0, 0, -14))


def add_glasses(m, r, col="#22222a", lens=None):
    B(m, r, "head")
    o, s = r.box["head"]
    z = o[2] - 0.35
    y = r.head_y + s[1] * 0.36
    w = s[0]

    def fr(f):
        f.fill(col, 0)
        if f.w > 2 and f.h > 2:
            f.rect(1, 1, f.w - 2, f.h - 2, lens or (0, 0, 0, 0))
    ew = w * 0.30
    eh = s[1] * 0.3
    for x0 in (-w * 0.40, w * 0.10):
        m.cube("head", (x0, y, z), (ew, eh, 0.3), {"front": fr})
    m.cube("head", (-w * 0.10, y + eh * 0.55, z), (w * 0.2, 0.5, 0.3), {"front": lambda f: f.fill(col, 0)})


# ------------------------------------------------------------------ hair
def hair_cap(m, r, col, bone="head", top=3.0, back=0.75, fringe=1.5, infl=0.35, sides=0.55):
    """Hair covering the top, the back and part of the sides of the head."""
    B(m, r, bone, parent="head" if bone != "head" else None)
    o, s = r.box["head"]
    hw, hh, hd = s
    hy = r.head_y
    p = lambda f: f.fill(col, 0.07)  # noqa: E731
    m.cube(bone, (o[0], hy + hh - top, o[2]), (hw, top, hd), p, inflate=infl)                      # top
    m.cube(bone, (o[0], hy + hh * (1 - back), o[2] + hd * 0.55), (hw, hh * back, hd * 0.45), p, inflate=infl)   # back
    if sides:
        m.cube(bone, (o[0], hy + hh * (1 - sides), o[2] + hd * 0.2), (hw, hh * sides, hd * 0.4), p, inflate=infl - 0.05)
    if fringe:
        m.cube(bone, (o[0] + 0.5, hy + hh - top - fringe, o[2]), (hw - 1, fringe, 1), p, inflate=infl)


def hair_tuft(m, r, col, bone="head"):
    """Boss Baby: almost bald with a small blond swirl."""
    B(m, r, bone, parent="head" if bone != "head" else None)
    o, s = r.box["head"]
    top = r.head_y + s[1]
    p = lambda f: f.fill(col, 0.06)  # noqa: E731
    m.cube(bone, (-2.5, top, -3.2), (5, 0.9, 4.5), p)
    m.cube(bone, (-1.5, top + 0.9, -3.4), (3, 0.9, 2.6), p)
    m.cube(bone, (-0.4, top + 1.6, -4.1), (1.6, 0.9, 1.4), p)
    m.cube(bone, (0.6, top + 0.6, -4.6), (1.2, 1.2, 1.0), p)   # the curl falling on the forehead


def hair_staci(m, r, col="#17171c", band="#ff5fa2", bone="head"):
    """Black hair, tight on the head, tied up into a fountain ponytail with pink beads."""
    hair_cap(m, r, col, bone, top=2.6, back=0.6, fringe=1.0, sides=0.45)
    o, s = r.box["head"]
    top = r.head_y + s[1] + 0.3
    p = lambda f: f.fill(col, 0.08)  # noqa: E731
    b = lambda f: f.fill(band, 0.03)  # noqa: E731
    m.cube(bone, (-1.5, top, -1.0), (3, 1.2, 3), b)                 # pink elastic
    m.cube(bone, (-2.2, top + 0.2, -0.2), (1, 1, 1), b); m.cube(bone, (1.2, top + 0.2, -0.2), (1, 1, 1), b)  # beads
    m.cube(bone, (-1.2, top + 1.2, -0.7), (2.4, 3.2, 2.4), p)       # ponytail stem
    m.cube(bone, (-2.6, top + 4.0, -2.1), (5.2, 1.6, 5.2), p)       # fountain
    m.cube(bone, (-3.4, top + 2.6, -0.5), (1.4, 2.2, 1.4), p)       # falling strands
    m.cube(bone, (2.0, top + 2.6, -0.5), (1.4, 2.2, 1.4), p)
    m.cube(bone, (-0.7, top + 2.4, 1.9), (1.4, 2.4, 1.4), p)


def hair_pigtails(m, r, col, band="#ffd23f", bone="head"):
    hair_cap(m, r, col, bone, top=2.8, back=0.7, fringe=1.6)
    o, s = r.box["head"]
    y = r.head_y + s[1] * 0.45
    p = lambda f: f.fill(col, 0.08)  # noqa: E731
    for sx in (-1, 1):
        x = sx * (s[0] / 2 + 0.4)
        m.cube(bone, (x - 0.6, y + 2.2, 0.5), (1.2, 1.2, 1.6), lambda f: f.fill(band))
        m.cube(bone, (x - 1.5 + sx * 1.2, y - 1.2, 0.0), (3, 3.6, 3), p)


def hair_curly(m, r, col, bone="head"):
    hair_cap(m, r, col, bone, top=3.6, back=0.8, fringe=2.0, infl=0.9, sides=0.7)
    o, s = r.box["head"]
    top = r.head_y + s[1]
    p = lambda f: f.fill(col, 0.1)  # noqa: E731
    for (x, z) in ((-4, -3), (2, -4), (-1, 2), (3, 1), (-5, 1)):
        m.cube(bone, (x, top + 0.6, z), (2.4, 1.6, 2.4), p)


def hair_bun(m, r, col, bone="head"):
    hair_cap(m, r, col, bone, top=2.2, back=0.75, fringe=1.0, sides=0.6)
    o, s = r.box["head"]
    m.cube(bone, (-2, r.head_y + s[1] - 0.5, s[2] / 2 - 2.5), (4, 3.2, 3.6), lambda f: f.fill(col, 0.09))


HAIRS = [None,
         ("Topete loiro", lambda m, r, b: hair_tuft(m, r, "#f2d06b", b)),
         ("Rabo alto preto (Staci)", lambda m, r, b: hair_staci(m, r, bone=b)),
         ("Curto castanho", lambda m, r, b: hair_cap(m, r, "#6a4226", b)),
         ("Cacheado preto", lambda m, r, b: hair_curly(m, r, "#1d1a1c", b)),
         ("Maria-chiquinha ruiva", lambda m, r, b: hair_pigtails(m, r, "#b5482a", bone=b)),
         ("Curto loiro", lambda m, r, b: hair_cap(m, r, "#e8c460", b, top=2.4, fringe=1.0)),
         ("Laranja espetado (Jimbo)", lambda m, r, b: hair_cap(m, r, "#e8964a", b, top=1.6, back=0.35, fringe=0, sides=0, infl=0.25))]
HAIR_NAMES = ["Careca"] + [h[0] for h in HAIRS[1:]]


# ------------------------------------------------------------------ accessories
def add_backpack(m, r, col="#ff6fae", col2="#ffffff", bone="body", trim="#d94a8c"):
    """Rounded kid backpack with pocket, flap, straps and a little star keychain. Not a plain cube."""
    B(m, r, bone)
    z0 = r.body[2] / 2 + 0.3
    y = r.body_y + (3.0 if r.diaper else 2.0)
    bw = r.body[0] - 1
    p = lambda f: f.fill(col, 0.05)  # noqa: E731
    t = lambda f: f.fill(trim, 0.04)  # noqa: E731

    def back(f):
        f.fill(col, 0.05)
        f.border(trim)
        f.rect(f.w // 2 - 2, 2, 4, 3, col2)
    m.cube(bone, (-bw / 2, y, z0), (bw, 6.5, 3.2), {"all": p, "back": back})           # main bag
    m.cube(bone, (-bw / 2 + 0.6, y + 6.5, z0 + 0.3), (bw - 1.2, 1.0, 2.6), p)             # rounded top
    m.cube(bone, (-bw / 2 - 0.2, y + 4.6, z0 - 0.1), (bw + 0.4, 2.2, 3.6), t)             # flap
    m.cube(bone, (-bw / 2 + 1, y + 0.6, z0 + 3.2), (bw - 2, 3.0, 1.2), {"all": t, "back": lambda f: f.fill(trim).rect(1, 1, f.w - 2, 1, col2)})  # pocket
    m.cube(bone, (-0.7, y + 3.9, z0 + 3.5), (1.4, 1.2, 0.5), lambda f: f.fill("#ffd23f"))  # buckle
    m.cube(bone, (-bw / 2 - 1.0, y + 1.0, z0 + 0.6), (1.0, 3.0, 2.0), p)                  # side pockets
    m.cube(bone, (bw / 2, y + 1.0, z0 + 0.6), (1.0, 3.0, 2.0), p)
    m.cube(bone, (bw / 2 + 0.2, y - 1.4, z0 + 1.2), (1.2, 1.4, 1.2), lambda f: f.fill("#ffd23f"))  # star keychain
    bd = r.body[2]
    for sx in (-1, 1):                                                                    # straps over shoulders
        x = sx * (r.body[0] / 2 - 1.6) - 0.6
        m.cube(bone, (x, y + 1, -bd / 2 - 0.45), (1.2, r.head_y - y - 0.8, 0.5), t)
        m.cube(bone, (x, r.head_y - 0.3, -bd / 2 - 0.45), (1.2, 0.6, bd + 0.9), t)


def add_pacifier(m, r, shield="#6fc3ff", knob="#ffd23f", ring="#ffffff", bone="head"):
    B(m, r, bone)
    o, s = r.box["head"]
    z = o[2]
    y = r.head_y + s[1] * 0.12
    sp = lambda f: f.fill(shield, 0.03)  # noqa: E731

    def front(f):
        f.fill(shield, 0.03)
        f.border(shade(shield, 0.8))
        f.px(1, 1, shade(shield, 1.2)); f.px(f.w - 2, 1, shade(shield, 1.2))   # air holes
    m.cube(bone, (-2.5, y, z - 0.9), (5, 3.2, 0.9), {"all": sp, "front": front})        # mouth shield (rounded by 2 cubes)
    m.cube(bone, (-1.8, y - 0.6, z - 0.9), (3.6, 4.4, 0.9), sp)
    m.cube(bone, (-0.9, y + 0.7, z - 1.9), (1.8, 1.8, 1.0), lambda f: f.fill(knob, 0.03))  # knob
    rg = lambda f: f.fill(ring, 0.02)  # noqa: E731
    m.cube(bone, (-1.6, y - 1.6, z - 2.2), (3.2, 0.6, 0.6), rg)                         # ring handle hanging down
    m.cube(bone, (-1.6, y - 1.6, z - 2.2), (0.6, 2.2, 0.6), rg)
    m.cube(bone, (1.0, y - 1.6, z - 2.2), (0.6, 2.2, 0.6), rg)


def add_cap(m, r, col, badge=None, bone="head"):
    B(m, r, bone)
    o, s = r.box["head"]
    top = r.head_y + s[1]

    def fr(f):
        f.fill(col, 0.04)
        if badge:
            f.rect(f.w // 2 - 2, f.h // 2 - 1, 4, 3, badge)
    m.cube(bone, (o[0], top - 2.2, o[2]), (s[0], 3.0, s[2]), {"all": lambda f: f.fill(col, 0.04), "front": fr}, inflate=0.45)
    m.cube(bone, (o[0] + 1, top - 2.4, o[2] - 3.2), (s[0] - 2, 0.8, 3.2), lambda f: f.fill(shade(col, 0.7)))


def add_cape(m, r, col, col2=None, bone="body", pattern=True):
    B(m, r, bone)
    bw, bd = r.body[0], r.body[2]

    def bk(f):
        f.fill(col, 0.05)
        if pattern:
            f.dots(col2 or shade(col, 1.25), 5, 2)
        f.border(col2 or shade(col, 0.8))
    m.cube(bone, (-bw / 2 - 1.5, 2.5, bd / 2 + 0.6), (bw + 3, r.head_y - 2.5, 0.8), {"all": lambda f: f.fill(col, 0.05), "back": bk}, rotation=(-8, 0, 0), pivot=(0, r.head_y, bd / 2))
    m.cube(bone, (-bw / 2 - 1.0, r.head_y - 1.4, -bd / 2 - 0.7), (bw + 2, 1.6, bd + 1.8), lambda f: f.fill(col, 0.05))
    m.cube(bone, (-0.9, r.head_y - 2.2, -bd / 2 - 1.2), (1.8, 1.6, 0.6), lambda f: f.fill(col2 or shade(col, 0.75)))


def add_dino_hood(m, r, col="#4caf50", belly="#ffe082", bone="head"):
    B(m, r, bone)
    o, s = r.box["head"]
    top = r.head_y + s[1]
    p = lambda f: f.fill(col, 0.06)  # noqa: E731
    m.cube(bone, (o[0], top - 4, o[2] + 2), (s[0], 4.2, s[2] - 2), p, inflate=0.6)
    m.cube(bone, (o[0], r.head_y, o[2] + s[2] * 0.5), (s[0], s[1] - 3, s[2] * 0.5), p, inflate=0.6)
    for i, z in enumerate((-2.5, 0.5, 3.5)):
        m.cube(bone, (-0.8, top + 0.6, z), (1.6, 2.2 - 0.3 * i, 2), lambda f: f.fill("#ff8f3d", 0.05))
    m.cube(bone, (-4, top - 0.4, o[2] + 0.6), (1.6, 1.6, 0.6), lambda f: f.fill("#ffffff"))   # teeth
    m.cube(bone, (2.4, top - 0.4, o[2] + 0.6), (1.6, 1.6, 0.6), lambda f: f.fill("#ffffff"))


def add_watch(m, r, col="#f0c040"):
    B(m, r, "leftArm")
    ao, as_ = r.box["leftArm"]
    m.cube("leftArm", (ao[0], ao[1] + 1.2, ao[2]), (as_[0], 1.2, as_[2]), lambda f: f.fill(col, 0.03), inflate=0.3)
