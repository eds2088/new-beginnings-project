// Viagens: Chapinha / Chupeta de Teletransporte / plataformas, elevadores da sede e Carrinho-Táxi.
import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { NS, OW, V, seguro, dizer, titulo, som, somEm, particula, pjson, psetJson, lugar, marcas, naBabyCorp, recarga } from "./util.js";
import { evento } from "./missoes.js";

const viajando = new Set();

function irPara(p, destino, olhar, depois) {
  if (viajando.has(p.id)) return;
  viajando.add(p.id);
  const dim = p.dimension;
  particula(dim, NS + "teleporte", V.add(p.location, { x: 0, y: 0.8, z: 0 }));
  somEm(dim, p.location, "chefinho.teleporte", 1.0);
  seguro(() => p.addEffect("slowness", 25, { amplifier: 6, showParticles: false }));
  system.runTimeout(() => {
    viajando.delete(p.id);
    seguro(() => {
      if (!p.isValid) return;
      p.teleport(destino, { dimension: OW(), facingLocation: olhar, checkForBlocks: false });
      system.runTimeout(() => seguro(() => {
        if (!p.isValid) return;
        particula(p.dimension, NS + "teleporte", V.add(p.location, { x: 0, y: 0.8, z: 0 }));
        som(p, "mob.shulker.teleport", 1.2);
        if (depois) depois();
      }), 8);
    }, "viagem");
  }, 22);
}

/** Chapinha Baby Corp / Chupeta de Teletransporte: vai para a Baby Corp, ou volta para onde estava. */
export function viajar(p) {
  if (!recarga(p, "viajar", 60)) return;
  if (naBabyCorp(p.location)) {
    const v = pjson(p, "volta", null) ?? lugar("spawn") ?? { x: 0.5, y: -60, z: 4.5 };
    irPara(p, v, undefined, () => titulo(p, "§a§lBAIRRO TEMPLETON", "§fDe volta ao mundo normal"));
  } else {
    if (p.dimension.id === "minecraft:overworld") psetJson(p, "volta", { x: p.location.x, y: p.location.y + 0.2, z: p.location.z });
    const c = lugar("babycorp_chegada") ?? { x: 2000.5, y: 151, z: 2040.5 };
    irPara(p, c, { x: c.x, y: c.y + 1, z: c.z - 20 }, () => {
      titulo(p, "§b§lBABY CORP", "§fBem-vindo à sede dos bebês");
      dizer(p, "§7Para voltar: use a Chapinha de novo ou pise numa §bPlataforma de Teletransporte§7.");
      evento(p, "babycorp");
    });
  }
}

// ------------------------------------------------------------ elevadores e táxi (menus por proximidade)
const dentro = new Map();   // jogador -> chave do ponto onde está parado

function menuElevador(p, andares, atual) {
  const nomes = ["Térreo — Recepção, Telão, Loja, Refeitório, Fábrica", "1º andar — Escritórios, Staci, Jimbo", "2º andar — Laboratórios, Segurança, Berçário", "3º andar — Presidência e sala do Chefinho"];
  const f = new ActionFormData().title("§lElevador da Baby Corp").body("Para qual andar?");
  for (const a of andares) f.button((a.i === atual ? "§8(você está aqui) " : "") + (nomes[a.i] ?? `Andar ${a.i}`));
  f.show(p).then((r) => {
    if (r.canceled || r.selection === undefined) return;
    const a = andares[r.selection];
    if (a.i === atual) return;
    seguro(() => {
      p.teleport(V.centro(a.m), { dimension: OW() });
      som(p, "random.door_open", 1.4);
      som(p, "note.pling", 1.2 + a.i * 0.15);
    }, "elevador");
  }).catch(() => {});
}

function menuTaxi(p, paradas, atual) {
  const f = new ActionFormData().title("§lCarrinho-Táxi").body("Transporte rápido entre as áreas do mundo. Para onde vamos?");
  for (const m of paradas) f.button((m === atual ? "§8(você está aqui) " : "") + (m.label ?? m.n));
  f.show(p).then((r) => {
    if (r.canceled || r.selection === undefined) return;
    const m = paradas[r.selection];
    if (m === atual) return;
    seguro(() => {
      p.teleport(V.centro(m), { dimension: OW() });
      som(p, "random.pop", 0.8);
      titulo(p, "§e" + (m.label ?? m.n), "§7Carrinho-Táxi");
    }, "taxi");
  }).catch(() => {});
}

export function iniciarViagem() {
  const andares = marcas("place").filter((m) => /^elevador_\d+$/.test(m.n)).map((m) => ({ m, i: Number(m.n.split("_")[1]) })).sort((a, b) => a.i - b.i);
  const paradas = marcas("taxi");
  const saida = marcas("region", "portais_saida")[0];
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) {
      seguro(() => {
        if (p.dimension.id !== "minecraft:overworld") return;
        let chave;
        for (const a of andares) if (V.dist(p.location, V.centro(a.m)) < 1.6) { chave = "e" + a.i; if (dentro.get(p.id) !== chave) menuElevador(p, andares, a.i); }
        for (const m of paradas) if (V.dist(p.location, V.centro(m)) < 1.8) { chave = "t" + m.n; if (dentro.get(p.id) !== chave) menuTaxi(p, paradas, m); }
        dentro.set(p.id, chave);
        // queda da nuvem: resgate automático
        if (naBabyCorp(p.location) && p.location.y < 120) {
          const c = lugar("babycorp_chegada");
          if (c) { p.teleport(c, { dimension: OW() }); dizer(p, "§bUm guarda da Baby Corp resgatou você da queda!"); }
        }
      }, "viagem/tick");
    }
  }, 10);
  return saida;
}

/** Plataforma de teletransporte (bloco chefinho:portal). */
export function pisouPortal(p) {
  if (p.typeId !== "minecraft:player") return;
  viajar(p);
}
