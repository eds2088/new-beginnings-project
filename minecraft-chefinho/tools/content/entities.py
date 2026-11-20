"""Behaviour-pack entity definitions (server side) for the cast, enemies, projectiles and props."""
from .cast import ANIMALS, NPCS

FMT = "1.26.0"
NS = "chefinho:"
COLL = {"baby": (0.4, 1.0), "kid": (0.45, 1.4), "adult": (0.6, 1.9)}
NO_DAMAGE = {"triggers": {"cause": "all", "deals_damage": "no"}}


def _wrap(ident, comps, groups=None, events=None, spawnable=False, summonable=True, props=None):
    d = {"identifier": NS + ident, "is_spawnable": spawnable, "is_summonable": summonable}
    if props:
        d["properties"] = props
    e = {"description": d, "component_groups": groups or {}, "components": comps, "events": events or {}}
    return {"format_version": FMT, "minecraft:entity": e}


def _walker(speed=0.2):
    return {
        "minecraft:physics": {},
        "minecraft:movement": {"value": speed},
        "minecraft:movement.basic": {},
        "minecraft:jump.static": {},
        "minecraft:can_climb": {},
        "minecraft:navigation.walk": {"avoid_water": True, "can_pass_doors": True, "can_open_doors": True, "can_path_over_water": False},
        "minecraft:behavior.float": {"priority": 0},
    }


def npc(nid, kind, n_variants, scale):
    w, h = COLL[kind]
    if nid in ("jimbo", "mega_fat"):
        w, h = 0.6, 1.25
    fam = {"baby": "chefinho_bebe", "kid": "chefinho_crianca", "adult": "chefinho_adulto"}[kind]
    comps = {
        "minecraft:type_family": {"family": ["chefinho_npc", fam, "npc_" + nid, "mob"]},
        "minecraft:collision_box": {"width": w, "height": h},
        "minecraft:health": {"value": 20, "max": 20},
        "minecraft:damage_sensor": NO_DAMAGE,
        "minecraft:knockback_resistance": {"value": 1.0},
        "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": True},
        "minecraft:nameable": {"always_show": True, "allow_name_tag_renaming": False},
        "minecraft:persistent": {},
        "minecraft:variant": {"value": 0},
        "minecraft:interact": {"interactions": [{
            "on_interact": {"filters": {"test": "is_family", "subject": "other", "value": "player"}, "event": "chefinho:falou", "target": "self"},
            "interact_text": "action.interact.chefinho.conversar"}]},
        **_walker(0.18 if kind == "baby" else 0.22),
        "minecraft:behavior.look_at_player": {"priority": 7, "look_distance": 7, "probability": 0.08, "look_time": {"min": 2, "max": 5}},
        "minecraft:behavior.random_look_around": {"priority": 8},
    }
    groups = {
        "anda": {"minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 0.7, "xz_dist": 5, "y_dist": 2, "interval": 160}},
        "distraido": {"minecraft:behavior.look_at_player": {"priority": 1, "look_distance": 16, "probability": 1.0, "look_time": {"min": 8, "max": 8}},
                      "minecraft:timer": {"time": 8, "looping": False, "time_down_event": {"event": "chefinho:atento", "target": "self"}}},
    }
    events = {
        "chefinho:falou": {},
        "chefinho:anda": {"add": {"component_groups": ["anda"]}},
        "chefinho:parado": {"remove": {"component_groups": ["anda"]}},
        "chefinho:distrair": {"add": {"component_groups": ["distraido"]}},
        "chefinho:atento": {"remove": {"component_groups": ["distraido"]}},
    }
    for i in range(n_variants):
        groups[f"v{i}"] = {"minecraft:variant": {"value": i}}
        events[f"chefinho:v{i}"] = {"add": {"component_groups": [f"v{i}"]}}
    if nid == "guarda":   # allies in the defence event
        comps["minecraft:attack"] = {"damage": 4}
        groups["aliado"] = {
            "minecraft:behavior.nearest_attackable_target": {"priority": 2, "reselect_targets": True, "within_radius": 14, "must_see": True,
                                                             "entity_types": [{"filters": {"test": "is_family", "subject": "other", "value": "chefinho_inimigo"}, "max_dist": 14}]},
            "minecraft:behavior.melee_box_attack": {"priority": 3, "speed_multiplier": 1.3, "track_target": True}}
        events["minecraft:entity_spawned"] = {"add": {"component_groups": ["aliado"]}}
    return _wrap(nid, comps, groups, events, spawnable=True)


def enemy(eid, w, h, hp, dmg, speed, loot):
    target = {"priority": 2, "reselect_targets": True, "must_see": True, "within_radius": 14, "must_see_forget_duration": 4, "scan_interval": 10,
              "entity_types": [{"filters": {"all_of": [
                  {"test": "is_family", "subject": "other", "value": "player"},
                  {"test": "has_tag", "subject": "other", "operator": "!=", "value": "bb_inocente"}]}, "max_dist": 14}]}
    comps = {
        "minecraft:type_family": {"family": ["chefinho_inimigo", "inimigo_" + eid, "mob"]},
        "minecraft:collision_box": {"width": w, "height": h},
        "minecraft:health": {"value": hp, "max": hp},
        "minecraft:attack": {"damage": dmg},
        "minecraft:nameable": {},
        "minecraft:persistent": {},
        "minecraft:variant": {"value": 0},
        "minecraft:loot": {"table": f"loot_tables/chefinho/{loot}.json"},
        "minecraft:pushable": {"is_pushable": True, "is_pushable_by_piston": True},
        **_walker(speed),
        "minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 0.8, "xz_dist": 6, "interval": 80},
        "minecraft:behavior.look_at_player": {"priority": 7, "look_distance": 8, "probability": 0.05},
        "minecraft:behavior.random_look_around": {"priority": 8},
    }
    groups = {
        "hostil": {"minecraft:behavior.nearest_attackable_target": target,
                   "minecraft:behavior.melee_box_attack": {"priority": 3, "speed_multiplier": 1.25, "track_target": True}},
        "calmo": {"minecraft:timer": {"time": 8, "looping": False, "time_down_event": {"event": "chefinho:irritar", "target": "self"}},
                  "minecraft:behavior.look_at_player": {"priority": 1, "look_distance": 12, "probability": 1.0, "look_time": {"min": 8, "max": 8}}},
        "v0": {"minecraft:variant": {"value": 0}}, "v1": {"minecraft:variant": {"value": 1}},
    }
    events = {
        "minecraft:entity_spawned": {"randomize": [{"weight": 1, "add": {"component_groups": ["hostil", "v0"]}},
                                                   {"weight": 1, "add": {"component_groups": ["hostil", "v1"]}}]},
        "chefinho:acalmar": {"sequence": [{"remove": {"component_groups": ["hostil"]}}, {"add": {"component_groups": ["calmo"]}}]},
        "chefinho:distrair": {"sequence": [{"remove": {"component_groups": ["hostil"]}}, {"add": {"component_groups": ["calmo"]}}]},
        "chefinho:irritar": {"sequence": [{"remove": {"component_groups": ["calmo"]}}, {"add": {"component_groups": ["hostil"]}}]},
    }
    return _wrap(eid, comps, groups, events, spawnable=True)


def projectile(pid, damage, power=1.6, gravity=0.05, knockback=True, effect=None, size=0.25, remove=True, inertia=None):
    on_hit = {"impact_damage": {"damage": damage, "knockback": knockback, "semi_random_diff_damage": False, "destroy_on_hit": remove}}
    if effect:
        on_hit["mob_effect"] = {"effect": effect[0], "durationeasy": effect[1], "durationnormal": effect[1], "durationhard": effect[1], "amplifier": effect[2]}
    if remove:
        on_hit["remove_on_hit"] = {}
    proj = {"on_hit": on_hit, "power": power, "gravity": gravity, "uncertainty_base": 1, "uncertainty_multiplier": 0,
            "anchor": 1, "offset": [0, -0.1, 0], "should_bounce": False}
    if inertia is not None:
        proj["inertia"] = inertia
    comps = {
        "minecraft:collision_box": {"width": size, "height": size},
        "minecraft:projectile": proj,
        "minecraft:physics": {},
        "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": True},
        "minecraft:type_family": {"family": ["chefinho_projetil"]},
        "minecraft:timer": {"time": 12, "looping": False, "time_down_event": {"event": "chefinho:sumir", "target": "self"}},
    }
    groups = {"sumir": {"minecraft:instant_despawn": {}}}
    events = {"chefinho:sumir": {"add": {"component_groups": ["sumir"]}}}
    return _wrap(pid, comps, groups, events)


def static_prop(pid, w, h, extra=None, gravity=True, family="chefinho_objeto", nameable=False):
    comps = {
        "minecraft:type_family": {"family": [family, "inanimate"]},
        "minecraft:collision_box": {"width": w, "height": h},
        "minecraft:health": {"value": 100, "max": 100},
        "minecraft:damage_sensor": NO_DAMAGE,
        "minecraft:knockback_resistance": {"value": 1.0},
        "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
        "minecraft:physics": {"has_gravity": gravity, "has_collision": gravity},
        "minecraft:persistent": {},
    }
    if nameable:
        comps["minecraft:nameable"] = {"always_show": True, "allow_name_tag_renaming": False}
    comps.update(extra or {})
    groups = {"sumir": {"minecraft:instant_despawn": {}}}
    events = {"chefinho:sumir": {"add": {"component_groups": ["sumir"]}}}
    return _wrap(pid, comps, groups, events)


def all_entities():
    out = {}
    for nid, (name, variants, scale, kind) in NPCS.items():
        if nid == "guarda_puppyco":
            continue
        out[nid] = npc(nid, kind, len(variants), scale)
    out["guarda_puppyco"] = enemy("guarda_puppyco", 0.6, 1.9, 24, 3, 0.23, "guarda")
    out["filhote"] = enemy("filhote", 0.5, 0.6, 10, 2, 0.3, "filhote")
    out["gatinho"] = enemy("gatinho", 0.45, 0.5, 8, 1, 0.32, "gatinho")
    # projectiles
    out["flecha_brinquedo"] = projectile("flecha_brinquedo", 5, power=1.6)
    out["flecha_espuma"] = projectile("flecha_espuma", 1, power=1.5)
    out["flecha_efeito"] = projectile("flecha_efeito", 2, power=1.6, effect=("slowness", 6, 2))
    out["fralda"] = projectile("fralda", 3, power=1.4, gravity=0.06, effect=("weakness", 8, 0), size=0.35)
    out["bolha"] = projectile("bolha", 1, power=0.9, gravity=0.0, knockback=False, effect=("levitation", 2, 1), size=0.35)
    out["mamadeira_proj"] = projectile("mamadeira_proj", 7, power=2.0, gravity=0.06, size=0.3)
    out["chupeta_proj"] = projectile("chupeta_proj", 4, power=2.4, gravity=0.03)
    out["babador"] = projectile("babador", 4, power=1.2, gravity=0.0, size=0.4)
    out["ursinho"] = projectile("ursinho", 1, power=1.0, gravity=0.07, knockback=False, size=0.4)
    # props
    out["mochila"] = static_prop("mochila", 0.55, 0.6, {
        "minecraft:inventory": {"container_type": "minecart_chest", "inventory_size": 27, "can_be_siphoned_from": False},
        "minecraft:variant": {"value": 1}}, family="chefinho_mochila")
    out["mochila"]["minecraft:entity"]["component_groups"].update({"cor1": {"minecraft:variant": {"value": 1}}, "cor2": {"minecraft:variant": {"value": 2}}})
    out["mochila"]["minecraft:entity"]["events"].update({"chefinho:cor1": {"add": {"component_groups": ["cor1"]}}, "chefinho:cor2": {"add": {"component_groups": ["cor2"]}}})
    out["assento"] = static_prop("assento", 0.1, 0.1, {
        "minecraft:rideable": {"seat_count": 1, "family_types": ["player"], "pull_in_entities": False, "seats": [{"position": [0, 0.05, 0]}]}},
        gravity=False, family="chefinho_assento")
    out["carrinho"] = _wrap("carrinho", {
        "minecraft:type_family": {"family": ["chefinho_carrinho", "inanimate"]},
        "minecraft:collision_box": {"width": 0.8, "height": 0.9},
        "minecraft:health": {"value": 20, "max": 20},
        "minecraft:damage_sensor": NO_DAMAGE,
        "minecraft:physics": {},
        "minecraft:persistent": {},
        "minecraft:movement": {"value": 0.24},
        "minecraft:movement.basic": {},
        "minecraft:jump.static": {},
        "minecraft:navigation.walk": {"avoid_water": True},
        "minecraft:variable_max_auto_step": {"base_value": 1.0625, "controlled_value": 1.0625, "jump_prevented_value": 0.5625},
        "minecraft:input_ground_controlled": {},
        "minecraft:rideable": {"seat_count": 1, "family_types": ["player"], "interact_text": "action.interact.chefinho.subir",
                               "pull_in_entities": False, "seats": [{"position": [0, 0.35, -0.05]}]},
        "minecraft:pushable": {"is_pushable": True, "is_pushable_by_piston": True},
    }, {"sumir": {"minecraft:instant_despawn": {}}}, {"chefinho:sumir": {"add": {"component_groups": ["sumir"]}}})
    out["gancho"] = static_prop("gancho", 0.2, 0.2, gravity=False, family="chefinho_gancho")
    out["texto"] = static_prop("texto", 0.05, 0.05, gravity=False, family="chefinho_texto", nameable=True)
    out["boneco_treino"] = static_prop("boneco_treino", 0.7, 1.3, family="chefinho_boneco", nameable=False)
    out["chupeta_dourada"] = static_prop("chupeta_dourada", 0.5, 0.5, gravity=False, family="chefinho_coletavel")
    return out


LOOT = {
    "guarda": {"pools": [{"rolls": 1, "entries": [{"type": "item", "name": "chefinho:moeda", "weight": 1,
                                                    "functions": [{"function": "set_count", "count": {"min": 2, "max": 4}}]}]},
                         {"rolls": 1, "entries": [{"type": "item", "name": "minecraft:cooked_beef", "weight": 1}, {"type": "empty", "weight": 2}]}]},
    "filhote": {"pools": [{"rolls": 1, "entries": [{"type": "item", "name": "chefinho:moeda", "weight": 1,
                                                     "functions": [{"function": "set_count", "count": {"min": 1, "max": 2}}]}]}]},
    "gatinho": {"pools": [{"rolls": 1, "entries": [{"type": "item", "name": "chefinho:moeda", "weight": 1,
                                                     "functions": [{"function": "set_count", "count": {"min": 1, "max": 2}}]},
                                                    {"type": "item", "name": "minecraft:string", "weight": 1}]}]},
}
ENTITY_NAMES = {
    "mochila": "Mochila", "assento": "Assento", "carrinho": "Carrinho de Bebê", "gancho": "Gancho", "texto": "Texto",
    "boneco_treino": "Boneco de Treino", "chupeta_dourada": "Chupeta Dourada", "flecha_brinquedo": "Flecha de Brinquedo",
    "flecha_espuma": "Flecha de Espuma", "flecha_efeito": "Flecha Soneca", "fralda": "Fralda", "bolha": "Bolha de Sabão",
    "mamadeira_proj": "Mamadeira", "chupeta_proj": "Chupeta", "babador": "Babador", "ursinho": "Ursinho de Confete",
    **{k: v[0] for k, v in NPCS.items()}, **{k: v[0] for k, v in ANIMALS.items()},
}
