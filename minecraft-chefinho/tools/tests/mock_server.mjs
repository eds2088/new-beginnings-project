// Mock mínimo de @minecraft/server para simular a lógica dos scripts no Node (sem o jogo).
import fs from "node:fs";
import path from "node:path";

const BP = process.env.CHEFINHO_BP;
const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf-8"));
const itemDefs = {};
const entDefs = {};
for (const bp of BP.split(path.delimiter)) {
  for (const f of fs.readdirSync(path.join(bp, "items"))) {
    const d = readJson(path.join(bp, "items", f))["minecraft:item"];
    itemDefs[d.description.identifier] = d.components;
  }
  for (const f of fs.readdirSync(path.join(bp, "entities"))) {
    const d = readJson(path.join(bp, "entities", f))["minecraft:entity"];
    entDefs[d.description.identifier] = d;
  }
}

export const EquipmentSlot = { Head: "Head", Chest: "Chest", Legs: "Legs", Feet: "Feet", Mainhand: "Mainhand", Offhand: "Offhand" };
export const EntityDamageCause = { fall: "fall", entityAttack: "entityAttack", magic: "magic" };
export const TimeOfDay = { Sunrise: 23000 };

const sig = () => ({ handlers: [], subscribe(fn) { this.handlers.push(fn); return fn; } });

export class ItemStack {
  constructor(typeId, amount = 1) {
    this.typeId = typeId;
    this.amount = amount;
    this.maxAmount = itemDefs[typeId]?.["minecraft:max_stack_size"]?.value ?? 64;
    this.dyn = new Map();
    this.lore = [];
  }
  setDynamicProperty(k, v) { this.dyn.set(k, v); }
  getDynamicProperty(k) { return this.dyn.get(k); }
  setLore(l) { this.lore = l; }
}

class Container {
  constructor(size) { this.size = size; this.items = new Array(size).fill(undefined); }
  getItem(i) { return this.items[i]; }
  setItem(i, it) { this.items[i] = it; }
  get emptySlotsCount() { return this.items.filter((x) => !x).length; }
  addItem(st) {
    for (let i = 0; i < this.size && st.amount > 0; i++) {
      const it = this.items[i];
      if (it && it.typeId === st.typeId && it.dyn.size === 0 && st.dyn.size === 0 && it.amount < it.maxAmount) {
        const n = Math.min(st.amount, it.maxAmount - it.amount);
        it.amount += n; st.amount -= n;
      }
    }
    for (let i = 0; i < this.size && st.amount > 0; i++) if (!this.items[i]) { this.items[i] = st; return undefined; }
    return st.amount > 0 ? st : undefined;
  }
  clear() { this.items.fill(undefined); }
  findSlot(typeId) { return this.items.findIndex((x) => x && x.typeId === typeId); }
}

let nextId = 1;
const all = new Set();
const blocks = new Map();
const key = (l) => `${Math.floor(l.x)},${Math.floor(l.y)},${Math.floor(l.z)}`;

class Entity {
  constructor(typeId, location, dimension) {
    this.id = String(-(nextId++) * 4294967297);
    this.typeId = typeId;
    this.location = { ...location };
    this.dimension = dimension;
    this.isValid = true;
    this.tags = new Set();
    this.dyn = new Map();
    this.nameTag = "";
    this.events = [];
    this.knock = [];
    this.effects = new Map();
    this.teleports = 0;
    this.riders = [];
    const def = entDefs[typeId];
    this.family = def?.components["minecraft:type_family"]?.family ?? [];
    const inv = def?.components["minecraft:inventory"];
    this.container = inv ? new Container(inv.inventory_size) : undefined;
    this.proj = def?.components["minecraft:projectile"] ? { owner: undefined, shot: undefined, shoot(v) { this.shot = v; } } : undefined;
    this.rideable = def?.components["minecraft:rideable"];
    const h = def?.components["minecraft:health"];
    this.hp = h ? h.value : undefined;
    this.hpMax = h ? h.max : undefined;
    all.add(this);
  }
  getComponent(n) {
    if (n === "minecraft:inventory") return this.container ? { container: this.container } : undefined;
    if (n === "minecraft:type_family") return { hasTypeFamily: (f) => this.family.includes(f) };
    if (n === "minecraft:projectile") return this.proj;
    if (n === "minecraft:rideable") return this.rideable ? { getRiders: () => this.riders, addRider: (p) => { this.riders.push(p); return true; } } : undefined;
    if (n === "minecraft:health" && this.hp !== undefined) { const e = this; return { get currentValue() { return e.hp; }, get effectiveMax() { return e.hpMax; }, setCurrentValue(v) { e.hp = v; return true; } }; }
    return undefined;
  }
  teleport(loc, o) { this.location = { x: loc.x, y: loc.y, z: loc.z }; this.teleports++; if (o?.dimension) this.dimension = o.dimension; }
  remove() { this.isValid = false; all.delete(this); }
  triggerEvent(e) { this.events.push(e); }
  addTag(t) { this.tags.add(t); return true; }
  removeTag(t) { return this.tags.delete(t); }
  hasTag(t) { return this.tags.has(t); }
  getTags() { return [...this.tags]; }
  setDynamicProperty(k, v) { if (v === undefined) this.dyn.delete(k); else this.dyn.set(k, v); }
  getDynamicProperty(k) { return this.dyn.get(k); }
  applyKnockback(h, v) { this.knock.push({ x: h.x, z: h.z, y: v }); }
  applyImpulse() {}
  clearVelocity() {}
  applyDamage(n) {
    if (this.hp === undefined || !this.isValid) return true;
    const ev = { hurtEntity: this, damage: n, cancel: false, damageSource: { cause: "entityAttack" } };
    for (const h of world.beforeEvents.entityHurt.handlers) h(ev);
    if (ev.cancel) return false;
    this.hp -= ev.damage;
    if (this.hp <= 0) { this.isValid = false; all.delete(this); T.fire(world.afterEvents.entityDie, { deadEntity: this, damageSource: { cause: "entityAttack" } }); }
    return true;
  }
  addEffect(n, d, o) { this.effects.set(n, { d, ...o }); }
  getEffect(n) { return this.effects.get(n); }
  removeEffect(n) { return this.effects.delete(n); }
}

class Player extends Entity {
  constructor(name, loc, dim) {
    super("minecraft:player", loc, dim);
    this.name = name;
    this.family = ["player"];
    this.inv = new Container(36);
    this.selectedSlotIndex = 0;
    this.equip = {};
    this.isSneaking = false;
    this.props = new Map([["chefinho:pele", 0], ["chefinho:cabelo", 0], ["chefinho:mochila", 0]]);
    this.messages = [];
    this.raycast = undefined;
    this.onScreenDisplay = { setActionBar: (t) => { this.actionbar = t; }, setTitle: (t) => { this.title = t; } };
    this.camera = { setFov() {}, clear() {}, setCamera() {}, fade: () => { T.fades++; } };
    this.viewEntities = [];
  }
  getComponent(n) {
    if (n === "minecraft:inventory") return { container: this.inv };
    if (n === "minecraft:equippable") return { getEquipment: (s) => this.equip[s] };
    return super.getComponent(n);
  }
  setProperty(k, v) { this.props.set(k, v); }
  getProperty(k) { return this.props.get(k); }
  sendMessage(m) { this.messages.push(m); }
  playSound() {}
  startItemCooldown() {}
  getItemCooldown() { return 0; }
  getViewDirection() { return { x: 0, y: 0, z: -1 }; }
  getHeadLocation() { return { x: this.location.x, y: this.location.y + 0.9, z: this.location.z }; }
  getBlockFromViewDirection() { return this.raycast; }
  getEntitiesFromViewDirection() { return this.viewEntities.map((entity) => ({ entity, distance: 3 })); }
  setSpawnPoint() {}
}

function carregadoMock(l) {
  const perto = [...all].some((e) => e.isValid && e.typeId === "minecraft:player" && Math.max(Math.abs(e.location.x - l.x), Math.abs(e.location.z - l.z)) <= T.simDist);
  if (perto) return true;
  for (const a of world.tickingAreaManager.areas.values()) if (l.x >= a.from.x && l.x <= a.to.x && l.z >= a.from.z && l.z <= a.to.z) return true;
  return false;
}
const dist = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2);
const dimension = {
  id: "minecraft:overworld",
  spawnEntity(typeId, loc) { return new Entity(typeId, loc, dimension); },
  getEntities(o = {}) {
    let r = [...all].filter((e) => e.isValid && (e.typeId !== "minecraft:player" || o.type === "minecraft:player"));
    if (o.type) r = r.filter((e) => e.typeId === o.type);
    if (o.tags) r = r.filter((e) => o.tags.every((t) => e.tags.has(t)));
    if (o.excludeTags) r = r.filter((e) => !o.excludeTags.some((t) => e.tags.has(t)));
    if (o.families) r = r.filter((e) => o.families.every((f) => e.family.includes(f)));
    if (o.excludeTypes) r = r.filter((e) => !o.excludeTypes.includes(e.typeId));
    if (o.location && o.maxDistance !== undefined) r = r.filter((e) => dist(e.location, o.location) <= o.maxDistance);
    if (o.location) r.sort((a, b) => dist(a.location, o.location) - dist(b.location, o.location));
    if (o.closest) r = r.slice(0, o.closest);
    return r;
  },
  getBlock(loc) {
    if (T.simDist !== undefined && !carregadoMock(loc)) return undefined;
    const k = key(loc);
    let b = blocks.get(k);
    if (!b) {
      b = { typeId: Math.floor(loc.y) <= -61 ? "minecraft:grass_block" : "minecraft:air", location: { x: Math.floor(loc.x), y: Math.floor(loc.y), z: Math.floor(loc.z) }, states: {},
            get isAir() { return this.typeId === "minecraft:air"; }, setType(t) { this.typeId = t; this.states = {}; T.blockChanges++; },
            get permutation() { const b2 = this; return { withState: (k, v) => ({ k, v, b: b2 }) }; },
            setPermutation(p) { this.states[p.k] = p.v; T.permChanges.push([this.typeId, p.k, p.v]); } };
      blocks.set(k, b);
    }
    return b;
  },
  spawnParticle(id) { T.particles.push(id); },
  playSound() {},
  spawnItem(it) { T.droppedItems.push(it); },
};

const wdyn = new Map();
export const world = {
  afterEvents: { itemCompleteUse: sig(), entityHitEntity: sig(), projectileHitEntity: sig(), projectileHitBlock: sig(), entityDie: sig(),
                 playerHotbarSelectedSlotChange: sig(), playerSpawn: sig(), playerLeave: sig(), worldLoad: sig() },
  beforeEvents: { entityHurt: sig(), playerLeave: sig(), playerInteractWithEntity: sig() },
  getAllPlayers: () => [...all].filter((e) => e.isValid && e.typeId === "minecraft:player"),
  getDimension: () => dimension,
  getEntity: (id) => [...all].find((e) => e.id === id && e.isValid),
  getDynamicProperty: (k) => wdyn.get(k),
  setDynamicProperty: (k, v) => { wdyn.set(k, v); },
  sendMessage() {},
  getTimeOfDay: () => 1000,
  setTimeOfDay() {},
  scoreboard: { obj: undefined, getObjective() { return this.obj; }, addObjective() { this.obj = { setScore: (n, v) => { T.scores[n] = v; } }; return this.obj; } },
  structureManager: { place(id, dim, o) { T.placed.push(id); } },
  tickingAreaManager: {
    areas: new Map(),
    hasTickingArea(id) { return this.areas.has(id); },
    hasCapacity() { return true; },
    createTickingArea(id, o) { this.areas.set(id, o); T.tickingCreated.push(id); const r = { then(cb) { cb(); return r; }, catch() { return r; } }; return r; },
    removeTickingArea(id) { this.areas.delete(id); },
  },
};

const queue = [];
const timeouts = [];
const intervals = [];
export const system = {
  currentTick: 0,
  beforeEvents: { startup: sig() },
  afterEvents: { scriptEventReceive: sig() },
  run(fn) { queue.push(fn); return 0; },
  runTimeout(fn, t = 1) { timeouts.push({ fn, at: system.currentTick + Math.max(1, t) }); return 0; },
  runInterval(fn, n = 1) { intervals.push({ fn, n: Math.max(1, n), start: system.currentTick }); return 0; },
};

export const T = {
  particles: [], droppedItems: [], scores: {}, blockChanges: 0, itemComps: {}, blockComps: {}, itemParams: {}, placed: [], permChanges: [], fades: 0, tickingCreated: [], simDist: undefined,
  fire(signal, ev) { for (const h of [...signal.handlers]) h(ev); },
  startup() {
    T.fire(system.beforeEvents.startup, {
      itemComponentRegistry: { registerCustomComponent: (n, c) => { T.itemComps[n] = c; } },
      blockComponentRegistry: { registerCustomComponent: (n, c) => { T.blockComps[n] = c; } },
    });
    for (const [id, c] of Object.entries(itemDefs)) for (const k of Object.keys(c)) if (k.endsWith(":usar")) T.itemParams[id.split(":")[1]] = c[k];
  },
  flush() { while (queue.length) queue.shift()(); },
  tick(n = 1) {
    for (let i = 0; i < n; i++) {
      system.currentTick++;
      T.flush();
      for (let j = timeouts.length - 1; j >= 0; j--) if (timeouts[j].at <= system.currentTick) { const t = timeouts.splice(j, 1)[0]; t.fn(); }
      for (const it of intervals) if ((system.currentTick - it.start) % it.n === 0) it.fn();
      T.flush();
    }
  },
  addPlayer(name, loc) { return new Player(name, loc, dimension); },
  entities: (type) => [...all].filter((e) => e.isValid && e.typeId === type),
  block(loc, type) { const b = dimension.getBlock(loc); b.typeId = type; return b; },
  countBlocks: (type) => [...blocks.values()].filter((b) => b.typeId === type).length,
};
