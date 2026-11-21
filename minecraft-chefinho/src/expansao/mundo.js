// Coloca as construções novas no mundo existente, cria os personagens e liga itens e blocos às missões.
import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { NX, NB, OW, V, seguro, dizer, barra, titulo, som, particula, wget, wset, MARCAS, carregado, jogadores, recarga, familia, equipado } from "./util.js";
import { DADOS } from "./dados.js";
import { menuMissoes, ativa, feita, MISSOES } from "./missoes.js";
import { usarCamera, abrirTesouro } from "./simples.js";
import { SUSPEITOS, conversarSuspeito, examinarProva } from "./desafios.js";

// ---------------------------------------------------------------- construções (blocos .mcstructure)
const colocadas = new Set(String(wget("tiles", "")).split(",").filter((s) => s !== "").map(Number));
const carregando = new Set();
function colocar(i) {
  const t = DADOS.tiles[i];
  const ok = seguro(() => { world.structureManager.place(t.s, OW(), { x: t.o[0], y: t.o[1], z: t.o[2] }); return true; }, "estrutura " + t.s);
  if (ok) {
    colocadas.add(i);
    wset("tiles", [...colocadas].join(","));
    console.warn(`[Missões Extras] construção colocada: ${t.s}`);
  }
  return ok;
}
function tickConstrucoes() {
  const dim = OW();
  const ps = jogadores();
  DADOS.tiles.forEach((t, i) => {
    if (colocadas.has(i) || carregando.has(i)) return;
    const c = { x: t.o[0] + t.t[0] / 2, y: t.o[1], z: t.o[2] + t.t[2] / 2 };
    if (!ps.some((p) => V.distXZ(p.location, c) < 110)) return;
    const cantos = [[0, 0], [t.t[0] - 1, 0], [0, t.t[2] - 1], [t.t[0] - 1, t.t[2] - 1]].map(([dx, dz]) => ({ x: t.o[0] + dx, y: t.o[1], z: t.o[2] + dz }));
    if (cantos.every((k) => carregado(dim, k))) { colocar(i); return; }
    // parte do bloco de construção está longe demais para estar carregada: carrega a área inteira antes de colar
    if (carregando.size) return;
    const id = "chefinhox_obra_" + i;
    const area = { dimension: dim, from: { x: t.o[0], y: t.o[1], z: t.o[2] }, to: { x: t.o[0] + t.t[0] - 1, y: t.o[1], z: t.o[2] + t.t[2] - 1 } };
    const tm = world.tickingAreaManager;
    if (tm.hasTickingArea(id)) seguro(() => tm.removeTickingArea(id), "obra/limpar");
    if (!seguro(() => tm.hasCapacity(area), "obra/capacidade")) return;
    carregando.add(i);
    seguro(() => tm.createTickingArea(id, area).then(() => {
      system.run(() => { seguro(() => colocar(i), "obra/colar"); seguro(() => tm.removeTickingArea(id), "obra/remover"); carregando.delete(i); });
    }).catch(() => { carregando.delete(i); seguro(() => tm.removeTickingArea(id), "obra/remover"); }), "obra/carregar");
    if (!carregando.has(i)) return;
    system.runTimeout(() => { if (carregando.has(i) && !colocadas.has(i)) { carregando.delete(i); seguro(() => tm.removeTickingArea(id), "obra/expirou"); } }, 20 * 30);
  });
}
export const tudoConstruido = () => colocadas.size >= DADOS.tiles.length;

// ---------------------------------------------------------------- personagens e placas
const NPC = {
  tina: { tipo: NX + "tina", nome: "§bTina Templeton\n§7Missões Extras" },
  cuidadora: { tipo: NX + "adulto_npc", variante: 0, nome: "§aDona Rosa\n§7Abrigo de Filhotes" },
};
for (const [k, s] of Object.entries(SUSPEITOS)) NPC[k] = { tipo: NX + "bebe_npc", variante: s.variante, nome: `§e${s.nome}\n§7Suspeito` };

const criados = new Set(String(wget("criados", "")).split(",").filter((s) => s !== "").map(Number));
function tileDe(m) {
  return DADOS.tiles.findIndex((t) => m.x >= t.o[0] && m.x < t.o[0] + t.t[0] && m.z >= t.o[2] && m.z < t.o[2] + t.t[2] && m.y >= t.o[1] && m.y < t.o[1] + t.t[1]);
}
function tickCriacao() {
  const dim = OW();
  const ps = jogadores();
  let n = 0;
  MARCAS.forEach((m, i) => {
    if (n >= 4 || criados.has(i) || !(m.k === "npc" || m.k === "text")) return;
    const ti = tileDe(m);
    if (ti >= 0 && !colocadas.has(ti)) return;
    if (!ps.some((p) => V.distXZ(p.location, m) < 56 && Math.abs(p.location.y - m.y) < 60)) return;
    if (!carregado(dim, m)) return;
    const ok = seguro(() => {
      if (m.k === "text") {
        const e = dim.spawnEntity(NX + "texto", V.add(V.centro(m), { x: 0, y: 0.4, z: 0 }));
        e.nameTag = String(m.text ?? "");
      } else {
        const d = NPC[m.n];
        if (!d) return true;
        const e = dim.spawnEntity(d.tipo, V.centro(m), { initialRotation: m.yaw ?? 180 });
        if (d.variante) e.triggerEvent("chefinhox:v" + d.variante);
        if ((m.wander ?? 0) > 0) e.triggerEvent("chefinhox:anda");
        e.nameTag = d.nome;
        e.addTag("papel_" + m.n);
        e.setDynamicProperty("casa", V.centro(m));
        e.setDynamicProperty("raio", m.wander ?? 0);
      }
      return true;
    }, "criar " + m.n);
    if (ok) { criados.add(i); n++; wset("criados", [...criados].join(",")); }
  });
  // coleira: personagens não andam para longe
  for (const e of dim.getEntities({ families: ["chefinhox_npc"] })) seguro(() => {
    const casa = /** @type {any} */ (e.getDynamicProperty("casa"));
    if (casa && V.dist(e.location, casa) > Number(e.getDynamicProperty("raio") ?? 0) + 4) e.teleport(casa, { dimension: dim });
  }, "coleira");
}

// ---------------------------------------------------------------- conversa
function falarComTina(p) {
  const n = MISSOES.filter((m) => feita(p, m.id)).length;
  const saud = n === 0 ? "§bTina: §f\"Oi, agente! Eu sou a Tina, agente especial da Baby Corp. Vocês salvaram a empresa, mas o Francis Francis está tramando algo GIGANTE. Tenho 10 missões novas para vocês!\""
    : n === 10 ? "§bTina: §f\"Você é uma LENDA da Baby Corp! Pode jogar qualquer missão de novo quando quiser.\""
      : `§bTina: §f"Bom trabalho, agente! Você já fez ${n} de 10 missões."`;
  menuMissoes(p, saud);
}

function conversar(p, e) {
  const papel = e.getTags().find((t) => t.startsWith("papel_"))?.slice(6);
  if (papel === "tina") return falarComTina(p);
  if (papel === "cuidadora") {
    const txt = ativa(p, 6) ? "Os filhotinhos perdidos estão na floresta ao sul daqui! Segure um osso na mão e eles seguem você até o cercado." :
      feita(p, 6) ? "Os filhotinhos estão felizes e brincando. Obrigada, bebê herói!" : "Bem-vindo ao Abrigo de Filhotes! A Tina está procurando ajuda para uma missão aqui (Missão Extra 6).";
    new ActionFormData().title("§lDona Rosa").body(txt).button("Tchau").show(p).catch(() => {});
    return;
  }
  if (papel && SUSPEITOS[papel]) return conversarSuspeito(p, papel);
}

// ---------------------------------------------------------------- itens e blocos
function beberArcoIris(p) {
  p.addEffect("speed", 600, { amplifier: 1, showParticles: true });
  p.addEffect("jump_boost", 600, { amplifier: 1, showParticles: true });
  p.addEffect("night_vision", 600, { amplifier: 0, showParticles: false });
  for (let i = 0; i < 3; i++) system.runTimeout(() => seguro(() => particula(p.dimension, NB + "confete", V.add(p.location, { x: 0, y: 1.5, z: 0 }))), i * 10);
  titulo(p, "§c§lA§6§lR§e§lC§a§lO§b§l-§9§lÍ§d§lR§c§lI§6§lS", "§fVelocidade, pulo e brilho!", 30);
}

export function registrarComponentes(itens, blocos) {
  itens.registerCustomComponent("chefinhox:usar", {
    onUse: (ev, pr) => {
      const a = /** @type {any} */ (pr.params) ?? {};
      const p = ev.source;
      if (!recarga(p, "usar_" + a.tipo, 8)) return;
      seguro(() => {
        if (a.tipo === "relogio") menuMissoes(p);
        else if (a.tipo === "camera") usarCamera(p);
      }, "usar " + a.tipo);
    },
  });
  blocos.registerCustomComponent("chefinhox:interagir", {
    onPlayerInteract: (ev, pr) => {
      const a = /** @type {any} */ (pr.params) ?? {};
      const p = ev.player;
      if (!p || !recarga(p, "bloco", 6)) return;
      seguro(() => {
        if (a.tipo === "tesouro") abrirTesouro(p, ev.block);
        else if (a.tipo === "prova") examinarProva(p, ev.block);
      }, "bloco " + a.tipo);
    },
  });
}

export function iniciarMundo() {
  world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
    const alvo = ev.target, p = ev.player;
    if (!alvo.typeId.startsWith(NX)) return;
    system.run(() => seguro(() => {
      if (!alvo.isValid || !p.isValid || !familia(alvo, "chefinhox_npc")) return;
      if (!recarga(p, "conversa", 12)) return;
      conversar(p, alvo);
    }, "conversar"));
  });
  world.afterEvents.itemCompleteUse.subscribe((ev) => seguro(() => { if (ev.itemStack.typeId === NX + "mamadeira_arcoiris") beberArcoIris(ev.source); }, "arcoiris"));
  system.runInterval(() => seguro(tickConstrucoes, "construcoes"), 40);
  system.runInterval(() => seguro(tickCriacao, "criacao"), 40);
  // óculos de espião: visão noturna enquanto estiver no rosto
  system.runInterval(() => {
    for (const p of jogadores()) seguro(() => {
      if (equipado(p, "Head")?.typeId === NX + "oculos_espiao") p.addEffect("night_vision", 260, { amplifier: 0, showParticles: false });
    }, "oculos");
  }, 100);
  system.afterEvents.scriptEventReceive.subscribe((ev) => seguro(() => {
    if (ev.id === "chefinhox:reconstruir") { colocadas.clear(); wset("tiles", ""); dizer(/** @type {any} */ (ev.sourceEntity) ?? world.getAllPlayers()[0], "§eAs construções das Missões Extras serão recolocadas ao chegar perto."); }
    else if (ev.id === "chefinhox:reset_npcs") {
      for (const e of OW().getEntities({ families: ["chefinhox_npc"] })) e.remove();
      for (const e of OW().getEntities({ type: NX + "texto" })) e.remove();
      criados.clear(); wset("criados", "");
    }
  }, "scriptevent"));
}
export { barra, som, titulo };
