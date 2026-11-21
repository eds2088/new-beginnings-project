// Utilidades da expansão "Missões Extras".
import { world, system, ItemStack } from "@minecraft/server";
import { DADOS } from "./dados.js";

export const NX = "chefinhox:";
export const NB = "chefinho:"; // pacote base (O Poderoso Chefinho - Baby Corp)
export const OW = () => world.getDimension("overworld");
export const agora = () => system.currentTick;

export const V = {
  add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }),
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
  mul: (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k }),
  len: (a) => Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z),
  dist: (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2),
  distXZ: (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2),
  norm: (a) => { const l = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; },
  centro: (m) => ({ x: m.x + 0.5, y: m.y, z: m.z + 0.5 }),
};

export function seguro(fn, rotulo = "") {
  try { return fn(); } catch (e) { console.warn(`[Missões Extras] ${rotulo}: ${e}`); return undefined; }
}
export const dizer = (p, t) => seguro(() => p.sendMessage(t), "dizer");
export const barra = (p, t) => seguro(() => p.onScreenDisplay.setActionBar(t), "barra");
export function titulo(p, t, sub, ficar = 50) {
  seguro(() => p.onScreenDisplay.setTitle(t, { fadeInDuration: 4, stayDuration: ficar, fadeOutDuration: 12, subtitle: sub }), "titulo");
}
export const som = (p, id, pitch = 1, volume = 1) => seguro(() => p.playSound(id, { pitch, volume }), "som");
export const somEm = (dim, loc, id, pitch = 1, volume = 1) => seguro(() => dim.playSound(id, loc, { pitch, volume }), "somEm");
export const particula = (dim, id, loc) => seguro(() => dim.spawnParticle(id, loc), "particula");

// propriedades persistentes (desta expansão)
export function pget(p, k, padrao) { const v = seguro(() => p.getDynamicProperty("cx:" + k), "pget"); return v === undefined ? padrao : v; }
export const pset = (p, k, v) => seguro(() => p.setDynamicProperty("cx:" + k, v), "pset");
export function wget(k, padrao) { const v = seguro(() => world.getDynamicProperty("cx:" + k), "wget"); return v === undefined ? padrao : v; }
export const wset = (k, v) => seguro(() => world.setDynamicProperty("cx:" + k, v), "wset");

export const inventario = (p) => p.getComponent("minecraft:inventory")?.container;
export function maoItem(p) { const c = inventario(p); return c ? c.getItem(p.selectedSlotIndex) : undefined; }
export function contar(p, tipo) {
  const c = inventario(p); if (!c) return 0;
  let n = 0;
  for (let i = 0; i < c.size; i++) { const it = c.getItem(i); if (it && it.typeId === tipo) n += it.amount; }
  return n;
}
export const tem = (p, tipo) => contar(p, tipo) > 0;
export function tirar(p, tipo, qtd) {
  const c = inventario(p); if (!c || contar(p, tipo) < qtd) return false;
  let falta = qtd;
  for (let i = 0; i < c.size && falta > 0; i++) {
    const it = c.getItem(i);
    if (!it || it.typeId !== tipo) continue;
    if (it.amount <= falta) { falta -= it.amount; c.setItem(i, undefined); } else { it.amount -= falta; falta = 0; c.setItem(i, it); }
  }
  return true;
}
/** Entrega itens; o que não couber cai aos pés do jogador. Itens do pacote base só existem se ele estiver ativo. */
export function dar(p, tipo, qtd = 1) {
  const ok = seguro(() => {
    const c = inventario(p);
    let falta = qtd;
    while (falta > 0) {
      const pilha = new ItemStack(tipo, 1);
      const n = Math.min(falta, pilha.maxAmount);
      pilha.amount = n; falta -= n;
      const resto = c ? c.addItem(pilha) : pilha;
      if (resto) p.dimension.spawnItem(resto, p.location);
    }
    return true;
  }, "dar " + tipo);
  return ok === true;
}

const recargas = new Map();
export function recarga(p, chave, ticks) {
  const k = p.id + ":" + chave;
  if (agora() < (recargas.get(k) ?? 0)) return false;
  recargas.set(k, agora() + ticks);
  return true;
}

export const MARCAS = DADOS.marcadores;
export const marcas = (k, n) => MARCAS.filter((m) => m.k === k && (n === undefined || m.n === n));
export function lugar(nome) {
  const m = MARCAS.find((x) => x.k === "place" && x.n === nome);
  return m ? V.centro(m) : undefined;
}
export function regiao(nome) {
  const m = MARCAS.find((x) => x.k === "region" && x.n === nome);
  if (!m) return undefined;
  return { x1: Math.min(m.x, m.x2), x2: Math.max(m.x, m.x2) + 1, y1: Math.min(m.y, m.y2), y2: Math.max(m.y, m.y2) + 1, z1: Math.min(m.z, m.z2), z2: Math.max(m.z, m.z2) + 1 };
}
export const dentro = (r, l) => !!r && l.x >= r.x1 && l.x <= r.x2 && l.y >= r.y1 - 0.5 && l.y <= r.y2 + 1 && l.z >= r.z1 && l.z <= r.z2;
export const carregado = (dim, loc) => seguro(() => dim.getBlock(loc) !== undefined, "chunk") === true;
export const jogadores = () => world.getAllPlayers().filter((p) => p.dimension.id === "minecraft:overworld");
export function tirarFoto(p, cor = { red: 1, green: 1, blue: 1 }) {
  seguro(() => p.camera.fade({ fadeColor: cor, fadeTime: { fadeInTime: 0.05, holdTime: 0.05, fadeOutTime: 0.35 } }), "flash");
}
export function empurrar(ent, de, forca, vertical = 0.35) {
  seguro(() => {
    const d = V.norm({ x: ent.location.x - de.x, y: 0, z: ent.location.z - de.z });
    ent.applyKnockback({ x: d.x * forca, z: d.z * forca }, vertical);
  }, "empurrar");
}
export function equipado(p, slot) {
  return seguro(() => p.getComponent("minecraft:equippable")?.getEquipment(/** @type {any} */ (slot)), "equipado");
}
export const familia = (e, f) => seguro(() => e.getComponent("minecraft:type_family")?.hasTypeFamily(f), "fam") === true;
