// Missão 10: o chefão final — Robô Gigante do Francis.
import { world, system, EntityDamageCause } from "@minecraft/server";
import { NX, NB, OW, V, agora, seguro, dizer, barra, titulo, som, somEm, particula, lugar, regiao, dentro, jogadores, empurrar, tem } from "./util.js";
import { ACOES, PROGRESSO, ativa, concluir, liberada } from "./missoes.js";

const VIDA = 260;
const luta = { robo: null, fase: 0, escudo: false, geradores: [], contagem: 0, vazio: 0, ultimaOnda: 0, ultimosFilhotes: 0, nasceu: 0, bloqueada: false };
export const estadoLuta = () => ({ ativa: !!luta.robo, fase: luta.fase, escudo: luta.escudo });

PROGRESSO[10] = () => (luta.robo ? `§cLuta em andamento! Fase ${luta.fase}/3${luta.escudo ? " — ESCUDO LIGADO: destrua os geradores!" : ""}` : "§fEntre na Arena do Robô para começar a luta.");
ACOES[10] = {
  iniciar: (p) => { if (!liberada(p, 10)) dizer(p, "§cVocê precisa do Chip do Robô (Missão Extra 7)."); },
};

function noArena(p) { return dentro(regiao("arena"), p.location); }
function lutadores() { return jogadores().filter((p) => noArena(p)); }

function limpar() {
  for (const e of OW().getEntities({ tags: ["luta_robo"] })) seguro(() => e.remove());
  luta.robo = null; luta.fase = 0; luta.escudo = false; luta.geradores = []; luta.contagem = 0;
}

function comecar() {
  // tenta no ponto do robô e, se não der, no centro da arena
  let r;
  for (const nome of ["robo_spawn", "arena_centro"]) {
    const sp = lugar(nome);
    if (!sp) continue;
    r = seguro(() => OW().spawnEntity(NX + "robo", sp), "robo/spawn " + nome);
    if (r) break;
  }
  if (!r) { avisar("§cO robô não conseguiu aparecer. Saiam da arena e entrem de novo."); luta.contagem = -10; return; }
  r.addTag("luta_robo");
  r.nameTag = "§c§lRobô Gigante do Francis";
  luta.robo = r; luta.fase = 1; luta.escudo = false; luta.ultimaOnda = agora(); luta.ultimosFilhotes = agora(); luta.vazio = 0; luta.nasceu = agora();
  for (const p of lutadores()) { titulo(p, "§c§lROBÔ GIGANTE!", "§fDerrote o robô do Francis Francis!", 60); som(p, "mob.warden.sonic_boom", 0.7, 0.6); }
}

function avisar(t) { for (const p of lutadores()) dizer(p, t); }

function ondaDeChoque(r) {
  const c = r.location;
  somEm(r.dimension, c, "mace.smash_ground", 0.6);
  somEm(r.dimension, c, "wind_charge.burst", 0.7);
  for (let a = 0; a < 360; a += 20) {
    for (const raio of [2, 4, 6]) particula(r.dimension, NB + "onda", { x: c.x + Math.cos(a * Math.PI / 180) * raio, y: c.y + 0.3, z: c.z + Math.sin(a * Math.PI / 180) * raio });
  }
  for (const p of lutadores()) {
    const d = V.distXZ(p.location, c);
    if (d < 6.5) {
      empurrar(p, c, 1.6, 0.55);
      seguro(() => p.applyDamage(3, { cause: EntityDamageCause.entityAttack, damagingEntity: r }), "onda/dano");
    }
  }
}

function ligarEscudo() {
  luta.escudo = true;
  luta.geradores = [];
  for (const n of [1, 2, 3]) {
    const g = lugar("gerador_" + n);
    if (!g) continue;
    const e = OW().spawnEntity(NX + "gerador", g);
    e.addTag("luta_robo");
    e.nameTag = "§cGerador do Escudo";
    luta.geradores.push(e);
  }
  for (const p of lutadores()) { titulo(p, "§b§lESCUDO LIGADO!", "§fDestrua os 3 geradores vermelhos!", 50); som(p, "beacon.activate", 0.6); }
}

function tick() {
  const arena = regiao("arena");
  if (!arena) return;
  const ps = lutadores();
  if (!luta.robo) {
    if (luta.bloqueada) { if (!ps.length) luta.bloqueada = false; return; }
    const pronto = ps.filter((p) => ativa(p, 10) && (liberada(p, 10)));
    if (!pronto.length) { luta.contagem = 0; return; }
    luta.contagem++;
    const n = 5 - luta.contagem;
    if (n > 0) for (const p of ps) { titulo(p, `§c§l${n}`, "§fO chão está tremendo...", 16); som(p, "note.bass", 0.5); }
    else comecar();
    return;
  }
  const r = luta.robo;
  if (!r.isValid) {
    const sumiuLogo = agora() - (luta.nasceu ?? 0) < 20 * 4;
    limpar();
    if (sumiuLogo) {
      // o jogo apagou o robô assim que ele apareceu: espera os jogadores saírem da arena antes de tentar de novo
      luta.bloqueada = true;
      avisar("§cO robô sumiu assim que apareceu! §fSe o mundo estiver no modo §lPacífico§r§f, mude a dificuldade para §lFácil§r§f (Configurações → Dificuldade), todos saiam da arena e entrem de novo.");
    }
    return;
  }
  if (!ps.length) {
    luta.vazio++;
    if (luta.vazio >= 30) { limpar(); }
    return;
  }
  luta.vazio = 0;
  if (!dentro(arena, r.location)) seguro(() => r.teleport(lugar("robo_spawn") ?? r.location, { dimension: OW() }), "robo/volta");
  const hp = r.getComponent("minecraft:health");
  const frac = hp ? hp.currentValue / hp.effectiveMax : 1;
  if (luta.fase === 1 && frac <= 0.6) { luta.fase = 2; ligarEscudo(); }
  if (luta.fase === 2 && luta.escudo) {
    luta.geradores = luta.geradores.filter((g) => g.isValid);
    if (!luta.geradores.length) {
      luta.escudo = false;
      seguro(() => r.addEffect("slowness", 100, { amplifier: 4, showParticles: true }));
      for (const p of lutadores()) { titulo(p, "§a§lESCUDO DESLIGADO!", "§fAtaque agora! O robô está tonto!", 40); som(p, "random.anvil_land", 0.8); }
    } else for (const p of ps) barra(p, `§bEscudo ligado! Geradores restantes: §f${luta.geradores.length}`);
    particula(r.dimension, NB + "teleporte", V.add(r.location, { x: 0, y: 2, z: 0 }));
  }
  if (luta.fase === 2 && !luta.escudo && frac <= 0.3) {
    luta.fase = 3;
    seguro(() => r.addEffect("speed", 99999, { amplifier: 0, showParticles: false }));
    for (const p of ps) { titulo(p, "§4§lO ROBÔ FICOU BRAVO!", "§fCuidado com os filhotes robóticos!", 40); }
  }
  const espera = luta.fase === 3 ? 20 * 6 : 20 * 8;
  if (agora() - luta.ultimaOnda > espera) { luta.ultimaOnda = agora(); avisarEOnda(r); }
  if (luta.fase === 3 && agora() - luta.ultimosFilhotes > 20 * 14) {
    luta.ultimosFilhotes = agora();
    const vivos = OW().getEntities({ type: NB + "filhote", tags: ["luta_robo"] }).length;
    for (let i = 0; i < Math.min(2, 6 - vivos); i++) {
      seguro(() => { const f = OW().spawnEntity(NB + "filhote", V.add(r.location, { x: (i ? 2 : -2), y: 0, z: 2 })); f.addTag("luta_robo"); }, "robo/filhote");
    }
  }
}

function avisarEOnda(r) {
  for (const p of lutadores()) barra(p, "§c⚠ O robô vai pular! Afaste-se!");
  particula(r.dimension, NB + "onda", V.add(r.location, { x: 0, y: 0.3, z: 0 }));
  seguro(() => r.applyKnockback({ x: 0, z: 0 }, 0.8), "robo/pulo");
  system.runTimeout(() => seguro(() => { if (r.isValid) ondaDeChoque(r); }, "onda"), 24);
}

export function iniciarRobo() {
  system.runInterval(() => seguro(tick, "robo"), 20);
  world.beforeEvents.entityHurt.subscribe((ev) => {
    if (ev.hurtEntity.typeId !== NX + "robo" || !luta.escudo) return;
    ev.cancel = true;
    const atacante = ev.damageSource.damagingEntity;
    system.run(() => seguro(() => {
      somEm(ev.hurtEntity.dimension, ev.hurtEntity.location, "random.anvil_land", 1.6, 0.4);
      if (atacante?.typeId === "minecraft:player") barra(/** @type {any} */ (atacante), "§bO escudo bloqueou! Destrua os geradores primeiro.");
    }, "escudo"));
  });
  world.afterEvents.entityDie.subscribe((ev) => seguro(() => {
    const m = ev.deadEntity;
    if (m.typeId === NX + "gerador") {
      particula(m.dimension, NB + "confete", V.add(m.location, { x: 0, y: 1, z: 0 }));
      somEm(m.dimension, m.location, "random.explode", 1.4, 0.6);
      return;
    }
    if (m.typeId !== NX + "robo") return;
    const loc = m.location;
    const ps = lutadores();
    for (const e of OW().getEntities({ tags: ["luta_robo"] })) if (e.typeId !== NX + "robo") seguro(() => e.remove());
    luta.robo = null; luta.fase = 0; luta.escudo = false;
    for (let i = 0; i < 4; i++) system.runTimeout(() => particula(OW(), NB + "confete", V.add(loc, { x: (i - 1.5) * 2, y: 2, z: 0 })), i * 8);
    for (const p of ps) {
      titulo(p, "§6§lVITÓRIA!", "§fO Robô Gigante foi derrotado!", 80);
      if (ativa(p, 10)) {
        dizer(p, "§6Francis Francis: §f\"NÃÃÃO! Meu robô! ...Isso não vai ficar assim, bebês!\"\n§bTina: §f\"Conseguimos! Você é um verdadeiro herói da Baby Corp!\"");
        concluir(p, 10);
      }
    }
  }, "robo/morte"));
}
export { VIDA, tem };
