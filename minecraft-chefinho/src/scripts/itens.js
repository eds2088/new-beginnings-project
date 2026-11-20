// Itens com poder: mamadeiras, escudo dourado, mochila, gancho, chupeta, armas e ferramentas.
import { world, system, ItemStack, EquipmentSlot, EntityDamageCause } from "@minecraft/server";
import {
  NS, OW, V, agora, seguro, dizer, barra, titulo, som, somEm, particula, pget, pset, inventario, maoItem, dar, recarga, faltaRecarga,
  equipado, empurrar, ehInimigo, familia, chunkCarregado,
} from "./util.js";
import { evento, secundaria, salvarEstado } from "./missoes.js";
import { mudarAmor } from "./amor.js";
import { viajar } from "./viagem.js";
import { menuRadio, menuManual, aplicarCamera } from "./menus.js";

const I = (id) => NS + id;

// =====================================================================================================
// MAMADEIRA DOURADA: exatamente 9 corações extras (18 pontos), não cumulativos, sem regeneração.
// A absorção nativa só existe em múltiplos de 2 corações (4 pontos), então o escudo é controlado aqui:
// o dano é descontado do escudo ANTES de chegar à vida (evento "antes do dano").
// =====================================================================================================
const ESCUDO_MAX = 18;
const ESCUDO_DURACAO = 20 * 60 * 5;
/** @type {Map<string,{pontos:number,fim:number}>} */
const escudos = new Map();
const semQueda = new Map();       // jogador -> tick até quando não leva dano de queda
const inocentes = new Map();      // jogador -> tick final do Modo Bebê Inocente

export const pontosEscudo = (p) => escudos.get(p.id)?.pontos ?? 0;

function ativarEscudo(p) {
  // não acumula: beber outra apenas restaura até o limite de 9 corações
  escudos.set(p.id, { pontos: ESCUDO_MAX, fim: agora() + ESCUDO_DURACAO });
  pset(p, "escudo", ESCUDO_MAX);
  pset(p, "escudo_resta", ESCUDO_DURACAO);
  particula(p.dimension, I("dourado"), V.add(p.location, { x: 0, y: 0.8, z: 0 }));
  som(p, "random.levelup", 1.4);
  titulo(p, "§6§l+9 CORAÇÕES DOURADOS", "§fProteção extra da Mamadeira Dourada");
  evento(p, "dourada");
}

function hudEscudo(p, e) {
  const cheios = Math.floor(e.pontos / 2);
  const meio = e.pontos % 2;
  const seg = Math.max(0, Math.ceil((e.fim - agora()) / 20));
  barra(p, `§6${"♥".repeat(cheios)}${meio ? "§e♡" : ""}§8${"♥".repeat(9 - cheios - meio)} §7Mamadeira Dourada §f${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, "0")}`);
}

function aoBeber(p, tipo) {
  if (tipo === I("mamadeira")) {
    som(p, "random.burp", 1.5, 0.6);
    evento(p, "beber");
  } else if (tipo === I("mamadeira_dourada")) {
    ativarEscudo(p);
  } else if (tipo === I("mamadeira_velocidade")) {
    p.addEffect("speed", 900, { amplifier: 2, showParticles: true });
    dizer(p, "§bVelocidade de bebê turbinado por 45 segundos!");
  } else if (tipo === I("mamadeira_superpulo")) {
    p.addEffect("jump_boost", 900, { amplifier: 3, showParticles: true });
    semQueda.set(p.id, agora() + 960);
    dizer(p, "§aSuperpulo por 45 segundos (sem dano de queda)!");
  } else if (tipo === I("mamadeira_visao")) {
    p.addEffect("night_vision", 2400, { amplifier: 0, showParticles: false });
    dizer(p, "§dVisão noturna por 2 minutos!");
  }
}

// =====================================================================================================
// MOCHILA DA STACI: a mochila é uma ENTIDADE com 27 espaços (interface nativa de baú).
// O item guarda o identificador da entidade; guardada, a entidade fica num cofre sempre carregado.
// Como existe uma única entidade por mochila, os itens nunca caem e nunca são duplicados.
// =====================================================================================================
const COFRE = { x: 1.5, y: 311, z: 1.5 };

function colocarMochila(p, cor) {
  const c = inventario(p);
  const slot = p.selectedSlotIndex;
  const item = c?.getItem(slot);
  if (!c || !item) return;
  const dim = p.dimension;
  const mira = seguro(() => p.getBlockFromViewDirection({ maxDistance: 5 }), "mochila/mira");
  let loc;
  if (mira?.block) loc = { x: mira.block.location.x + 0.5, y: mira.block.location.y + 1, z: mira.block.location.z + 0.5 };
  else {
    const d = p.getViewDirection();
    const h = V.norm({ x: d.x, y: 0, z: d.z });
    loc = { x: p.location.x + h.x * 1.2, y: p.location.y, z: p.location.z + h.z * 1.2 };
  }
  const idEnt = item.getDynamicProperty("mochila_ent");
  let ent;
  if (typeof idEnt === "string") {
    ent = seguro(() => world.getEntity(idEnt), "mochila/get");
    if (!ent || !ent.isValid) {
      if (!chunkCarregado(OW(), COFRE)) {
        dizer(p, "§eA mochila ainda está carregando. Tente de novo em alguns segundos.");
        return;
      }
      ent = undefined;   // mochila antiga que não existe mais: cria uma nova vazia
    }
  }
  if (ent) {
    ent.teleport(loc, { dimension: dim });
    ent.removeTag("guardada");
  } else {
    ent = dim.spawnEntity(I("mochila"), loc);
    ent.triggerEvent("chefinho:cor" + cor);
    ent.setDynamicProperty("cor", cor);
  }
  ent.setDynamicProperty("dono", p.name);
  ent.nameTag = cor === 1 ? "Mochila da Staci" : "Mochila Azul";
  c.setItem(slot, undefined);
  somEm(dim, loc, "armor.equip_leather", 1.0);
  barra(p, "§dMochila no chão: §ftoque para abrir §7• §fbata para guardar");
  evento(p, "mochila_colocar");
}

function guardarMochila(p, ent) {
  const c = inventario(p);
  if (!c || c.emptySlotsCount < 1) {
    dizer(p, "§cSeu inventário está cheio: libere um espaço para guardar a mochila.");
    return;
  }
  const cor = Number(ent.getDynamicProperty("cor") ?? 1);
  const item = new ItemStack(I(cor === 2 ? "mochila_azul" : "mochila_staci"), 1);
  item.setDynamicProperty("mochila_ent", ent.id);
  const cont = ent.getComponent("minecraft:inventory")?.container;
  const usados = cont ? cont.size - cont.emptySlotsCount : 0;
  item.setLore([`§7Itens guardados: §f${usados}/27`, "§8Use para colocar no chão"]);
  const loc = ent.location;
  ent.addTag("guardada");
  ent.teleport(COFRE, { dimension: OW() });
  c.addItem(item);
  somEm(p.dimension, loc, "armor.equip_leather", 1.3);
  barra(p, `§dMochila guardada com §f${usados}§d pilha(s) de itens dentro.`);
  evento(p, "mochila_pegar");
}

/** Traz de volta as mochilas do jogador que ficaram no chão (menu do rádio). */
export function chamarMochilas(p) {
  let n = 0;
  for (const dimId of ["overworld", "nether", "the_end"]) {
    for (const ent of seguro(() => world.getDimension(dimId).getEntities({ type: I("mochila"), excludeTags: ["guardada"] }), "mochilas") ?? []) {
      if (ent.getDynamicProperty("dono") === p.name) {
        ent.teleport(V.add(p.location, { x: 0.8, y: 0, z: 0.8 }), { dimension: p.dimension });
        n++;
      }
    }
  }
  dizer(p, n ? `§d${n} mochila(s) trazida(s) para perto de você.` : "§7Nenhuma mochila sua está no chão em área carregada. Se ela está no inventário, é só usar.");
}

function corMochilaNoInventario(p) {
  const c = inventario(p);
  if (!c) return 0;
  for (let i = 0; i < c.size; i++) {
    const t = c.getItem(i)?.typeId;
    if (t === I("mochila_staci")) return 1;
    if (t === I("mochila_azul")) return 2;
  }
  return 0;
}

// =====================================================================================================
// CORDINHA COM GANCHO: lança o gancho, mostra a corda (partículas) e puxa o jogador por tração.
// =====================================================================================================
/** @type {Map<string,{alvo:import("@minecraft/server").Vector3,gancho:any,t:number,parede:boolean}>} */
const ganchos = new Map();

function usarGancho(p, alcance) {
  if (ganchos.has(p.id)) { soltarGancho(p, false); return; }
  if (!recarga(p, "gancho", 30)) { barra(p, `§7Gancho recarregando... ${(faltaRecarga(p, "gancho") / 20).toFixed(1)}s`); return; }
  const hit = seguro(() => p.getBlockFromViewDirection({ maxDistance: alcance, includeLiquidBlocks: false, includePassableBlocks: false }), "gancho/mira");
  if (!hit?.block) {
    barra(p, `§cMire em uma parede, árvore ou teto (até ${alcance} blocos).`);
    som(p, "note.bass", 0.8);
    return;
  }
  const alvo = { x: hit.block.location.x + hit.faceLocation.x, y: hit.block.location.y + hit.faceLocation.y, z: hit.block.location.z + hit.faceLocation.z };
  const gancho = seguro(() => p.dimension.spawnEntity(I("gancho"), alvo), "gancho/ent");
  ganchos.set(p.id, { alvo, gancho, t: 0, parede: String(hit.face) !== "Up" && String(hit.face) !== "Down" });
  semQueda.set(p.id, agora() + 200);
  somEm(p.dimension, p.location, "chefinho.gancho", 1.0);
  seguro(() => p.startItemCooldown("chefinho_gancho", 30));
  barra(p, "§dGancho preso! §7Use de novo ou agache para soltar.");
}

function soltarGancho(p, chegou) {
  const g = ganchos.get(p.id);
  if (!g) return;
  ganchos.delete(p.id);
  seguro(() => { if (g.gancho?.isValid) g.gancho.remove(); }, "gancho/rem");
  semQueda.set(p.id, agora() + 80);
  if (chegou) {
    seguro(() => {
      const d = V.norm({ x: g.alvo.x - p.location.x, y: 0, z: g.alvo.z - p.location.z });
      // pulinho final para passar da borda do telhado/plataforma
      p.applyKnockback({ x: d.x * (g.parede ? 0.45 : 0.1), z: d.z * (g.parede ? 0.45 : 0.1) }, g.parede ? 0.62 : 0.2);
      p.addEffect("slow_falling", 30, { amplifier: 0, showParticles: false });
    }, "gancho/final");
  }
}

function tickGanchos() {
  for (const [id, g] of ganchos) {
    const p = seguro(() => world.getEntity(id), "gancho/p");
    if (!p || !p.isValid) { ganchos.delete(id); seguro(() => g.gancho?.remove()); continue; }
    g.t++;
    const mao = { x: p.location.x, y: p.location.y + 0.6, z: p.location.z };
    const d = V.sub(g.alvo, mao);
    const dist = V.len(d);
    if (dist < 1.5) { soltarGancho(p, true); continue; }
    if (g.t > 80 || dist > 40 || (g.t > 4 && p.isSneaking) || maoItem(p)?.typeId !== I("gancho_staci")) { soltarGancho(p, false); continue; }
    const n = V.norm(d);
    // corda visível: pontos entre a mão e o gancho
    const passos = Math.min(28, Math.ceil(dist * 1.6));
    for (let i = 1; i <= passos; i++) particula(p.dimension, I("corda"), V.add(mao, V.mul(d, i / (passos + 1))));
    // tração: acelera suavemente até a velocidade máxima
    const forca = Math.min(1.0, 0.35 + g.t * 0.05);
    seguro(() => p.applyKnockback({ x: n.x * forca * 0.95, z: n.z * forca * 0.95 }, n.y * forca * 0.8 + 0.1), "gancho/puxar");
  }
}

// =====================================================================================================
// CHUPETA: equipada no slot da cabeça (aparece na boca). Agachar 2x rápido ativa o poder.
// =====================================================================================================
const agachou = new Map();   // id -> {antes:boolean, ultimo:number}

export function poderChupeta(p) {
  const cab = equipado(p, EquipmentSlot.Head)?.typeId;
  if (cab === I("chupeta_teleporte")) { viajar(p); return; }
  if (cab !== I("chupeta_especial")) {
    dizer(p, "§7Equipe a §bChupeta Especial Baby Corp§7 (slot do capacete) para usar o Modo Bebê Inocente.");
    return;
  }
  if (!recarga(p, "inocente", 20 * 30)) {
    barra(p, `§7Modo Bebê Inocente recarregando: ${Math.ceil(faltaRecarga(p, "inocente") / 20)}s`);
    return;
  }
  inocentes.set(p.id, agora() + 200);
  p.addTag("bb_inocente");
  p.addEffect("resistance", 200, { amplifier: 0, showParticles: false });
  som(p, "chefinho.bebe");
  titulo(p, "§d§lMODO BEBÊ INOCENTE", "§fQuem, eu? Sou só um bebezinho...");
  for (const e of p.dimension.getEntities({ location: p.location, maxDistance: 18, families: ["chefinho_inimigo"] })) seguro(() => e.triggerEvent("chefinho:acalmar"));
}

function tickChupeta() {
  const t = agora();
  for (const p of world.getAllPlayers()) {
    const s = agachou.get(p.id) ?? { antes: false, ultimo: -100 };
    const ag = p.isSneaking;
    if (ag && !s.antes) {
      if (t - s.ultimo <= 12 && String(equipado(p, EquipmentSlot.Head)?.typeId ?? "").startsWith(I("chupeta"))) {
        seguro(() => poderChupeta(p), "chupeta");
        s.ultimo = -100;
      } else s.ultimo = t;
    }
    s.antes = ag;
    agachou.set(p.id, s);
    const fim = inocentes.get(p.id);
    if (fim !== undefined) {
      if (t >= fim) {
        inocentes.delete(p.id);
        seguro(() => p.removeTag("bb_inocente"));
        barra(p, "§7O Modo Bebê Inocente acabou.");
      } else if (t % 10 === 0) particula(p.dimension, "minecraft:heart_particle", V.add(p.location, { x: 0, y: 1.1, z: 0 }));
    }
  }
}

// =====================================================================================================
// ARMAS E FERRAMENTAS (componente personalizado "chefinho:usar")
// =====================================================================================================
const bumerangues = [];
const zoom = new Set();
const luzes = new Map();

function lancar(p, proj, forca) {
  const dir = p.getViewDirection();
  const origem = V.add(p.getHeadLocation(), V.mul(dir, 0.7));
  const e = p.dimension.spawnEntity(I(proj), origem);
  const comp = e.getComponent("minecraft:projectile");
  if (comp) {
    comp.owner = p;
    comp.shoot(V.mul(dir, forca), { uncertainty: 0.5 });
  } else e.applyImpulse(V.mul(dir, forca));
  return e;
}

function onda(p, raio, dano) {
  particula(p.dimension, I("onda"), V.add(p.location, { x: 0, y: 0.6, z: 0 }));
  somEm(p.dimension, p.location, "chefinho.chocalho", 0.9);
  for (const e of p.dimension.getEntities({ location: p.location, maxDistance: raio, families: ["chefinho_inimigo"] })) {
    seguro(() => e.applyDamage(dano, { cause: EntityDamageCause.entityAttack, damagingEntity: p }));
    empurrar(e, p.location, 1.8, 0.45);
  }
}

function distrair(p, raio) {
  somEm(p.dimension, p.location, "chefinho.chocalho", 1.3);
  particula(p.dimension, I("estrela"), V.add(p.location, { x: 0, y: 1.2, z: 0 }));
  let adultos = 0;
  for (const e of p.dimension.getEntities({ location: p.location, maxDistance: raio, excludeTypes: ["minecraft:player"] })) {
    if (ehInimigo(e) || familia(e, "chefinho_npc")) {
      seguro(() => e.triggerEvent("chefinho:distrair"));
      if (familia(e, "chefinho_adulto")) {
        const novo = !e.hasTag("riu_" + p.name);
        // cada adulto conta uma vez na missão, mesmo que já tenha sorrido antes dela começar
        const contou = evento(p, "distrair", e.id);
        if (novo || contou) {
          adultos++;
          seguro(() => e.addTag("riu_" + p.name));
          particula(p.dimension, "minecraft:heart_particle", V.add(e.location, { x: 0, y: 2.1, z: 0 }));
        }
      }
    }
  }
  barra(p, adultos ? `§d${adultos} adulto(s) sorriram para você!` : "§7Todos por perto ficaram olhando para o chocalho.");
  if (adultos) mudarAmor(0.5 * adultos, undefined);
}

function construir(p) {
  const hit = seguro(() => p.getBlockFromViewDirection({ maxDistance: 6 }), "construir");
  if (!hit?.block) return;
  if (p.isSneaking) {
    if (hit.block.typeId === I("blocos_montar")) { hit.block.setType("minecraft:air"); som(p, "random.pop", 0.8); }
    else barra(p, "§7Agachado, a ferramenta só remove Blocos de Montar.");
    return;
  }
  const off = { Up: [0, 1, 0], Down: [0, -1, 0], North: [0, 0, -1], South: [0, 0, 1], East: [1, 0, 0], West: [-1, 0, 0] }[String(hit.face)] ?? [0, 1, 0];
  const b = p.dimension.getBlock({ x: hit.block.location.x + off[0], y: hit.block.location.y + off[1], z: hit.block.location.z + off[2] });
  if (b && b.isAir) { b.setType(I("blocos_montar")); som(p, "random.pop", 1.4); }
}

function binoculo(p) {
  if (zoom.has(p.id)) {
    zoom.delete(p.id);
    seguro(() => p.camera.setFov({ fov: 70, easeOptions: { easeTime: 0.2 } }), "zoom");
    system.runTimeout(() => seguro(() => aplicarCamera(p)), 6);
  } else {
    zoom.add(p.id);
    seguro(() => p.camera.setFov({ fov: 18, easeOptions: { easeTime: 0.25 } }), "zoom");
    som(p, "item.spyglass.use");
    barra(p, "§dZoom ligado §7— use de novo para desligar");
  }
}

const USOS = {
  mochila: (p, a) => colocarMochila(p, a.cor ?? 1),
  gancho: (p, a) => usarGancho(p, a.alcance ?? 24),
  lancar: (p, a) => {
    if (!recarga(p, "lancar_" + a.proj, a.espera ?? 10)) return;
    lancar(p, a.proj, a.forca ?? 1.5);
    somEm(p.dimension, p.location, a.proj === "bolha" ? "bubble.pop" : "random.bow", a.proj === "mamadeira_proj" ? 0.6 : 1.3);
  },
  onda: (p, a) => { if (recarga(p, "onda", 40)) onda(p, a.raio ?? 5, a.dano ?? 3); },
  bumerangue: (p) => {
    if (!recarga(p, "bumerangue", 24)) return;
    const e = lancar(p, "babador", 1.3);
    bumerangues.push({ e, dono: p.id, t: 0 });
    somEm(p.dimension, p.location, "random.bow", 0.7);
  },
  distrair: (p, a) => {
    if (!recarga(p, "distrair", 240)) { barra(p, `§7Chocalho recarregando: ${Math.ceil(faltaRecarga(p, "distrair") / 20)}s`); return; }
    distrair(p, a.raio ?? 10);
  },
  construir: (p) => construir(p),
  binoculo: (p) => { if (recarga(p, "binoculo", 6)) binoculo(p); },
  radio: (p) => menuRadio(p),
  manual: (p) => menuManual(p),
  teleporte: (p) => viajar(p),
};

export function registrarItens(reg) {
  reg.registerCustomComponent("chefinho:usar", {
    onUse: (ev, pr) => {
      const a = /** @type {any} */ (pr.params) ?? {};
      const fn = USOS[a.tipo];
      if (fn) seguro(() => fn(ev.source, a), "usar/" + a.tipo);
    },
  });
  reg.registerCustomComponent("chefinho:martelo", {
    onHitEntity: (ev, pr) => {
      const a = /** @type {any} */ (pr.params) ?? {};
      const p = ev.attackingEntity;
      const alvo = ev.hitEntity;
      seguro(() => {
        const dim = alvo.dimension;
        particula(dim, I("estrela"), V.add(alvo.location, { x: 0, y: 0.8, z: 0 }));
        somEm(dim, alvo.location, "chefinho.squeak", 0.9 + Math.random() * 0.3);
        for (const e of dim.getEntities({ location: alvo.location, maxDistance: a.raio ?? 2.5, families: ["chefinho_inimigo"] })) empurrar(e, p.location, a.empurrao ?? 1.6, 0.42);
        if (alvo.typeId === I("boneco_treino") && p.typeId === "minecraft:player") evento(p, "boneco");
      }, "martelo");
    },
  });
}

// =====================================================================================================
// EVENTOS GLOBAIS
// =====================================================================================================
function confete(dim, loc, dono) {
  particula(dim, I("confete"), loc);
  somEm(dim, loc, "firework.blast", 1.2);
  somEm(dim, loc, "firework.twinkle", 1.0);
  for (const e of dim.getEntities({ location: loc, maxDistance: 3.8, families: ["chefinho_inimigo"] })) {
    seguro(() => e.applyDamage(6, dono ? { cause: EntityDamageCause.entityAttack, damagingEntity: dono } : { cause: EntityDamageCause.magic }));
    empurrar(e, loc, 2.0, 0.6);
  }
}

export function iniciarItens() {
  world.afterEvents.itemCompleteUse.subscribe((ev) => seguro(() => aoBeber(ev.source, ev.itemStack.typeId), "beber"));

  // escudo dourado + imunidade de queda + bebê inocente
  world.beforeEvents.entityHurt.subscribe((ev) => {
    const alvo = ev.hurtEntity;
    if (alvo.typeId !== "minecraft:player") return;
    const t = system.currentTick;
    if (ev.damageSource.cause === EntityDamageCause.fall && (semQueda.get(alvo.id) ?? 0) > t) { ev.cancel = true; return; }
    const e = escudos.get(alvo.id);
    if (!e || e.pontos <= 0 || ev.damage <= 0) return;
    const absorvido = Math.min(e.pontos, Math.ceil(ev.damage));
    e.pontos -= absorvido;
    const resto = ev.damage - absorvido;
    if (resto <= 0) ev.cancel = true;
    else ev.damage = resto;
    system.run(() => seguro(() => {
      if (!alvo.isValid) return;
      pset(alvo, "escudo", e.pontos);
      somEm(alvo.dimension, alvo.location, "random.orb", 0.6, 0.5);
      if (e.pontos <= 0) { escudos.delete(alvo.id); barra(alvo, "§7Os corações dourados acabaram. Vida normal de novo."); }
    }, "escudo/pos"));
  });

  world.afterEvents.entityHitEntity.subscribe((ev) => {
    const a = ev.damagingEntity, h = ev.hitEntity;
    if (a.typeId !== "minecraft:player") return;
    seguro(() => {
      if (h.typeId === I("mochila")) guardarMochila(a, h);
      else if (h.typeId === I("carrinho")) {
        if (h.getComponent("minecraft:rideable")?.getRiders().length) return;
        h.remove();
        dar(a, I("carrinho_bebe"), 1);
        barra(a, "§bCarrinho guardado.");
      }
    }, "bater");
  });

  world.afterEvents.projectileHitEntity.subscribe((ev) => seguro(() => {
    const t = ev.projectile.typeId;
    const alvo = ev.getEntityHit()?.entity;
    if (t === I("ursinho")) confete(ev.dimension, ev.location, ev.source);
    if (alvo && t === I("flecha_espuma")) seguro(() => alvo.applyKnockback({ x: ev.hitVector.x * 2.2, z: ev.hitVector.z * 2.2 }, 0.5));
    if (alvo && alvo.typeId === I("boneco_treino") && ev.source?.typeId === "minecraft:player") {
      particula(ev.dimension, I("estrela"), ev.location);
      evento(ev.source, "alvo");
    }
  }, "proj/ent"));

  world.afterEvents.projectileHitBlock.subscribe((ev) => seguro(() => {
    const t = ev.projectile.typeId;
    if (t === I("ursinho")) confete(ev.dimension, ev.location, ev.source);
    const b = ev.getBlockHit()?.block;
    if (b && b.typeId === I("alvo") && t.startsWith(I("flecha")) && ev.source?.typeId === "minecraft:player") {
      particula(ev.dimension, I("estrela"), ev.location);
      somEm(ev.dimension, ev.location, "note.pling", 1.6);
      barra(ev.source, "§a§lNa mosca!");
      evento(ev.source, "alvo");
    }
    if (t === I("bolha")) somEm(ev.dimension, ev.location, "bubble.pop", 1.4, 0.6);
  }, "proj/bloco"));

  world.afterEvents.entityDie.subscribe((ev) => seguro(() => {
    const m = ev.deadEntity;
    if (m.typeId === "minecraft:player") { escudos.delete(m.id); pset(m, "escudo", 0); return; }
    const autor = ev.damageSource.damagingEntity;
    if (autor?.typeId === "minecraft:player" && ehInimigo(m)) {
      const s = secundaria(autor);
      s.ini = (s.ini ?? 0) + 1;
      if (s.ini === 20) { dar(autor, I("moeda"), 15); titulo(autor, "§6§lDefensor dos Bebês", "§f20 inimigos afastados: +15 moedas"); }
      salvarEstado(autor);
      mudarAmor(0.25, undefined);
    }
  }, "morte"));

  world.afterEvents.playerHotbarSelectedSlotChange.subscribe((ev) => seguro(() => {
    if (zoom.has(ev.player.id)) binoculo(ev.player);
  }, "hotbar"));

  system.runInterval(() => seguro(tickGanchos, "ganchos"), 1);
  system.runInterval(() => seguro(tickChupeta, "chupeta"), 2);

  // bumerangues: voltam para o dono
  system.runInterval(() => {
    for (let i = bumerangues.length - 1; i >= 0; i--) {
      const b = bumerangues[i];
      b.t += 2;
      const ok = seguro(() => {
        if (!b.e.isValid) return false;
        const dono = world.getEntity(b.dono);
        if (!dono || b.t > 70) { b.e.remove(); return false; }
        if (b.t >= 14) {
          const d = V.sub(V.add(dono.location, { x: 0, y: 0.6, z: 0 }), b.e.location);
          if (V.len(d) < 1.6) { b.e.remove(); som(dono, "random.pop", 1.2); return false; }
          b.e.clearVelocity();
          b.e.applyImpulse(V.mul(V.norm(d), 0.9));
        }
        return true;
      }, "bumerangue");
      if (!ok) bumerangues.splice(i, 1);
    }
  }, 2);

  // HUD do escudo, propriedade da mochila nas costas, lanterna
  system.runInterval(() => {
    const t = agora();
    for (const p of world.getAllPlayers()) {
      seguro(() => {
        const e = escudos.get(p.id);
        if (e) {
          if (t >= e.fim) { escudos.delete(p.id); pset(p, "escudo", 0); barra(p, "§7O efeito da Mamadeira Dourada terminou."); }
          else { hudEscudo(p, e); pset(p, "escudo_resta", e.fim - t); }
        }
        const cor = corMochilaNoInventario(p);
        if (p.getProperty("chefinho:mochila") !== cor) p.setProperty("chefinho:mochila", cor);
        // lanterna: luz que acompanha o bebê
        const antiga = luzes.get(p.id);
        const segura = maoItem(p)?.typeId === I("lanterna_bebe");
        const pos = { x: Math.floor(p.location.x), y: Math.floor(p.location.y + 0.5), z: Math.floor(p.location.z) };
        if (antiga && (!segura || antiga.x !== pos.x || antiga.y !== pos.y || antiga.z !== pos.z || antiga.d !== p.dimension.id)) {
          const b = world.getDimension(antiga.d).getBlock(antiga);
          if (b && b.typeId === "minecraft:light_block_15") b.setType("minecraft:air");
          luzes.delete(p.id);
        }
        if (segura && !luzes.has(p.id)) {
          const b = p.dimension.getBlock(pos);
          if (b && b.isAir) { b.setType("minecraft:light_block_15"); luzes.set(p.id, { ...pos, d: p.dimension.id }); }
        }
      }, "tick/jogador");
    }
  }, 10);

  world.beforeEvents.playerLeave.subscribe((ev) => {
    const id = ev.player.id;
    const luz = luzes.get(id);
    system.run(() => seguro(() => {
      ganchos.delete(id); zoom.delete(id); inocentes.delete(id); escudos.delete(id); luzes.delete(id);
      if (luz) {
        const b = world.getDimension(luz.d).getBlock(luz);
        if (b && b.typeId === "minecraft:light_block_15") b.setType("minecraft:air");
      }
    }, "sair"));
  });
}

/** Restaura o escudo salvo quando o jogador entra de novo no mundo. */
export function restaurarJogador(p) {
  const pts = Number(pget(p, "escudo", 0));
  const resta = Number(pget(p, "escudo_resta", 0));
  if (pts > 0 && resta > 0) escudos.set(p.id, { pontos: Math.min(ESCUDO_MAX, pts), fim: agora() + resta });
  seguro(() => p.removeTag("bb_inocente"));
}
