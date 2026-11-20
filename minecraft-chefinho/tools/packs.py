"""Generates the Resource Pack and the Behavior Pack (everything except scripts logic and world data)."""
import json
import os
import re
import shutil
import subprocess
import uuid
import wave

import numpy as np
from PIL import Image

from content import cast, chars, entities, items, props
from mc.model import add_outline, render

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(ROOT, "ref")
NS = "chefinho:"
VERSION = [1, 0, 0]
MIN_ENGINE = [1, 26, 60]
ITEM_FMT = "1.26.30"
BLOCK_FMT = "1.21.130"
_U = uuid.UUID("5b0b5ba0-c0de-4bab-9c0f-b0b5ba6ec0de")
UUIDS = {k: str(uuid.uuid5(_U, k)) for k in ("rp", "rp_mod", "bp", "bp_data", "bp_script", "skin", "skin_mod")}
PACK_NAME = "O Poderoso Chefinho - Baby Corp"


def jdump(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


def load_vanilla(rel):
    s = open(os.path.join(REF, rel), encoding="utf-8").read()
    s = re.sub(r"/\*.*?\*/", "", s, flags=re.S)
    out = []
    for line in s.split("\n"):
        q = False
        res = ""
        i = 0
        while i < len(line):
            ch = line[i]
            if ch == '"' and (i == 0 or line[i - 1] != "\\"):
                q = not q
            if not q and line[i:i + 2] == "//":
                break
            res += ch
            i += 1
        out.append(res)
    return json.loads("\n".join(out))


class Packs:
    def __init__(self, out):
        self.rp = os.path.join(out, "RP")
        self.bp = os.path.join(out, "BP")
        for p in (self.rp, self.bp):
            if os.path.isdir(p):
                shutil.rmtree(p)
            os.makedirs(p)
        self.lang = {}
        self.item_tex = {}
        self.terrain_tex = {}
        self.render_controllers = {}
        self.preview = []          # (label, image) for QA sheets
        self.data = {"itens": {}, "npcs": {}, "cabelos": chars.HAIR_NAMES, "peles": chars.SKIN_ORDER}

    # ------------------------------------------------------------ helpers
    def save_model(self, m, tex_rel, geo_rel=None):
        geo_rel = geo_rel or ("models/entity/" + m.ident.replace("geometry.chefinho.", "").replace(".", "_") + ".geo.json")
        jdump(os.path.join(self.rp, geo_rel), m.to_json())
        p = os.path.join(self.rp, tex_rel + ".png")
        os.makedirs(os.path.dirname(p), exist_ok=True)
        m.atlas.save(p)

    def icon(self, name, img):
        p = os.path.join(self.rp, "textures/chefinho/items", name + ".png")
        os.makedirs(os.path.dirname(p), exist_ok=True)
        img.save(p)
        self.item_tex["chefinho_" + name] = {"textures": "textures/chefinho/items/" + name}
        self.preview.append(img)

    # ------------------------------------------------------------ manifests
    def manifests(self):
        jdump(os.path.join(self.rp, "manifest.json"), {
            "format_version": 2,
            "header": {"name": "pack.name", "description": "pack.description", "uuid": UUIDS["rp"], "version": VERSION, "min_engine_version": MIN_ENGINE},
            "modules": [{"type": "resources", "uuid": UUIDS["rp_mod"], "version": VERSION}],
            "dependencies": [{"uuid": UUIDS["bp"], "version": VERSION}]})
        jdump(os.path.join(self.bp, "manifest.json"), {
            "format_version": 2,
            "header": {"name": "pack.name", "description": "pack.description", "uuid": UUIDS["bp"], "version": VERSION, "min_engine_version": MIN_ENGINE},
            "modules": [{"type": "data", "uuid": UUIDS["bp_data"], "version": VERSION},
                        {"type": "script", "language": "javascript", "uuid": UUIDS["bp_script"], "version": VERSION, "entry": "scripts/main.js"}],
            "dependencies": [{"uuid": UUIDS["rp"], "version": VERSION},
                             {"module_name": "@minecraft/server", "version": "2.6.0"},
                             {"module_name": "@minecraft/server-ui", "version": "2.0.0"}]})
        for p, suffix in ((self.rp, "Recursos"), (self.bp, "Comportamentos")):
            os.makedirs(os.path.join(p, "texts"), exist_ok=True)
            jdump(os.path.join(p, "texts/languages.json"), ["en_US", "pt_BR"])
            txt = f"pack.name={PACK_NAME} ({suffix})\npack.description=Mundo de bebês agentes inspirado em O Poderoso Chefinho. Projeto de fã, sem vínculo oficial.\n"
            if p == self.bp:
                for lang in ("en_US", "pt_BR"):
                    open(os.path.join(p, f"texts/{lang}.lang"), "w", encoding="utf-8").write(txt)
            else:
                self.lang_header = txt

    # ------------------------------------------------------------ player
    def player(self):
        # behaviour: vanilla player + baby scale + synced appearance properties
        bp = load_vanilla("behavior_pack/entities/player.json")
        e = bp["minecraft:entity"]
        e["description"]["properties"] = {
            "chefinho:pele": {"type": "int", "range": [0, len(chars.SKIN_ORDER) - 1], "default": 0, "client_sync": True},
            "chefinho:cabelo": {"type": "int", "range": [0, len(chars.HAIRS) - 1], "default": 0, "client_sync": True},
            "chefinho:mochila": {"type": "int", "range": [0, 2], "default": 0, "client_sync": True},
        }
        e["components"]["minecraft:scale"] = {"value": cast.PLAYER_SCALE}
        # optional tall collision (camera never clips into low ceilings): the box is multiplied by the scale
        e.setdefault("component_groups", {})["chefinho:colisao_alta"] = {
            "minecraft:collision_box": {"width": 0.75, "height": round(1.8 / cast.PLAYER_SCALE, 3)}}
        ev = e.setdefault("events", {})
        ev["chefinho:colisao_alta"] = {"add": {"component_groups": ["chefinho:colisao_alta"]}}
        ev["chefinho:colisao_bebe"] = {"remove": {"component_groups": ["chefinho:colisao_alta"]}}
        jdump(os.path.join(self.bp, "entities/player.json"), bp)
        # models + skin-tone textures
        tp = fp = None
        for i, sk in enumerate(chars.SKIN_ORDER):
            tp, fp = cast.player_model(sk)
            if i == 0:
                jdump(os.path.join(self.rp, "models/entity/bebe.geo.json"), tp.to_json())
                jdump(os.path.join(self.rp, "models/entity/bebe_fp.geo.json"), fp.to_json())
            p = os.path.join(self.rp, f"textures/chefinho/entity/bebe_{sk}.png")
            os.makedirs(os.path.dirname(p), exist_ok=True)
            tp.atlas.save(p)
        self.player_tp = cast.player_model("clara")[0]
        # client entity: vanilla + our geometry/textures/render controllers
        ce = load_vanilla("resource_pack/entity/player.entity.json")
        d = ce["minecraft:client_entity"]["description"]
        d["geometry"]["bebe"] = "geometry.chefinho.bebe"
        d["geometry"]["bebe_fp"] = "geometry.chefinho.bebe_fp"
        for i, sk in enumerate(chars.SKIN_ORDER):
            d["textures"][f"pele{i}"] = f"textures/chefinho/entity/bebe_{sk}"
        d["render_controllers"] = [
            {"controller.render.chefinho.player.first_person": "variable.is_first_person && !query.is_spectator"},
            {"controller.render.chefinho.player.third_person": "!variable.is_first_person && !variable.map_face_icon && !query.is_spectator"},
            {"controller.render.chefinho.player.spectator": "!variable.is_first_person && !variable.map_face_icon && query.is_spectator"},
            {"controller.render.chefinho.player.map": "variable.map_face_icon"},
        ]
        jdump(os.path.join(self.rp, "entity/player.entity.json"), ce)
        arr = {"textures": {"Array.pele": [f"Texture.pele{i}" for i in range(len(chars.SKIN_ORDER))]}}
        tex = ["Array.pele[query.property('chefinho:pele')]"]
        mat = [{"*": "Material.default"}]
        empty = "query.get_equipped_item_name(0, 1) == '' || query.get_equipped_item_name(0, 1) == 'filled_map'"
        left = ("(query.get_equipped_item_name(0, 1) == 'filled_map' && query.get_equipped_item_name('off_hand') != 'shield') || "
                "(query.get_equipped_item_name('off_hand') == 'filled_map' && !query.item_is_charged) || "
                "(!query.item_is_charged && (variable.item_use_normalized > 0 && variable.item_use_normalized < 1.0))")
        vis_tp = [{"*": True}]
        for i in range(1, len(chars.HAIRS)):
            vis_tp.append({f"cabelo{i}": f"query.property('chefinho:cabelo') == {i}"})
        vis_tp += [{"mochila1": "query.property('chefinho:mochila') == 1"}, {"mochila2": "query.property('chefinho:mochila') == 2"}]
        vis_head = [{"*": False}, {"head": True}] + [{f"cabelo{i}": f"query.property('chefinho:cabelo') == {i}"} for i in range(1, len(chars.HAIRS))]
        self.render_controllers.update({
            "controller.render.chefinho.player.first_person": {"arrays": arr, "geometry": "Geometry.bebe_fp", "materials": mat, "textures": tex,
                                                               "part_visibility": [{"*": False}, {"rightArm": empty}, {"leftArm": left}]},
            "controller.render.chefinho.player.third_person": {"arrays": arr, "geometry": "Geometry.bebe", "materials": mat, "textures": tex,
                                                               "part_visibility": vis_tp},
            "controller.render.chefinho.player.spectator": {"arrays": arr, "geometry": "Geometry.bebe", "materials": [{"*": "Material.spectator"}],
                                                            "textures": tex, "part_visibility": vis_head,
                                                            "color": {"r": "1.0f", "g": "1.0f", "b": "1.0f", "a": "0.3f"}},
            "controller.render.chefinho.player.map": {"arrays": arr, "geometry": "Geometry.bebe", "materials": mat, "textures": tex, "part_visibility": vis_head},
        })

    # ------------------------------------------------------------ wearables
    def wearables(self):
        self.wear_models = {}
        hide = tuple(f"cabelo{i}" for i in range(1, len(chars.HAIRS))) + ("mochila1", "mochila2")
        for wid, slot, name, prot, builder, setid in cast.WEARABLES:
            m = cast.wearable_model(wid, builder)
            self.wear_models[wid] = m
            self.save_model(m, f"textures/chefinho/roupas/{wid}", f"models/entity/roupa_{wid}.geo.json")
            jdump(os.path.join(self.rp, f"attachables/{wid}.json"), {"format_version": "1.10.0", "minecraft:attachable": {"description": {
                "identifier": NS + wid,
                "materials": {"default": "entity_alphatest", "enchanted": "entity_alphatest_glint"},
                "textures": {"default": f"textures/chefinho/roupas/{wid}", "enchanted": "textures/misc/enchanted_item_glint"},
                "geometry": {"default": m.ident},
                "scripts": {"pre_animation": ["variable.chefinho_fp = context.is_first_person;"]},
                "render_controllers": ["controller.render.chefinho.roupa"]}}})
            self.icon(wid, render([m], 32, yaw=150 if wid == "cobertor" else -28, pitch=14, outline=(30, 24, 36, 255)))
        self.render_controllers["controller.render.chefinho.roupa"] = {
            "geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"],
            "part_visibility": [{"*": "!variable.chefinho_fp"}]}

    # ------------------------------------------------------------ NPCs and props (client side)
    def client_entity(self, ident, geos, texs, scale=1.0, anims=None, animate=None, pre=None, material="entity_alphatest", egg=None, rc=None):
        d = {"identifier": NS + ident, "materials": {"default": material}, "textures": texs, "geometry": geos,
             "render_controllers": [rc or "controller.render.chefinho.simples"]}
        scripts = {}
        if scale != 1.0:
            scripts["scale"] = f"{scale:.4f}"
        if pre:
            scripts["pre_animation"] = pre
        if animate:
            scripts["animate"] = animate
        if scripts:
            d["scripts"] = scripts
        if anims:
            d["animations"] = anims
        if egg:
            d["spawn_egg"] = {"base_color": egg[0], "overlay_color": egg[1]}
        jdump(os.path.join(self.rp, f"entity/{ident}.entity.json"), {"format_version": "1.10.0", "minecraft:client_entity": {"description": d}})

    def npcs(self):
        models = cast.all_npc_models()
        self.npc_models = models
        HUM = {"andar": "animation.chefinho.humano.andar", "olhar": "animation.chefinho.humano.olhar", "parado": "animation.chefinho.humano.parado"}
        QUAD = {"andar": "animation.chefinho.bicho.andar", "olhar": "animation.chefinho.humano.olhar"}
        PRE = ["variable.tcos0 = (math.cos(query.modified_distance_moved * 38.17) * query.modified_move_speed) * 57.3;"]
        eggs = {"baby": ("#8fd0ff", "#ffffff"), "kid": ("#f6cf3f", "#3f66a8"), "adult": ("#b79be0", "#3f4a66")}
        for nid, variants in models.items():
            geos, texs = {}, {}
            for i, (m, r) in enumerate(variants):
                tex = f"textures/chefinho/entity/{nid}{i if len(variants) > 1 else ''}"
                self.save_model(m, tex)
                geos[f"v{i}"] = m.ident
                texs[f"v{i}"] = tex
            if nid in cast.NPCS:
                name, _, scale, kind = cast.NPCS[nid]
                sc = scale * 0.9375 * cast.PLAYER_SCALE if kind == "baby" else scale
                anims, egg = HUM, eggs[kind]
                if nid == "guarda_puppyco":
                    egg = ("#a8232e", "#ffffff")
            else:
                name, sc = cast.ANIMALS[nid]
                kind, anims, egg = "animal", QUAD, ("#d9a25a", "#a8232e") if nid == "filhote" else ("#f0a030", "#fff1d6")
            rc = "controller.render.chefinho.npc." + nid
            n = len(variants)
            self.render_controllers[rc] = {
                "arrays": {"geometries": {"Array.geos": [f"Geometry.v{i}" for i in range(n)]},
                           "textures": {"Array.texs": [f"Texture.v{i}" for i in range(n)]}},
                "geometry": f"Array.geos[math.clamp(query.variant, 0, {n - 1})]", "materials": [{"*": "Material.default"}],
                "textures": [f"Array.texs[math.clamp(query.variant, 0, {n - 1})]"]}
            self.client_entity(nid, geos, texs, sc, anims, list(anims), PRE, egg=egg, rc=rc)
            self.data["npcs"][nid] = {"nome": name, "tipo": kind, "variantes": n}
            self.lang[f"entity.chefinho:{nid}.name"] = name
            self.lang[f"item.spawn_egg.entity.chefinho:{nid}.name"] = f"Ovo de {name}"

    def props(self):
        P = props
        self.prop_models = {}
        SPIN = {"girar": "animation.chefinho.girar"}
        FLY = {"voar": "animation.chefinho.projetil.voar"}
        TUMBLE = {"rodar": "animation.chefinho.projetil.rodar"}

        def reg(ident, m, anims=None, material="entity_alphatest", scale=1.0, multi=None):
            tex = f"textures/chefinho/entity/{ident}"
            self.save_model(m, tex)
            self.prop_models[ident] = m
            self.client_entity(ident, {"default": m.ident}, {"default": tex}, scale, anims, list(anims) if anims else None, material=material)
        # backpack (two colours through variants)
        m1, m2 = P.backpack_prop("mochila_rosa"), P.backpack_prop("mochila_azul", "#4aa3e0", "#2f6fb0")
        for m, t in ((m1, "mochila_rosa"), (m2, "mochila_azul")):
            self.save_model(m, f"textures/chefinho/entity/{t}")
        self.prop_models["mochila"] = m1
        self.render_controllers["controller.render.chefinho.mochila"] = {
            "arrays": {"geometries": {"Array.geos": ["Geometry.v1", "Geometry.v1", "Geometry.v2"]}, "textures": {"Array.texs": ["Texture.v1", "Texture.v1", "Texture.v2"]}},
            "geometry": "Array.geos[math.clamp(query.variant, 0, 2)]", "materials": [{"*": "Material.default"}], "textures": ["Array.texs[math.clamp(query.variant, 0, 2)]"]}
        self.client_entity("mochila", {"v1": m1.ident, "v2": m2.ident}, {"v1": "textures/chefinho/entity/mochila_rosa", "v2": "textures/chefinho/entity/mochila_azul"},
                           1.5, rc="controller.render.chefinho.mochila")
        reg("carrinho", P.stroller("carrinho"))
        reg("gancho", P.hook_model("gancho_ent", with_grip=False), scale=1.3)
        reg("boneco_treino", P.dummy())
        reg("chupeta_dourada", P.pacifier_prop("chupeta_dourada_ent"), SPIN, scale=1.6)
        reg("flecha_brinquedo", P.arrow_prop("flecha_brinquedo"), FLY)
        reg("flecha_espuma", P.arrow_prop("flecha_espuma", "#ffffff", "#4aa3e0", "#ff6fae"), FLY)
        reg("flecha_efeito", P.arrow_prop("flecha_efeito", "#c7a6ff", "#6a3fd0", "#5ff0ff"), FLY)
        reg("fralda", P.blob("fralda", "#fbfbf6", 4, deco=lambda f: f.rect(0, 0, f.w, 2, "#cfe8ff")), TUMBLE)
        reg("bolha", P.blob("bolha", "#9fe3ff", 5, alpha=90), material="entity_alphablend")
        mb = P.new("mamadeira_proj"); mb.bone("body", (0, 0, 0), parent="root"); P.bottle("x", m=mb, bone="body", y=-5, scale=0.9); P.done(mb)
        reg("mamadeira_proj", mb, TUMBLE)
        reg("chupeta_proj", P.pacifier_prop("chupeta_proj", "#6fc3ff", "#ffd23f", "#ffffff"), TUMBLE)
        reg("babador", P.bib_boomerang("babador_ent"), SPIN)
        reg("ursinho", P.teddy("ursinho_ent"), TUMBLE)
        # invisible helpers: empty geometry
        empty = {"format_version": "1.12.0", "minecraft:geometry": [{"description": {"identifier": "geometry.chefinho.vazio", "texture_width": 16, "texture_height": 16,
                                                                                     "visible_bounds_width": 1, "visible_bounds_height": 1, "visible_bounds_offset": [0, 0, 0]},
                                                                     "bones": [{"name": "root", "pivot": [0, 0, 0]}]}]}
        jdump(os.path.join(self.rp, "models/entity/vazio.geo.json"), empty)
        Image.new("RGBA", (16, 16), (0, 0, 0, 0)).save(os.path.join(self.rp, "textures/chefinho/entity/vazio.png"))
        for ident in ("assento", "texto"):
            self.client_entity(ident, {"default": "geometry.chefinho.vazio"}, {"default": "textures/chefinho/entity/vazio"})
        for k, v in entities.ENTITY_NAMES.items():
            self.lang.setdefault(f"entity.chefinho:{k}.name", v)
        self.lang["entity.chefinho:mochila.name"] = "Mochila (27 espaços)"
        self.render_controllers["controller.render.chefinho.simples"] = {
            "geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"]}

    def bp_entities(self):
        for eid, d in entities.all_entities().items():
            jdump(os.path.join(self.bp, f"entities/{eid}.json"), d)
        for lid, d in entities.LOOT.items():
            jdump(os.path.join(self.bp, f"loot_tables/chefinho/{lid}.json"), d)

    # ------------------------------------------------------------ animations / particles / sounds
    def animations(self):
        jdump(os.path.join(self.rp, "animations/chefinho.animation.json"), {"format_version": "1.10.0", "animations": {
            "animation.chefinho.humano.andar": {"loop": True, "bones": {
                "rightarm": {"rotation": ["variable.tcos0", 0, 0]}, "leftarm": {"rotation": ["-variable.tcos0", 0, 0]},
                "rightleg": {"rotation": ["variable.tcos0 * -1.4", 0, 0]}, "leftleg": {"rotation": ["variable.tcos0 * 1.4", 0, 0]}}},
            "animation.chefinho.humano.olhar": {"loop": True, "bones": {"head": {"rotation": ["query.target_x_rotation", "query.target_y_rotation", 0]}}},
            "animation.chefinho.humano.parado": {"loop": True, "bones": {
                "rightarm": {"rotation": [0, 0, "math.cos(query.life_time * 103.2) * 2.5 + 2.5"]},
                "leftarm": {"rotation": [0, 0, "-math.cos(query.life_time * 103.2) * 2.5 - 2.5"]},
                "body": {"scale": [1, "1.0 + math.sin(query.life_time * 120.0) * 0.012", 1]}}},
            "animation.chefinho.bicho.andar": {"loop": True, "bones": {
                "leg0": {"rotation": ["variable.tcos0 * 1.4", 0, 0]}, "leg1": {"rotation": ["variable.tcos0 * -1.4", 0, 0]},
                "leg2": {"rotation": ["variable.tcos0 * -1.4", 0, 0]}, "leg3": {"rotation": ["variable.tcos0 * 1.4", 0, 0]},
                "tail": {"rotation": [0, "math.sin(query.life_time * 400.0) * 18.0", 0]}}},
            "animation.chefinho.girar": {"loop": True, "bones": {"root": {"rotation": [0, "query.life_time * 140.0", 0],
                                                                         "position": [0, "math.sin(query.life_time * 160.0) * 1.5 + 3.0", 0]}}},
            "animation.chefinho.projetil.voar": {"loop": True, "bones": {"body": {
                "rotation": ["-query.target_x_rotation", "-query.head_y_rotation(0) - query.body_y_rotation", 0]}}},
            "animation.chefinho.projetil.rodar": {"loop": True, "bones": {"body": {"rotation": ["query.life_time * 540.0", "query.life_time * 200.0", 0]}}},
        }})
        jdump(os.path.join(self.rp, "render_controllers/chefinho.render_controllers.json"),
              {"format_version": "1.10.0", "render_controllers": self.render_controllers})

    def particles(self):
        tex = Image.new("RGBA", (32, 8), (0, 0, 0, 0))
        px = tex.load()
        for x in range(2, 6):                    # 0: rope knot
            for y in range(2, 6):
                px[x, y] = (217, 180, 138, 255) if (x + y) % 2 else (185, 143, 96, 255)
        for (x, y) in ((11, 1), (11, 2), (9, 3), (10, 3), (11, 3), (12, 3), (13, 3), (10, 4), (11, 4), (12, 4), (10, 5), (12, 5), (9, 6), (13, 6), (11, 0)):   # 1: star
            px[x, y] = (255, 255, 255, 255)
        for x in range(17, 23):                  # 2: confetti square
            for y in range(1, 7):
                px[x, y] = (255, 255, 255, 255)
        for (x, y) in [(a, b) for a in range(26, 30) for b in range(1, 7)] + [(25, 2), (25, 3), (25, 4), (25, 5), (30, 2), (30, 3), (30, 4), (30, 5)]:  # 3: soft dot
            px[x, y] = (255, 255, 255, 255)
        os.makedirs(os.path.join(self.rp, "textures/chefinho/particles"), exist_ok=True)
        tex.save(os.path.join(self.rp, "textures/chefinho/particles/particulas.png"))

        def particle(name, uv, size, life, speed, tint, n=1, radius=0.0, gravity=0.0, drag=0.0, spin=None):
            comps = {
                "minecraft:emitter_rate_instant": {"num_particles": n},
                "minecraft:emitter_lifetime_once": {"active_time": 0.1},
                "minecraft:emitter_shape_sphere": {"radius": radius, "direction": "outwards"} if radius else {"offset": [0, 0, 0]},
                "minecraft:particle_lifetime_expression": {"max_lifetime": life},
                "minecraft:particle_initial_speed": speed,
                "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, gravity, 0], "linear_drag_coefficient": drag},
                "minecraft:particle_appearance_billboard": {"size": size, "facing_camera_mode": "lookat_xyz",
                                                            "uv": {"texture_width": 32, "texture_height": 8, "uv": [uv * 8, 0], "uv_size": [8, 8]}},
                "minecraft:particle_appearance_tinting": {"color": tint},
            }
            if not radius:
                comps["minecraft:emitter_shape_point"] = comps.pop("minecraft:emitter_shape_sphere")
            if spin:
                comps["minecraft:particle_initial_spin"] = {"rotation": "math.random(0, 360)", "rotation_rate": spin}
            jdump(os.path.join(self.rp, f"particles/{name}.json"), {"format_version": "1.10.0", "particle_effect": {
                "description": {"identifier": NS + name, "basic_render_parameters": {"material": "particles_alpha", "texture": "textures/chefinho/particles/particulas"}},
                "components": comps}})
        particle("corda", 0, [0.07, 0.07], 0.14, 0, [1, 1, 1, 1])
        particle("estrela", 1, ["0.10 + variable.particle_random_1 * 0.08", "0.10 + variable.particle_random_1 * 0.08"], "math.random(0.5, 1.1)", "math.random(0.6, 1.6)",
                 [1, "0.55 + variable.particle_random_2 * 0.35", "0.75 + variable.particle_random_3 * 0.25", 1], n=10, radius=0.4, gravity=0.6, drag=2.0)
        particle("confete", 2, [0.07, 0.07], "math.random(0.8, 1.8)", "math.random(2.0, 6.0)",
                 ["0.35 + variable.particle_random_1 * 0.65", "0.35 + variable.particle_random_2 * 0.65", "0.35 + variable.particle_random_3 * 0.65", 1],
                 n=60, radius=0.3, gravity=-6.0, drag=1.5, spin="math.random(-400, 400)")
        particle("leite", 3, [0.08, 0.08], "math.random(0.3, 0.7)", "math.random(0.8, 1.8)", [1, 1, 0.96, 1], n=12, radius=0.25, gravity=-5.0, drag=1.0)
        particle("dourado", 1, ["0.12 + variable.particle_random_1 * 0.1", "0.12 + variable.particle_random_1 * 0.1"], "math.random(0.6, 1.4)", "math.random(0.4, 1.2)",
                 [1, 0.85, 0.25, 1], n=14, radius=0.6, gravity=0.8, drag=1.5)
        particle("teleporte", 3, [0.09, 0.09], "math.random(0.5, 1.2)", "math.random(0.5, 2.0)", ["0.3 + variable.particle_random_1 * 0.3", 0.9, 1, 1], n=30, radius=0.7, gravity=2.5, drag=1.0)
        particle("onda", 3, [0.12, 0.12], 0.5, 7.0, [1, 0.85, 0.3, 1], n=40, radius=0.5, drag=2.5)

    def sounds(self):
        sr = 22050
        rs = np.random.RandomState(7)

        def env(n, a=0.01, r=0.08):
            e = np.ones(n)
            na, nr = max(1, min(n // 2, int(a * sr))), max(1, min(n // 2, int(r * sr)))
            e[:na] = np.linspace(0, 1, na)
            e[-nr:] = np.linspace(1, 0, nr)
            return e

        def tone(f0, f1, dur, vib=0.0, harm=0.3):
            n = int(dur * sr)
            f = np.linspace(f0, f1, n) * (1 + vib * np.sin(2 * np.pi * 9 * np.arange(n) / sr))
            ph = 2 * np.pi * np.cumsum(f) / sr
            return (np.sin(ph) + harm * np.sin(2 * ph)) * env(n) * 0.6

        def sil(d):
            return np.zeros(int(d * sr))
        rat = []
        for i in range(6):
            n = int(0.045 * sr)
            b = rs.randn(n) * env(n, 0.002, 0.03)
            b = np.convolve(b, [1, -0.85], mode="same")
            rat += [b * 0.5, sil(0.035 if i % 2 else 0.02)]
        snd = {
            "chocalho": np.concatenate(rat),
            "squeak": np.concatenate([tone(700, 1500, 0.07), tone(1500, 900, 0.09)]),
            "bebe": np.concatenate([tone(520, 760, 0.11, 0.03), sil(0.04), tone(600, 880, 0.10, 0.03), sil(0.04), tone(700, 1040, 0.16, 0.04)]),
            "teleporte": np.concatenate([tone(f, f * 1.02, 0.09, harm=0.5) for f in (523, 659, 784, 1047, 1319, 1568)] + [tone(1568, 2093, 0.3, 0.02)]),
            "gancho": np.concatenate([rs.randn(int(0.03 * sr)) * 0.5 * env(int(0.03 * sr), 0.001, 0.02), tone(1800, 600, 0.12, harm=0.1)]),
            "moeda": np.concatenate([tone(1319, 1319, 0.07, harm=0.2), tone(1976, 1976, 0.22, harm=0.2)]),
            "missao": np.concatenate([tone(f, f, d, harm=0.4) for f, d in ((523, 0.12), (659, 0.12), (784, 0.12), (1047, 0.35))]),
        }
        defs = {}
        os.makedirs(os.path.join(self.rp, "sounds/chefinho"), exist_ok=True)
        for name, a in snd.items():
            a = np.clip(a, -1, 1)
            wav = os.path.join(self.rp, f"sounds/chefinho/{name}.wav")
            with wave.open(wav, "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
                w.writeframes((a * 32000).astype("<i2").tobytes())
            ogg = wav[:-4] + ".ogg"
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-c:a", "libvorbis", "-q:a", "4", ogg], check=True)
            os.remove(wav)
            defs[f"chefinho.{name}"] = {"category": "player", "sounds": [{"name": f"sounds/chefinho/{name}", "volume": 1.0}]}
        jdump(os.path.join(self.rp, "sounds/sound_definitions.json"), {"format_version": "1.14.0", "sound_definitions": defs})

    # ------------------------------------------------------------ items
    def items(self):
        P = props
        frames = P.bow_frames()
        for k, im in frames.items():
            p = os.path.join(self.rp, f"textures/chefinho/items/arco_{k}.png")
            os.makedirs(os.path.dirname(p), exist_ok=True)
            im.save(p)
            self.item_tex[f"chefinho_arco_{k}"] = {"textures": f"textures/chefinho/items/arco_{k}"}
        geos = []
        for i in range(3):
            geos.append({"description": {"identifier": f"geometry.chefinho.arco_pulling_{i}", "texture_width": 16, "texture_height": 16},
                         "bones": [{"name": "rightitem", "texture_meshes": [{"local_pivot": [6.0, 0.0, 6.0], "position": [2.0, 1.0, -1.0],
                                                                             "rotation": [0.0, -135.0, 90.0], "texture": f"arco_pulling_{i}"}]}]})
        jdump(os.path.join(self.rp, "models/entity/arco_staci.geo.json"), {"format_version": "1.16.0", "minecraft:geometry": geos})
        jdump(os.path.join(self.rp, "attachables/arco_staci.json"), {"format_version": "1.10.0", "minecraft:attachable": {"description": {
            "identifier": NS + "arco_staci",
            "materials": {"default": "entity_alphatest", "enchanted": "entity_alphatest_glint"},
            "textures": {"default": "textures/chefinho/items/arco_standby", "arco_pulling_0": "textures/chefinho/items/arco_pulling_0",
                         "arco_pulling_1": "textures/chefinho/items/arco_pulling_1", "arco_pulling_2": "textures/chefinho/items/arco_pulling_2",
                         "enchanted": "textures/misc/enchanted_item_glint"},
            "geometry": {"default": "geometry.bow_standby", "arco_pulling_0": "geometry.chefinho.arco_pulling_0",
                         "arco_pulling_1": "geometry.chefinho.arco_pulling_1", "arco_pulling_2": "geometry.chefinho.arco_pulling_2"},
            "animations": {"wield": "animation.bow.wield", "wield_first_person_pull": "animation.bow.wield_first_person_pull"},
            "scripts": {"pre_animation": [
                "variable.charge_amount = math.clamp((query.main_hand_item_max_duration - (query.main_hand_item_use_duration - query.frame_alpha + 1.0)) / 10.0, 0.0, 1.0f);",
                "variable.bow_tex_idx = query.main_hand_item_use_duration == 0.0f ? 0 : variable.charge_amount / 0.5f + 1;"],
                "animate": ["wield", {"wield_first_person_pull": "query.main_hand_item_use_duration > 0.0f && c.is_first_person"}]},
            "render_controllers": ["controller.render.chefinho.arco"]}}})
        self.render_controllers["controller.render.chefinho.arco"] = {
            "arrays": {"textures": {"array.bow_texture_frames": ["texture.default", "texture.arco_pulling_0", "texture.arco_pulling_1", "texture.arco_pulling_2"]},
                       "geometries": {"array.bow_geo_frames": ["geometry.default", "geometry.arco_pulling_0", "geometry.arco_pulling_1", "geometry.arco_pulling_2"]}},
            "geometry": "array.bow_geo_frames[variable.bow_tex_idx]",
            "materials": [{"*": "variable.is_enchanted ? material.enchanted : material.default"}],
            "textures": ["array.bow_texture_frames[variable.bow_tex_idx]", "texture.enchanted"]}
        cat_of = {g: c for g, (c, _, _) in items.GROUPS.items()}
        for it in items.ITEMS:
            iid = it["id"]
            kind, payload = it["icon"]
            if kind == "model":
                m = payload()
                yaw = -35
                self.icon(iid, render([m], 32, yaw=yaw, pitch=20, outline=(30, 24, 36, 255)))
            elif kind == "2d":
                self.icon(iid, props.icon2d({"documentos_puppyco": "documentos"}.get(iid, iid)))
            elif kind == "bow":
                self.icon(iid, add_outline(frames["standby"].resize((32, 32), Image.NEAREST)))
            icon_key = "chefinho_arco_standby" if kind == "bow" else "chefinho_" + iid
            comps = {"minecraft:icon": {"textures": {"default": icon_key}},
                     "minecraft:display_name": {"value": f"item.chefinho:{iid}.name"},
                     "minecraft:max_stack_size": {"value": it["stack"]}}
            for k, v in it["comps"].items():
                if k in ("minecraft:damage", "minecraft:hand_equipped"):
                    v = {"value": v}
                elif k == "minecraft:use_animation":
                    v = {"value": v}
                comps[k] = v
            if iid == "arco_staci":
                comps["minecraft:use_animation"] = {"value": "bow"}
            jdump(os.path.join(self.bp, f"items/{iid}.json"), {"format_version": ITEM_FMT, "minecraft:item": {
                "description": {"identifier": NS + iid, "menu_category": {"category": cat_of[it["group"]]}}, "components": comps}})
            self.lang[f"item.chefinho:{iid}.name"] = it["name"]
            self.data["itens"][NS + iid] = {"nome": it["name"], "desc": it["desc"]}
            rec = it["recipe"]
            if rec:
                res = {"item": NS + iid, "count": rec.get("n", 1)}
                if "shapeless" in rec:
                    body = {"minecraft:recipe_shapeless": {"description": {"identifier": NS + iid}, "tags": ["crafting_table"],
                                                           "ingredients": [{"item": i} for i in rec["shapeless"]],
                                                           "unlock": [{"context": "AlwaysUnlocked"}], "result": res}}
                else:
                    body = {"minecraft:recipe_shaped": {"description": {"identifier": NS + iid}, "tags": ["crafting_table"], "pattern": rec["rows"],
                                                        "key": {k: {"item": v} for k, v in rec["key"].items()},
                                                        "unlock": [{"context": "AlwaysUnlocked"}], "result": res}}
                jdump(os.path.join(self.bp, f"recipes/{iid}.json"), {"format_version": "1.20.10", **body})
        jdump(os.path.join(self.rp, "textures/item_texture.json"),
              {"resource_pack_name": "chefinho", "texture_name": "atlas.items", "texture_data": self.item_tex})

    # ------------------------------------------------------------ blocks
    def blocks(self):
        P = props
        bmodels = P.block_models()
        self.block_models = bmodels
        for name, im in P.block_textures().items():
            p = os.path.join(self.rp, f"textures/chefinho/blocks/{name}.png")
            os.makedirs(os.path.dirname(p), exist_ok=True)
            im.save(p)
            self.terrain_tex["chefinho_" + name] = {"textures": f"textures/chefinho/blocks/{name}"}
        for name, m in bmodels.items():
            self.save_model(m, f"textures/chefinho/blocks/{name}", f"models/blocks/{name}.geo.json")
            self.terrain_tex["chefinho_" + name] = {"textures": f"textures/chefinho/blocks/{name}"}
        ROT = [("north", [0, 0, 0]), ("south", [0, 180, 0]), ("west", [0, 90, 0]), ("east", [0, -90, 0])]
        box = {"galao_leite": (10, 14, 10), "computador": (14, 13, 14), "cadeira": (12, 6, 12), "banco": (16, 7, 12), "cadeirao": (12, 11, 12),
               "berco": (16, 8, 16), "maquina_formula": (16, 12, 14), "arquivo": (13, 16, 13), "bau_brinquedos": (14, 11, 12), "pista": (11, 2, 8)}
        spec = {  # name: (render, light, mining seconds | False, sound, interact kind)
            "leite": ("blend", 6, False, "snow", "leite"), "bloco_babycorp": ("opaque", 0, 1.0, "stone", None),
            "bloco_puppyco": ("opaque", 0, 1.0, "stone", None), "portal": ("opaque", 12, False, "glass", "portal"),
            "alvo": ("opaque", 0, 0.6, "wood", None), "blocos_montar": ("opaque", 0, 0.4, "wood", None), "tela": ("opaque", 3, 1.0, "glass", None),
            "galao_leite": ("alpha_test", 4, 0.8, "glass", "leite"), "computador": ("alpha_test", 7, 1.0, "stone", "computador"),
            "cadeira": ("alpha_test", 0, 0.6, "wood", "sentar"), "banco": ("alpha_test", 0, 0.6, "wood", "sentar"),
            "cadeirao": ("alpha_test", 0, 0.6, "wood", "cadeirao"), "berco": ("alpha_test", 0, 0.8, "wood", "berco"),
            "maquina_formula": ("alpha_test", 7, False, "metal", "maquina"), "arquivo": ("alpha_test", 0, False, "metal", "arquivo"),
            "bau_brinquedos": ("alpha_test", 0, False, "wood", "bau"), "pista": ("alpha_test", 5, False, "wood", "pista"),
        }
        blocks_json = {"format_version": "1.21.40"}
        for name, title, desc in items.BLOCKS:
            render_m, light, mine, sound, kind = spec[name]
            comps = {"minecraft:light_dampening": 0 if render_m != "opaque" else 15, "minecraft:destructible_by_explosion": False}
            comps["minecraft:destructible_by_mining"] = {"seconds_to_destroy": mine} if mine else False
            if light:
                comps["minecraft:light_emission"] = light
            desc_json = {"identifier": NS + name, "menu_category": {"category": "construction"}}
            perms = []
            if name in bmodels:
                w, h, d = box[name]
                comps["minecraft:geometry"] = bmodels[name].ident
                comps["minecraft:material_instances"] = {"*": {"texture": "chefinho_" + name, "render_method": render_m}}
                cb = {"origin": [-w / 2, 0, -d / 2], "size": [w, min(16, h), d]}
                comps["minecraft:collision_box"] = False if name == "pista" else cb
                comps["minecraft:selection_box"] = cb
                desc_json["traits"] = {"minecraft:placement_direction": {"enabled_states": ["minecraft:cardinal_direction"], "y_rotation_offset": 180}}
                perms = [{"condition": f"query.block_state('minecraft:cardinal_direction') == '{d_}'", "components": {"minecraft:transformation": {"rotation": r}}}
                         for d_, r in ROT]
            else:
                comps["minecraft:geometry"] = "minecraft:geometry.full_block"
                mi = {"*": {"texture": "chefinho_" + name, "render_method": render_m}}
                if name == "portal":
                    mi = {"*": {"texture": "chefinho_portal_lado", "render_method": "opaque"}, "up": {"texture": "chefinho_portal", "render_method": "opaque"}}
                if name == "alvo":
                    mi = {"*": {"texture": "chefinho_alvo", "render_method": "opaque"}, "up": {"texture": "chefinho_alvo_lado", "render_method": "opaque"},
                          "down": {"texture": "chefinho_alvo_lado", "render_method": "opaque"}}
                comps["minecraft:material_instances"] = mi
                if name == "leite":
                    comps["minecraft:collision_box"] = False
            if kind:
                comps["chefinho:interagir"] = {"tipo": kind}
            b = {"description": desc_json, "components": comps}
            if perms:
                b["permutations"] = perms
            jdump(os.path.join(self.bp, f"blocks/{name}.json"), {"format_version": BLOCK_FMT, "minecraft:block": b})
            blocks_json[NS + name] = {"sound": sound}
            self.lang[f"tile.chefinho:{name}.name"] = title
            self.data["itens"][NS + name] = {"nome": title, "desc": desc}
        jdump(os.path.join(self.rp, "blocks.json"), blocks_json)
        jdump(os.path.join(self.rp, "textures/terrain_texture.json"),
              {"resource_pack_name": "chefinho", "texture_name": "atlas.terrain", "padding": 8, "num_mip_levels": 4, "texture_data": self.terrain_tex})

    # ------------------------------------------------------------ catalog + lang + icons
    def catalog(self):
        cats = {}
        for gid, (cat, name, icon) in items.GROUPS.items():
            ids = [NS + it["id"] for it in items.ITEMS if it["group"] == gid]
            if gid == "moveis":
                ids = [NS + b[0] for b in items.BLOCKS]
            cats.setdefault(cat, []).append({"group_identifier": {"icon": NS + icon, "name": f"chefinho:itemGroup.name.{gid}"}, "items": ids})
            self.lang[f"chefinho:itemGroup.name.{gid}"] = name
        jdump(os.path.join(self.bp, "item_catalog/crafting_item_catalog.json"), {"format_version": "1.21.60", "minecraft:crafting_items_catalog": {
            "categories": [{"category_name": c, "groups": g} for c, g in cats.items()]}})

    def finish(self):
        self.lang["action.interact.chefinho.conversar"] = "Conversar"
        self.lang["action.interact.chefinho.subir"] = "Subir"
        body = self.lang_header + "".join(f"{k}={v}\n" for k, v in sorted(self.lang.items()))
        for lang in ("en_US", "pt_BR"):
            open(os.path.join(self.rp, f"texts/{lang}.lang"), "w", encoding="utf-8").write(body)
        # pack icon: the Boss Baby-style baby on a Baby Corp blue background
        hide = tuple(f"cabelo{i}" for i in range(2, len(chars.HAIRS))) + ("mochila1", "mochila2")
        base = Image.new("RGBA", (256, 256), (143, 208, 255, 255))
        fig = render([(self.player_tp, hide), self.wear_models["terno_paleto"], self.wear_models["terno_calca"], self.wear_models["terno_sapatos"],
                      self.wear_models["chupeta_especial"]], 240, yaw=-24, pitch=10)
        base.alpha_composite(fig, (8, 8))
        for p in (self.rp, self.bp):
            base.convert("RGB").save(os.path.join(p, "pack_icon.png"))
        self.pack_icon = base


def build_packs(out):
    pk = Packs(out)
    pk.manifests()
    pk.player()
    pk.wearables()
    pk.npcs()
    pk.props()
    pk.bp_entities()
    pk.items()
    pk.blocks()
    pk.animations()
    pk.particles()
    pk.sounds()
    pk.catalog()
    pk.finish()
    return pk
