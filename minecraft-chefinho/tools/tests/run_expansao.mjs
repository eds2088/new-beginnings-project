// Simulação das 10 Missões Extras fora do jogo. Uso: node tools/tests/run_expansao.mjs  (depois de tools/expansao_build.py)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(AQUI, "..", "..");
const XBP = path.join(ROOT, "build", "expansao", "BP");
process.env.CHEFINHO_BP = [XBP, path.join(ROOT, "build", "BP")].join(path.delimiter);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "chefinhox-test-"));
fs.cpSync(path.join(XBP, "scripts"), path.join(TMP, "scripts"), { recursive: true });
fs.writeFileSync(path.join(TMP, "package.json"), '{"type":"module"}');
for (const m of ["server", "server-ui"]) {
  fs.mkdirSync(path.join(TMP, "node_modules", "@minecraft", m), { recursive: true });
  fs.writeFileSync(path.join(TMP, "node_modules", "@minecraft", m, "package.json"), '{"type":"module","main":"index.js"}');
}
fs.copyFileSync(path.join(AQUI, "mock_server.mjs"), path.join(TMP, "node_modules", "@minecraft", "server", "index.js"));
fs.copyFileSync(path.join(AQUI, "mock_ui.mjs"), path.join(TMP, "node_modules", "@minecraft", "server-ui", "index.js"));
const imp = (f) => import(pathToFileURL(path.join(TMP, "scripts", f)).href);
const mc = await import(pathToFileURL(path.join(TMP, "node_modules", "@minecraft", "server", "index.js")).href);
const ui = await import(pathToFileURL(path.join(TMP, "node_modules", "@minecraft", "server-ui", "index.js")).href);
const { world, ItemStack, T } = mc;
console.warn = () => {};

await imp("main.js");
const M = await imp("missoes.js");
const U = await imp("util.js");
const D = (await imp("dados.js")).DADOS;
const S = await imp("simples.js");
const R = await imp("robo.js");
const DS = await imp("desafios.js");
T.startup();
T.fire(world.afterEvents.worldLoad, {});

let fails = 0;
function test(nome, fn) {
  try { if (fn() === false) throw new Error("condição falsa"); console.log("PASS " + nome); } catch (e) { fails++; console.log("FAIL " + nome + " :: " + (e && e.message)); }
}
const eq = (a, b, msg = "") => { if (a !== b) throw new Error(`${msg} esperado ${b}, obtido ${a}`); };
const X = (id) => "chefinhox:" + id;
const B = (id) => "chefinho:" + id;
const L = (n) => { const l = U.lugar(n); if (!l) throw new Error("lugar não marcado: " + n); return l; };
const at = (p, l, dy = 0) => { p.location = { x: l.x, y: l.y + dy, z: l.z }; };

const p = T.addPlayer("Charlie", { x: 0.5, y: -60, z: 4.5 });
T.fire(world.afterEvents.playerSpawn, { player: p, initialSpawn: true });
T.tick(160);

test("Todo jogador ganha o Relógio de Missões ao entrar", () => eq(U.contar(p, X("relogio")), 1));
test("Relógio abre o menu com as 10 missões", () => {
  ui.T.log.length = 0; ui.T.next = [];
  T.itemComps["chefinhox:usar"].onUse({ source: p }, { params: { tipo: "relogio" } });
  eq(ui.T.log[0].buttons.length, 11);
});
test("Menu: escolher uma missão e 'Começar' inicia a missão", () => {
  ui.T.next = [1, 0]; M.menuMissoes(p); T.flush();
  eq(M.ativa(p, 2), true); eq(U.contar(p, X("camera")), 1, "câmera entregue");
});
test("Construções longe demais para estar carregadas são carregadas à força e coladas (arena inteira)", () => {
  T.simDist = 64;
  const q = T.addPlayer("Longe", L("arena_centro"));
  let g = 0; const antes = T.placed.length;
  const alvos = D.tiles.filter((t) => Math.hypot(t.o[0] + 32 - q.location.x, t.o[2] + 32 - q.location.z) < 110);
  while (g++ < 60) T.tick(40);
  T.simDist = undefined; q.remove();
  eq(alvos.every((t) => T.placed.includes(t.s)), true, `faltou colar: ${alvos.filter((t) => !T.placed.includes(t.s)).map((t) => t.s)}`);
  eq(T.tickingCreated.length > 0, true, "usou área carregada");
  eq(world.tickingAreaManager.areas.size, 0, "áreas temporárias removidas");
  return antes >= 0;
});
test("Entidade do robô usa o formato oficial dos componentes (fire_immune como objeto)", () => {
  const d = JSON.parse(fs.readFileSync(path.join(XBP, "entities", "robo.json"), "utf-8"))["minecraft:entity"].components;
  eq(typeof d["minecraft:fire_immune"], "object");
});
test("Missão 10 fica bloqueada até ter o Chip do Robô", () => eq(M.liberada(p, 10), false));
test("Construções: cada bloco de construção é colado no mundo quando alguém chega perto", () => {
  for (const t of D.tiles) { at(p, { x: t.o[0] + 10, y: t.o[1] + 2, z: t.o[2] + 10 }); T.tick(45); }
  eq(T.placed.length, D.tiles.length);
});

// 1 ---------------------------------------------------------------- ursinho
test("Missão 1: o Ursinho Fujão aparece no parque, foge e é pego com 3 batidas", () => {
  M.iniciar(p, 1); at(p, D.lugares.ursinho_casa); T.tick(45);
  const u = T.entities(X("ursinho"))[0];
  if (!u) throw new Error("ursinho não apareceu");
  for (let i = 0; i < 3; i++) T.fire(world.afterEvents.entityHitEntity, { damagingEntity: p, hitEntity: u });
  eq(M.feita(p, 1), true); eq(T.entities(X("ursinho")).length, 0);
});

// 2 ---------------------------------------------------------------- fotos
test("Missão 2: fotos de 5 personagens + mamadeira gigante concluem a missão (sem repetir)", () => {
  for (const tipo of ["chefinho", "staci", "jimbo", "mega_fat", "bootsy", "chefinho"]) {
    const e = p.dimension.spawnEntity(B(tipo), { x: 1, y: -60, z: 1 });
    p.viewEntities = [e]; T.tick(10); S.usarCamera(p); e.remove();
  }
  eq(M.dados(p, 2).fotos.length, 5, "5 fotos de personagens (a repetida não conta)");
  p.viewEntities = []; p.raycast = { block: T.block({ x: 3, y: -59, z: 3 }, B("leite")), face: "North" };
  S.usarCamera(p);
  eq(M.feita(p, 2), true); eq(T.fades > 0, true, "flash");
});

// 3 ---------------------------------------------------------------- corrida
test("Missão 3: largada com contagem, 8 pontos na ordem e chegada dentro do tempo", () => {
  M.iniciar(p, 3);
  const cps = D.pontos.corrida;
  at(p, U.V.centro(cps[0])); T.tick(80);
  for (let i = 1; i < cps.length; i++) { at(p, U.V.centro(cps[i])); T.tick(4); }
  eq(M.feita(p, 3), true); eq(typeof M.dados(p, 3).melhor, "number");
});
test("Missão 3: sair da largada antes do JÁ cancela; tempo esgotado não conclui", () => {
  const q = T.addPlayer("Chloe", { x: 0.5, y: -60, z: 4.5 });
  M.iniciar(q, 3); const cps = D.pontos.corrida;
  at(q, U.V.centro(cps[0])); T.tick(20); at(q, U.V.centro(cps[1])); T.tick(80);
  at(q, U.V.centro(cps[0])); T.tick(80); at(q, { x: 500, y: -60, z: 500 }); T.tick(20 * 205);
  for (let i = 1; i < cps.length; i++) { at(q, U.V.centro(cps[i])); T.tick(4); }
  eq(M.feita(q, 3), false); q.remove();
});

// 4 ---------------------------------------------------------------- palco
test("Missão 4: o palco toca a sequência (acende os quadrados) e aceita a resposta pisando", () => {
  M.iniciar(p, 4);
  for (const c of ["vermelha", "azul", "verde", "amarela"]) { const m = U.marcas("nota", c)[0]; if (!m) throw new Error("falta quadrado " + c); T.block(m, X("nota_" + c)); }
  at(p, L("palco")); T.tick(4);
  const esperar = () => { let g = 0; while (g++ < 800) { T.tick(2); if (DS.estadoShow()?.fase === "espera") return; } throw new Error("não chegou a vez do jogador"); };
  for (let r = 0; r < 5; r++) {
    esperar();
    if (r === 1) { const seq = DS.estadoShow().seq; pisar(["vermelha", "azul", "verde", "amarela"].find((c) => c !== seq[0])); esperar(); }
    for (const c of DS.estadoShow().seq) pisar(c);
    T.tick(70);
  }
  eq(M.feita(p, 4), true); eq(T.permChanges.some((x) => x[2] === true), true, "quadrados acenderam");
});
function pisar(c) { const m = U.marcas("nota", c)[0]; p.location = { x: m.x + 0.5, y: m.y + 1, z: m.z + 0.5 }; T.tick(2); at(p, L("palco")); T.tick(2); }

// 5 ---------------------------------------------------------------- detetive
test("Missão 5: 4 suspeitos + 3 provas liberam a acusação; acusar errado não conclui, o certo conclui", () => {
  M.iniciar(p, 5);
  const D5 = DS;
  for (const k of ["suspeito_jimbo", "suspeito_cozinheiro", "suspeito_estagiario", "suspeito_trigemeo"]) { ui.T.next = [0]; D5.conversarSuspeito(p, k); }
  for (const n of ["prova_1", "prova_2", "prova_3"]) { const m = U.marcas("prova", n)[0]; if (!m) throw new Error("falta " + n); D5.examinarProva(p, { location: { x: m.x, y: m.y, z: m.z } }); }
  ui.T.next = [1, 0]; D5.conversarSuspeito(p, "suspeito_jimbo"); T.flush();
  eq(M.feita(p, 5), false, "acusou o Jimbo");
  ui.T.next = [1, 2, 0]; D5.conversarSuspeito(p, "suspeito_jimbo"); T.flush();
  eq(M.feita(p, 5), true);
});

// 6 ---------------------------------------------------------------- filhotes
test("Missão 6: 5 filhotes perdidos aparecem; os que entram no cercado contam até concluir", () => {
  M.iniciar(p, 6); at(p, L("abrigo_entrada")); T.tick(120);
  const fs_ = T.entities(X("filhote_perdido"));
  eq(fs_.length, 5); eq(U.contar(p, "minecraft:bone") > 0, true, "ganhou ossos");
  const r = U.regiao("abrigo_curral");
  fs_.forEach((f) => { f.location = { x: (r.x1 + r.x2) / 2, y: r.y1, z: (r.z1 + r.z2) / 2 }; });
  T.tick(20);
  eq(M.dados(p, 6).salvos, 5); eq(M.feita(p, 6), true); eq(fs_[0].events.includes("chefinhox:em_casa"), true);
});

// 7 ---------------------------------------------------------------- lasers
test("Missão 7: encostar num laser aceso dispara o alarme e volta ao ponto seguro", () => {
  M.iniciar(p, 7);
  const ls = U.marcas("region", "laser");
  if (!ls.length) throw new Error("sem lasers");
  const baixo = ls.find((l) => l.modo === "baixo") ?? ls[0];
  at(p, L("cofre_inicio")); T.tick(4);
  p.location = { x: (baixo.x + baixo.x2) / 2 + 0.5, y: baixo.y, z: (baixo.z + baixo.z2) / 2 + 0.5 };
  T.tick(4);
  eq(U.V.dist(p.location, L("cofre_inicio")) < 0.01, true, "voltou para o início");
});
test("Missão 7: laser alto não pega o bebê (passa por baixo)", () => {
  const alto = U.marcas("region", "laser").find((l) => l.modo === "alto");
  if (!alto) return true;
  T.tick(25);
  const pos = { x: (alto.x + alto.x2) / 2 + 0.5, y: alto.y - 1, z: (alto.z + alto.z2) / 2 + 0.5 };
  p.location = { ...pos }; T.tick(4);
  eq(U.V.dist(p.location, pos) < 0.01, true);
});
test("Missão 7: chegar ao cofre entrega o Chip do Robô e libera a Missão 10", () => {
  at(p, L("cofre_fim")); T.tick(4);
  eq(M.feita(p, 7), true); eq(U.contar(p, X("chip_robo")), 1); eq(M.liberada(p, 10), true);
});

// 8 ---------------------------------------------------------------- parkour
test("Missão 8: pontos seguros salvam, cair volta ao último ponto, topo conclui", () => {
  M.iniciar(p, 8);
  at(p, L("parkour_inicio")); T.tick(8);
  at(p, L("parkour_cp_2")); T.tick(8);
  eq(M.dados(p, 8).cp, 2);
  p.location = { x: L("parkour_cp_2").x + 6, y: L("parkour_cp_2").y - 20, z: L("parkour_cp_2").z }; T.tick(8);
  eq(U.V.dist(p.location, L("parkour_cp_2")) < 0.01, true, "voltou ao ponto 2");
  at(p, L("parkour_fim")); T.tick(8);
  eq(M.feita(p, 8), true);
});

// 9 ---------------------------------------------------------------- tesouro
test("Missão 9: tesouros enterrados sob a grama, detector guia e os 5 baús concluem", () => {
  M.iniciar(p, 9);
  eq(U.contar(p, X("detector")), 1);
  const ts = D.pontos.tesouros;
  for (const t of ts) { at(p, U.V.centro(t)); T.tick(45); }
  for (const t of ts) eq(p.dimension.getBlock({ x: t.x, y: t.y - 2, z: t.z }).typeId, X("tesouro"), "baú enterrado");
  const c = p.inv; c.setItem(p.selectedSlotIndex, new ItemStack(X("detector"), 1));
  at(p, U.V.centro(ts[0])); T.tick(4);
  eq(/CAVE AQUI/.test(p.actionbar), true, "detector avisa");
  for (const t of ts) T.blockComps["chefinhox:interagir"].onPlayerInteract({ player: p, block: { location: { x: t.x, y: t.y - 2, z: t.z }, dimension: p.dimension }, dimension: p.dimension }, { params: { tipo: "tesouro" } }), T.tick(8);
  eq(M.feita(p, 9), true);
});

// 10 --------------------------------------------------------------- robô
test("Missão 10: o robô aparece na arena, liga o escudo a 60%, geradores derrubam o escudo e a vitória conclui", () => {
  M.iniciar(p, 10);
  const ar = U.regiao("arena");
  at(p, L("arena_centro")); T.tick(20 * 7);
  const r = T.entities(X("robo"))[0];
  if (!r) throw new Error("robô não apareceu");
  r.location = { ...L("robo_spawn") };
  r.applyDamage(110); T.tick(25);
  eq(R.estadoLuta().escudo, true, "escudo ligado");
  const antes = r.hp; r.applyDamage(30); eq(r.hp, antes, "escudo bloqueia");
  const gs = T.entities(X("gerador")); eq(gs.length, 3);
  gs.forEach((g) => g.applyDamage(50)); T.tick(25);
  eq(R.estadoLuta().escudo, false, "escudo desligado");
  r.applyDamage(500); T.tick(5);
  eq(M.feita(p, 10), true); eq(U.contar(p, X("coroa")), 1);
  return ar !== undefined;
});
test("O robô não é da família 'monster' (o modo Pacífico não apaga o chefão)", () => {
  const d = JSON.parse(fs.readFileSync(path.join(XBP, "entities", "robo.json"), "utf-8"));
  eq(d["minecraft:entity"].components["minecraft:type_family"].family.includes("monster"), false);
});
test("Se o jogo apagar o robô logo ao aparecer, a arena avisa e não fica repetindo a contagem", () => {
  at(p, { x: 0, y: -60, z: 0 });
  const q = T.addPlayer("Teste", { x: 0, y: -60, z: 0 });
  M.iniciar(q, 10); q.inv.setItem(0, new ItemStack(X("chip_robo"), 1));
  at(q, L("arena_centro"));
  let g = 0; while (!T.entities(X("robo")).length && g++ < 300) T.tick(1);
  const r = T.entities(X("robo"))[0]; if (!r) throw new Error("robô não apareceu"); r.remove();
  q.messages.length = 0; T.tick(20 * 3);
  eq(q.messages.some((m) => /Pacífico/.test(m)), true, "aviso");
  T.tick(20 * 8); eq(T.entities(X("robo")).length, 0, "não tentou de novo com o jogador parado");
  at(q, { x: 0, y: -60, z: 0 }); T.tick(40); at(q, L("arena_centro")); T.tick(20 * 7);
  eq(T.entities(X("robo")).length, 1, "tentou de novo depois de sair e voltar");
  for (const e of T.entities(X("robo"))) e.remove(); T.tick(30); q.remove();
});
test("Todas as 10 missões concluídas dão o título de Lenda", () => { T.tick(100); eq(p.hasTag("lenda_babycorp"), true); });
test("Progresso salvo nas propriedades persistentes", () => { const s = JSON.parse(p.getDynamicProperty("cx:estado")); eq(Object.values(s.s).filter((v) => v === 2).length, 10); });

fs.rmSync(TMP, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
