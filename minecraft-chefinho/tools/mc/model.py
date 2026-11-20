"""Tiny modelling kit for Bedrock geometry.

* Model / Atlas: describe bones + cubes, every cube face gets its own painted rectangle in an auto-packed
  texture atlas (per-face UV, geometry format 1.12.0).
* render(): software rasteriser (orthographic, z-buffer) used for item icons and for visual QA previews.

Model space is Bedrock file space: +Y up, the model FRONT looks toward -Z, the entity's RIGHT side is -X.
Faces are named semantically: front(-Z) back(+Z) right(-X) left(+X) top bottom.
Face canvas orientation (what you paint is what a viewer looking at that face sees, top row = up):
  front: x -> +X     back: x -> -X     right: x -> -Z (front on the right)   left: x -> +Z
  top:   x -> +X, y -> -Z (front edge at the bottom)      bottom: x -> +X, y -> +Z
"""
import math
import zlib

import numpy as np
from PIL import Image

FACES = ("front", "back", "right", "left", "top", "bottom")
JSON_FACE = {"front": "north", "back": "south", "right": "east", "left": "west", "top": "up", "bottom": "down"}


def rgb(c):
    """'#rrggbb' | (r,g,b) | (r,g,b,a) -> (r,g,b,a)."""
    if isinstance(c, str):
        c = c.lstrip("#")
        c = tuple(int(c[i:i + 2], 16) for i in range(0, len(c), 2))
    if len(c) == 3:
        c = (*c, 255)
    return tuple(int(v) for v in c)


def shade(c, f):
    c = rgb(c)
    return (*(max(0, min(255, int(round(v * f)))) for v in c[:3]), c[3])


def mix(a, b, t):
    a, b = rgb(a), rgb(b)
    return tuple(int(round(a[i] * (1 - t) + b[i] * t)) for i in range(4))


class Face:
    """Paint target for one cube face (w x h pixels)."""

    def __init__(self, arr, seed):
        self.a = arr
        self.h, self.w = arr.shape[:2]
        self.seed = seed

    def fill(self, c, noise=0.05):
        c = rgb(c)
        self.a[:, :] = c
        if noise:
            rs = np.random.RandomState(self.seed)
            n = 1.0 + (rs.rand(self.h, self.w) - 0.5) * 2 * noise
            self.a[:, :, :3] = np.clip(self.a[:, :, :3] * n[..., None], 0, 255).astype(np.uint8)
        return self

    def rect(self, x, y, w, h, c):
        x0, y0 = max(0, int(x)), max(0, int(y))
        x1, y1 = min(self.w, int(x + w)), min(self.h, int(y + h))
        if x1 > x0 and y1 > y0:
            self.a[y0:y1, x0:x1] = rgb(c)
        return self

    def px(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.a[int(y), int(x)] = rgb(c)
        return self

    def hline(self, y, c, x0=0, x1=None):
        return self.rect(x0, y, (self.w if x1 is None else x1) - x0, 1, c)

    def vline(self, x, c, y0=0, y1=None):
        return self.rect(x, y0, 1, (self.h if y1 is None else y1) - y0, c)

    def border(self, c, t=1):
        self.rect(0, 0, self.w, t, c); self.rect(0, self.h - t, self.w, t, c)
        self.rect(0, 0, t, self.h, c); self.rect(self.w - t, 0, t, self.h, c)
        return self

    def ellipse(self, cx, cy, rx, ry, c):
        c = rgb(c)
        yy, xx = np.mgrid[0:self.h, 0:self.w]
        m = ((xx + 0.5 - cx) / max(rx, 0.01)) ** 2 + ((yy + 0.5 - cy) / max(ry, 0.01)) ** 2 <= 1.0
        self.a[m] = c
        return self

    def stripes(self, c, period=4, width=2, vertical=False, offset=0):
        c = rgb(c)
        n = self.w if vertical else self.h
        for i in range(n):
            if (i + offset) % period < width:
                if vertical:
                    self.a[:, i] = c
                else:
                    self.a[i, :] = c
        return self

    def dots(self, c, step=4, offset=1):
        for y in range(offset, self.h, step):
            for x in range(offset + ((y // step) % 2) * (step // 2), self.w, step):
                self.px(x, y, c)
        return self

    def grad(self, f_top=1.08, f_bottom=0.9):
        """Vertical brightness gradient (top lighter)."""
        f = np.linspace(f_top, f_bottom, self.h)[:, None, None]
        self.a[:, :, :3] = np.clip(self.a[:, :, :3] * f, 0, 255).astype(np.uint8)
        return self


def _as_painter(p):
    if callable(p):
        return p
    return lambda f: f.fill(p)


class Atlas:
    def __init__(self, density=2, pad=0):
        self.density = density
        self.items = []          # [w, h, painter, seed, rect]
        self.size = None
        self.img = None

    def add(self, w_units, h_units, painter, key):
        d = self.density
        w = max(1, int(math.ceil(w_units * d - 1e-6)))
        h = max(1, int(math.ceil(h_units * d - 1e-6)))
        it = [w, h, _as_painter(painter), zlib.crc32(key.encode()) & 0x7FFFFFFF, None]
        self.items.append(it)
        return it

    def pack(self):
        order = sorted(self.items, key=lambda it: (-it[1], -it[0]))
        area = sum(it[0] * it[1] for it in self.items)
        maxw = max(it[0] for it in self.items)
        W = 16
        while W < maxw or W * W < area * 1.15:
            W *= 2
        while True:
            x = y = rowh = 0
            ok = True
            H = W
            for it in order:
                if x + it[0] > W:
                    x = 0
                    y += rowh
                    rowh = 0
                if y + it[1] > H:
                    ok = False
                    break
                it[4] = (x, y, it[0], it[1])
                x += it[0]
                rowh = max(rowh, it[1])
            if ok:
                # use half height if everything fits there
                used = max(it[4][1] + it[4][3] for it in order)
                while H // 2 >= used and H > 16:
                    H //= 2
                self.size = (W, H)
                break
            W *= 2
        img = np.zeros((self.size[1], self.size[0], 4), dtype=np.uint8)
        for w, h, painter, seed, (x, y, _, _) in self.items:
            painter(Face(img[y:y + h, x:x + w], seed))
        self.img = img
        return self

    def save(self, path):
        Image.fromarray(self.img, "RGBA").save(path)


class Model:
    def __init__(self, ident, atlas=None, density=2, bounds=(3, 3, 1.2)):
        self.ident = ident if ident.startswith("geometry.") else "geometry.chefinho." + ident
        self.atlas = atlas or Atlas(density)
        self.bones = {}
        self.bounds = bounds
        self._n = 0

    def bone(self, name, pivot=(0, 0, 0), parent=None, rotation=None, binding=None, locators=None):
        self.bones[name] = dict(name=name, pivot=tuple(pivot), parent=parent, rotation=rotation, binding=binding,
                                locators=locators, cubes=[])
        return name

    def cube(self, bone, origin, size, paint, inflate=0.0, rotation=None, pivot=None, skip=()):
        """paint: colour | painter(Face) | dict{face|'all': colour|painter}. skip: faces not drawn/packed."""
        if bone not in self.bones:
            raise KeyError(bone)
        self._n += 1
        sx, sy, sz = size
        dims = {"front": (sx, sy), "back": (sx, sy), "right": (sz, sy), "left": (sz, sy), "top": (sx, sz), "bottom": (sx, sz)}
        faces = {}
        for fname in FACES:
            w, h = dims[fname]
            if fname in skip or w <= 0 or h <= 0:
                continue
            if isinstance(paint, dict):
                p = paint.get(fname, paint.get("all"))
                if p is None:
                    continue
            else:
                p = paint
            faces[fname] = self.atlas.add(w, h, p, f"{self.ident}/{self._n}/{fname}")
        self.bones[bone]["cubes"].append(dict(origin=tuple(origin), size=tuple(size), inflate=inflate,
                                              rotation=rotation, pivot=pivot, faces=faces))

    # ------------------------------------------------------------ export
    def to_json(self):
        W, H = self.atlas.size
        bones = []
        for b in self.bones.values():
            jb = {"name": b["name"], "pivot": list(b["pivot"])}
            if b["parent"]:
                jb["parent"] = b["parent"]
            if b["rotation"]:
                jb["rotation"] = list(b["rotation"])
            if b["binding"]:
                jb["binding"] = b["binding"]
            if b["locators"]:
                jb["locators"] = b["locators"]
            cubes = []
            for c in b["cubes"]:
                jc = {"origin": list(c["origin"]), "size": list(c["size"])}
                if c["inflate"]:
                    jc["inflate"] = c["inflate"]
                if c["rotation"]:
                    jc["rotation"] = list(c["rotation"])
                    jc["pivot"] = list(c["pivot"] or [c["origin"][i] + c["size"][i] / 2 for i in range(3)])
                uv = {}
                for fname, it in c["faces"].items():
                    x, y, w, h = it[4]
                    uv[JSON_FACE[fname]] = {"uv": [x, y], "uv_size": [w, h]}
                jc["uv"] = uv
                cubes.append(jc)
            if cubes:
                jb["cubes"] = cubes
            bones.append(jb)
        return {"format_version": "1.12.0", "minecraft:geometry": [{
            "description": {"identifier": self.ident, "texture_width": W, "texture_height": H,
                            "visible_bounds_width": self.bounds[0], "visible_bounds_height": self.bounds[1],
                            "visible_bounds_offset": [0, self.bounds[2], 0]},
            "bones": bones}]}

    # ------------------------------------------------------------ rendering helpers
    def quads(self, hide=(), pose=None):
        """Yield (corners[4x3] (tl,tr,br,bl), normal, atlas rect) in model space at rest pose.
        pose: {bone: (rx,ry,rz)} extra rotations for previews."""
        pose = pose or {}
        for b in self.bones.values():
            if b["name"] in hide:
                continue
            chain = []
            cur = b
            hidden = False
            while cur:
                if cur["name"] in hide:
                    hidden = True
                r = cur["rotation"] or (0, 0, 0)
                e = pose.get(cur["name"], (0, 0, 0))
                r = (r[0] + e[0], r[1] + e[1], r[2] + e[2])
                if any(r):
                    chain.append((_rotm(r), np.array(cur["pivot"], dtype=float)))
                cur = self.bones.get(cur["parent"]) if cur["parent"] else None
            if hidden:
                continue
            for c in b["cubes"]:
                o = np.array(c["origin"], dtype=float) - c["inflate"]
                s = np.array(c["size"], dtype=float) + 2 * c["inflate"]
                x0, y0, z0 = o
                x1, y1, z1 = o + s
                defs = {
                    "front": ([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], (0, 0, -1)),
                    "back": ([(x1, y1, z1), (x0, y1, z1), (x0, y0, z1), (x1, y0, z1)], (0, 0, 1)),
                    "right": ([(x0, y1, z1), (x0, y1, z0), (x0, y0, z0), (x0, y0, z1)], (-1, 0, 0)),
                    "left": ([(x1, y1, z0), (x1, y1, z1), (x1, y0, z1), (x1, y0, z0)], (1, 0, 0)),
                    "top": ([(x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0)], (0, 1, 0)),
                    "bottom": ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)),
                }
                tr = []
                if c["rotation"]:
                    piv = c["pivot"] or [c["origin"][i] + c["size"][i] / 2 for i in range(3)]
                    tr.append((_rotm(c["rotation"]), np.array(piv, dtype=float)))
                tr += chain
                for fname, it in c["faces"].items():
                    pts, n = defs[fname]
                    P = np.array(pts, dtype=float)
                    N = np.array(n, dtype=float)
                    for R, piv in tr:
                        P = (P - piv) @ R.T + piv
                        N = N @ R.T
                    yield P, N, it[4]


def _rotm(r):
    """Bedrock file-space rotation (degrees) -> 3x3 matrix acting on file-space column vectors."""
    rx, ry, rz = (math.radians(v) for v in r)
    ax, ay, az = -rx, -ry, rz           # Blockbench/three.js space angles
    cx, sx, cy, sy, cz, sz = math.cos(ax), math.sin(ax), math.cos(ay), math.sin(ay), math.cos(az), math.sin(az)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    R = Rz @ Ry @ Rx
    F = np.diag([-1.0, 1.0, 1.0])       # file <-> three.js (x flipped)
    return F @ R @ F


def render(parts, size=64, yaw=-28, pitch=18, zoom=None, center=None, ss=4, bg=(0, 0, 0, 0), outline=None):
    """parts: list of (Model, hide tuple) or Model (or (Model, hide, pose)). Returns an RGBA PIL image."""
    quads = []
    for p in parts:
        hide, pose = (), None
        if isinstance(p, tuple):
            m = p[0]
            hide = p[1] if len(p) > 1 else ()
            pose = p[2] if len(p) > 2 else None
        else:
            m = p
        for P, N, rect in m.quads(hide, pose):
            quads.append((P, N, rect, m.atlas.img))
    if not quads:
        return Image.new("RGBA", (size, size), bg)
    yr, pr = math.radians(yaw), math.radians(pitch)
    Ry = np.array([[math.cos(yr), 0, math.sin(yr)], [0, 1, 0], [-math.sin(yr), 0, math.cos(yr)]])
    Rx = np.array([[1, 0, 0], [0, math.cos(pr), -math.sin(pr)], [0, math.sin(pr), math.cos(pr)]])
    V = Rx @ Ry
    allp = np.concatenate([q[0] for q in quads]) @ V.T
    lo, hi = allp.min(axis=0), allp.max(axis=0)
    c = (lo + hi) / 2 if center is None else (np.array(center, dtype=float) @ V.T)
    span = max(hi[0] - lo[0], hi[1] - lo[1], 1e-3)
    S = size * ss
    k = (S * 0.94 / span) if zoom is None else zoom * ss
    col = np.zeros((S, S, 4), dtype=np.float32)
    col[:, :] = bg
    zb = np.full((S, S), 1e9, dtype=np.float32)
    for P, N, (tx, ty, tw, th), tex in quads:
        n = N @ V.T
        if n[2] >= -1e-6:
            continue
        Q = P @ V.T
        sx = (Q[:, 0] - c[0]) * k + S / 2
        sy = -(Q[:, 1] - c[1]) * k + S / 2
        p0 = np.array([sx[0], sy[0]])
        eu = np.array([sx[1] - sx[0], sy[1] - sy[0]])
        ev = np.array([sx[3] - sx[0], sy[3] - sy[0]])
        det = eu[0] * ev[1] - eu[1] * ev[0]
        if abs(det) < 1e-9:
            continue
        x0, x1 = int(max(0, math.floor(sx.min()))), int(min(S, math.ceil(sx.max()) + 1))
        y0, y1 = int(max(0, math.floor(sy.min()))), int(min(S, math.ceil(sy.max()) + 1))
        if x1 <= x0 or y1 <= y0:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        dx = xx + 0.5 - p0[0]
        dy = yy + 0.5 - p0[1]
        s = (dx * ev[1] - dy * ev[0]) / det
        t = (dy * eu[0] - dx * eu[1]) / det
        m = (s >= 0) & (s < 1) & (t >= 0) & (t < 1)
        if not m.any():
            continue
        z = Q[0, 2] + s * (Q[1, 2] - Q[0, 2]) + t * (Q[3, 2] - Q[0, 2])
        sub_z = zb[y0:y1, x0:x1]
        tu = np.clip((s * tw).astype(int), 0, tw - 1) + tx
        tv = np.clip((t * th).astype(int), 0, th - 1) + ty
        texel = tex[tv, tu].astype(np.float32)
        m &= (z < sub_z) & (texel[..., 3] > 8)
        light = 0.62 + 0.30 * max(0.0, n[1]) + 0.16 * max(0.0, -n[2]) - 0.10 * max(0.0, -n[1]) + 0.06 * n[0]
        texel[..., :3] = np.clip(texel[..., :3] * light, 0, 255)
        sub_c = col[y0:y1, x0:x1]
        # simple alpha blend for translucent texels
        a = texel[..., 3:4] / 255.0
        blended = texel.copy()
        blended[..., :3] = texel[..., :3] * a + sub_c[..., :3] * (1 - a) * (sub_c[..., 3:4] > 0) + texel[..., :3] * (1 - a) * (sub_c[..., 3:4] <= 0)
        blended[..., 3] = np.maximum(texel[..., 3], sub_c[..., 3])
        sub_c[m] = blended[m]
        sub_z[m] = z[m]
    img = Image.fromarray(col.clip(0, 255).astype(np.uint8), "RGBA")
    if ss > 1:
        img = img.resize((size, size), Image.BOX)
    if outline is not None:
        img = add_outline(img, outline)
    return img


def add_outline(img, color=(30, 24, 36, 255)):
    a = np.array(img)
    solid = a[..., 3] > 110
    a[..., 3] = np.where(solid, 255, 0)
    nb = np.zeros_like(solid)
    nb[1:, :] |= solid[:-1, :]; nb[:-1, :] |= solid[1:, :]
    nb[:, 1:] |= solid[:, :-1]; nb[:, :-1] |= solid[:, 1:]
    edge = nb & ~solid
    a[edge] = color
    return Image.fromarray(a, "RGBA")


def sheet(images, cols=6, cell=None, bg=(120, 150, 170, 255), labels=None):
    """Contact sheet for visual QA."""
    cell = cell or images[0].size[0]
    rows = -(-len(images) // cols)
    out = Image.new("RGBA", (cols * cell, rows * cell), bg)
    for i, im in enumerate(images):
        if im.size[0] != cell:
            im = im.resize((cell, cell), Image.NEAREST)
        out.alpha_composite(im, ((i % cols) * cell, (i // cols) * cell))
    return out
