#!/usr/bin/env python3
"""Render preview PNGs of a world-build module.

Usage:  python3 tools/preview_build.py town|babycorp [x1 z1 x2 z2] [--slice Y ...]
Outputs to build/preview/<module>_*.png (top-down map, oblique views, optional floor-plan slices).
Also prints block count, bounds, palette size and marker summary.
"""
import importlib
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mc import preview  # noqa: E402
from mc.voxel import Canvas  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    args = sys.argv[1:]
    mod = args.pop(0)
    slices = []
    while "--slice" in args:
        i = args.index("--slice")
        slices.append(int(args[i + 1]))
        del args[i:i + 2]
    c = Canvas()
    importlib.import_module(f"content.build_{mod}").build(c)
    c.finalize()
    b = c.bounds()
    box = None
    tag = mod
    if len(args) == 4:
        x1, z1, x2, z2 = map(int, args)
        box = (x1, b[1], z1, x2, b[4], z2)
        tag = f"{mod}_{x1}_{z1}"
    out = os.path.join(ROOT, "build", "preview")
    os.makedirs(out, exist_ok=True)
    preview.topdown(c, f"{out}/{tag}_top.png", box)
    preview.oblique(c, f"{out}/{tag}_obl_south.png", box)
    preview.oblique(c, f"{out}/{tag}_obl_north.png", box, from_south=False)
    for y in slices:
        preview.slice_y(c, f"{out}/{tag}_y{y}.png", y, box)
    print(f"blocks={len(c.blocks)} bounds={b} palette={len(c.palette)} markers={len(c.markers)}")
    kinds = {}
    for m in c.markers:
        kinds.setdefault(m["kind"], []).append(m["name"])
    for k, v in kinds.items():
        print(f"  {k}: {len(v)} -> {sorted(set(v))}")
    print("previews in", out)


if __name__ == "__main__":
    main()
