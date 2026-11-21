// Missões 1 (Ursinho), 2 (Fotos), 3 (Corrida), 6 (Filhotes) e 9 (Tesouro).
import { world, system } from "@minecraft/server";
import { NX, NB, OW, V, agora, seguro, dizer, barra, titulo, som, somEm, particula, dar, tem, maoItem, lugar, regiao, dentro, carregado, jogadores, tirarFoto, empurrar, wget, wset } from "./util.js";
import { DADOS } from "./dados.js";
import { ACOES, PROGRESSO, ativa, dados, salvar, concluir } from "./missoes.js";

const pontos = (n) => DADOS.pontos[n] ?? [];

// =====================================================================================================
// 1. O URSINHO FUJÃO
// =====================================================================================================
function ursosDe(p) {
  return seguro(() => OW().getEntities({ type: NX + "ursinho", tags: ["dono_" + p.id] }), "ursos") ?? [];
}
function soltarUrso(p) {
  const casa = lugar("ursinho_casa") ?? DADOS.lugares.ursinho_casa;
  if (!casa || !carregado(OW(), casa)) return false;
  if (ursosDe(p).length) return true;
  const u = OW().spawnEntity(NX + "ursinho", casa);
  u.addTag("dono_" + p.id);
  u.nameTag = "§6Ursinho Fujão";
  u.setDynamicProperty("casa", casa);
  return true;
}
ACOES[1] = {
  iniciar: (p) => { if (!soltarUrso(p)) dizer(p, "§7Vá até o Parque Infantil: o ursinho aparece quando você chegar."); },
  reiniciar: (p) => ursosDe(p).forEach((u) => u.remove()),
};
PROGRESSO[1] = (p) => `§f🧸 Batidas no ursinho: ${Math.min(dados(p, 1).hits ?? 0, 3)}/3`;

function bateuNoUrso(atacante, urso) {
  const dono = urso.getTags().find((t) => t.startsWith("dono_"))?.slice(5);
  const p = world.getAllPlayers().find((x) => x.id === dono) ?? atacante;
  if (!ativa(p, 1)) return;
  const d = dados(p, 1);
  d.hits = (d.hits ?? 0) + 1;
  salvar(p);
  somEm(urso.dimension, urso.location, "chefinho.squeak", 1.3);
  particula(urso.dimension, NB + "estrela", V.add(urso.location, { x: 0, y: 1, z: 0 }));
  if (d.hits >= 3) {
    particula(urso.dimension, NB + "confete", V.add(urso.location, { x: 0, y: 1, z: 0 }));
    urso.remove();
    titulo(p, "§6§lPEGUEI!", "§fO ursinho voltou a ser um brinquedo normal.");
    for (const o of jogadores()) if (o.id !== p.id && ativa(o, 1) && V.dist(o.location, p.location) < 15) concluir(o, 1);
    concluir(p, 1);
  } else {
    const falas = ["Hihihi! Não me pega!", "Ai! Cócegas não!"];
    barra(p, `§6🧸 "${falas[d.hits - 1]}" §f(${d.hits}/3)`);
    empurrar(urso, atacante.location, 2.2, 0.5);
  }
}

// =====================================================================================================
// 2. FOTOS PARA A MARSHA
// =====================================================================================================
const ALVOS = [
  { id: "chefinho", tipo: NB + "chefinho", nome: "Poderoso Chefinho", dica: "jardim da casa Templeton" },
  { id: "staci", tipo: NB + "staci", nome: "Staci", dica: "1º andar da Baby Corp" },
  { id: "jimbo", tipo: NB + "jimbo", nome: "Jimbo", dica: "1º andar da Baby Corp" },
  { id: "mega_fat", tipo: NB + "mega_fat", nome: "Mega Fat CEO Baby", dica: "3º andar da Baby Corp" },
  { id: "bootsy", tipo: NB + "bootsy", nome: "Bootsy Calico", dica: "Toca do Bootsy, Área de Aventuras" },
  { id: "leite", bloco: NB + "leite", nome: "Mamadeira Gigante", dica: "quintal da casa ou pátio da Baby Corp" },
];
ACOES[2] = { iniciar: (p) => { if (!tem(p, NX + "camera")) dar(p, NX + "camera", 1); } };
PROGRESSO[2] = (p) => {
  const f = dados(p, 2).fotos ?? [];
  return ALVOS.map((a) => (f.includes(a.id) ? `§2✔ ${a.nome}` : `§0☐ ${a.nome} §8(${a.dica})`)).join("\n");
};

export function usarCamera(p) {
  tirarFoto(p);
  som(p, "chefinhox.foto");
  if (!ativa(p, 2)) { barra(p, "§7Click! Que foto bonita."); return; }
  const d = dados(p, 2);
  d.fotos ??= [];
  let achou;
  const ents = seguro(() => p.getEntitiesFromViewDirection({ maxDistance: 28 }), "foto/ents") ?? [];
  for (const h of ents) {
    const a = ALVOS.find((x) => x.tipo === h.entity.typeId);
    if (a) { achou = a; break; }
  }
  if (!achou) {
    const b = seguro(() => p.getBlockFromViewDirection({ maxDistance: 40 }), "foto/bloco");
    if (b?.block && (b.block.typeId === NB + "leite" || ["minecraft:glass", "minecraft:white_stained_glass", "minecraft:light_blue_stained_glass"].includes(b.block.typeId))) {
      // vidro da mamadeira gigante: confere se há leite logo atrás
      const tem_leite = b.block.typeId === NB + "leite" || [1, 2, 3, 4].some((k) => {
        const dir = p.getViewDirection();
        const bl = p.dimension.getBlock(V.add(b.block.location, { x: Math.round(dir.x * k), y: Math.round(dir.y * k), z: Math.round(dir.z * k) }));
        return bl?.typeId === NB + "leite";
      });
      if (tem_leite) achou = ALVOS.find((x) => x.id === "leite");
    }
  }
  if (!achou) { barra(p, "§7Click! Mas não tem ninguém famoso nessa foto. Chegue mais perto e mire no personagem."); return; }
  if (d.fotos.includes(achou.id)) { barra(p, `§7Você já tem uma foto de §f${achou.nome}§7.`); return; }
  d.fotos.push(achou.id);
  salvar(p);
  titulo(p, "§d§l📸 FOTO!", `§f${achou.nome} (${d.fotos.length}/${ALVOS.length})`);
  som(p, "random.orb", 1.3);
  if (d.fotos.length >= ALVOS.length) {
    dizer(p, "§dMarsha Krinkle: §f\"Fotos PERFEITAS! A reportagem vai ao ar hoje no Canal 8!\"");
    concluir(p, 2);
  }
}

// =====================================================================================================
// 3. CORRIDA MALUCA
// =====================================================================================================
const LIMITE = 20 * 200;
const corridas = new Map();   // id -> {cp, inicio, contagem}
ACOES[3] = {
  iniciar: (p) => { if (!tem(p, NB + "carrinho_bebe")) dar(p, NB + "carrinho_bebe", 1); },
  reiniciar: (p) => corridas.delete(p.id),
};
PROGRESSO[3] = (p) => {
  const d = dados(p, 3);
  const c = corridas.get(p.id);
  return (c && c.inicio ? `§fCorrendo! Ponto ${c.cp}/${pontos("corrida").length - 1}` : "§fVá até a largada e fique parado.") + (d.melhor ? `\n§8Melhor tempo: ${d.melhor}s` : "");
};

let qC = 0;
function tickCorrida() {
  qC += 2;
  const cps = pontos("corrida");
  if (!cps.length) return;
  const largada = cps[0];
  for (const p of jogadores()) {
    if (!ativa(p, 3)) { corridas.delete(p.id); continue; }
    let c = corridas.get(p.id);
    const loc = p.location;
    if (!c) {
      if (V.distXZ(loc, largada) < 3 && Math.abs(loc.y - largada.y) < 3) { corridas.set(p.id, { cp: 1, inicio: 0, contagem: agora() }); som(p, "note.pling", 0.8); }
      else if (V.distXZ(loc, largada) < 40 && qC % 20 === 0) particula(p.dimension, NB + "dourado", V.add(largada, { x: 0, y: 0.5, z: 0 }));
      continue;
    }
    if (!c.inicio) {
      const t = agora() - c.contagem;
      if (V.distXZ(loc, largada) > 5) { corridas.delete(p.id); barra(p, "§7Largada cancelada: fique na largada até o JÁ!"); continue; }
      const n = 3 - Math.floor(t / 20);
      if (t % 20 === 0) {
        if (n > 0) { titulo(p, `§e§l${n}`, "§fPrepare-se...", 14); som(p, "note.pling", 0.9); }
        else { titulo(p, "§a§lJÁ!", "§fPasse pelos pontos dourados!", 20); som(p, "note.pling", 1.6); c.inicio = agora(); }
      }
      continue;
    }
    const decorrido = agora() - c.inicio;
    if (decorrido > LIMITE) {
      corridas.delete(p.id);
      titulo(p, "§c§lTEMPO ESGOTADO", "§fVolte para a largada e tente de novo!");
      som(p, "note.bass", 0.6);
      continue;
    }
    const alvo = cps[c.cp];
    if (qC % 6 === 0) {
      for (let h = 0; h < 4; h++) particula(p.dimension, NB + "dourado", V.add(alvo, { x: 0, y: 0.4 + h * 1.2, z: 0 }));
    }
    const dist = Math.round(V.distXZ(loc, alvo));
    const resta = Math.ceil((LIMITE - decorrido) / 20);
    barra(p, `§e🏁 Ponto ${c.cp}/${cps.length - 1} §f— ${dist} blocos §7| ⏱ ${Math.floor(resta / 60)}:${String(resta % 60).padStart(2, "0")}`);
    if (V.distXZ(loc, alvo) < 3.6) {
      som(p, "random.orb", 1 + c.cp * 0.08);
      particula(p.dimension, NB + "estrela", V.add(alvo, { x: 0, y: 1, z: 0 }));
      c.cp++;
      if (c.cp >= cps.length) {
        const seg = Math.round(decorrido / 2) / 10;
        corridas.delete(p.id);
        const d = dados(p, 3);
        if (!d.melhor || seg < d.melhor) d.melhor = seg;
        salvar(p);
        dizer(p, `§e🏁 Você completou a corrida em §f${seg}s§e!`);
        concluir(p, 3);
      }
    }
  }
}

// =====================================================================================================
// 6. FILHOTES PERDIDOS
// =====================================================================================================
function filhotesDe(p, salvos) {
  const o = { type: NX + "filhote_perdido", tags: ["dono_" + p.id] };
  if (salvos !== undefined) o[salvos ? "tags" : "excludeTags"] = salvos ? ["dono_" + p.id, "salvo"] : ["salvo"];
  return seguro(() => OW().getEntities(o), "filhotes") ?? [];
}
function soltarFilhotes(p) {
  const d = dados(p, 6);
  const pts = pontos("filhotes");
  const faltam = 5 - (d.salvos ?? 0) - filhotesDe(p, false).length;
  if (faltam <= 0) return true;
  if (!pts.length || !pts.every((x) => carregado(OW(), x))) return false;
  for (let i = 0; i < faltam; i++) {
    const e = OW().spawnEntity(NX + "filhote_perdido", V.centro(pts[i % pts.length]));
    e.addTag("dono_" + p.id);
    e.triggerEvent("chefinhox:v" + (i % 2));
    e.nameTag = "§aFilhote Perdido";
  }
  return true;
}
ACOES[6] = {
  iniciar: (p) => {
    if (!tem(p, "minecraft:bone")) dar(p, "minecraft:bone", 4);
    if (!soltarFilhotes(p)) dizer(p, "§7Vá até o Abrigo de Filhotes: os filhotinhos aparecem na floresta perto dele.");
    else dizer(p, "§aDona Rosa: §f\"Os filhotinhos estão na floresta ao sul daqui. Segure o osso que eles te seguem!\"");
  },
  reiniciar: (p) => filhotesDe(p).forEach((e) => e.remove()),
};
PROGRESSO[6] = (p) => `§f🐶 Filhotes no abrigo: ${dados(p, 6).salvos ?? 0}/5`;

let qF = 0;
function tickFilhotes() {
  qF += 10;
  const curral = regiao("abrigo_curral");
  for (const p of jogadores()) {
    if (!ativa(p, 6)) continue;
    const d = dados(p, 6);
    if (qF % 100 === 0 && V.distXZ(p.location, pontos("filhotes")[0] ?? p.location) < 90) soltarFilhotes(p);
    for (const e of filhotesDe(p, false)) {
      if (curral && dentro(curral, e.location)) {
        e.addTag("salvo");
        e.triggerEvent("chefinhox:em_casa");
        e.nameTag = "§aFilhote Feliz";
        d.salvos = (d.salvos ?? 0) + 1;
        salvar(p);
        particula(e.dimension, "minecraft:heart_particle", V.add(e.location, { x: 0, y: 0.8, z: 0 }));
        somEm(e.dimension, e.location, "mob.wolf.bark", 1.4);
        titulo(p, "§a🐶 Filhote salvo!", `§f${d.salvos}/5`);
        if (d.salvos >= 5) {
          dizer(p, "§aDona Rosa: §f\"Todos os filhotinhos em casa! Obrigada, bebê herói!\"");
          concluir(p, 6);
        }
      }
    }
  }
}

// =====================================================================================================
// 9. CAÇA AO TESOURO
// =====================================================================================================
ACOES[9] = { iniciar: (p) => { if (!tem(p, NX + "detector")) dar(p, NX + "detector", 1); } };
PROGRESSO[9] = (p) => `§f💰 Baús abertos: ${(dados(p, 9).abertos ?? []).length}/${pontos("tesouros").length}`;

function colocarTesouros() {
  const feitos = String(wget("tesouros", "")).split(",").filter((x) => x !== "");
  pontos("tesouros").forEach((t, i) => {
    if (feitos.includes(String(i))) return;
    if (!jogadores().some((p) => V.distXZ(p.location, t) < 48)) return;
    seguro(() => {
      // enterrado: fica embaixo da grama (é preciso cavar 1 bloco)
      const b = OW().getBlock({ x: t.x, y: t.y - 2, z: t.z });
      if (!b) return;
      b.setType(NX + "tesouro");
      feitos.push(String(i));
      wset("tesouros", feitos.join(","));
    }, "tesouro/colocar");
  });
}
const DIRS = ["Leste ➡", "Sudeste ↘", "Sul ⬇", "Sudoeste ↙", "Oeste ⬅", "Noroeste ↖", "Norte ⬆", "Nordeste ↗"];
let qD = 0;
function tickDetector() {
  qD += 2;
  for (const p of jogadores()) {
    if (maoItem(p)?.typeId !== NX + "detector") continue;
    const abertos = dados(p, 9).abertos ?? [];
    const pts = pontos("tesouros").map((t, i) => ({ t, i })).filter((x) => !abertos.includes(x.i));
    if (!pts.length) { barra(p, "§6Todos os tesouros já foram encontrados!"); continue; }
    pts.sort((a, b) => V.distXZ(p.location, a.t) - V.distXZ(p.location, b.t));
    const alvo = pts[0].t;
    const dist = V.distXZ(p.location, alvo);
    const ang = Math.atan2(alvo.z - p.location.z, alvo.x - p.location.x);
    const dir = DIRS[(Math.round(ang / (Math.PI / 4)) + 8) % 8];
    let txt, ritmo, pitch;
    if (dist < 2.2) { txt = "§a§l⬇ CAVE AQUI! ⬇ §r§f(quebre a grama e toque no baú)"; ritmo = 4; pitch = 2.0; particula(p.dimension, NB + "dourado", { x: alvo.x + 0.5, y: alvo.y + 0.2, z: alvo.z + 0.5 }); }
    else if (dist < 8) { txt = "§c§l🔥 MUITO QUENTE!"; ritmo = 6; pitch = 1.7; }
    else if (dist < 20) { txt = "§6🔥 Quente"; ritmo = 10; pitch = 1.4; }
    else if (dist < 45) { txt = "§e🌤 Morno"; ritmo = 20; pitch = 1.1; }
    else { txt = "§b❄ Frio"; ritmo = 40; pitch = 0.8; }
    barra(p, `${txt} §7| direção: §f${dir} §7| ${Math.round(dist)} blocos`);
    if (qD % ritmo === 0) som(p, "note.pling", pitch, 0.6);
  }
}

export function abrirTesouro(p, bloco) {
  const pts = pontos("tesouros");
  const i = pts.findIndex((t) => t.x === bloco.location.x && t.z === bloco.location.z);
  if (i < 0) return;
  if (!ativa(p, 9)) { barra(p, "§7Um baú de pirata! Comece a Missão Extra 9 no Relógio para abrir."); return; }
  const d = dados(p, 9);
  d.abertos ??= [];
  if (d.abertos.includes(i)) { barra(p, "§7Você já abriu este tesouro."); return; }
  d.abertos.push(i);
  salvar(p);
  const loot = [[NB + "moeda", 8], [NX + "mamadeira_arcoiris", 1]];
  if (i % 2 === 0) loot.push([NB + "chupeta_dourada", 1]);
  else loot.push(["minecraft:gold_ingot", 3]);
  for (const [it, n] of loot) dar(p, String(it), Number(n));
  somEm(bloco.dimension, bloco.location, "random.chestopen", 1.0);
  particula(bloco.dimension, NB + "dourado", V.add(bloco.location, { x: 0.5, y: 1, z: 0.5 }));
  titulo(p, "§6§l💰 TESOURO!", `§f${d.abertos.length}/${pts.length} baús`);
  if (d.abertos.length >= pts.length) {
    dizer(p, "§6Bebê Pirata: §f\"Arrr! Você achou todos os meus tesouros!\"");
    concluir(p, 9);
  }
}

// =====================================================================================================
export function iniciarSimples() {
  world.afterEvents.entityHitEntity.subscribe((ev) => seguro(() => {
    if (ev.hitEntity.typeId === NX + "ursinho" && ev.damagingEntity.typeId === "minecraft:player") bateuNoUrso(ev.damagingEntity, ev.hitEntity);
  }, "urso/bater"));
  system.runInterval(() => seguro(tickCorrida, "corrida"), 2);
  system.runInterval(() => seguro(tickFilhotes, "filhotes"), 10);
  system.runInterval(() => seguro(tickDetector, "detector"), 2);
  system.runInterval(() => seguro(colocarTesouros, "tesouros"), 40);
  system.runInterval(() => seguro(() => {
    for (const p of jogadores()) {
      if (ativa(p, 1) && V.distXZ(p.location, lugar("ursinho_casa") ?? DADOS.lugares.ursinho_casa) < 60) soltarUrso(p);
    }
    // ursinho e filhotes não vão longe demais
    for (const u of OW().getEntities({ type: NX + "ursinho" })) {
      const casa = /** @type {any} */ (u.getDynamicProperty("casa"));
      if (casa && V.distXZ(u.location, casa) > 26) u.teleport(casa, { dimension: OW() });
    }
  }, "urso/tick"), 40);
}
