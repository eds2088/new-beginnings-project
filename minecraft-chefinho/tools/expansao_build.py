#!/usr/bin/env python3
"""Expansão "Missões Extras": gera build/expansao/{RP,BP} e entrega/Chefinho_Missoes_Extras.mcaddon.

    python3 tools/expansao_build.py

O pacote depende do mundo base (usa as moedas, mamadeiras e partículas do pacote "O Poderoso Chefinho - Baby Corp").
"""
import importlib
import json
import os
import shutil
import subprocess
import sys
import uuid
import wave
import zipfile

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import packs as BASE  # noqa: E402
from content import cast, chars  # noqa: E402
from content import expansao as X  # noqa: E402
from mc import worldio  # noqa: E402
from mc.model import add_outline, render  # noqa: E402
from mc.voxel import Canvas, G  # noqa: E402

OUT = os.path.join(ROOT, "build", "expansao")
RP, BP = os.path.join(OUT, "RP"), os.path.join(OUT, "BP")
NX = "chefinhox:"
VERSION = [1, 0, 0]
_U = uuid.UUID("7c1e55a0-c0de-4bab-9c0f-e7b0a5e10a7a")
U = {k: str(uuid.uuid5(_U, k)) for k in ("rp", "rp_mod", "bp", "bp_data", "bp_script")}
NOME = "Chefinho - Missões Extras"

# pontos calculados no mapa existente (livres, conferidos contra as construções do mundo base)
PONTOS = {
    "corrida": [(-55, 10), (0, 10), (55, 10), (110, 10), (140, -55), (140, 75), (200, 10), (125, 10)],
    "tesouros": [(-171, -37), (-162, 91), (-206, -57), (-107, 62), (-132, 85)],
    "filhotes": [(-163, -54), (-164, -76), (-117, -81), (-101, -83), (-97, -71)],
}
LUGARES = {"ursinho_casa": (-5, G, 45), "corrida_largada": (-55, G, 10), "aventura_entrada": (-87, G, 10)}

LOOK_BEBE = ["jimbo", "funcionario3", "cientista1", "trigemeo"]   # variantes de chefinhox:bebe_npc
LOOK_ADULTO = ["morador1"]


def jd(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


def save_model(m, tex_rel, geo_rel, ident=None):
    if ident:
        m.ident = ident
    jd(os.path.join(RP, geo_rel), m.to_json())
    p = os.path.join(RP, tex_rel + ".png")
    os.makedirs(os.path.dirname(p), exist_ok=True)
    m.atlas.save(p)


class Build:
    def __init__(self):
        for p in (RP, BP):
            if os.path.isdir(p):
                shutil.rmtree(p)
            os.makedirs(p)
        self.lang = {}
        self.item_tex = {}
        self.terrain = {}
        self.rcs = {}
        self.icons = []

    def icon(self, name, img):
        p = os.path.join(RP, f"textures/chefinhox/items/{name}.png")
        os.makedirs(os.path.dirname(p), exist_ok=True)
        img.save(p)
        self.item_tex["chefinhox_" + name] = {"textures": f"textures/chefinhox/items/{name}"}
        self.icons.append(img)

    # ------------------------------------------------------------------ manifests
    def manifests(self):
        jd(f"{RP}/manifest.json", {"format_version": 2, "header": {"name": "pack.name", "description": "pack.description", "uuid": U["rp"], "version": VERSION,
                                                                   "min_engine_version": BASE.MIN_ENGINE},
                                   "modules": [{"type": "resources", "uuid": U["rp_mod"], "version": VERSION}],
                                   "dependencies": [{"uuid": U["bp"], "version": VERSION}]})
        jd(f"{BP}/manifest.json", {"format_version": 2, "header": {"name": "pack.name", "description": "pack.description", "uuid": U["bp"], "version": VERSION,
                                                                   "min_engine_version": BASE.MIN_ENGINE},
                                   "modules": [{"type": "data", "uuid": U["bp_data"], "version": VERSION},
                                               {"type": "script", "language": "javascript", "uuid": U["bp_script"], "version": VERSION, "entry": "scripts/main.js"}],
                                   "dependencies": [{"uuid": U["rp"], "version": VERSION},
                                                    {"uuid": BASE.UUIDS["bp"], "version": BASE.VERSION},
                                                    {"module_name": "@minecraft/server", "version": "2.6.0"},
                                                    {"module_name": "@minecraft/server-ui", "version": "2.0.0"}]})
        desc = "10 missões novas para o mundo O Poderoso Chefinho - Baby Corp. Requer o mundo base. Projeto de fã."
        for p, suf in ((RP, "Recursos"), (BP, "Comportamentos")):
            os.makedirs(f"{p}/texts", exist_ok=True)
            jd(f"{p}/texts/languages.json", ["en_US", "pt_BR"])
            if p == BP:
                for lg in ("en_US", "pt_BR"):
                    open(f"{p}/texts/{lg}.lang", "w", encoding="utf-8").write(f"pack.name={NOME} ({suf})\npack.description={desc}\n")
        self.header = f"pack.name={NOME} (Recursos)\npack.description={desc}\n"

    # ------------------------------------------------------------------ client entities
    def client(self, ident, geos, texs, scale="1.0", anims=None, rc=None, pre=None, material="entity_alphatest", egg=None):
        d = {"identifier": NX + ident, "materials": {"default": material}, "textures": texs, "geometry": geos,
             "render_controllers": [rc or "controller.render.chefinhox.simples"]}
        sc = {"scale": scale}
        if pre:
            sc["pre_animation"] = pre
        if anims:
            d["animations"] = anims
            sc["animate"] = list(anims)
        d["scripts"] = sc
        if egg:
            d["spawn_egg"] = {"base_color": egg[0], "overlay_color": egg[1]}
        jd(f"{RP}/entity/{ident}.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": d}})

    def entities_rp(self):
        HUM = {"andar": "animation.chefinhox.humano.andar", "olhar": "animation.chefinhox.humano.olhar", "parado": "animation.chefinhox.humano.parado"}
        QUAD = {"andar": "animation.chefinhox.bicho.andar", "olhar": "animation.chefinhox.humano.olhar"}
        PRE = ["variable.tcos0 = (math.cos(query.modified_distance_moved * 38.17) * query.modified_move_speed) * 57.3;"]
        models = cast.all_npc_models()

        def look(name):
            nid = name.rstrip("0123456789") if name not in models else name
            idx = int(name[len(nid):]) if name[len(nid):] else 0
            m, _ = models[nid][idx]
            tex = f"textures/chefinhox/entity/{name}"
            save_model(m, tex, f"models/entity/x_{name}.geo.json", f"geometry.chefinhox.npc.{name}")
            return m.ident, tex

        def variants(ident, names, scale, anims, egg):
            geos, texs = {}, {}
            for i, n in enumerate(names):
                g, t = look(n)
                geos[f"v{i}"], texs[f"v{i}"] = g, t
            k = len(names)
            rc = "controller.render.chefinhox." + ident
            self.rcs[rc] = {"arrays": {"geometries": {"Array.g": [f"Geometry.v{i}" for i in range(k)]}, "textures": {"Array.t": [f"Texture.v{i}" for i in range(k)]}},
                            "geometry": f"Array.g[math.clamp(query.variant, 0, {k - 1})]", "materials": [{"*": "Material.default"}],
                            "textures": [f"Array.t[math.clamp(query.variant, 0, {k - 1})]"]}
            self.client(ident, geos, texs, scale, anims, rc, PRE, egg=egg)
        baby = cast.PLAYER_SCALE * 0.9375
        variants("tina", ["tina"], f"{baby:.4f}", HUM, ("#ffd23f", "#1c1c22"))
        variants("bebe_npc", LOOK_BEBE, f"query.variant == 0 ? {baby * 1.12:.4f} : {baby:.4f}", HUM, ("#8fd0ff", "#ffd23f"))
        variants("adulto_npc", LOOK_ADULTO, "0.9375", HUM, ("#b79be0", "#ffd23f"))
        variants("filhote_perdido", ["filhote0", "filhote1"], "0.75", QUAD, ("#d9a25a", "#43a047"))
        for ident, m, scale, anims, egg in (("robo", X.robo(), "2.2", {"andar": "animation.chefinhox.robo.andar", "olhar": "animation.chefinhox.humano.olhar"}, ("#9aa3b0", "#e53935")),
                                            ("ursinho", X.ursinho(), "1.5", {"andar": "animation.chefinhox.urso.andar", "olhar": "animation.chefinhox.humano.olhar"}, ("#b9783a", "#e8c48a")),
                                            ("gerador", X.gerador(), "1.0", {"girar": "animation.chefinhox.anel"}, ("#e53935", "#ffb300"))):
            tex = f"textures/chefinhox/entity/{ident}"
            save_model(m, tex, f"models/entity/x_{ident}.geo.json")
            self.client(ident, {"default": m.ident}, {"default": tex}, scale, anims, pre=PRE, egg=egg)
            self.preview_models = getattr(self, "preview_models", []) + [m]
        empty = {"format_version": "1.12.0", "minecraft:geometry": [{"description": {"identifier": "geometry.chefinhox.vazio", "texture_width": 16, "texture_height": 16,
                                                                                     "visible_bounds_width": 1, "visible_bounds_height": 1, "visible_bounds_offset": [0, 0, 0]},
                                                                     "bones": [{"name": "root", "pivot": [0, 0, 0]}]}]}
        jd(f"{RP}/models/entity/x_vazio.geo.json", empty)
        Image.new("RGBA", (16, 16), (0, 0, 0, 0)).save(f"{RP}/textures/chefinhox/entity/vazio.png")
        self.client("texto", {"default": "geometry.chefinhox.vazio"}, {"default": "textures/chefinhox/entity/vazio"})
        self.rcs["controller.render.chefinhox.simples"] = {"geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"]}
        names = {"tina": "Tina Templeton", "bebe_npc": "Bebê", "adulto_npc": "Moradora", "filhote_perdido": "Filhote Perdido", "robo": "Robô Gigante do Francis",
                 "ursinho": "Ursinho Fujão", "gerador": "Gerador do Escudo", "texto": "Texto"}
        for k, v in names.items():
            self.lang[f"entity.chefinhox:{k}.name"] = v
            self.lang[f"item.spawn_egg.entity.chefinhox:{k}.name"] = f"Ovo de {v}"

    def animations(self):
        jd(f"{RP}/animations/chefinhox.animation.json", {"format_version": "1.10.0", "animations": {
            "animation.chefinhox.humano.andar": {"loop": True, "bones": {
                "rightarm": {"rotation": ["variable.tcos0", 0, 0]}, "leftarm": {"rotation": ["-variable.tcos0", 0, 0]},
                "rightleg": {"rotation": ["variable.tcos0 * -1.4", 0, 0]}, "leftleg": {"rotation": ["variable.tcos0 * 1.4", 0, 0]}}},
            "animation.chefinhox.humano.olhar": {"loop": True, "bones": {"head": {"rotation": ["query.target_x_rotation", "query.target_y_rotation", 0]}}},
            "animation.chefinhox.humano.parado": {"loop": True, "bones": {
                "rightarm": {"rotation": [0, 0, "math.cos(query.life_time * 103.2) * 2.5 + 2.5"]},
                "leftarm": {"rotation": [0, 0, "-math.cos(query.life_time * 103.2) * 2.5 - 2.5"]}}},
            "animation.chefinhox.bicho.andar": {"loop": True, "bones": {
                "leg0": {"rotation": ["variable.tcos0 * 1.4", 0, 0]}, "leg1": {"rotation": ["variable.tcos0 * -1.4", 0, 0]},
                "leg2": {"rotation": ["variable.tcos0 * -1.4", 0, 0]}, "leg3": {"rotation": ["variable.tcos0 * 1.4", 0, 0]},
                "tail": {"rotation": [0, "math.sin(query.life_time * 400.0) * 18.0", 0]}}},
            "animation.chefinhox.robo.andar": {"loop": True, "bones": {
                "leg0": {"rotation": ["variable.tcos0 * 0.9", 0, 0]}, "leg1": {"rotation": ["variable.tcos0 * -0.9", 0, 0]},
                "leg2": {"rotation": ["variable.tcos0 * -0.9", 0, 0]}, "leg3": {"rotation": ["variable.tcos0 * 0.9", 0, 0]},
                "jaw": {"rotation": ["math.max(0, math.sin(query.life_time * 300.0) * 12.0)", 0, 0]},
                "tail": {"rotation": [0, "math.sin(query.life_time * 500.0) * 25.0", 0]}}},
            "animation.chefinhox.urso.andar": {"loop": True, "bones": {
                "leg0": {"rotation": ["variable.tcos0 * 1.2", 0, 0]}, "leg1": {"rotation": ["variable.tcos0 * -1.2", 0, 0]},
                "arm0": {"rotation": ["-variable.tcos0", 0, "-10 - math.sin(query.life_time * 600.0) * 20.0"]},
                "arm1": {"rotation": ["variable.tcos0", 0, "10 + math.sin(query.life_time * 600.0) * 20.0"]},
                "body": {"rotation": [0, 0, "math.sin(query.life_time * 400.0) * 6.0"]}}},
            "animation.chefinhox.anel": {"loop": True, "bones": {"anel": {"rotation": [0, "query.life_time * 180.0", 0],
                                                                         "position": [0, "math.sin(query.life_time * 200.0) * 1.5", 0]}}},
        }})

    # ------------------------------------------------------------------ BP entities
    def entities_bp(self):
        def wrap(ident, comps, groups=None, events=None, spawnable=True):
            jd(f"{BP}/entities/{ident}.json", {"format_version": "1.26.0", "minecraft:entity": {
                "description": {"identifier": NX + ident, "is_spawnable": spawnable, "is_summonable": True},
                "component_groups": groups or {}, "components": comps, "events": events or {}}})
        walk = lambda sp: {"minecraft:physics": {}, "minecraft:movement": {"value": sp}, "minecraft:movement.basic": {}, "minecraft:jump.static": {},  # noqa: E731
                           "minecraft:navigation.walk": {"avoid_water": True, "can_pass_doors": True, "can_open_doors": True},
                           "minecraft:behavior.float": {"priority": 0}}
        nodmg = {"triggers": {"cause": "all", "deals_damage": "no"}}

        def npc(ident, w, h, n):
            g = {"anda": {"minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 0.6, "xz_dist": 3, "y_dist": 1, "interval": 200}}}
            ev = {"chefinhox:anda": {"add": {"component_groups": ["anda"]}}}
            for i in range(n):
                g[f"v{i}"] = {"minecraft:variant": {"value": i}}
                ev[f"chefinhox:v{i}"] = {"add": {"component_groups": [f"v{i}"]}}
            wrap(ident, {"minecraft:type_family": {"family": ["chefinhox_npc", "mob"]}, "minecraft:collision_box": {"width": w, "height": h},
                         "minecraft:health": {"value": 20, "max": 20}, "minecraft:damage_sensor": nodmg, "minecraft:knockback_resistance": {"value": 1.0},
                         "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": True}, "minecraft:persistent": {},
                         "minecraft:nameable": {"always_show": True, "allow_name_tag_renaming": False}, "minecraft:variant": {"value": 0},
                         "minecraft:interact": {"interactions": [{"on_interact": {"filters": {"test": "is_family", "subject": "other", "value": "player"}, "event": "chefinhox:falou", "target": "self"},
                                                                  "interact_text": "action.interact.chefinhox.conversar"}]},
                         **walk(0.18), "minecraft:behavior.look_at_player": {"priority": 7, "look_distance": 7, "probability": 0.1},
                         "minecraft:behavior.random_look_around": {"priority": 8}}, g, {**ev, "chefinhox:falou": {}})
        npc("tina", 0.4, 1.0, 1)
        npc("bebe_npc", 0.4, 1.05, len(LOOK_BEBE))
        npc("adulto_npc", 0.6, 1.9, len(LOOK_ADULTO))
        wrap("filhote_perdido", {
            "minecraft:type_family": {"family": ["chefinhox_filhote", "mob"]}, "minecraft:collision_box": {"width": 0.5, "height": 0.6},
            "minecraft:health": {"value": 20, "max": 20}, "minecraft:damage_sensor": nodmg, "minecraft:nameable": {"always_show": True},
            "minecraft:persistent": {}, "minecraft:variant": {"value": 0}, "minecraft:pushable": {"is_pushable": True, "is_pushable_by_piston": True},
            **walk(0.28), "minecraft:behavior.random_stroll": {"priority": 7, "speed_multiplier": 0.6, "xz_dist": 4},
            "minecraft:behavior.look_at_player": {"priority": 8, "look_distance": 8}},
            {"perdido": {"minecraft:behavior.tempt": {"priority": 2, "speed_multiplier": 1.3, "within_radius": 14, "items": ["minecraft:bone"], "can_tempt_vertically": True}},
             "em_casa": {"minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 0.5, "xz_dist": 2}},
             "v0": {"minecraft:variant": {"value": 0}}, "v1": {"minecraft:variant": {"value": 1}}},
            {"minecraft:entity_spawned": {"add": {"component_groups": ["perdido"]}},
             "chefinhox:em_casa": {"sequence": [{"remove": {"component_groups": ["perdido"]}}, {"add": {"component_groups": ["em_casa"]}}]},
             "chefinhox:v0": {"add": {"component_groups": ["v0"]}}, "chefinhox:v1": {"add": {"component_groups": ["v1"]}}})
        wrap("ursinho", {
            "minecraft:type_family": {"family": ["chefinhox_ursinho", "mob"]}, "minecraft:collision_box": {"width": 0.7, "height": 1.3},
            "minecraft:health": {"value": 999, "max": 999}, "minecraft:nameable": {"always_show": True}, "minecraft:persistent": {},
            "minecraft:pushable": {"is_pushable": True, "is_pushable_by_piston": True}, **walk(0.3),
            "minecraft:behavior.avoid_mob_type": {"priority": 1, "remove_target": False, "entity_types": [
                {"filters": {"test": "is_family", "subject": "other", "value": "player"}, "max_dist": 7, "walk_speed_multiplier": 1.1, "sprint_speed_multiplier": 1.35}]},
            "minecraft:behavior.random_stroll": {"priority": 5, "speed_multiplier": 0.8, "xz_dist": 6, "interval": 40},
            "minecraft:behavior.look_at_player": {"priority": 7, "look_distance": 8}})
        wrap("robo", {
            "minecraft:type_family": {"family": ["chefinhox_robo", "chefinho_inimigo", "monster", "mob"]},
            "minecraft:collision_box": {"width": 2.2, "height": 3.4}, "minecraft:health": {"value": 260, "max": 260},
            "minecraft:attack": {"damage": 5}, "minecraft:knockback_resistance": {"value": 1.0}, "minecraft:fire_immune": True,
            "minecraft:persistent": {}, "minecraft:nameable": {"always_show": True},
            "minecraft:boss": {"hud_range": 50, "name": "Robô Gigante do Francis", "should_darken_sky": False},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False}, **walk(0.2),
            "minecraft:behavior.nearest_attackable_target": {"priority": 1, "reselect_targets": True, "must_see": False, "within_radius": 40,
                                                             "entity_types": [{"filters": {"all_of": [{"test": "is_family", "subject": "other", "value": "player"},
                                                                                                      {"test": "has_tag", "subject": "other", "operator": "!=", "value": "bb_inocente"}]}, "max_dist": 40}]},
            "minecraft:behavior.melee_box_attack": {"priority": 2, "speed_multiplier": 1.15, "track_target": True},
            "minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 0.7}, "minecraft:behavior.look_at_player": {"priority": 7, "look_distance": 16}})
        wrap("gerador", {
            "minecraft:type_family": {"family": ["chefinhox_gerador", "inanimate", "mob"]}, "minecraft:collision_box": {"width": 0.9, "height": 1.6},
            "minecraft:health": {"value": 24, "max": 24}, "minecraft:knockback_resistance": {"value": 1.0}, "minecraft:physics": {},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False}, "minecraft:persistent": {}, "minecraft:nameable": {"always_show": True}})
        wrap("texto", {
            "minecraft:type_family": {"family": ["chefinhox_texto", "inanimate"]}, "minecraft:collision_box": {"width": 0.05, "height": 0.05},
            "minecraft:health": {"value": 10, "max": 10}, "minecraft:damage_sensor": nodmg, "minecraft:physics": {"has_gravity": False, "has_collision": False},
            "minecraft:persistent": {}, "minecraft:nameable": {"always_show": True, "allow_name_tag_renaming": False},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False}}, spawnable=False)

    # ------------------------------------------------------------------ items / wearables
    def items(self):
        for iid, nome, desc, comps, fac, stack in X.ITEMS:
            m = fac()
            if iid == "chip_robo":
                self.icon(iid, add_outline(_chip_icon()))
            else:
                self.icon(iid, render([m], 32, yaw=-35, pitch=20, outline=(30, 24, 36, 255)))
            jd(f"{BP}/items/{iid}.json", {"format_version": BASE.ITEM_FMT, "minecraft:item": {
                "description": {"identifier": NX + iid, "menu_category": {"category": "items" if comps == "food" else "equipment"}}, "components": X.item_json(iid, comps, stack)}})
            self.lang[f"item.chefinhox:{iid}.name"] = nome
        slot = {"head": "slot.armor.head", "chest": "slot.armor.chest"}
        hide = tuple(f"cabelo{i}" for i in range(1, len(chars.HAIRS))) + ("mochila1", "mochila2")
        tp, _ = cast.player_model("clara")
        self.wear = {}
        for wid, s, nome, prot, builder in X.WEARABLES:
            m = X.wearable_model(wid, builder)
            self.wear[wid] = m
            save_model(m, f"textures/chefinhox/roupas/{wid}", f"models/entity/x_roupa_{wid}.geo.json")
            jd(f"{RP}/attachables/{wid}.json", {"format_version": "1.10.0", "minecraft:attachable": {"description": {
                "identifier": NX + wid, "materials": {"default": "entity_alphatest", "enchanted": "entity_alphatest_glint"},
                "textures": {"default": f"textures/chefinhox/roupas/{wid}", "enchanted": "textures/misc/enchanted_item_glint"},
                "geometry": {"default": m.ident}, "scripts": {"pre_animation": ["variable.chefinhox_fp = context.is_first_person;"]},
                "render_controllers": ["controller.render.chefinhox.roupa"]}}})
            self.icon(wid, render([m], 32, yaw=150 if wid == "capa_heroi" else -28, pitch=14, outline=(30, 24, 36, 255)))
            jd(f"{BP}/items/{wid}.json", {"format_version": BASE.ITEM_FMT, "minecraft:item": {
                "description": {"identifier": NX + wid, "menu_category": {"category": "equipment"}},
                "components": {"minecraft:icon": {"textures": {"default": "chefinhox_" + wid}}, "minecraft:display_name": {"value": f"item.chefinhox:{wid}.name"},
                               "minecraft:max_stack_size": {"value": 1}, "minecraft:wearable": {"slot": slot[s], "protection": prot}}}})
            self.lang[f"item.chefinhox:{wid}.name"] = nome
        self.rcs["controller.render.chefinhox.roupa"] = {"geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"],
                                                        "part_visibility": [{"*": "!variable.chefinhox_fp"}]}
        self.player_tp, self.hide = tp, hide

    # ------------------------------------------------------------------ blocks
    def blocks(self):
        tdir = f"{RP}/textures/chefinhox/blocks"
        os.makedirs(tdir, exist_ok=True)
        bj = {"format_version": "1.21.40"}

        def write(name, comps, desc_extra=None, perms=None, sound="stone", title=""):
            d = {"identifier": NX + name, "menu_category": {"category": "construction"}}
            if desc_extra:
                d.update(desc_extra)
            b = {"description": d, "components": comps}
            if perms:
                b["permutations"] = perms
            jd(f"{BP}/blocks/{name}.json", {"format_version": BASE.BLOCK_FMT, "minecraft:block": b})
            bj[NX + name] = {"sound": sound}
            self.lang[f"tile.chefinhox:{name}.name"] = title
        for cor, hexc in X.NOTAS.items():
            t = X.nota_textures(cor, hexc)
            t[False].save(f"{tdir}/nota_{cor}.png"); t[True].save(f"{tdir}/nota_{cor}_acesa.png"); t["lado"].save(f"{tdir}/nota_{cor}_lado.png")
            for k in ("", "_acesa", "_lado"):
                self.terrain[f"chefinhox_nota_{cor}{k}"] = {"textures": f"textures/chefinhox/blocks/nota_{cor}{k}"}

            def mi(top):
                return {"*": {"texture": f"chefinhox_nota_{cor}_lado", "render_method": "opaque"}, "up": {"texture": top, "render_method": "opaque"}}
            write(f"nota_{cor}", {"minecraft:geometry": "minecraft:geometry.full_block", "minecraft:material_instances": mi(f"chefinhox_nota_{cor}"),
                                  "minecraft:light_emission": 3, "minecraft:destructible_by_mining": False, "minecraft:destructible_by_explosion": False},
                  {"states": {"chefinhox:aceso": [False, True]}},
                  [{"condition": "query.block_state('chefinhox:aceso') == true",
                    "components": {"minecraft:material_instances": mi(f"chefinhox_nota_{cor}_acesa"), "minecraft:light_emission": 15}}],
                  "glass", f"Quadrado Musical ({cor.capitalize()})")
        ROT = [("north", [0, 0, 0]), ("south", [0, 180, 0]), ("west", [0, 90, 0]), ("east", [0, -90, 0])]
        perms = [{"condition": f"query.block_state('minecraft:cardinal_direction') == '{d}'", "components": {"minecraft:transformation": {"rotation": r}}} for d, r in ROT]
        dirs = {"traits": {"minecraft:placement_direction": {"enabled_states": ["minecraft:cardinal_direction"], "y_rotation_offset": 180}}}
        for name, fac, box, title, extra, sound in (
                ("trofeu", X.trofeu, (10, 15, 10), "Troféu de Campeão", {}, "metal"),
                ("prova", X.prova, (14, 3, 12), "Prova do Mistério", {"chefinhox:interagir": {"tipo": "prova"}, "minecraft:collision_box": False}, "wood"),
                ("tesouro", X.tesouro, (15, 13, 11), "Tesouro do Bebê Pirata", {"chefinhox:interagir": {"tipo": "tesouro"}}, "wood")):
            m = fac()
            save_model(m, f"textures/chefinhox/blocks/{name}", f"models/blocks/x_{name}.geo.json")
            self.terrain["chefinhox_" + name] = {"textures": f"textures/chefinhox/blocks/{name}"}
            w, h, d = box
            cb = {"origin": [-w / 2, 0, -d / 2], "size": [w, h, d]}
            comps = {"minecraft:geometry": m.ident, "minecraft:material_instances": {"*": {"texture": "chefinhox_" + name, "render_method": "alpha_test"}},
                     "minecraft:collision_box": cb, "minecraft:selection_box": cb, "minecraft:light_dampening": 0,
                     "minecraft:destructible_by_mining": {"seconds_to_destroy": 0.5} if name == "trofeu" else False, "minecraft:destructible_by_explosion": False}
            if name == "trofeu":
                comps["minecraft:light_emission"] = 8
            comps.update(extra)
            write(name, comps, dirs, perms, sound, title)
            self.icon(name, render([m], 32, yaw=-30, pitch=22, outline=(30, 24, 36, 255)))
        lm = X.laser()
        save_model(lm, "textures/chefinhox/blocks/laser", "models/blocks/x_laser.geo.json")
        self.terrain["chefinhox_laser"] = {"textures": "textures/chefinhox/blocks/laser"}
        write("laser", {"minecraft:geometry": lm.ident, "minecraft:material_instances": {"*": {"texture": "chefinhox_laser", "render_method": "opaque"}},
                        "minecraft:light_emission": 6, "minecraft:destructible_by_mining": False, "minecraft:destructible_by_explosion": False}, sound="metal", title="Emissor de Laser")
        jd(f"{RP}/blocks.json", bj)

    # ------------------------------------------------------------------ particles / sounds
    def fx(self):
        tex = Image.new("RGBA", (8, 8), (0, 0, 0, 0))
        px = tex.load()
        for x in range(2, 6):
            for y in range(2, 6):
                px[x, y] = (255, 255, 255, 255)
        os.makedirs(f"{RP}/textures/chefinhox/particles", exist_ok=True)
        tex.save(f"{RP}/textures/chefinhox/particles/ponto.png")
        jd(f"{RP}/particles/laser.json", {"format_version": "1.10.0", "particle_effect": {
            "description": {"identifier": NX + "laser", "basic_render_parameters": {"material": "particles_alpha", "texture": "textures/chefinhox/particles/ponto"}},
            "components": {"minecraft:emitter_rate_instant": {"num_particles": 1}, "minecraft:emitter_lifetime_once": {"active_time": 0.05},
                           "minecraft:emitter_shape_point": {}, "minecraft:particle_lifetime_expression": {"max_lifetime": 0.25},
                           "minecraft:particle_initial_speed": 0, "minecraft:particle_motion_dynamic": {},
                           "minecraft:particle_appearance_billboard": {"size": [0.09, 0.09], "facing_camera_mode": "lookat_xyz",
                                                                       "uv": {"texture_width": 8, "texture_height": 8, "uv": [0, 0], "uv_size": [8, 8]}},
                           "minecraft:particle_appearance_tinting": {"color": [1, 0.1, 0.15, 1]}}}})
        sr = 22050

        def tone(f0, f1, dur, harm=0.3):
            n = int(dur * sr)
            f = np.linspace(f0, f1, n)
            ph = 2 * np.pi * np.cumsum(f) / sr
            e = np.ones(n)
            k = min(n // 2, 300)
            e[:k] = np.linspace(0, 1, k); e[-k:] = np.linspace(1, 0, k)
            return (np.sin(ph) + harm * np.sin(2 * ph)) * e * 0.55
        rs = np.random.RandomState(3)
        click = rs.randn(int(0.02 * sr)) * np.linspace(1, 0, int(0.02 * sr)) * 0.6
        snd = {"alarme": np.concatenate([tone(880, 660, 0.18, 0.6), tone(880, 660, 0.18, 0.6), tone(880, 660, 0.18, 0.6)]),
               "foto": np.concatenate([click, np.zeros(int(0.05 * sr)), click * 0.7, tone(1400, 2200, 0.12, 0.1) * 0.3])}
        defs = {}
        os.makedirs(f"{RP}/sounds/chefinhox", exist_ok=True)
        for k, a in snd.items():
            w = f"{RP}/sounds/chefinhox/{k}.wav"
            with wave.open(w, "wb") as f:
                f.setnchannels(1); f.setsampwidth(2); f.setframerate(sr)
                f.writeframes((np.clip(a, -1, 1) * 32000).astype("<i2").tobytes())
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", w, "-c:a", "libvorbis", "-q:a", "4", w[:-4] + ".ogg"], check=True)
            os.remove(w)
            defs[f"chefinhox.{k}"] = {"category": "player", "sounds": [{"name": f"sounds/chefinhox/{k}", "volume": 1.0}]}
        jd(f"{RP}/sounds/sound_definitions.json", {"format_version": "1.14.0", "sound_definitions": defs})

    # ------------------------------------------------------------------ world builds -> structures + data
    def mundo(self):
        c = Canvas()
        mod = importlib.import_module("content.build_expansao")
        mod.build(c)
        c.finalize()
        tiles = []
        by = {}
        for (x, y, z) in c.blocks:
            t = by.setdefault((x >> 6, z >> 6), [10 ** 9, -10 ** 9])
            t[0] = min(t[0], y); t[1] = max(t[1], y)
        sdir = f"{BP}/structures/chefinhox"
        for n, ((tx, tz), (y0, y1)) in enumerate(sorted(by.items())):
            x0, z0 = tx << 6, tz << 6
            sx, sy, sz, _ = worldio.write_structure(c, x0, y0, z0, x0 + 63, y1, z0 + 63, f"{sdir}/t_{n}.mcstructure")
            tiles.append({"s": f"chefinhox:t_{n}", "o": [x0, y0, z0], "t": [sx, sy, sz]})
        marks = []
        for m in c.markers:
            d = {"k": m["kind"], "n": m["name"], "x": m["x"], "y": m["y"], "z": m["z"]}
            d.update({k: v for k, v in m.items() if k not in ("kind", "name", "x", "y", "z")})
            marks.append(d)
        pontos = {k: [{"x": x, "y": G, "z": z} for x, z in v] for k, v in PONTOS.items()}
        lugares = {k: {"x": x + 0.5, "y": y, "z": z + 0.5} for k, (x, y, z) in LUGARES.items()}
        dados = {"marcadores": marks, "tiles": tiles, "pontos": pontos, "lugares": lugares}
        self.canvas, self.dados = c, dados
        return dados

    def scripts(self, dados):
        sd = f"{BP}/scripts"
        os.makedirs(sd, exist_ok=True)
        src = os.path.join(ROOT, "src", "expansao")
        for f in sorted(os.listdir(src)):
            if f.endswith(".js") and f != "dados.js":
                shutil.copy(os.path.join(src, f), os.path.join(sd, f))
        open(f"{sd}/dados.js", "w", encoding="utf-8").write("// gerado por tools/expansao_build.py\nexport const DADOS = " + json.dumps(dados, ensure_ascii=False, separators=(",", ":")) + ";\n")
        jd(f"{OUT}/dados.json", dados)

    def finish(self):
        jd(f"{RP}/render_controllers/chefinhox.render_controllers.json", {"format_version": "1.10.0", "render_controllers": self.rcs})
        jd(f"{RP}/textures/item_texture.json", {"resource_pack_name": "chefinhox", "texture_name": "atlas.items", "texture_data": self.item_tex})
        jd(f"{RP}/textures/terrain_texture.json", {"resource_pack_name": "chefinhox", "texture_name": "atlas.terrain", "padding": 8, "num_mip_levels": 4, "texture_data": self.terrain})
        self.lang["action.interact.chefinhox.conversar"] = "Conversar"
        body = self.header + "".join(f"{k}={v}\n" for k, v in sorted(self.lang.items()))
        for lg in ("en_US", "pt_BR"):
            open(f"{RP}/texts/{lg}.lang", "w", encoding="utf-8").write(body)
        icon = Image.new("RGBA", (256, 256), (255, 214, 102, 255))
        fig = render([(self.player_tp, tuple(h for h in self.hide if h != "cabelo1")), self.wear["coroa"], self.wear["capa_heroi"], self.wear["oculos_espiao"]], 236, yaw=-24, pitch=8)
        icon.alpha_composite(fig, (10, 14))
        for p in (RP, BP):
            icon.convert("RGB").save(f"{p}/pack_icon.png")
        dist = os.path.join(ROOT, "entrega")
        os.makedirs(dist, exist_ok=True)
        out = os.path.join(dist, "Chefinho_Missoes_Extras.mcaddon")
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for base, name in ((BP, "Chefinho_Missoes_Extras_BP"), (RP, "Chefinho_Missoes_Extras_RP")):
                for d, ds, fs in os.walk(base):
                    ds.sort()
                    for f in sorted(fs):
                        p = os.path.join(d, f)
                        z.write(p, os.path.join(name, os.path.relpath(p, base)))
        return out


def _chip_icon():
    from PIL import ImageDraw
    im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rectangle((6, 8, 25, 23), fill=(46, 125, 50, 255))
    d.rectangle((9, 11, 22, 20), fill=(27, 94, 32, 255))
    d.rectangle((13, 13, 18, 18), fill=(42, 45, 55, 255))
    d.ellipse((14, 14, 17, 17), fill=(255, 23, 68, 255))
    for x in range(7, 25, 3):
        d.rectangle((x, 5, x + 1, 7), fill=(240, 192, 64, 255)); d.rectangle((x, 24, x + 1, 26), fill=(240, 192, 64, 255))
    return im


def main():
    b = Build()
    b.manifests()
    b.entities_rp()
    b.entities_bp()
    b.animations()
    b.items()
    b.blocks()
    b.fx()
    dados = b.mundo()
    b.scripts(dados)
    out = b.finish()
    kinds = {}
    for m in dados["marcadores"]:
        kinds[m["k"]] = kinds.get(m["k"], 0) + 1
    print(json.dumps({"mcaddon": out, "mb": round(os.path.getsize(out) / 1e6, 2), "blocos": len(b.canvas.blocks), "paleta": len(b.canvas.palette),
                      "tiles": len(dados["tiles"]), "marcadores": kinds}, ensure_ascii=False))
    return b


if __name__ == "__main__":
    main()
