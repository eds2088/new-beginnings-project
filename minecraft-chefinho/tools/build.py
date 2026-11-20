#!/usr/bin/env python3
"""Builds everything:  python3 tools/build.py

  build/RP, build/BP          the two packs
  build/world                 the Bedrock world folder (LevelDB chunks + embedded packs)
  entrega/Poderoso_Chefinho_BabyCorp.mcworld
  entrega/Poderoso_Chefinho_Addon.mcaddon
"""
import importlib
import json
import os
import shutil
import sys
import time
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import packs  # noqa: E402
from mc import preview, worldio  # noqa: E402
from mc.voxel import AIR, Canvas, G  # noqa: E402

WORLD_NAME = "O Poderoso Chefinho - Baby Corp"
OUT = os.path.join(ROOT, "build")
DIST = os.path.join(ROOT, "entrega")
SOLID_OK = ("concrete", "planks", "quartz", "stone", "wool", "brick", "terracotta", "andesite", "sandstone", "chefinho:bloco", "snow")


def build_canvas():
    c = Canvas()
    for mod in ("town", "babycorp"):
        t = time.time()
        m = importlib.import_module(f"content.build_{mod}")
        if not hasattr(m, "build") and os.environ.get("CHEFINHO_PARCIAL"):
            print(f"  AVISO: build_{mod} ainda sem build(); pulando (modo parcial)")
            continue
        m.build(c)
        print(f"  build_{mod}: {len(c.blocks)} blocos acumulados ({time.time() - t:.1f}s)")
    # cofre das mochilas (caixa de barreira no céu acima do spawn, dentro da área sempre carregada)
    c.hollow(0, 310, 0, 3, 313, 3, "minecraft:barrier")
    c.finalize()
    return c


def marker_data(c):
    out = []
    for m in c.markers:
        d = {"k": m["kind"], "n": m["name"], "x": m["x"], "y": m["y"], "z": m["z"]}
        for k, v in m.items():
            if k not in ("kind", "name", "x", "y", "z"):
                d[k] = v
        out.append(d)
    return out


def regions(c, bp):
    """Split the builds into <=64x64 tiles saved as .mcstructure (self-repair fallback used by the scripts)."""
    tiles = {}
    for (x, y, z), i in c.blocks.items():
        if y >= 300:
            continue
        t = tiles.setdefault((x >> 6, z >> 6), [10 ** 9, -10 ** 9, []])
        if y < t[0]:
            t[0] = y
        if y > t[1]:
            t[1] = y
    regs = []
    sdir = os.path.join(bp, "structures", "chefinho")
    pal = c.palette
    for n, ((tx, tz), (y0, y1, _)) in enumerate(sorted(tiles.items())):
        x0, z0 = tx << 6, tz << 6
        # sentinel: lowest plain solid block of the tile
        best = None
        for (x, y, z), i in c.blocks.items():
            if x >> 6 == tx and z >> 6 == tz and y < 300:
                name = pal[i][0]
                if name != AIR and any(k in name for k in SOLID_OK) and not any(k in name for k in ("slab", "stairs", "wall", "pane", "powder")):
                    if best is None or (y, x, z) < (best[1], best[0], best[2]):
                        best = (x, y, z, name)
        if best is None:
            continue
        name = f"r_{n}"
        worldio.write_structure(c, x0, y0, z0, x0 + 63, y1, z0 + 63, os.path.join(sdir, name + ".mcstructure"))
        regs.append({"s": "chefinho:" + name, "o": [x0, y0, z0], "c": [best[0], best[1], best[2]], "t": best[3]})
    return regs


def zipdir(src, dst, prefix=""):
    with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for base, dirs, files in os.walk(src):
            dirs.sort()
            for f in sorted(files):
                if f == "LOCK":
                    continue
                p = os.path.join(base, f)
                z.write(p, os.path.join(prefix, os.path.relpath(p, src)))


def main():
    t0 = time.time()
    print("1/5 pacotes (modelos, texturas, itens, blocos, entidades)")
    pk = packs.build_packs(OUT)
    print("2/5 construções do mundo")
    c = build_canvas()
    spawn_m = next((m for m in c.markers if m["kind"] == "place" and m["name"] == "spawn"), None)
    spawn = (spawn_m["x"], spawn_m["y"], spawn_m["z"]) if spawn_m else (0, G, 4)
    print("3/5 scripts + dados")
    regs = regions(c, pk.bp)
    data = dict(pk.data)
    data["marcadores"] = marker_data(c)
    data["regioes"] = regs
    data["spawn"] = list(spawn)
    sdst = os.path.join(pk.bp, "scripts")
    os.makedirs(sdst, exist_ok=True)
    for f in sorted(os.listdir(os.path.join(ROOT, "src", "scripts"))):
        if f.endswith(".js") and f != "data.js":
            shutil.copy(os.path.join(ROOT, "src", "scripts", f), os.path.join(sdst, f))
    with open(os.path.join(sdst, "data.js"), "w", encoding="utf-8") as f:
        f.write("// gerado por tools/build.py — não editar à mão\nexport const DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    json.dump(data, open(os.path.join(OUT, "data.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("4/5 mundo (chunks LevelDB + level.dat)")
    wdir = os.path.join(OUT, "world")
    n_chunks, n_sub = worldio.write_world(c, wdir, WORLD_NAME, spawn)
    shutil.copytree(pk.bp, os.path.join(wdir, "behavior_packs", "Chefinho_BP"))
    shutil.copytree(pk.rp, os.path.join(wdir, "resource_packs", "Chefinho_RP"))
    json.dump([{"pack_id": packs.UUIDS["bp"], "version": packs.VERSION}], open(os.path.join(wdir, "world_behavior_packs.json"), "w"))
    json.dump([{"pack_id": packs.UUIDS["rp"], "version": packs.VERSION}], open(os.path.join(wdir, "world_resource_packs.json"), "w"))
    pk.pack_icon.convert("RGB").resize((800, 450)).save(os.path.join(wdir, "world_icon.jpeg"), quality=88) if False else \
        _world_icon(pk).save(os.path.join(wdir, "world_icon.jpeg"), quality=88)
    print("5/5 empacotando")
    os.makedirs(DIST, exist_ok=True)
    mcworld = os.path.join(DIST, "Poderoso_Chefinho_BabyCorp.mcworld")
    zipdir(wdir, mcworld)
    addon_src = os.path.join(OUT, "addon")
    if os.path.isdir(addon_src):
        shutil.rmtree(addon_src)
    shutil.copytree(pk.bp, os.path.join(addon_src, "Chefinho_BP"))
    shutil.copytree(pk.rp, os.path.join(addon_src, "Chefinho_RP"))
    mcaddon = os.path.join(DIST, "Poderoso_Chefinho_Addon.mcaddon")
    zipdir(addon_src, mcaddon)
    b = c.bounds()
    stats = {"blocos": len(c.blocks), "paleta": len(c.palette), "chunks": n_chunks, "subchunks": n_sub, "marcadores": len(c.markers),
             "regioes": len(regs), "limites": b, "spawn": spawn, "mcworld_mb": round(os.path.getsize(mcworld) / 1e6, 2),
             "mcaddon_mb": round(os.path.getsize(mcaddon) / 1e6, 2), "segundos": round(time.time() - t0, 1)}
    json.dump(stats, open(os.path.join(OUT, "stats.json"), "w"), indent=1)
    print(json.dumps(stats, ensure_ascii=False))
    return c


def _world_icon(pk):
    from PIL import Image
    im = Image.new("RGB", (800, 450), (143, 208, 255))
    icon = pk.pack_icon.resize((420, 420))
    im.paste(icon.convert("RGB"), (190, 15))
    return im


if __name__ == "__main__":
    main()
