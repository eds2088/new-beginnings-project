// Missões Extras — expansão do mundo "O Poderoso Chefinho - Baby Corp" (projeto de fã).
import { world, system } from "@minecraft/server";
import { NX, seguro, dizer, titulo, som, dar, tem, pget, pset } from "./util.js";
import { registrarComponentes, iniciarMundo } from "./mundo.js";
import { iniciarSimples } from "./simples.js";
import { iniciarDesafios } from "./desafios.js";
import { iniciarRobo } from "./robo.js";
import { iniciar, concluir, menuMissoes, MISSOES } from "./missoes.js";

system.beforeEvents.startup.subscribe((ev) => registrarComponentes(ev.itemComponentRegistry, ev.blockComponentRegistry));

world.afterEvents.playerSpawn.subscribe((ev) => seguro(() => {
  const p = ev.player;
  if (!ev.initialSpawn) return;
  system.runTimeout(() => seguro(() => {
    if (!p.isValid) return;
    if (!tem(p, NX + "relogio")) dar(p, NX + "relogio", 1);
    if (!pget(p, "boas_vindas", false)) {
      pset(p, "boas_vindas", true);
      titulo(p, "§b§lMISSÕES EXTRAS!", "§f10 aventuras novas chegaram", 70);
      som(p, "chefinho.missao");
      dizer(p, "§b§lNovas missões!§r §fVocê ganhou o §eRelógio de Missões§f: use-o para ver as 10 Missões Extras e viajar até elas.\n§7A Tina Templeton espera vocês no §fDistrito das Missões§7, ao norte do bairro (siga o caminho ao lado da casa Templeton).");
    }
  }, "boas-vindas"), 140);
}, "playerSpawn"));

world.afterEvents.worldLoad.subscribe(() => {
  seguro(iniciarMundo, "mundo");
  seguro(iniciarSimples, "simples");
  seguro(iniciarDesafios, "desafios");
  seguro(iniciarRobo, "robo");
  console.warn("[Missões Extras] scripts carregados.");
});

// apoio para o adulto: /scriptevent chefinhox:concluir 4   |   chefinhox:missao 4   |   chefinhox:menu
system.afterEvents.scriptEventReceive.subscribe((ev) => seguro(() => {
  const p = ev.sourceEntity;
  if (!p || p.typeId !== "minecraft:player") return;
  const n = Math.max(1, Math.min(MISSOES.length, Number(ev.message) || 1));
  if (ev.id === "chefinhox:concluir") { iniciar(/** @type {any} */ (p), n); concluir(/** @type {any} */ (p), n); }
  else if (ev.id === "chefinhox:missao") iniciar(/** @type {any} */ (p), n);
  else if (ev.id === "chefinhox:menu") menuMissoes(/** @type {any} */ (p));
}, "scriptevent/jogador"));
