#!/usr/bin/env python3
"""Validação automática da expansão "Missões Extras" (rode depois de tools/expansao_build.py)."""
import glob
import importlib
import json
import os
import re
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import expansao_build as XB  # noqa: E402
import packs as BASE  # noqa: E402
from mc import nbt  # noqa: E402
from mc.voxel import AIR, CUSTOM, G, VANILLA, Canvas  # noqa: E402

RP, BP = XB.RP, XB.BP
res = []


def check(nome, ok, det=""):
    res.append({"teste": nome, "ok": bool(ok), "detalhe": det})
    print(("  OK   " if ok else "  FALHA") + " " + nome + (f" — {det}" if det else ""))


def jl(p):
    return json.load(open(p, encoding="utf-8"))


def main():
    files = glob.glob(f"{RP}/**/*.json", recursive=True) + glob.glob(f"{BP}/**/*.json", recursive=True)
    bad = []
    for f in files:
        try:
            jl(f)
        except Exception as e:  # noqa: BLE001
            bad.append(f"{f}: {e}")
    check(f"{len(files)} arquivos JSON válidos", not bad, "; ".join(bad[:3]))
    mr, mb = jl(f"{RP}/manifest.json"), jl(f"{BP}/manifest.json")
    ids = [mr["header"]["uuid"], mb["header"]["uuid"]] + [m["uuid"] for m in mr["modules"] + mb["modules"]]
    base_ids = set(BASE.UUIDS.values())
    check("UUIDs próprios, sem repetir e diferentes dos do mundo base", len(set(ids)) == len(ids) and not (set(ids) & base_ids))
    check("Manifesto depende do pacote base e do próprio RP", any(d.get("uuid") == BASE.UUIDS["bp"] for d in mb["dependencies"]) and any(d.get("uuid") == mr["header"]["uuid"] for d in mb["dependencies"]))
    check("Script API estável (2.6.0 / server-ui 2.0.0), sem experimentos", {d["module_name"]: d["version"] for d in mb["dependencies"] if "module_name" in d} == {"@minecraft/server": "2.6.0", "@minecraft/server-ui": "2.0.0"})
    # identifiers do not collide with the base pack
    base_ids_all = set()
    for d in ("items", "blocks", "entities"):
        for f in glob.glob(f"{ROOT}/build/BP/{d}/*.json"):
            j = jl(f)
            base_ids_all.add(list(j.values())[1]["description"]["identifier"])
    mine = []
    for d in ("items", "blocks", "entities"):
        for f in glob.glob(f"{BP}/{d}/*.json"):
            mine.append(list(jl(f).values())[1]["description"]["identifier"])
    check(f"{len(mine)} identificadores novos, todos no espaço chefinhox: e sem colidir com o pacote base",
          all(i.startswith("chefinhox:") for i in mine) and not (set(mine) & base_ids_all))
    # geometry / textures / render controllers / animations
    geos = {}
    for f in glob.glob(f"{RP}/models/**/*.json", recursive=True):
        for g in jl(f)["minecraft:geometry"]:
            geos[g["description"]["identifier"]] = g
    base_geos = set()
    for f in glob.glob(f"{ROOT}/build/RP/models/**/*.json", recursive=True):
        for g in jl(f)["minecraft:geometry"]:
            base_geos.add(g["description"]["identifier"])
    check("Geometrias com nomes próprios (não substituem as do mundo base)", not (set(geos) & base_geos), str(set(geos) & base_geos))
    rcs = jl(f"{RP}/render_controllers/chefinhox.render_controllers.json")["render_controllers"]
    anims = jl(f"{RP}/animations/chefinhox.animation.json")["animations"]
    err = []
    from PIL import Image
    for f in glob.glob(f"{RP}/entity/*.json") + glob.glob(f"{RP}/attachables/*.json"):
        d = list(jl(f).values())[1]["description"]
        for k, g in d["geometry"].items():
            if g not in geos:
                err.append(f"{d['identifier']}: {g}")
                continue
            t = d["textures"].get(k)
            if t:
                p = f"{RP}/{t}.png"
                gd = geos[g]["description"]
                if not os.path.isfile(p) or Image.open(p).size != (gd["texture_width"], gd["texture_height"]):
                    err.append(f"{d['identifier']}: textura {t}")
        for a in d.get("animations", {}).values():
            if a not in anims:
                err.append(f"{d['identifier']}: anim {a}")
        for rc in d.get("render_controllers", []):
            if rc not in rcs:
                err.append(f"{d['identifier']}: rc {rc}")
    check("Entidades e roupas: geometria, textura do tamanho certo, animações e render controllers existem", not err, ", ".join(err[:4]))
    ents_bp = {list(jl(f).values())[1]["description"]["identifier"] for f in glob.glob(f"{BP}/entities/*.json")}
    ents_rp = {list(jl(f).values())[1]["description"]["identifier"] for f in glob.glob(f"{RP}/entity/*.json")}
    check("Toda entidade nova tem visual", ents_bp == ents_rp, f"{ents_bp ^ ents_rp}")
    itex = jl(f"{RP}/textures/item_texture.json")["texture_data"]
    terr = jl(f"{RP}/textures/terrain_texture.json")["texture_data"]
    lang = dict(l.split("=", 1) for l in open(f"{RP}/texts/pt_BR.lang", encoding="utf-8").read().splitlines() if "=" in l)
    err = []
    for f in glob.glob(f"{BP}/items/*.json"):
        c = jl(f)["minecraft:item"]["components"]
        k = c["minecraft:icon"]["textures"]["default"]
        if k not in itex or not os.path.isfile(f"{RP}/{itex[k]['textures']}.png"):
            err.append("ícone " + k)
        if c["minecraft:display_name"]["value"] not in lang:
            err.append("nome " + f)
    for f in glob.glob(f"{BP}/blocks/*.json"):
        b = jl(f)["minecraft:block"]
        for mi in [b["components"]["minecraft:material_instances"]] + [p["components"].get("minecraft:material_instances", {}) for p in b.get("permutations", [])]:
            for v in mi.values():
                if v["texture"] not in terr or not os.path.isfile(f"{RP}/{terr[v['texture']]['textures']}.png"):
                    err.append("textura bloco " + v["texture"])
        if f"tile.{b['description']['identifier']}.name" not in lang:
            err.append("nome " + b["description"]["identifier"])
        st = set(b["description"].get("states", {})) | ({"minecraft:cardinal_direction"} if "traits" in b["description"] else set())
        if st != set(CUSTOM.get(b["description"]["identifier"], {})):
            err.append("estados " + b["description"]["identifier"])
    check("Itens e blocos novos: ícones, texturas, nomes em português e estados coerentes", not err, ", ".join(err[:4]))
    # scripts
    ts = os.environ.get("CHEFINHO_TS")
    if ts:
        r = subprocess.run(["npx", "tsc", "-p", "tsconfig_x.json"], cwd=ts, capture_output=True, text=True)
        check("Scripts: checagem de tipos contra @minecraft/server 2.6.0 e server-ui 2.0.0", r.returncode == 0, r.stdout[:300])
    src = "".join(open(f, encoding="utf-8").read() for f in glob.glob(f"{BP}/scripts/*.js") if not f.endswith("dados.js"))
    base_items = {list(jl(f).values())[1]["description"]["identifier"] for f in glob.glob(f"{ROOT}/build/BP/items/*.json")} | \
        {list(jl(f).values())[1]["description"]["identifier"] for f in glob.glob(f"{ROOT}/build/BP/blocks/*.json")}
    usados_base = set("chefinho:" + x for x in re.findall(r'NB \+ "([a-z_0-9]+)"', src))
    base_parts = {"chefinho:" + os.path.basename(p)[:-5] for p in glob.glob(f"{ROOT}/build/RP/particles/*.json")}
    base_ent = {list(jl(f).values())[1]["description"]["identifier"] for f in glob.glob(f"{ROOT}/build/BP/entities/*.json")}
    falta = sorted(u for u in usados_base if u not in base_items and u not in base_parts and u not in base_ent)
    check(f"Scripts: {len(usados_base)} itens/entidades/partículas do pacote base que a expansão usa existem", not falta, ", ".join(falta))
    usados = set("chefinhox:" + x for x in re.findall(r'NX \+ "([a-z_0-9]+)"', src))
    parts = {"chefinhox:" + os.path.basename(p)[:-5] for p in glob.glob(f"{RP}/particles/*.json")}
    falta = sorted(u for u in usados if u not in set(mine) | parts and not u.endswith("nota_") and u != "chefinhox:v")
    check(f"Scripts: {len(usados)} identificadores chefinhox: usados existem", not falta, ", ".join(falta))
    sons = set(re.findall(r'"(chefinhox?\.[a-z_]+)"', src))
    sdx = set(jl(f"{RP}/sounds/sound_definitions.json")["sound_definitions"])
    sdb = set(jl(f"{ROOT}/build/RP/sounds/sound_definitions.json")["sound_definitions"])
    check("Sons usados existem (deste pacote ou do base)", sons <= sdx | sdb, str(sons - sdx - sdb))
    t = subprocess.run(["node", os.path.join(HERE, "tests", "run_expansao.mjs")], capture_output=True, text=True)
    for line in t.stdout.splitlines():
        m = re.match(r"(PASS|FAIL) (.*)", line)
        if m:
            check("Simulação: " + m.group(2), m.group(1) == "PASS")
    check("Simulação executou sem erro", t.returncode == 0, t.stderr[-300:])
    # world builds
    dados = jl(f"{XB.OUT}/dados.json")
    c = Canvas()
    importlib.import_module("content.build_expansao").build(c)
    c.finalize()
    base = Canvas()
    for mod in ("town", "babycorp"):
        importlib.import_module(f"content.build_{mod}").build(base)
    base_cols = {(x, z) for (x, y, z) in base.blocks if y >= G - 1}
    # o chão (y = G-1) embaixo de um poste já existente pode virar calçada; acima do chão nada pode encostar
    over = [k for k in c.blocks if k in base.blocks or ((k[0], k[2]) in base_cols and k[1] >= G)]
    check(f"Construções novas ({len(c.blocks)} blocos) não encostam em nenhuma construção do mundo atual", not over, f"{len(over)} sobrepostos, ex. {over[:3]}")
    check("Todos os blocos existem no Bedrock 1.26.60 ou nos pacotes", all(n in VANILLA or n in CUSTOM for n, _ in c.palette))
    pal = c.palette
    sky = lambda m: m["y"] > 100  # noqa: E731

    def livre(x, y, z):
        i = c.blocks.get((x, y, z))
        return (i is None and y >= G) or (i is not None and pal[i][0] == AIR)

    def chao(x, y, z):
        i = c.blocks.get((x, y, z))
        if i is None:
            return y == G - 1
        return pal[i][0] != AIR
    ruins = [f"{m['k']}:{m['n']}" for m in dados["marcadores"] if m["k"] in ("npc", "place") and not (livre(m["x"], m["y"], m["z"]) and livre(m["x"], m["y"] + 1, m["z"]) and chao(m["x"], m["y"] - 1, m["z"]))]
    check(f"{len(dados['marcadores'])} marcadores: personagens e lugares com 2 blocos livres e chão", not ruins, ", ".join(ruins[:6]))
    need = set(re.findall(r'lugar\("([a-z_0-9]+)"\)', src)) | {m.get("ir") for m in []}
    need |= set(re.findall(r'ir: "([a-z_]+)"', src))
    have = {m["n"] for m in dados["marcadores"] if m["k"] == "place"} | set(dados["lugares"])
    dyn = {"cofre_cp_", "parkour_cp_", "gerador_"}
    falta = sorted(n for n in need if n not in have and not any(n.startswith(d) for d in dyn))
    for pref, k in (("cofre_cp_", 3), ("parkour_cp_", 4), ("gerador_", 3)):
        falta += [f"{pref}{i}" for i in range(1, k + 1) if f"{pref}{i}" not in have]
    check("Todos os lugares citados pelas missões existem", not falta, ", ".join(falta))
    regs = {m["n"] for m in dados["marcadores"] if m["k"] == "region"}
    notas = {m["n"] for m in dados["marcadores"] if m["k"] == "nota"}
    provas = {m["n"] for m in dados["marcadores"] if m["k"] == "prova"}
    npcs = {m["n"] for m in dados["marcadores"] if m["k"] == "npc"}
    lasers = [m for m in dados["marcadores"] if m["k"] == "region" and m["n"] == "laser"]
    check("Regiões, quadrados musicais, provas e personagens das missões existem",
          {"abrigo_curral", "arena", "laser"} <= regs and notas == {"vermelha", "azul", "verde", "amarela"} and provas == {"prova_1", "prova_2", "prova_3"}
          and {"tina", "cuidadora", "suspeito_jimbo", "suspeito_cozinheiro", "suspeito_estagiario", "suspeito_trigemeo"} <= npcs,
          f"lasers={len(lasers)}")
    modos = {}
    for l in lasers:
        modos[l.get("modo")] = modos.get(l.get("modo"), 0) + 1
    okl = all(((l["x"] == l["x2"]) != (l["z"] == l["z2"])) and l["y"] == l.get("y2", l["y"]) and l.get("modo") in ("baixo", "alto", "pisca") for l in lasers)
    ok_free = all(livre(x, l["y"], z) for l in lasers for x in range(min(l["x"], l["x2"]), max(l["x"], l["x2"]) + 1) for z in range(min(l["z"], l["z2"]), max(l["z"], l["z2"]) + 1))
    check(f"Lasers ({len(lasers)}: {modos}) em linha reta, em espaço livre e com modo válido", okl and ok_free and len(lasers) >= 8)
    cps = [m for m in dados["marcadores"] if m["k"] == "place" and m["n"].startswith("cofre_cp_")]
    near = [(cp["n"], l["x"], l["z"]) for cp in cps for l in lasers if abs(cp["y"] - l["y"]) <= 1 and min(abs(cp["x"] - x) + abs(cp["z"] - z) for x in range(min(l["x"], l["x2"]), max(l["x"], l["x2"]) + 1) for z in range(min(l["z"], l["z2"]), max(l["z"], l["z2"]) + 1)) < 2]
    check("Nenhum ponto seguro do cofre fica em cima de um laser", not near, str(near[:3]))
    # treasures / puppies / race on free ground of the existing world
    def mundo_livre(x, z):
        return all((x, y, z) not in base.blocks for y in range(G - 1, G + 3))
    bad = [(k, p) for k in ("tesouros", "filhotes") for p in XB.PONTOS[k] if not mundo_livre(*p)]
    check("Tesouros e filhotes em chão livre do mundo atual", not bad, str(bad))
    sfiles = glob.glob(f"{BP}/structures/chefinhox/*.mcstructure")
    okst = len(sfiles) == len(dados["tiles"])
    for f in sfiles:
        _, s, _ = nbt.loads(open(f, "rb").read())
        sz = [v.v for v in s["size"].items]
        okst &= sz[0] <= 64 and sz[2] <= 64 and len(s["structure"]["block_indices"].items[0].items) == sz[0] * sz[1] * sz[2]
    check(f"{len(sfiles)} estruturas .mcstructure válidas (até 64×64)", okst)
    p = os.path.join(ROOT, "entrega", "Chefinho_Missoes_Extras.mcaddon")
    z = zipfile.ZipFile(p)
    names = set(z.namelist())
    check(f"Arquivo .mcaddon íntegro ({len(names)} arquivos, {os.path.getsize(p) / 1e6:.1f} MB)",
          z.testzip() is None and {"Chefinho_Missoes_Extras_BP/manifest.json", "Chefinho_Missoes_Extras_RP/manifest.json", "Chefinho_Missoes_Extras_BP/scripts/main.js"} <= names)
    falhas = [r for r in res if not r["ok"]]
    json.dump({"total": len(res), "falhas": len(falhas), "testes": res}, open(f"{XB.OUT}/validacao.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\n{len(res) - len(falhas)}/{len(res)} verificações OK")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(main())
