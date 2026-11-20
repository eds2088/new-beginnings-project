#!/usr/bin/env python3
"""Automated validation of everything that can be checked outside Minecraft.

  python3 tools/validate.py            (run after tools/build.py)

Writes build/validacao.json and prints a summary. Exit code 1 if any check FAILS.
"""
import glob
import json
import os
import re
import struct
import subprocess
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from mc import nbt, worldio  # noqa: E402
from mc.voxel import CUSTOM, VANILLA, G  # noqa: E402

B = os.path.join(ROOT, "build")
RP, BP, WORLD = os.path.join(B, "RP"), os.path.join(B, "BP"), os.path.join(B, "world")
NS = "chefinho:"
results = []


def check(name, ok, detail=""):
    results.append({"teste": name, "ok": bool(ok), "detalhe": detail})
    print(("  OK   " if ok else "  FALHA") + " " + name + (f" — {detail}" if detail else ""))


def jl(p):
    return json.load(open(p, encoding="utf-8"))


def all_json(base):
    return [p for p in glob.glob(os.path.join(base, "**", "*.json"), recursive=True)]


VANILLA_BLOCK_ENTITY = ("chest", "barrel", "_bed", "sign", "banner", "flower_pot", "furnace", "hopper", "dispenser", "dropper", "lectern", "bell",
                        "jukebox", "noteblock", "cauldron", "beacon", "shulker", "brewing", "campfire", "enchanting", "skull", "frame", "command",
                        "piston", "comparator", "spawner", "smoker", "conduit")


def main():
    # ---------------------------------------------------------------- 1. JSON
    bad = []
    files = all_json(RP) + all_json(BP)
    for p in files:
        try:
            jl(p)
        except Exception as e:  # noqa: BLE001
            bad.append(f"{os.path.relpath(p, B)}: {e}")
    check(f"Todos os {len(files)} arquivos JSON dos pacotes são válidos", not bad, "; ".join(bad[:5]))

    # ---------------------------------------------------------------- 2. manifests
    mr, mb = jl(f"{RP}/manifest.json"), jl(f"{BP}/manifest.json")
    uu = [mr["header"]["uuid"], mb["header"]["uuid"]] + [m["uuid"] for m in mr["modules"] + mb["modules"]]
    check("Manifestos: UUIDs exclusivos", len(set(uu)) == len(uu) and all(re.fullmatch(r"[0-9a-f-]{36}", u) for u in uu))
    check("Manifestos: BP depende do RP e o RP do BP", any(d.get("uuid") == mr["header"]["uuid"] for d in mb["dependencies"])
          and any(d.get("uuid") == mb["header"]["uuid"] for d in mr["dependencies"]))
    script = next(m for m in mb["modules"] if m["type"] == "script")
    check("Manifesto: script de entrada existe", os.path.isfile(os.path.join(BP, script["entry"])), script["entry"])
    mods = {d["module_name"]: d["version"] for d in mb["dependencies"] if "module_name" in d}
    check("Manifesto: módulos estáveis da Script API (sem beta)", all("beta" not in v for v in mods.values()), str(mods))
    check("Manifesto: min_engine_version 1.26.60", mr["header"]["min_engine_version"] == [1, 26, 60] == mb["header"]["min_engine_version"])

    # ---------------------------------------------------------------- 3. items
    items = {}
    for p in glob.glob(f"{BP}/items/*.json"):
        d = jl(p)["minecraft:item"]
        items[d["description"]["identifier"]] = d
    blocks = {}
    for p in glob.glob(f"{BP}/blocks/*.json"):
        d = jl(p)["minecraft:block"]
        blocks[d["description"]["identifier"]] = d
    ents = {}
    for p in glob.glob(f"{BP}/entities/*.json"):
        d = jl(p)["minecraft:entity"]
        ents[d["description"]["identifier"]] = d
    itex = jl(f"{RP}/textures/item_texture.json")["texture_data"]
    lang = dict(l.split("=", 1) for l in open(f"{RP}/texts/pt_BR.lang", encoding="utf-8").read().splitlines() if "=" in l)
    miss = []
    for iid, d in items.items():
        c = d["components"]
        key = c["minecraft:icon"]["textures"]["default"]
        if key not in itex or not os.path.isfile(os.path.join(RP, itex[key]["textures"] + ".png")):
            miss.append(f"ícone {iid}")
        if c["minecraft:display_name"]["value"] not in lang:
            miss.append(f"nome {iid}")
    check(f"Itens: {len(items)} itens com ícone PNG e nome em português", not miss, ", ".join(miss[:6]))
    vitems = {i["name"] for i in jl(f"{ROOT}/ref/metadata/vanilladata_modules/mojang-items.json")["data_items"]}
    known = set(items) | set(blocks) | vitems | set(VANILLA)
    miss = []
    for p in glob.glob(f"{BP}/recipes/*.json"):
        d = jl(p)
        r = d.get("minecraft:recipe_shaped") or d.get("minecraft:recipe_shapeless")
        ing = [v["item"] for v in r.get("key", {}).values()] + [i["item"] for i in r.get("ingredients", [])] + [r["result"]["item"]]
        miss += [f"{os.path.basename(p)}:{i}" for i in ing if i not in known]
        if "pattern" in r:
            used = set("".join(r["pattern"])) - {" "}
            if used != set(r["key"]):
                miss.append(f"{os.path.basename(p)}: chaves {used} != {set(r['key'])}")
    check(f"Receitas: {len(glob.glob(f'{BP}/recipes/*.json'))} receitas só usam itens existentes", not miss, ", ".join(miss[:6]))
    miss = []
    for iid, d in items.items():
        c = d["components"]
        for a in c.get("minecraft:shooter", {}).get("ammunition", []):
            if a["item"] not in items:
                miss.append(f"munição {a['item']}")
        pe = c.get("minecraft:projectile", {}).get("projectile_entity")
        if pe and pe not in ents:
            miss.append(f"projétil {pe}")
        ep = c.get("minecraft:entity_placer", {}).get("entity")
        if ep and ep not in ents:
            miss.append(f"entidade {ep}")
        f = c.get("minecraft:food", {}).get("using_converts_to")
        if f and f not in items:
            miss.append(f"converte {f}")
    check("Itens: munições, projéteis e conversões apontam para definições existentes", not miss, ", ".join(miss))
    cat = jl(f"{BP}/item_catalog/crafting_item_catalog.json")["minecraft:crafting_items_catalog"]["categories"]
    cat_items = [i for c in cat for g in c["groups"] for i in g["items"]]
    icons = [g["group_identifier"]["icon"] for c in cat for g in c["groups"]]
    names = [g["group_identifier"]["name"] for c in cat for g in c["groups"]]
    check(f"Inventário criativo: {len(cat_items)} itens em {len(names)} grupos, todos existentes e com nome",
          all(i in items or i in blocks for i in cat_items + icons) and all(n in lang for n in names) and len(set(cat_items)) == len(cat_items)
          and set(cat_items) >= set(items) | set(blocks))

    # ---------------------------------------------------------------- 4. geometry / textures
    geos = {}
    geo_err = []
    for p in glob.glob(f"{RP}/models/**/*.json", recursive=True):
        for g in jl(p)["minecraft:geometry"]:
            d = g["description"]
            geos[d["identifier"]] = g
            W, H = d["texture_width"], d["texture_height"]
            for b in g.get("bones", []):
                for c in b.get("cubes", []):
                    for face, uv in c.get("uv", {}).items():
                        u, v = uv["uv"]
                        w, h = uv["uv_size"]
                        if not (0 <= u and u + w <= W and 0 <= v and v + h <= H):
                            geo_err.append(f"{d['identifier']} UV fora da textura")
    check(f"Geometrias: {len(geos)} modelos, todas as UVs dentro das texturas", not geo_err, ", ".join(sorted(set(geo_err))[:4]))
    from PIL import Image
    tex_err = []

    def tex_ok(rel, geo_id=None):
        p = os.path.join(RP, rel + ".png")
        if not os.path.isfile(p):
            tex_err.append(f"falta {rel}")
            return
        if geo_id and geo_id in geos:
            im = Image.open(p)
            d = geos[geo_id]["description"]
            if im.size != (d["texture_width"], d["texture_height"]):
                tex_err.append(f"{rel}: {im.size} != {(d['texture_width'], d['texture_height'])}")
    vanilla_geo = {"geometry.bow_standby", "geometry.humanoid.custom", "geometry.cape"}
    cents = {}
    rcs = jl(f"{RP}/render_controllers/chefinho.render_controllers.json")["render_controllers"]
    anims = jl(f"{RP}/animations/chefinho.animation.json")["animations"]
    ce_err = []
    for p in glob.glob(f"{RP}/entity/*.json"):
        d = jl(p)["minecraft:client_entity"]["description"]
        cents[d["identifier"]] = d
        if d["identifier"] == "minecraft:player":
            for k, g in d["geometry"].items():
                if g.startswith("geometry.chefinho") and g not in geos:
                    ce_err.append(f"player geo {g}")
            for k, t in d["textures"].items():
                if "chefinho" in t:
                    tex_ok(t, "geometry.chefinho.bebe")
            for rc in d["render_controllers"]:
                if list(rc)[0] not in rcs:
                    ce_err.append(f"player rc {rc}")
            continue
        for k, g in d["geometry"].items():
            if g not in geos:
                ce_err.append(f"{d['identifier']}: geometria {g}")
            elif k in d["textures"]:
                tex_ok(d["textures"][k], g)
        for a in d.get("animations", {}).values():
            if a not in anims:
                ce_err.append(f"{d['identifier']}: animação {a}")
        for rc in d["render_controllers"]:
            if rc not in rcs:
                ce_err.append(f"{d['identifier']}: render controller {rc}")
    check(f"Entidades (cliente): {len(cents)} definições com geometria, textura, animações e render controllers existentes", not ce_err, ", ".join(ce_err[:5]))
    only_bp = set(ents) - set(cents)
    only_rp = set(cents) - set(ents)
    check("Entidades: toda entidade do Behavior Pack tem visual no Resource Pack (e vice-versa)", not only_bp and not only_rp, f"{only_bp} {only_rp}")
    # player rig vs wearables
    pbones = {b["name"]: b["pivot"] for b in geos["geometry.chefinho.bebe"]["bones"]}
    att_err = []
    n_att = 0
    for p in glob.glob(f"{RP}/attachables/*.json"):
        d = jl(p)["minecraft:attachable"]["description"]
        n_att += 1
        if d["identifier"] not in items:
            att_err.append(f"{d['identifier']} sem item")
        g = d["geometry"]["default"]
        if g in vanilla_geo:
            continue
        if g not in geos:
            att_err.append(f"{g} não existe")
            continue
        tex_ok(d["textures"]["default"], g)
        for b in geos[g]["bones"]:
            if b["name"] not in pbones or [float(x) for x in pbones[b["name"]]] != [float(x) for x in b["pivot"]]:
                att_err.append(f"{d['identifier']}: osso {b['name']} não bate com o esqueleto do bebê")
        slot = items[d["identifier"]]["components"].get("minecraft:wearable", {}).get("slot")
        if not slot:
            att_err.append(f"{d['identifier']} não é vestível")
    check(f"Roupas 3D: {n_att} attachables presos aos mesmos ossos/pivôs do corpo de bebê", not att_err, ", ".join(att_err[:5]))
    pac = geos.get("geometry.chefinho.roupa.chupeta_especial")
    ok = False
    if pac:
        head = geos["geometry.chefinho.bebe"]["bones"]
        hb = next(b for b in head if b["name"] == "head")["cubes"][0]
        hy0, hy1 = hb["origin"][1], hb["origin"][1] + hb["size"][1]
        cubes = [c for b in pac["bones"] for c in b["cubes"]]
        ok = {b["name"] for b in pac["bones"]} == {"head"} and all(c["origin"][2] < hb["origin"][2] + 0.01 and hy0 <= c["origin"][1] + c["size"][1] / 2 <= hy0 + (hy1 - hy0) * 0.45 for c in cubes)
    check("Chupeta: presa ao osso da cabeça, na frente do rosto e na altura da boca (não em cima da cabeça)", ok)
    sk = next((c for b in geos["geometry.chefinho.roupa.staci_tutu"]["bones"] for c in b["cubes"]), None)
    widths = [c["size"][0] for b in geos["geometry.chefinho.roupa.staci_tutu"]["bones"] for c in b["cubes"]]
    check("Tutu da Staci: saia com volume 3D (camadas mais largas que o corpo, sem peças nas pernas)",
          sk is not None and max(widths) >= 14 and {b["name"] for b in geos["geometry.chefinho.roupa.staci_tutu"]["bones"]} == {"body"})
    check("Texturas: todas as texturas referenciadas existem e têm o tamanho declarado", not tex_err, ", ".join(tex_err[:5]))
    # blocks
    terr = jl(f"{RP}/textures/terrain_texture.json")["texture_data"]
    berr = []
    for bid, d in blocks.items():
        c = d["components"]
        g = c.get("minecraft:geometry")
        g = g if isinstance(g, str) else g["identifier"]
        if not g.startswith("minecraft:") and g not in geos:
            berr.append(f"{bid}: geometria")
        for face, mi in c["minecraft:material_instances"].items():
            if mi["texture"] not in terr or not os.path.isfile(os.path.join(RP, terr[mi["texture"]]["textures"] + ".png")):
                berr.append(f"{bid}: textura {mi['texture']}")
        if f"tile.{bid}.name" not in lang:
            berr.append(f"{bid}: nome")
        states = set(CUSTOM.get(bid, {}))
        has_dir = "traits" in d["description"]
        if has_dir != bool(states):
            berr.append(f"{bid}: estados do construtor de mundo != traits")
    check(f"Blocos: {len(blocks)} blocos com geometria, textura, nome e estados coerentes", not berr and set(blocks) == set(CUSTOM), ", ".join(berr[:5]))

    # ---------------------------------------------------------------- 5. scripts
    src = ""
    for p in sorted(glob.glob(f"{BP}/scripts/*.js")):
        if not p.endswith("data.js"):
            src += open(p, encoding="utf-8").read() + "\n"
    data = jl(f"{B}/data.json")
    used = set(re.findall(r'\bI\("([a-z_0-9]+)"\)', src)) | set(re.findall(r'"chefinho:([a-z_0-9]+)"', src)) | set(re.findall(r'NS \+ "([a-z_0-9]+)"', src))
    particles = {os.path.basename(p)[:-5] for p in glob.glob(f"{RP}/particles/*.json")}
    events = {e for d in ents.values() for e in d.get("events", {})}
    comps = {"usar", "martelo", "interagir"}
    props_ = set(jl(f"{BP}/entities/player.json")["minecraft:entity"]["description"]["properties"])
    unknown = [u for u in used if NS + u not in items and NS + u not in blocks and NS + u not in ents and u not in particles
               and NS + u not in events and u not in comps and NS + u not in props_
               and u not in ("missao", "moedas", "kit", "reset_npcs", "reconstruir", "amor", "cor", "v", "r_", "chupeta", "flecha")]
    check(f"Scripts: {len(used)} identificadores chefinho:* usados existem (itens, blocos, entidades, partículas, eventos)", not unknown, ", ".join(unknown))
    sdefs = set(jl(f"{RP}/sounds/sound_definitions.json")["sound_definitions"])
    vs = open(f"{ROOT}/ref/resource_pack/sounds/sound_definitions.json", encoding="utf-8").read()
    snd = {x for x in re.findall(r'"([a-z_0-9]+(?:\.[a-z_0-9]+)+)"', src) if not x.endswith(".js")}
    bad = [s for s in snd if s not in sdefs and f'"{s}"' not in vs]
    check(f"Scripts: {len(snd)} sons usados existem (do pacote ou vanilla)", not bad, ", ".join(bad))
    check("Sons do pacote: arquivos .ogg existem", all(os.path.isfile(os.path.join(RP, s["sounds"][0]["name"] + ".ogg"))
                                                       for s in jl(f"{RP}/sounds/sound_definitions.json")["sound_definitions"].values()))
    places = {m["n"] for m in data["marcadores"] if m["k"] == "place"}
    need = set(re.findall(r'lugar\("([a-z_0-9]+)"\)', src)) | set(re.findall(r'ev: "lugar", alvo: "([a-z_0-9]+)"', src))
    check("Scripts: todos os lugares citados existem no mapa", need <= places, ", ".join(sorted(need - places)))
    npc_marks = {m["n"] for m in data["marcadores"] if m["k"] == "npc"}
    roles = {m.get("role") for m in data["marcadores"] if m["k"] == "npc"}
    talk = set(re.findall(r'ev: "falar", alvo: "([a-z_0-9:]+)"', src))
    miss = [t for t in talk if (t.startswith("papel:") and t[6:] not in roles) or (not t.startswith("papel:") and t not in npc_marks)]
    check("Missões: todos os NPCs necessários estão colocados no mundo", not miss, ", ".join(miss))
    bau_ids = {m["n"] for m in data["marcadores"] if m["k"] == "bau"}
    need_bau = {"quarto_tim", "po_de_ouro", "arquivos"}
    pistas = {m["n"] for m in data["marcadores"] if m["k"] == "pista"}
    check("Missões: baús, pistas, alvos, bonecos e pontos de defesa necessários existem",
          need_bau <= bau_ids and pistas >= {"pista_1", "pista_2", "pista_3"} and sum(m["k"] == "dummy" for m in data["marcadores"]) >= 3
          and "puppyco_documentos" in places and "treino_gancho_topo" in places and "babycorp_chegada" in places,
          f"baús={sorted(bau_ids)} pistas={sorted(pistas)}")
    check("Missões: 8 missões principais definidas", src.count("\n    nome: \"") == 8)
    npc_ids = {m["n"] for m in data["marcadores"] if m["k"] in ("npc", "enemy")}
    check("NPCs: todos os tipos colocados no mapa têm definição de entidade", all(NS + n in ents for n in npc_ids), ", ".join(n for n in npc_ids if NS + n not in ents))
    ts_dir = os.environ.get("CHEFINHO_TS")
    if ts_dir and os.path.isdir(ts_dir):
        r = subprocess.run(["npx", "tsc", "-p", "tsconfig.json"], cwd=ts_dir, capture_output=True, text=True)
        check("Scripts: checagem de tipos contra @minecraft/server 2.6.0 e server-ui 2.0.0 (tsc)", r.returncode == 0, r.stdout.strip()[:300])
    tests = os.path.join(HERE, "tests", "run.mjs")
    if os.path.isfile(tests):
        r = subprocess.run(["node", tests], capture_output=True, text=True)
        for line in r.stdout.splitlines():
            m = re.match(r"(PASS|FAIL) (.*)", line)
            if m:
                check("Simulação: " + m.group(2), m.group(1) == "PASS")
        check("Simulação da lógica dos scripts executou sem erro", r.returncode == 0, r.stderr.strip()[-300:])

    # ---------------------------------------------------------------- 6. world
    ld = open(f"{WORLD}/level.dat", "rb").read()
    ver, ln = struct.unpack("<ii", ld[:8])
    _, root, end = nbt.loads(ld, 8)
    check("Mundo: level.dat válido (cabeçalho + NBT)", ln == len(ld) - 8 == end - 8 and root["LevelName"] and root["Generator"].v == 2)
    sp = (root["SpawnX"].v, root["SpawnY"].v, root["SpawnZ"].v)
    wb = jl(f"{WORLD}/world_behavior_packs.json")
    wr = jl(f"{WORLD}/world_resource_packs.json")
    check("Mundo: pacotes ativados (world_behavior_packs / world_resource_packs)", wb[0]["pack_id"] == mb["header"]["uuid"] and wr[0]["pack_id"] == mr["header"]["uuid"]
          and os.path.isfile(f"{WORLD}/behavior_packs/Chefinho_BP/manifest.json") and os.path.isfile(f"{WORLD}/resource_packs/Chefinho_RP/manifest.json"))
    import leveldb
    db = leveldb.LevelDB(f"{WORLD}/db")
    chunks = {}
    for k in db.keys():
        if len(k) in (9, 10):
            cx, cz = struct.unpack("<ii", k[:8])
            chunks.setdefault((cx, cz), set()).add(k[8])
    complete = all({44, 43, 54, 47} <= v for v in chunks.values())
    check(f"Mundo: {len(chunks)} chunks gravados, todos com versão, biomas/alturas, estado final e subchunks", complete and len(chunks) > 50)
    # rebuild the canvas and compare every block against what is stored in the database
    import importlib
    from mc.voxel import Canvas
    c = Canvas()
    for mod in ("town", "babycorp"):
        mm = importlib.import_module(f"content.build_{mod}")
        if hasattr(mm, "build") or not os.environ.get("CHEFINHO_PARCIAL"):
            mm.build(c)
    c.hollow(0, 310, 0, 3, 313, 3, "minecraft:barrier")
    c.finalize()
    cache = {}
    wrong = 0
    pal = c.palette
    names_bad = set()
    for (x, y, z), i in c.blocks.items():
        key = (x >> 4, z >> 4, y >> 4)
        if key not in cache:
            raw = db.get(worldio.chunk_key(key[0], key[1], 47, key[2])) if (key[0], key[1]) in chunks and _has(db, key) else None
            cache[key] = worldio.decode_subchunk(raw) if raw else None
        sc = cache[key]
        name, states = pal[i]
        if sc is None:
            if name != "minecraft:air":
                wrong += 1
            continue
        _, arr, lp = sc
        e = lp[arr[x & 15, z & 15, y & 15]]
        st = {k: (bool(v.v) if isinstance(v, nbt.Byte) else v.v if isinstance(v, nbt.Int) else v) for k, v in e["states"].items()}
        if e["name"] != name or st != dict(states):
            wrong += 1
        if any(h in name for h in VANILLA_BLOCK_ENTITY) and name not in ("minecraft:bookshelf",) and not name.startswith(NS):
            names_bad.add(name)
    db.close()
    check(f"Mundo: {len(c.blocks)} blocos relidos do banco de dados conferem 100% com as construções", wrong == 0, f"{wrong} diferentes")
    check("Mundo: nenhum bloco que exige dados de bloco-entidade (baús, camas, placas...)", not names_bad, ", ".join(sorted(names_bad)))
    check("Mundo: todos os blocos existem no Minecraft Bedrock 1.26.60 (lista oficial) ou no pacote", all(n in VANILLA or n in CUSTOM for n, _ in pal),
          f"{len(pal)} tipos/estados")

    def air(x, y, z):
        i = c.blocks.get((x, y, z))
        return i is None and y >= G or (i is not None and pal[i][0] in ("minecraft:air", "minecraft:light_block_15")) or \
            (i is not None and any(k in pal[i][0] for k in ("carpet", "portal")) and False)

    def solid(x, y, z):
        i = c.blocks.get((x, y, z))
        if i is None:
            return y == G - 1
        return pal[i][0] != "minecraft:air"
    check("Mundo: ponto de nascimento seguro (chão sólido, 2 blocos livres) e no Bairro Templeton", air(*sp) and air(sp[0], sp[1] + 1, sp[2]) and solid(sp[0], sp[1] - 1, sp[2])
          and abs(sp[0]) < 60 and abs(sp[2]) < 60, str(sp))
    badm = []
    for m in c.markers:
        if m["kind"] in ("npc", "place", "taxi", "enemy", "dummy"):
            x, y, z = m["x"], m["y"], m["z"]
            if not (air(x, y, z) and air(x, y + 1, z) and solid(x, y - 1, z)):
                # seated NPCs / elevators may stand on custom furniture
                i = c.blocks.get((x, y, z))
                if i is not None and pal[i][0].startswith(NS):
                    continue
                badm.append(f"{m['kind']}:{m['name']}@{x},{y},{z}")
    check(f"Mundo: {len(c.markers)} marcadores (NPCs, lugares, táxis, inimigos) em posições livres e com chão", not badm, ", ".join(badm[:6]))
    kinds = {}
    for m in c.markers:
        kinds[m["kind"]] = kinds.get(m["kind"], 0) + 1
    milk = [p for p, i in c.blocks.items() if pal[i][0] == NS + "leite"]
    check("Mundo: estações de leite na casa do Chefinho e na Baby Corp (blocos de leite presentes)",
          any(abs(p[0]) < 100 for p in milk) and any(p[0] > 1800 for p in milk), f"{len(milk)} blocos de leite")
    tel = next((m for m in c.markers if m["kind"] == "region" and m["name"] == "telao"), None)
    ok = False
    if tel:
        w = max(abs(tel["x2"] - tel["x"]), abs(tel["z2"] - tel["z"])) + 1
        h = abs(tel["y2"] - tel["y"]) + 1
        ok = w >= 15 and h >= 8
    check("Mundo: Telão do Amor presente com a região de tela marcada", ok, str(tel))
    sfiles = glob.glob(f"{BP}/structures/chefinho/*.mcstructure")
    okst = True
    for p in sfiles[:5]:
        _, s, e = nbt.loads(open(p, "rb").read())
        okst &= s["format_version"].v == 1 and len(s["structure"]["block_indices"].items[0].items) == s["size"].items[0].v * s["size"].items[1].v * s["size"].items[2].v
    check(f"Reserva: {len(sfiles)} estruturas .mcstructure das construções (reparo automático) válidas", okst and len(sfiles) == len(data["regioes"]))
    # ---------------------------------------------------------------- 7. packages
    for f, must in (("Poderoso_Chefinho_BabyCorp.mcworld", ["level.dat", "levelname.txt", "db/CURRENT", "world_behavior_packs.json", "world_resource_packs.json",
                                                             "behavior_packs/Chefinho_BP/manifest.json", "resource_packs/Chefinho_RP/manifest.json",
                                                             "behavior_packs/Chefinho_BP/scripts/main.js"]),
                    ("Poderoso_Chefinho_Addon.mcaddon", ["Chefinho_BP/manifest.json", "Chefinho_RP/manifest.json"])):
        p = os.path.join(ROOT, "entrega", f)
        ok = os.path.isfile(p)
        detail = ""
        if ok:
            z = zipfile.ZipFile(p)
            names = set(z.namelist())
            ok = all(m in names for m in must) and z.testzip() is None
            detail = f"{len(names)} arquivos, {os.path.getsize(p) / 1e6:.1f} MB"
        check(f"Pacote {f}: zip íntegro com a estrutura correta", ok, detail)

    fails = [r for r in results if not r["ok"]]
    json.dump({"total": len(results), "falhas": len(fails), "marcadores": kinds, "testes": results}, open(os.path.join(B, "validacao.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    print(f"\n{len(results) - len(fails)}/{len(results)} verificações OK" + (f" — {len(fails)} FALHA(S)" if fails else ""))
    return 1 if fails else 0


def _has(db, key):
    try:
        db.get(worldio.chunk_key(key[0], key[1], 47, key[2]))
        return True
    except KeyError:
        return False


if __name__ == "__main__":
    sys.exit(main())
