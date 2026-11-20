// Utilidades compartilhadas pelos módulos do mundo "O Poderoso Chefinho - Baby Corp".
import { world, system, ItemStack, EquipmentSlot } from "@minecraft/server";
import { DATA } from "./data.js";

export const NS = "chefinho:";
export const OW = () => world.getDimension("overworld");
export const agora = () => system.currentTick;

// ---------------------------------------------------------------- vetores
export const V = {
  add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }),
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
  mul: (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k }),
  len: (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z),
  dist: (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2),
  distXZ: (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2),
  norm: (a) => {
    const l = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z) || 1;
    return { x: a.x / l, y: a.y / l, z: a.z / l };
  },
  centro: (m) => ({ x: m.x + 0.5, y: m.y, z: m.z + 0.5 }),
};

/** Executa sem deixar um erro derrubar o resto do sistema. */
export function seguro(fn, rotulo = "") {
  try {
    return fn();
  } catch (e) {
    console.warn(`[Chefinho] ${rotulo}: ${e}`);
    return undefined;
  }
}

// ---------------------------------------------------------------- mensagens
export const dizer = (p, t) => seguro(() => p.sendMessage(t), "dizer");
export const barra = (p, t) => seguro(() => p.onScreenDisplay.setActionBar(t), "barra");
export function titulo(p, t, sub) {
  seguro(() => p.onScreenDisplay.setTitle(t, { fadeInDuration: 5, stayDuration: 50, fadeOutDuration: 15, subtitle: sub }), "titulo");
}
export const som = (p, id, pitch = 1, volume = 1) => seguro(() => p.playSound(id, { pitch, volume }), "som");
export function somEm(dim, loc, id, pitch = 1, volume = 1) {
  seguro(() => dim.playSound(id, loc, { pitch, volume }), "somEm");
}
export function particula(dim, id, loc) {
  seguro(() => dim.spawnParticle(id, loc), "particula");
}

// ---------------------------------------------------------------- dados persistentes
export function pget(p, chave, padrao) {
  const v = seguro(() => p.getDynamicProperty("cb:" + chave), "pget");
  return v === undefined ? padrao : v;
}
export const pset = (p, chave, valor) => seguro(() => p.setDynamicProperty("cb:" + chave, valor), "pset");
export function pjson(p, chave, padrao) {
  const s = pget(p, chave, undefined);
  if (typeof s !== "string") return padrao;
  try {
    return JSON.parse(s);
  } catch {
    return padrao;
  }
}
export const psetJson = (p, chave, obj) => pset(p, chave, JSON.stringify(obj));
export function wget(chave, padrao) {
  const v = seguro(() => world.getDynamicProperty("cb:" + chave), "wget");
  return v === undefined ? padrao : v;
}
export const wset = (chave, valor) => seguro(() => world.setDynamicProperty("cb:" + chave, valor), "wset");

// ---------------------------------------------------------------- inventário
export const inventario = (p) => p.getComponent("minecraft:inventory")?.container;
export function maoItem(p) {
  const c = inventario(p);
  return c ? c.getItem(p.selectedSlotIndex) : undefined;
}
export function contar(p, tipo) {
  const c = inventario(p);
  if (!c) return 0;
  let n = 0;
  for (let i = 0; i < c.size; i++) {
    const it = c.getItem(i);
    if (it && it.typeId === tipo) n += it.amount;
  }
  return n;
}
export function tirar(p, tipo, qtd) {
  const c = inventario(p);
  if (!c || contar(p, tipo) < qtd) return false;
  let falta = qtd;
  for (let i = 0; i < c.size && falta > 0; i++) {
    const it = c.getItem(i);
    if (!it || it.typeId !== tipo) continue;
    if (it.amount <= falta) {
      falta -= it.amount;
      c.setItem(i, undefined);
    } else {
      it.amount -= falta;
      falta = 0;
      c.setItem(i, it);
    }
  }
  return true;
}
/** Entrega itens; o que não couber cai aos pés do jogador (nunca se perde). */
export function dar(p, tipo, qtd = 1) {
  const c = inventario(p);
  let falta = qtd;
  while (falta > 0) {
    const pilha = new ItemStack(tipo, 1);
    const n = Math.min(falta, pilha.maxAmount);
    pilha.amount = n;
    falta -= n;
    const resto = c ? c.addItem(pilha) : pilha;
    if (resto) seguro(() => p.dimension.spawnItem(resto, p.location), "dar/soltar");
  }
}
export const tem = (p, tipo) => contar(p, tipo) > 0;
export function equipado(p, slot) {
  return seguro(() => p.getComponent("minecraft:equippable")?.getEquipment(slot), "equipado");
}
export const SLOTS_ROUPA = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet];

// ---------------------------------------------------------------- recargas (tempo de espera)
const recargas = new Map();
/** true se pode usar agora (e inicia a recarga). */
export function recarga(p, chave, ticks) {
  const k = p.id + ":" + chave;
  const t = recargas.get(k) ?? 0;
  if (agora() < t) return false;
  recargas.set(k, agora() + ticks);
  return true;
}
export function faltaRecarga(p, chave) {
  return Math.max(0, (recargas.get(p.id + ":" + chave) ?? 0) - agora());
}

// ---------------------------------------------------------------- marcadores do mundo
export const MARCAS = DATA.marcadores;
export const marcas = (k, n) => MARCAS.filter((m) => m.k === k && (n === undefined || m.n === n));
export function lugar(nome) {
  const m = MARCAS.find((x) => x.k === "place" && x.n === nome);
  return m ? V.centro(m) : undefined;
}
export const naBabyCorp = (loc) => loc.x > 1800 && loc.x < 2200 && loc.z > 1800 && loc.z < 2200;
export const chunkCarregado = (dim, loc) => seguro(() => dim.getBlock(loc) !== undefined, "chunk") === true;
export function jogadoresPerto(loc, raio) {
  return world.getAllPlayers().filter((p) => p.dimension.id === "minecraft:overworld" && V.distXZ(p.location, loc) <= raio);
}
export const nomeItem = (tipo) => DATA.itens[tipo]?.nome ?? tipo;

/** Empurra uma entidade para longe de um ponto. */
export function empurrar(ent, de, forca, vertical = 0.35) {
  seguro(() => {
    const d = V.norm({ x: ent.location.x - de.x, y: 0, z: ent.location.z - de.z });
    ent.applyKnockback({ x: d.x * forca, z: d.z * forca }, vertical);
  }, "empurrar");
}
export const ehInimigo = (e) => seguro(() => e.getComponent("minecraft:type_family")?.hasTypeFamily("chefinho_inimigo"), "fam") === true;
export const ehNpc = (e) => seguro(() => e.getComponent("minecraft:type_family")?.hasTypeFamily("chefinho_npc"), "fam") === true;
export const familia = (e, f) => seguro(() => e.getComponent("minecraft:type_family")?.hasTypeFamily(f), "fam") === true;
