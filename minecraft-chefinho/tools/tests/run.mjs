// Simulação da lógica dos scripts fora do Minecraft, com um mock mínimo de @minecraft/server.
// Uso: node tools/tests/run.mjs   (depois de tools/build.py). Imprime linhas "PASS ..." / "FAIL ...".
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SRC = path.join(ROOT, "build", "BP", "scripts");
process.env.CHEFINHO_BP = path.join(ROOT, "build", "BP");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "chefinho-test-"));
fs.cpSync(SRC, path.join(TMP, "scripts"), { recursive: true });
fs.writeFileSync(path.join(TMP, "package.json"), '{"type":"module"}');
for (const m of ["server", "server-ui"]) {
  fs.mkdirSync(path.join(TMP, "node_modules", "@minecraft", m), { recursive: true });
  fs.writeFileSync(path.join(TMP, "node_modules", "@minecraft", m, "package.json"), '{"type":"module","main":"index.js"}');
}
fs.copyFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "mock_server.mjs"), path.join(TMP, "node_modules", "@minecraft", "server", "index.js"));
fs.copyFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "mock_ui.mjs"), path.join(TMP, "node_modules", "@minecraft", "server-ui", "index.js"));

const imp = (f) => import(pathToFileURL(path.join(TMP, "scripts", f)).href);
const mc = await import(pathToFileURL(path.join(TMP, "node_modules", "@minecraft", "server", "index.js")).href);
const ui = await import(pathToFileURL(path.join(TMP, "node_modules", "@minecraft", "server-ui", "index.js")).href);
const { world, system, ItemStack, EquipmentSlot, EntityDamageCause, T } = mc;
console.warn = () => {};

await imp("main.js");
const itens = await imp("itens.js");
const missoes = await imp("missoes.js");
const amor = await imp("amor.js");
const menus = await imp("menus.js");
const viagem = await imp("viagem.js");
const util = await imp("util.js");
T.startup();
T.fire(world.afterEvents.worldLoad, {});

let fails = 0;
function test(nome, fn) {
  try {
    const r = fn();
    if (r === false) throw new Error("condição falsa");
    console.log("PASS " + nome);
  } catch (e) {
    fails++;
    console.log("FAIL " + nome + " :: " + (e && e.message));
  }
}
const eq = (a, b, msg = "") => { if (a !== b) throw new Error(`${msg} esperado ${b}, obtido ${a}`); };
const I = (id) => "chefinho:" + id;
const hurt = (p, damage, cause = EntityDamageCause.entityAttack) => {
  const ev = { hurtEntity: p, damage, cancel: false, damageSource: { cause } };
  T.fire(world.beforeEvents.entityHurt, ev);
  T.tick(1);
  return ev;
};
const beber = (p, id) => T.fire(world.afterEvents.itemCompleteUse, { source: p, itemStack: new ItemStack(I(id), 1) });
const usar = (p, itemId) => { const c = T.itemComps["chefinho:usar"]; c.onUse({ source: p, itemStack: p.inv.getItem(p.selectedSlotIndex) }, { params: T.itemParams[itemId] }); };

// ---------------------------------------------------------------- jogador novo
const p = T.addPlayer("Bebe1", { x: 0.5, y: -60, z: 4.5 });
T.fire(world.afterEvents.playerSpawn, { player: p, initialSpawn: true });
T.tick(120);
test("Kit inicial: todo bebê começa com exatamente 12 mamadeiras, manual e rádio", () => {
  eq(util.contar(p, I("mamadeira")), 12); eq(util.contar(p, I("manual")), 1); eq(util.contar(p, I("radio")), 1);
});

// ---------------------------------------------------------------- mamadeira dourada
test("Mamadeira Dourada dá exatamente 9 corações extras (18 pontos)", () => { beber(p, "mamadeira_dourada"); eq(itens.pontosEscudo(p), 18); });
test("Mamadeira Dourada não acumula: beber duas continua em 9 corações", () => { beber(p, "mamadeira_dourada"); beber(p, "mamadeira_dourada"); eq(itens.pontosEscudo(p), 18); });
test("Corações extras absorvem o dano e diminuem (5 de dano -> 13 pontos, vida intacta)", () => {
  const ev = hurt(p, 5); eq(ev.cancel, true, "dano cancelado"); eq(itens.pontosEscudo(p), 13);
});
test("Corações extras não se regeneram com o tempo", () => { T.tick(600); eq(itens.pontosEscudo(p), 13); });
test("Beber outra restaura a proteção até o limite de 9 corações", () => { beber(p, "mamadeira_dourada"); eq(itens.pontosEscudo(p), 18); });
test("Dano maior que o escudo: o excedente passa para a vida normal e o escudo zera", () => {
  const ev = hurt(p, 25); eq(ev.cancel, false); eq(ev.damage, 7); eq(itens.pontosEscudo(p), 0);
});
test("Sem escudo o dano volta ao normal (saúde básica não é alterada)", () => { const ev = hurt(p, 4); eq(ev.cancel, false); eq(ev.damage, 4); });
test("O efeito é temporário: expira após 5 minutos", () => { beber(p, "mamadeira_dourada"); T.tick(20 * 60 * 5 + 40); eq(itens.pontosEscudo(p), 0); });

// ---------------------------------------------------------------- mamadeira comum + recarga
test("Estação de leite: mamadeira vazia vira cheia e pode repetir sem limite", () => {
  p.inv.clear(); p.inv.setItem(0, new ItemStack(I("mamadeira_vazia"), 3)); p.selectedSlotIndex = 0;
  const comp = T.blockComps["chefinho:interagir"];
  const bloco = T.block({ x: 10, y: -60, z: 10 }, I("leite"));
  for (let i = 0; i < 3; i++) { comp.onPlayerInteract({ player: p, block: bloco, dimension: p.dimension }, { params: { tipo: "leite" } }); T.tick(10); }
  eq(util.contar(p, I("mamadeira_vazia")), 0); eq(util.contar(p, I("mamadeira")), 3);
  eq(bloco.typeId, I("leite"), "o leite não acaba");
});

// ---------------------------------------------------------------- mochila
test("Mochila: colocar no chão cria UMA entidade de 27 espaços e tira o item da mão", () => {
  p.inv.clear(); p.inv.setItem(0, new ItemStack(I("mochila_staci"), 1)); p.selectedSlotIndex = 0;
  usar(p, "mochila_staci");
  eq(T.entities(I("mochila")).length, 1); eq(util.contar(p, I("mochila_staci")), 0);
  eq(T.entities(I("mochila"))[0].getComponent("minecraft:inventory").container.size, 27);
});
let mochilaId;
test("Mochila: ao bater, volta para o inventário com o conteúdo preservado (nada cai no chão)", () => {
  const m = T.entities(I("mochila"))[0];
  mochilaId = m.id;
  m.getComponent("minecraft:inventory").container.setItem(3, new ItemStack("minecraft:diamond", 7));
  m.getComponent("minecraft:inventory").container.setItem(20, new ItemStack(I("mamadeira"), 5));
  T.fire(world.afterEvents.entityHitEntity, { damagingEntity: p, hitEntity: m });
  eq(util.contar(p, I("mochila_staci")), 1); eq(T.droppedItems.length, 0, "itens soltos");
  eq(m.hasTag("guardada"), true); eq(m.getComponent("minecraft:inventory").container.getItem(3).amount, 7);
});
test("Mochila: recolocada no chão é a MESMA mochila com os mesmos itens (sem duplicar)", () => {
  p.selectedSlotIndex = p.inv.findSlot(I("mochila_staci"));
  usar(p, "mochila_staci");
  const ms = T.entities(I("mochila"));
  eq(ms.length, 1); eq(ms[0].id, mochilaId); eq(ms[0].hasTag("guardada"), false);
  eq(ms[0].getComponent("minecraft:inventory").container.getItem(3).amount, 7);
  eq(ms[0].getComponent("minecraft:inventory").container.getItem(20).amount, 5);
});
test("Mochila: item copiado (duplicata) aponta para a mesma mochila — conteúdo não é duplicado", () => {
  const copia = new ItemStack(I("mochila_staci"), 1); copia.setDynamicProperty("mochila_ent", mochilaId);
  p.inv.setItem(5, copia); p.selectedSlotIndex = 5;
  usar(p, "mochila_staci");
  eq(T.entities(I("mochila")).length, 1);
  let diamantes = 0;
  for (const e of T.entities(I("mochila"))) diamantes += e.getComponent("minecraft:inventory").container.getItem(3)?.amount ?? 0;
  eq(diamantes, 7);
});
test("Mochila: cada mochila tem identidade própria (uma segunda mochila é independente)", () => {
  p.inv.setItem(6, new ItemStack(I("mochila_azul"), 1)); p.selectedSlotIndex = 6;
  usar(p, "mochila_azul");
  const ms = T.entities(I("mochila"));
  eq(ms.length, 2); eq(ms[1].getComponent("minecraft:inventory").container.getItem(3), undefined);
});
test("Mochila: aparece nas costas quando está no inventário (propriedade sincronizada)", () => {
  for (const m of T.entities(I("mochila"))) T.fire(world.afterEvents.entityHitEntity, { damagingEntity: p, hitEntity: m });
  T.tick(12);
  eq(p.getProperty("chefinho:mochila") > 0, true);
});

// ---------------------------------------------------------------- chupeta
test("Chupeta Especial: agachar 2x ativa o Modo Bebê Inocente (marca + resistência) e entra em recarga", () => {
  p.equip[EquipmentSlot.Head] = new ItemStack(I("chupeta_especial"), 1);
  const inimigo = p.dimension.spawnEntity(I("filhote"), { x: 3, y: -60, z: 4 });
  p.isSneaking = false; T.tick(2); p.isSneaking = true; T.tick(2); p.isSneaking = false; T.tick(2); p.isSneaking = true; T.tick(2);
  eq(p.hasTag("bb_inocente"), true); eq(p.effects.has("resistance"), true); eq(inimigo.events.includes("chefinho:acalmar"), true);
  T.tick(210); eq(p.hasTag("bb_inocente"), false, "o efeito termina");
  p.isSneaking = false; T.tick(2); p.isSneaking = true; T.tick(2); p.isSneaking = false; T.tick(2); p.isSneaking = true; T.tick(2);
  eq(p.hasTag("bb_inocente"), false, "recarga de 30s respeitada");
  inimigo.remove(); p.equip[EquipmentSlot.Head] = undefined; p.isSneaking = false;
});

// ---------------------------------------------------------------- gancho
test("Gancho: prende no bloco mirado, cria o gancho visível, desenha a corda e puxa o jogador por tração", () => {
  p.inv.clear(); p.inv.setItem(0, new ItemStack(I("gancho_staci"), 1)); p.selectedSlotIndex = 0;
  p.location = { x: 0.5, y: -60, z: 4.5 };
  p.raycast = { block: T.block({ x: 0, y: -50, z: -6 }, "minecraft:stone"), face: "South", faceLocation: { x: 0.5, y: 0.5, z: 1 } };
  p.knock = []; T.particles.length = 0;
  usar(p, "gancho_staci");
  eq(T.entities(I("gancho")).length, 1);
  T.tick(5);
  eq(p.knock.length >= 4, true, "puxões");
  const k = p.knock[p.knock.length - 1];
  eq(k.z < 0 && k.y > 0, true, "direção do puxão (para o alvo e para cima)");
  eq(T.particles.filter((x) => x === I("corda")).length > 10, true, "corda visível");
  p.location = { x: 0.5, y: -50.2, z: -5.2 }; T.tick(2);
  eq(T.entities(I("gancho")).length, 0, "gancho removido ao chegar");
});
test("Gancho: sem alvo dentro do alcance não puxa (não é teleporte)", () => {
  T.tick(40); p.raycast = undefined; p.knock = [];
  const antes = { ...p.location };
  usar(p, "gancho_staci"); T.tick(5);
  eq(T.entities(I("gancho")).length, 0); eq(p.knock.length, 0); eq(p.location.x, antes.x); eq(p.teleports, 1);
});
test("Gancho: sem dano de queda durante/logo após a escalada", () => {
  T.tick(40); p.raycast = { block: T.block({ x: 0, y: -50, z: -6 }, "minecraft:stone"), face: "South", faceLocation: { x: 0.5, y: 0.5, z: 1 } };
  p.location = { x: 0.5, y: -60, z: 4.5 };
  usar(p, "gancho_staci"); T.tick(3);
  const ev = hurt(p, 6, EntityDamageCause.fall); eq(ev.cancel, true);
  p.isSneaking = true; T.tick(6); p.isSneaking = false; eq(T.entities(I("gancho")).length, 0, "agachar solta");
});

// ---------------------------------------------------------------- armas
test("Martelo da Staci: afasta inimigos próximos e conta no treino com bonecos", () => {
  const c = T.itemComps["chefinho:martelo"];
  const ini = p.dimension.spawnEntity(I("gatinho"), { x: 2, y: -60, z: 4 });
  ini.family = ["chefinho_inimigo"]; ini.knock = [];
  c.onHitEntity({ attackingEntity: p, hitEntity: ini }, { params: { empurrao: 1.6, raio: 2.5 } });
  eq(ini.knock.length, 1); eq(T.particles.includes(I("estrela")), true);
  ini.remove();
});
test("Lançadores: disparam projétil próprio com dono definido", () => {
  p.inv.clear(); p.inv.setItem(0, new ItemStack(I("lancador_fraldas"), 1)); p.selectedSlotIndex = 0;
  usar(p, "lancador_fraldas");
  const f = T.entities(I("fralda")); eq(f.length, 1); eq(f[0].proj.owner, p); eq(f[0].proj.shot !== undefined, true);
  f[0].remove();
});
test("Ursinho de confete: explode em partículas e afasta inimigos sem alterar nenhum bloco", () => {
  const ini = p.dimension.spawnEntity(I("filhote"), { x: 20, y: -60, z: 20 }); ini.family = ["chefinho_inimigo"]; ini.knock = [];
  const antes = T.blockChanges;
  T.fire(world.afterEvents.projectileHitBlock, { projectile: { typeId: I("ursinho") }, dimension: p.dimension, location: { x: 21, y: -60, z: 20 }, source: p, getBlockHit: () => ({ block: T.block({ x: 21, y: -61, z: 20 }, "minecraft:grass_block") }) });
  eq(ini.knock.length, 1); eq(T.particles.includes(I("confete")), true); eq(T.blockChanges, antes, "blocos alterados");
  ini.remove();
});

// ---------------------------------------------------------------- viagem
test("Chapinha Baby Corp: leva à área de chegada da Baby Corp e depois devolve ao ponto de origem", () => {
  p.location = { x: 12.5, y: -60, z: 9.5 }; T.tick(80);
  viagem.viajar(p); T.tick(40);
  eq(util.naBabyCorp(p.location), true, "chegou na Baby Corp");
  T.tick(80); viagem.viajar(p); T.tick(40);
  eq(Math.abs(p.location.x - 12.5) < 0.01 && Math.abs(p.location.z - 9.5) < 0.01, true, "voltou ao ponto de origem");
});
test("Teletransporte é individual por jogador (multiplayer)", () => {
  const p2 = T.addPlayer("Bebe2", { x: -5.5, y: -60, z: 3.5 });
  T.tick(80); viagem.viajar(p2); T.tick(40);
  eq(util.naBabyCorp(p2.location), true); eq(util.naBabyCorp(p.location), false);
  T.tick(80); viagem.viajar(p2); T.tick(40);
  eq(Math.abs(p2.location.x + 5.5) < 0.01, true);
});

// ---------------------------------------------------------------- missões
test("Missão 1 completa (falar, beber, vestir, mochila) entrega prêmios e libera a Missão 2", () => {
  const q = T.addPlayer("Bebe3", { x: 0.5, y: -60, z: 4.5 });
  T.fire(world.afterEvents.playerSpawn, { player: q, initialSpawn: true }); T.tick(120);
  eq(missoes.estado(q).m, 0);
  const r = missoes.falaDeMissao(q, "chefinho", undefined); eq(!!r && r.ok, true); T.tick(2);
  eq(missoes.estado(q).p, 1); eq(util.tem(q, I("mochila_azul")), true);
  beber(q, "mamadeira"); eq(missoes.estado(q).p, 2);
  q.equip[EquipmentSlot.Chest] = new ItemStack(I("pijama_camisa"), 1); T.tick(25); eq(missoes.estado(q).p, 3);
  q.selectedSlotIndex = q.inv.findSlot(I("mochila_azul")); usar(q, "mochila_azul"); eq(missoes.estado(q).p, 4);
  T.fire(world.afterEvents.entityHitEntity, { damagingEntity: q, hitEntity: T.entities(I("mochila")).find((e) => !e.hasTag("guardada")) }); eq(missoes.estado(q).p, 5);
  const moedas = util.contar(q, I("moeda"));
  missoes.falaDeMissao(q, "chefinho", undefined); T.tick(2);
  eq(missoes.estado(q).m, 1); eq(util.contar(q, I("moeda")), moedas + 10); eq(util.tem(q, I("chupeta_especial")), true);
});
test("Progresso das missões é salvo e recarregado (fechar e abrir o mundo)", () => {
  const q = world.getAllPlayers().find((x) => x.name === "Bebe3");
  const salvo = q.getDynamicProperty("cb:missoes");
  eq(typeof salvo, "string"); eq(JSON.parse(salvo).m, 1);
  T.fire(world.afterEvents.playerLeave, { playerId: q.id, playerName: q.name });
  eq(missoes.estado(q).m, 1, "estado relido das propriedades persistentes");
});
test("Missões são independentes por jogador (multiplayer) e não travam: itens-chave podem ser reemitidos", () => {
  const q = world.getAllPlayers().find((x) => x.name === "Bebe3");
  eq(missoes.estado(p).m, 0);
  missoes.definirMissao(q, 2); missoes.falaDeMissao(q, "staci", undefined); T.tick(2);
  q.inv.clear();
  const dados = missoes.reemitir(q);
  eq(dados.includes(I("gancho_staci")) && dados.includes(I("chapinha_babycorp")), true);
});
test("As 8 missões podem ser concluídas em sequência pelos eventos previstos (sem bloqueio)", () => {
  const q = T.addPlayer("Bebe4", { x: 0.5, y: -60, z: 4.5 });
  T.fire(world.afterEvents.playerSpawn, { player: q, initialSpawn: true }); T.tick(120);
  let guarda = 0;
  while (!missoes.campanhaCompleta(q) && guarda++ < 200) {
    const passo = missoes.passoAtual(q);
    const e = missoes.estado(q);
    passo.tarefas.forEach((t, i) => {
      for (let k = (e.c[i] ?? 0); k < (t.n ?? 1); k++) {
        if (t.ev === "falar") {
          if (t.item) util.dar(q, t.item, 1);
          const [id, papel] = t.alvo.startsWith("papel:") ? [undefined, t.alvo.slice(6)] : [t.alvo, undefined];
          missoes.falaDeMissao(q, id, papel); T.tick(2);
        } else if (t.ev === "itens") { t.itens.forEach((x) => util.dar(q, x, 1)); T.tick(25); }
        else if (t.ev === "vestir") { q.equip[EquipmentSlot.Chest] = new ItemStack(I("pijama_camisa"), 1); T.tick(25); }
        else if (t.ev === "lugar") { q.location = { ...util.lugar(t.alvo) }; T.tick(25); }
        else missoes.evento(q, t.ev, t.alvo ?? (t.unico ? "x" + k : undefined));
      }
    });
  }
  eq(missoes.campanhaCompleta(q), true); eq(q.hasTag("agente_lendario"), true);
});

test("Missão 6: bebê chorão alimentado ANTES da missão ainda conta (sem bloqueio)", () => {
  const q = T.addPlayer("Bebe5", { x: 0.5, y: -60, z: 4.5 });
  T.fire(world.afterEvents.playerSpawn, { player: q, initialSpawn: true }); T.tick(120);
  const bebe = q.dimension.spawnEntity(I("bebe"), { x: 1, y: -60, z: 5 });
  bebe.family = ["chefinho_npc", "chefinho_bebe"]; bebe.addTag("papel_choro"); bebe.setDynamicProperty("mk", 999); bebe.nameTag = "Bebê";
  q.inv.clear(); util.dar(q, I("mamadeira"), 3); q.selectedSlotIndex = q.inv.findSlot(I("mamadeira"));
  const falar = () => { T.tick(15); T.fire(world.beforeEvents.playerInteractWithEntity, { player: q, target: bebe, cancel: false }); T.flush(); };
  falar();                                   // alimentado antes de começar a missão 6
  eq(bebe.hasTag("alimentado_Bebe5"), true);
  missoes.definirMissao(q, 5); missoes.falaDeMissao(q, "mega_fat", undefined); T.tick(2);
  q.selectedSlotIndex = q.inv.findSlot(I("mamadeira"));
  falar();
  eq(missoes.estado(q).c[0], 1, "bebê já alimentado contou");
  eq(util.contar(q, I("mamadeira")), 2, "não gastou outra mamadeira");
  falar(); eq(missoes.estado(q).c[0], 1, "não conta duas vezes");
  bebe.remove();
});

test("Missão 7: quem fez a Mamadeira Dourada na bancada não fica travado", () => {
  const q = T.addPlayer("Bebe6", { x: 0.5, y: -60, z: 4.5 });
  T.fire(world.afterEvents.playerSpawn, { player: q, initialSpawn: true }); T.tick(120);
  missoes.definirMissao(q, 6); missoes.falaDeMissao(q, undefined, "formulas"); T.tick(2);
  eq(missoes.estado(q).p, 1);
  q.inv.clear(); util.dar(q, I("mamadeira_dourada"), 2); T.tick(25);
  eq(missoes.estado(q).p, 2, "passo dos ingredientes concluído");
  const lab = util.lugar("laboratorio");
  T.blockComps["chefinho:interagir"].onPlayerInteract({ player: q, block: T.block({ x: lab.x, y: lab.y, z: lab.z }, I("maquina_formula")), dimension: q.dimension }, { params: { tipo: "maquina" } });
  T.tick(2);
  eq(missoes.estado(q).p, 3, "máquina aceitou");
  T.fire(world.afterEvents.itemCompleteUse, { source: q, itemStack: new ItemStack(I("mamadeira_dourada"), 1) });
  eq(missoes.estado(q).m, 7, "missão 7 concluída");
});

// ---------------------------------------------------------------- amor / telão / lojas
test("Medidor de Amor: pontuação real do mundo (placar) muda com as missões e fica entre 20 e 100", () => {
  const a = amor.amorBebes(); amor.mudarAmor(7, "teste");
  eq(amor.amorBebes(), Math.min(100, a + 7)); eq(amor.amorFilhotes(), 100 - amor.amorBebes());
  eq(T.scores["§dAmor pelos Bebês"], amor.amorBebes()); amor.mudarAmor(500, "x"); eq(amor.amorBebes(), 100); amor.mudarAmor(-500, "x"); eq(amor.amorBebes(), 20);
  eq(amor.emAlerta(), true, "alerta de baixa popularidade"); amor.mudarAmor(40, "x");
});
test("Telão do Amor: as barras são redesenhadas com blocos conforme o valor atual", () => {
  const t = util.marcas("region", "telao")[0];
  if (!t) throw new Error("região do telão não marcada");
  amor.mudarAmor(100, "x"); T.tick(25);
  const rosa1 = T.countBlocks("minecraft:pink_concrete");
  amor.mudarAmor(-60, "x"); T.tick(25);
  const rosa2 = T.countBlocks("minecraft:pink_concrete");
  eq(rosa1 > rosa2 && rosa2 > 0, true, `barras ${rosa1} -> ${rosa2}`);
  eq(T.entities(I("texto")).some((e) => /AMOR PELOS BEBÊS: 40%/.test(e.nameTag)), true, "texto com o número atualizado");
});
test("Lojas: compra desconta moedas e entrega o item; sem moedas não entrega", () => {
  p.inv.clear(); util.dar(p, I("moeda"), 5);
  ui.T.next = [0]; menus.menuLoja(p, "loja_mamadeiras"); T.flush();
  eq(util.contar(p, I("mamadeira")), 4); eq(util.contar(p, I("moeda")), 2);
  ui.T.next = [0]; menus.menuLoja(p, "loja_mamadeiras"); T.flush();
  eq(util.contar(p, I("mamadeira")), 4, "sem moedas suficientes"); eq(util.contar(p, I("moeda")), 2);
});
test("Computador: menu com missões, informações, equipamentos, amor e segurança", () => {
  ui.T.next = []; ui.T.log.length = 0;
  T.blockComps["chefinho:interagir"].onPlayerInteract({ player: p, block: T.block({ x: 1, y: 1, z: 1 }, I("computador")), dimension: p.dimension }, { params: { tipo: "computador" } });
  T.flush();
  const f = ui.T.log[0];
  eq(["Ver missões", "Consultar informações", "Solicitar equipamentos", "Pontuação de amor", "Sistema de segurança"].every((b) => f.buttons.includes(b)), true);
});
test("NPCs: aparecem a partir dos marcadores com nome, casa e passeio; a conversa abre diálogo", () => {
  const q = world.getAllPlayers()[0]; q.location = { x: 0.5, y: -60, z: 4.5 }; T.tick(400);
  const chef = T.entities(I("chefinho"))[0];
  if (!chef) throw new Error("Chefinho não apareceu perto do spawn");
  eq(/Chefinho/.test(chef.nameTag), true); eq(chef.getDynamicProperty("casa") !== undefined, true);
  ui.T.log.length = 0;
  T.fire(world.beforeEvents.playerInteractWithEntity, { player: q, target: chef, cancel: false }); T.flush();
  eq(ui.T.log.length >= 1, true);
});

fs.rmSync(TMP, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
