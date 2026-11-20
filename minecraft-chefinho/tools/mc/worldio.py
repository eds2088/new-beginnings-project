"""Writes a Canvas as a real Bedrock world (LevelDB chunks + level.dat) and as .mcstructure files.

Chunk format (verified against Amulet-Core's LevelDB interface, chunk version 40+):
  key  = <cx:i32><cz:i32> + tag [+ subchunk index (i8)]
  ','  (44) chunk version byte
  '+'  (43) Data3D: 256 x i16 heightmap + 25 biome sections
  '/'  (47) SubChunkPrefix: [9][layers][cy] + palettised storage (persistent NBT palette)
  '6'  (54) FinalizedState i32 = 2
"""
import os
import shutil
import struct
import time

import numpy as np

from . import nbt
from .voxel import AIR, G

BLOCK_VERSION = (1 << 24) | (26 << 16) | (60 << 8) | 0   # block-state schema version 1.26.60.0
GAME_VERSION = [1, 26, 60, 5, 0]
CHUNK_VERSION = 40
MIN_Y = -64
BIOME_PLAINS = 1

FLAT_LAYERS = [("minecraft:bedrock", ()), ("minecraft:dirt", ()), ("minecraft:dirt", ()), ("minecraft:grass_block", ())]
FLAT_JSON = ('{"biome_id":1,"block_layers":[{"block_name":"minecraft:bedrock","count":1},'
             '{"block_name":"minecraft:dirt","count":2},{"block_name":"minecraft:grass_block","count":1}],'
             '"encoding_version":6,"structure_options":null,"world_version":"version.post_1_18"}')


def _state_nbt(states):
    out = {}
    for k, v in states:
        if isinstance(v, bool):
            out[k] = nbt.Byte(1 if v else 0)
        elif isinstance(v, int):
            out[k] = nbt.Int(v)
        else:
            out[k] = str(v)
    return out


def palette_entry(name, states):
    return {"name": name, "states": _state_nbt(states), "version": nbt.Int(BLOCK_VERSION)}


def _pack_indices(idx, bits):
    """idx: uint array of 4096 values (XZY order). Returns packed little-endian words."""
    per_word = 32 // bits
    n_words = -(-4096 // per_word)
    padded = np.zeros(n_words * per_word, dtype=np.uint32)
    padded[:4096] = idx
    padded = padded.reshape(n_words, per_word)
    shifts = (np.arange(per_word, dtype=np.uint32) * bits).astype(np.uint32)
    words = np.bitwise_or.reduce(padded << shifts, axis=1).astype("<u4")
    return words.tobytes()


def encode_subchunk(cy, arr, palette):
    """arr: (16,16,16) int array indexed [x][z][y] of local palette ids; palette: list of (name, states)."""
    n = len(palette)
    bits = 1
    for b in (1, 2, 3, 4, 5, 6, 8, 16):
        if (1 << b) >= n:
            bits = b
            break
    flat = arr.reshape(4096).astype(np.uint32)   # index = x*256 + z*16 + y
    out = [bytes([9, 1, cy & 0xFF]), bytes([bits << 1]), _pack_indices(flat, bits), struct.pack("<i", n)]
    for name, states in palette:
        out.append(nbt.dumps(palette_entry(name, states)))
    return b"".join(out)


def decode_subchunk(data):
    """Inverse of encode_subchunk (used by the validator). Returns (cy, arr[x][z][y], palette names)."""
    ver, layers, cy = data[0], data[1], struct.unpack("b", data[2:3])[0]
    assert ver == 9 and layers == 1
    bits = data[3] >> 1
    per_word = 32 // bits
    n_words = -(-4096 // per_word)
    words = np.frombuffer(data, dtype="<u4", count=n_words, offset=4)
    shifts = (np.arange(per_word, dtype=np.uint32) * bits).astype(np.uint32)
    vals = ((words[:, None] >> shifts) & ((1 << bits) - 1)).reshape(-1)[:4096]
    pos = 4 + n_words * 4
    n = struct.unpack_from("<i", data, pos)[0]
    pos += 4
    pal = []
    for _ in range(n):
        _, tag, pos = nbt.loads(data, pos)
        pal.append(tag)
    assert pos == len(data)
    return cy, vals.reshape(16, 16, 16), pal


def chunk_key(cx, cz, tag, sub=None):
    k = struct.pack("<ii", cx, cz) + bytes([tag])
    if sub is not None:
        k += struct.pack("b", sub)
    return k


def build_chunks(canvas, flat_base=True):
    """Yield (cx, cz, {subchunk_y: bytes}, heightmap[16][16] (z,x))."""
    pal = canvas.palette
    by_chunk = {}
    for (x, y, z), i in canvas.blocks.items():
        by_chunk.setdefault((x >> 4, z >> 4), []).append((x & 15, y, z & 15, i))
    air_name = (AIR, ())
    for (cx, cz), lst in sorted(by_chunk.items()):
        subs = {}

        def sub(cy):
            a = subs.get(cy)
            if a is None:
                a = np.full((16, 16, 16), -1, dtype=np.int32)
                subs[cy] = a
            return a
        if flat_base:
            a = sub(-4)
            for ly in range(4):
                a[:, :, ly] = -(ly + 2)   # -2..-5 -> flat layer ids
        for lx, y, lz, i in lst:
            sub(y >> 4)[lx, lz, y & 15] = i
        out = {}
        height = np.zeros((16, 16), dtype=np.int16)
        for cy in sorted(subs):
            a = subs[cy]
            ids = np.unique(a)
            local = []
            remap = {}
            for g in ids:
                g = int(g)
                if g == -1:
                    key = air_name
                elif g <= -2:
                    key = FLAT_LAYERS[-g - 2]
                else:
                    key = pal[g]
                if key not in local:
                    local.append(key)
                remap[g] = local.index(key)
            if local == [air_name]:
                continue
            if air_name in local:   # keep air at index 0 (vanilla convention)
                j = local.index(air_name)
                if j != 0:
                    local[0], local[j] = local[j], local[0]
                    for g, v in remap.items():
                        remap[g] = j if v == 0 else (0 if v == j else v)
            lut = np.vectorize(remap.get)(a)
            out[cy] = encode_subchunk(cy, lut, local)
            solid = lut != (local.index(air_name) if air_name in local else -99)
            ys = np.where(solid.any(axis=2), 16 - np.argmax(solid[:, :, ::-1], axis=2), 0)  # [x][z] top+1 in subchunk
            top = np.where(ys > 0, cy * 16 + ys - MIN_Y, 0).astype(np.int16)
            height = np.maximum(height, top.T)   # stored [z][x]
        yield cx, cz, out, height


def data3d(height):
    b = [height.astype("<i2").tobytes(), b"\x01" + struct.pack("<i", BIOME_PLAINS)]
    b.append(b"\xff" * 24)
    return b"".join(b)


def level_dat(name, spawn, creative=False):
    v = [nbt.Int(i) for i in GAME_VERSION]
    root = {
        "StorageVersion": nbt.Int(10),
        "NetworkVersion": nbt.Int(0),
        "Platform": nbt.Int(2),
        "lastOpenedWithVersion": nbt.List(nbt.TAG_INT, v),
        "MinimumCompatibleClientVersion": nbt.List(nbt.TAG_INT, v),
        "InventoryVersion": "1.26.60",
        "LevelName": name,
        "Generator": nbt.Int(2),
        "FlatWorldLayers": FLAT_JSON,
        "RandomSeed": nbt.Long(20260527),
        "GameType": nbt.Int(1 if creative else 0),
        "Difficulty": nbt.Int(1),
        "ForceGameType": nbt.Byte(0),
        "SpawnX": nbt.Int(spawn[0]), "SpawnY": nbt.Int(spawn[1]), "SpawnZ": nbt.Int(spawn[2]),
        "LimitedWorldOriginX": nbt.Int(spawn[0]), "LimitedWorldOriginY": nbt.Int(spawn[1]),
        "LimitedWorldOriginZ": nbt.Int(spawn[2]),
        "Time": nbt.Long(1000), "currentTick": nbt.Long(0),
        "LastPlayed": nbt.Long(int(time.time())),
        "NetherScale": nbt.Int(8),
        "SpawnV1Villagers": nbt.Byte(0),
        "spawnMobs": nbt.Byte(0),
        "commandsEnabled": nbt.Byte(1),
        "hasBeenLoadedInCreative": nbt.Byte(1),
        "hasLockedBehaviorPack": nbt.Byte(0), "hasLockedResourcePack": nbt.Byte(0),
        "texturePackRequired": nbt.Byte(1),
        "MultiplayerGame": nbt.Byte(1), "MultiplayerGameIntent": nbt.Byte(1),
        "LANBroadcast": nbt.Byte(1), "LANBroadcastIntent": nbt.Byte(1),
        "XBLBroadcastIntent": nbt.Int(3), "PlatformBroadcastIntent": nbt.Int(3),
        "bonusChestEnabled": nbt.Byte(0), "bonusChestSpawned": nbt.Byte(1),
        "startWithMapEnabled": nbt.Byte(0),
        "educationFeaturesEnabled": nbt.Byte(0), "eduOffer": nbt.Int(0),
        "rainLevel": nbt.Float(0.0), "lightningLevel": nbt.Float(0.0),
        "rainTime": nbt.Int(999999), "lightningTime": nbt.Int(999999),
        "spawnradius": nbt.Int(3),
        "serverChunkTickRange": nbt.Int(4),
        "isFromLockedTemplate": nbt.Byte(0), "isFromWorldTemplate": nbt.Byte(0),
        "isWorldTemplateOptionLocked": nbt.Byte(0),
        "immutableWorld": nbt.Byte(0),
        "useMsaGamertagsOnly": nbt.Byte(0),
        # game rules
        "commandblockoutput": nbt.Byte(0), "commandblocksenabled": nbt.Byte(1),
        "dodaylightcycle": nbt.Byte(1), "doentitydrops": nbt.Byte(1), "dofiretick": nbt.Byte(0),
        "doimmediaterespawn": nbt.Byte(1), "doinsomnia": nbt.Byte(0), "domobloot": nbt.Byte(1),
        "domobspawning": nbt.Byte(0), "dotiledrops": nbt.Byte(1), "doweathercycle": nbt.Byte(0),
        "drowningdamage": nbt.Byte(1), "falldamage": nbt.Byte(1), "firedamage": nbt.Byte(1),
        "freezedamage": nbt.Byte(1), "keepinventory": nbt.Byte(1), "mobgriefing": nbt.Byte(0),
        "naturalregeneration": nbt.Byte(1), "pvp": nbt.Byte(0), "sendcommandfeedback": nbt.Byte(0),
        "showcoordinates": nbt.Byte(1), "showdeathmessages": nbt.Byte(1), "showtags": nbt.Byte(1),
        "tntexplodes": nbt.Byte(0), "respawnblocksexplode": nbt.Byte(0),
        "spawnMobs": nbt.Byte(0), "randomtickspeed": nbt.Int(1),
        "maxcommandchainlength": nbt.Int(65535), "functioncommandlimit": nbt.Int(10000),
        "playerssleepingpercentage": nbt.Int(1), "locatorbar": nbt.Byte(1),
        "abilities": {
            "attackmobs": nbt.Byte(1), "attackplayers": nbt.Byte(1), "build": nbt.Byte(1),
            "doorsandswitches": nbt.Byte(1), "flying": nbt.Byte(0), "instabuild": nbt.Byte(0),
            "invulnerable": nbt.Byte(0), "lightning": nbt.Byte(0), "mayfly": nbt.Byte(0),
            "mine": nbt.Byte(1), "op": nbt.Byte(0), "opencontainers": nbt.Byte(1),
            "teleport": nbt.Byte(0), "flySpeed": nbt.Float(0.05), "walkSpeed": nbt.Float(0.1),
        },
        "experiments": {"experiments_ever_used": nbt.Byte(0), "saved_with_toggled_experiments": nbt.Byte(0)},
    }
    payload = nbt.dumps(root)
    return struct.pack("<ii", 10, len(payload)) + payload


def write_world(canvas, out_dir, name, spawn, creative=False):
    import leveldb
    if os.path.isdir(out_dir):
        shutil.rmtree(out_dir)
    os.makedirs(out_dir)
    db = leveldb.LevelDB(os.path.join(out_dir, "db"), True)
    batch = {}
    n_chunks = n_sub = 0
    for cx, cz, subs, height in build_chunks(canvas):
        batch[chunk_key(cx, cz, 44)] = bytes([CHUNK_VERSION])
        batch[chunk_key(cx, cz, 43)] = data3d(height)
        batch[chunk_key(cx, cz, 54)] = struct.pack("<i", 2)
        for cy, data in subs.items():
            batch[chunk_key(cx, cz, 47, cy)] = data
            n_sub += 1
        n_chunks += 1
        if len(batch) > 2000:
            db.putBatch(batch)
            batch = {}
    if batch:
        db.putBatch(batch)
    db.compact()
    db.close()
    with open(os.path.join(out_dir, "level.dat"), "wb") as f:
        f.write(level_dat(name, spawn, creative))
    shutil.copy(os.path.join(out_dir, "level.dat"), os.path.join(out_dir, "level.dat_old"))
    with open(os.path.join(out_dir, "levelname.txt"), "w", encoding="utf-8") as f:
        f.write(name)
    return n_chunks, n_sub


# ---------------------------------------------------------------- .mcstructure
def write_structure(canvas, x1, y1, z1, x2, y2, z2, path):
    """Save the box (inclusive) as a Bedrock .mcstructure. Unset cells keep the world (structure_void = -1)."""
    sx, sy, sz = x2 - x1 + 1, y2 - y1 + 1, z2 - z1 + 1
    local = []
    lidx = {}
    idx = []
    blocks = canvas.blocks
    pal = canvas.palette
    for x in range(x1, x2 + 1):
        for y in range(y1, y2 + 1):
            for z in range(z1, z2 + 1):
                g = blocks.get((x, y, z))
                if g is None:
                    idx.append(-1)
                    continue
                key = pal[g]
                li = lidx.get(key)
                if li is None:
                    li = len(local)
                    local.append(key)
                    lidx[key] = li
                idx.append(li)
    root = {
        "format_version": nbt.Int(1),
        "size": nbt.List(nbt.TAG_INT, [nbt.Int(sx), nbt.Int(sy), nbt.Int(sz)]),
        "structure": {
            "block_indices": nbt.List(nbt.TAG_LIST, [
                nbt.List(nbt.TAG_INT, [nbt.Int(i) for i in idx]),
                nbt.List(nbt.TAG_INT, [nbt.Int(-1)] * len(idx)),
            ]),
            "entities": nbt.List(nbt.TAG_COMPOUND, []),
            "palette": {"default": {
                "block_palette": nbt.List(nbt.TAG_COMPOUND, [palette_entry(n, s) for n, s in local]),
                "block_position_data": {},
            }},
        },
        "structure_world_origin": nbt.List(nbt.TAG_INT, [nbt.Int(x1), nbt.Int(y1), nbt.Int(z1)]),
    }
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(nbt.dumps(root))
    return sx, sy, sz, len(local)
