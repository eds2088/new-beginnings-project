// O Poderoso Chefinho - Baby Corp (projeto de fã para Minecraft Bedrock) — ponto de entrada dos scripts.
import { world, system } from "@minecraft/server";
import { NS, OW, V, seguro, dizer, titulo, som, barra, dar, pget, pset, lugar } from "./util.js";
import { DATA } from "./data.js";
import { registrarItens, iniciarItens, restaurarJogador } from "./itens.js";
import { registrarBlocos, iniciarMundo } from "./mundo.js";
import { iniciarMissoes, anunciarPasso, definirMissao } from "./missoes.js";
import { iniciarAmor, iniciarTelao } from "./amor.js";
import { iniciarViagem } from "./viagem.js";
import { aplicarCamera } from "./menus.js";

// componentes personalizados precisam ser registrados antes do mundo carregar
system.beforeEvents.startup.subscribe((ev) => {
  registrarItens(ev.itemComponentRegistry);
  registrarBlocos(ev.blockComponentRegistry);
});

function primeiroDia(p) {
  pset(p, "iniciado", true);
  const s = lugar("spawn");
  if (s) seguro(() => { p.teleport(s, { dimension: OW(), facingLocation: { x: s.x, y: s.y + 1, z: s.z - 10 } }); p.setSpawnPoint({ dimension: OW(), x: Math.floor(s.x), y: Math.floor(s.y), z: Math.floor(s.z) }); }, "spawn");
  dar(p, NS + "mamadeira", 12);
  dar(p, NS + "manual", 1);
  dar(p, NS + "radio", 1);
  // cada bebê começa com uma aparência diferente (pode trocar no Rádio → Aparência)
  const n = world.getAllPlayers().length - 1;
  seguro(() => { p.setProperty("chefinho:pele", n % DATA.peles.length); p.setProperty("chefinho:cabelo", [0, 3, 5, 4, 6, 7][n % 6]); }, "aparencia");
  titulo(p, "§b§lBABY CORP", "§fBem-vindo, bebê agente!");
  som(p, "chefinho.bebe");
  dizer(p, "§b§lO Poderoso Chefinho — Baby Corp§r\n§fVocê é um bebê agente! Você começa com §e12 mamadeiras§f, o §eManual§f e o §eRádio§f (Menu do Bebê).\n§7Fale com o §bPoderoso Chefinho§7 no jardim da casa para começar.");
  system.runTimeout(() => seguro(() => { if (p.isValid) anunciarPasso(p); }), 100);
}

world.afterEvents.playerSpawn.subscribe((ev) => seguro(() => {
  const p = ev.player;
  system.runTimeout(() => seguro(() => { if (p.isValid) aplicarCamera(p); }), 10);
  if (!ev.initialSpawn) return;
  restaurarJogador(p);
  if (!pget(p, "iniciado", false)) primeiroDia(p);
  else system.runTimeout(() => seguro(() => { if (p.isValid) { barra(p, "§bBem-vindo de volta, agente!"); anunciarPasso(p); } }), 60);
}, "playerSpawn"));

// dica rápida ao selecionar um item do pacote
world.afterEvents.playerHotbarSelectedSlotChange.subscribe((ev) => seguro(() => {
  const d = ev.itemStack && DATA.itens[ev.itemStack.typeId];
  if (d) barra(ev.player, `§e${d.nome}§r §7— ${d.desc}`);
}, "dica"));

world.afterEvents.worldLoad.subscribe(() => {
  seguro(() => {
    // cofre das mochilas: área sempre carregada
    const tm = world.tickingAreaManager;
    if (!tm.hasTickingArea("chefinho_cofre")) tm.createTickingArea("chefinho_cofre", { dimension: OW(), from: { x: 0, y: 0, z: 0 }, to: { x: 15, y: 0, z: 15 } }).catch((e) => console.warn("[Chefinho] área do cofre: " + e));
  }, "cofre");
  seguro(iniciarAmor, "amor");
  seguro(iniciarTelao, "telao");
  seguro(iniciarItens, "itens");
  seguro(iniciarMundo, "mundo");
  seguro(iniciarMissoes, "missoes");
  seguro(iniciarViagem, "viagem");
  console.warn(`[Chefinho] scripts carregados: ${DATA.marcadores.length} marcadores, ${Object.keys(DATA.itens).length} itens.`);
});

// comandos de apoio para quem administra o mundo: /scriptevent chefinho:missao 3  |  chefinho:moedas 50  |  chefinho:kit
system.afterEvents.scriptEventReceive.subscribe((ev) => seguro(() => {
  const p = ev.sourceEntity;
  if (!p || p.typeId !== "minecraft:player") return;
  if (ev.id === "chefinho:missao") definirMissao(p, (Number(ev.message) || 1) - 1);
  else if (ev.id === "chefinho:moedas") dar(p, NS + "moeda", Number(ev.message) || 20);
  else if (ev.id === "chefinho:kit") { pset(p, "iniciado", false); primeiroDia(/** @type {any} */ (p)); }
}, "scriptevent/jogador"));
export { V };
