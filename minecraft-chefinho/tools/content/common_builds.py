"""Shared build pieces used by both world-build modules."""
from mc.voxel import facing, slab, stairs, lantern  # noqa: F401  (re-exported helpers)

GLASS = "minecraft:glass"
MILK = "chefinho:leite"


def giant_bottle(c, cx, y, cz, r=4, body=14, name="estacao_leite"):
    """Giant baby bottle (milk refill station).

    Vertical glass cylinder of radius r standing on (cx, y, cz), filled ~80% with chefinho:leite,
    measurement marks on the glass, screw ring, and a silicone nipple on top.
    A 3-wide opening at the base (south side, z = cz + r) exposes the milk so players can reach it.
    Returns the total height in blocks. Adds a 'place' marker <name> in front of the opening.
    """
    top = y + body - 1
    # base plate
    c.cylinder(cx, cz, y - 1, y - 1, r + 1, "minecraft:smooth_quartz")
    # glass wall + milk + air gap
    c.cylinder(cx, cz, y, top, r, GLASS)
    milk_top = y + int(body * 0.8)
    c.cylinder(cx, cz, y, milk_top, r - 1, MILK)
    c.cylinder(cx, cz, milk_top + 1, top, r - 1, "minecraft:air")
    # measurement marks: short stripes on 4 sides, every 2 blocks
    for i, yy in enumerate(range(y + 2, top, 2)):
        w = 2 if i % 2 == 0 else 1
        for dx in range(-w + 1, w):
            c.set(cx + dx, yy, cz - r, "minecraft:light_blue_stained_glass")
        for dz in range(-w + 1, w):
            c.set(cx + r, yy, cz + dz, "minecraft:light_blue_stained_glass")
            c.set(cx - r, yy, cz + dz, "minecraft:light_blue_stained_glass")
    # opening at the base: milk is directly touchable
    for dx in (-1, 0, 1):
        for yy in (y, y + 1):
            c.set(cx + dx, yy, cz + r, MILK)
    # shoulder (glass narrows), screw ring, nipple
    c.cylinder(cx, cz, top + 1, top + 1, r, "minecraft:white_stained_glass")
    c.cylinder(cx, cz, top + 2, top + 3, r, "minecraft:light_blue_concrete")       # ring / cap
    c.cylinder(cx, cz, top + 2, top + 3, r - 1, "minecraft:white_concrete")
    c.cylinder(cx, cz, top + 4, top + 4, r - 1, "minecraft:orange_terracotta")     # nipple base
    c.cylinder(cx, cz, top + 5, top + 6, max(1, r - 2), "minecraft:orange_terracotta")
    nip = max(1, r - 3)
    c.cylinder(cx, cz, top + 7, top + 8, nip, "minecraft:orange_terracotta")
    c.set(cx, top + 9, cz, "minecraft:orange_terracotta")
    c.marker("place", name, cx, y, cz + r + 2)
    c.marker("text", name, cx, y + 3, cz + r + 1, text="§f§lESTAÇÃO DE LEITE§r\n§7Segure uma mamadeira vazia e toque no leite")
    return body + 10
