// As 10 Missões Extras: textos, estado por jogador, menu do Relógio e prêmios.
import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { NX, NB, V, seguro, dizer, titulo, som, particula, dar, tem, pget, pset, lugar } from "./util.js";
import { DADOS } from "./dados.js";

export const MISSOES = [
  { id: 1, nome: "O Ursinho Fujão", cor: "§6", onde: "Parque Infantil", ir: "ursinho_casa",
    historia: "Uma gota da Fórmula Secreta caiu no ursinho de pelúcia do Tim... e ele GANHOU VIDA! Agora ele corre pelo parque e não quer voltar para casa.",
    passos: ["Vá ao Parque Infantil.", "Ache o Ursinho Fujão (um ursinho grande e marrom).", "Ele foge de você! Corra atrás e bata nele 3 vezes para pegá-lo."],
    premio: { moedas: 15, itens: [[NX + "mamadeira_arcoiris", 3]] } },
  { id: 2, nome: "Clique! Fotos para a Marsha", cor: "§d", onde: "O mundo todo", ir: "qg_tina",
    historia: "A repórter Marsha Krinkle quer uma reportagem especial no Canal 8 sobre os bebês mais famosos. Ela te emprestou a Câmera Instantânea!",
    passos: ["Mire com a Câmera Instantânea e use para tirar a foto.", "Fotografe: Poderoso Chefinho, Staci, Jimbo, Mega Fat CEO Baby, Bootsy Calico e a Mamadeira Gigante."],
    premio: { moedas: 20, itens: [[NX + "oculos_espiao", 1]] } },
  { id: 3, nome: "Corrida Maluca de Carrinhos", cor: "§e", onde: "Rua Templeton e Cidade", ir: "corrida_largada",
    historia: "É o Grande Prêmio dos Bebês! Passe por todos os pontos dourados pela cidade antes do tempo acabar. Vale correr a pé ou de Carrinho de Bebê.",
    passos: ["Vá para a largada na Rua Templeton (a oeste da casa).", "Fique parado na largada: 3, 2, 1... JÁ!", "Passe pelos 8 pontos dourados em menos de 3 minutos e 20 segundos."],
    premio: { moedas: 20, itens: [[NX + "mamadeira_arcoiris", 3], [NB + "mamadeira_velocidade", 2]] } },
  { id: 4, nome: "Show de Talentos dos Bebês", cor: "§b", onde: "Palco dos Bebês (Distrito das Missões)", ir: "palco",
    historia: "O Palco dos Bebês vai ter um show musical! Preste atenção nas notas coloridas e repita a música pisando nos quadrados do palco.",
    passos: ["Vá ao Palco dos Bebês, no Distrito das Missões (ao norte do bairro).", "Fique na frente dos 4 quadrados coloridos.", "Veja a sequência de luzes e sons e repita pisando nos quadrados na mesma ordem.", "Acerte as 5 músicas (cada uma é maior que a outra)."],
    premio: { moedas: 20, itens: [[NX + "capa_heroi", 1]] } },
  { id: 5, nome: "O Mistério do Leite Azul", cor: "§9", onde: "Delegacia dos Bebês (Distrito das Missões)", ir: "delegacia",
    historia: "Alguém deixou TODO o leite do refeitório AZUL! Seja um bebê detetive: converse com os suspeitos, examine as provas e descubra o culpado.",
    passos: ["Vá à Delegacia dos Bebês, no Distrito das Missões.", "Converse com os 4 suspeitos.", "Examine as 3 provas (toque nelas).", "Converse com qualquer suspeito e escolha \"Acusar o culpado\"."],
    premio: { moedas: 25, itens: [[NB + "mamadeira_dourada", 2]] } },
  { id: 6, nome: "Resgate dos Filhotes Perdidos", cor: "§a", onde: "Abrigo de Filhotes (norte da Área de Aventuras)", ir: "abrigo_entrada",
    historia: "Nem todo filhote é do mal! Cinco filhotinhos fugiram da Puppy Co e estão perdidos na floresta. A Dona Rosa, do Abrigo de Filhotes, precisa da sua ajuda.",
    passos: ["Vá ao Abrigo de Filhotes.", "Segure um OSSO na mão: os filhotes perdidos seguem você.", "Leve os 5 filhotes para dentro do cercado do abrigo."],
    premio: { moedas: 25, itens: [[NB + "ursinho_confete", 4], [NB + "mamadeira", 6]] } },
  { id: 7, nome: "Missão Laser na Puppy Co", cor: "§c", onde: "Cofre de Laser (norte da Puppy Co)", ir: "cofre_inicio",
    historia: "O Francis Francis escondeu o CHIP do Robô Gigante num cofre cheio de lasers! Encostar num laser liga o alarme e você volta para o último ponto seguro.",
    passos: ["Vá ao Cofre de Laser, ao norte da Puppy Co.", "Pule os lasers baixos, passe por baixo dos lasers altos (você é um bebê pequeno!) e espere os lasers que piscam apagarem.", "Chegue ao cofre no final e pegue o Chip do Robô."],
    premio: { moedas: 30, itens: [[NX + "chip_robo", 1]] } },
  { id: 8, nome: "Parkour nas Nuvens", cor: "§f", onde: "Céu ao lado da Baby Corp", ir: "parkour_inicio",
    historia: "A Staci montou um circuito de treino nas nuvens. Pule de nuvem em nuvem e use a Cordinha com Gancho para chegar ao topo!",
    passos: ["Use \"Ir até lá\" no Relógio para chegar à largada nas nuvens.", "Pule pelas plataformas. Nas paredes altas, use o Gancho da Staci.", "Se cair, você volta para o último ponto seguro.", "Chegue ao troféu no topo."],
    premio: { moedas: 30, itens: [[NX + "trofeu", 1], [NB + "mamadeira_superpulo", 3]] } },
  { id: 9, nome: "Caça ao Tesouro do Bebê Pirata", cor: "§6", onde: "Área de Aventuras", ir: "aventura_entrada",
    historia: "Um bebê pirata enterrou 5 baús de tesouro na Área de Aventuras. Use o Detector de Tesouros: quanto mais perto, mais rápido ele apita!",
    passos: ["Segure o Detector de Tesouros na mão.", "Siga as dicas (frio, morno, quente!) e a direção que aparece na tela.", "Quando aparecer \"CAVE AQUI\", quebre a grama e toque no baú.", "Abra os 5 baús."],
    premio: { moedas: 40, itens: [[NB + "mamadeira_dourada", 3]] } },
  { id: 10, nome: "O Robô Gigante do Francis", cor: "§4", onde: "Arena do Robô (Distrito das Missões)", ir: "arena_entrada", precisa: 7,
    historia: "Com o Chip do Robô, o Francis Francis ligou seu Robô-Cão Gigante para destruir a Baby Corp! Enfrente o robô na Arena. Dica: quando ele ligar o escudo, destrua os 3 geradores!",
    passos: ["Tenha o Chip do Robô (Missão 7).", "Entre na Arena do Robô: o robô aparece!", "Desvie da onda de choque (quando ele pular, afaste-se).", "Quando aparecer o escudo, destrua os 3 geradores vermelhos.", "Derrote o Robô Gigante!"],
    premio: { moedas: 100, itens: [[NX + "coroa", 1], [NX + "trofeu", 1], [NB + "mamadeira_dourada", 5]] } },
];
export const missao = (id) => MISSOES[id - 1];

// ---------------------------------------------------------------- estado por jogador
const cache = new Map();
/** @returns {{s:Record<string,number>, d:Record<string,any>}} */
export function estado(p) {
  let e = cache.get(p.id);
  if (!e) {
    e = { s: {}, d: {} };
    const raw = pget(p, "estado", undefined);
    if (typeof raw === "string") seguro(() => { const o = JSON.parse(raw); e.s = o.s ?? {}; e.d = o.d ?? {}; }, "estado");
    cache.set(p.id, e);
  }
  return e;
}
export const salvar = (p) => pset(p, "estado", JSON.stringify(estado(p)));
export const status = (p, id) => estado(p).s[id] ?? 0;          // 0 nova, 1 em andamento, 2 concluída
export const ativa = (p, id) => status(p, id) === 1;
export const feita = (p, id) => status(p, id) === 2;
export function dados(p, id) { const e = estado(p); e.d[id] ??= {}; return e.d[id]; }
export const liberada = (p, id) => !missao(id).precisa || feita(p, missao(id).precisa) || tem(p, NX + "chip_robo");

/** Ganchos por missão: { iniciar(p), reiniciar(p) } registrados pelos módulos de mecânica. */
export const ACOES = {};

export function iniciar(p, id) {
  const e = estado(p);
  if (feita(p, id)) return;
  if (e.s[id] !== 1) {
    e.s[id] = 1;
    salvar(p);
    titulo(p, `${missao(id).cor}§lMISSÃO EXTRA ${id}`, `§f${missao(id).nome}`);
    som(p, "note.pling", 1.2);
  }
  seguro(() => ACOES[id]?.iniciar?.(p), "iniciar " + id);
  dizer(p, `${missao(id).cor}§l[Missão Extra ${id}: ${missao(id).nome}]§r\n§7${missao(id).historia}\n§f${missao(id).passos.map((t, i) => `${i + 1}. ${t}`).join("\n")}`);
}

export function reiniciar(p, id) {
  const e = estado(p);
  e.d[id] = {};
  if (e.s[id] !== 2) e.s[id] = 1;
  salvar(p);
  seguro(() => ACOES[id]?.reiniciar?.(p), "reiniciar " + id);
  seguro(() => ACOES[id]?.iniciar?.(p), "iniciar " + id);
  dizer(p, `§eMissão ${id} recomeçada.`);
}

export function concluir(p, id) {
  const e = estado(p);
  if (e.s[id] === 2) return;
  e.s[id] = 2;
  salvar(p);
  const m = missao(id);
  dar(p, NB + "moeda", m.premio.moedas);
  for (const [it, n] of m.premio.itens) dar(p, String(it), Number(n));
  titulo(p, "§a§lMISSÃO CONCLUÍDA!", `§f${m.nome}`, 70);
  som(p, "chefinho.missao");
  som(p, "random.levelup", 1.2);
  particula(p.dimension, NB + "confete", V.add(p.location, { x: 0, y: 1.5, z: 0 }));
  dizer(p, `§a§l✔ Missão Extra ${id} concluída: ${m.nome}§r §7(+${m.premio.moedas} moedas e prêmios no inventário)`);
  for (const o of world.getAllPlayers()) if (o.id !== p.id) dizer(o, `§7${p.name} concluiu a Missão Extra §f${m.nome}§7!`);
  const total = MISSOES.filter((x) => feita(p, x.id)).length;
  if (total === MISSOES.length) system.runTimeout(() => seguro(() => {
    titulo(p, "§6§lLENDA DA BABY CORP", "§fTodas as 10 Missões Extras concluídas!", 100);
    p.addTag("lenda_babycorp");
  }), 80);
  else system.runTimeout(() => seguro(() => dizer(p, `§7Missões Extras concluídas: §f${total}/10§7. Use o §bRelógio de Missões§7 para ver as próximas.`)), 60);
}

// ---------------------------------------------------------------- menus
/** Linhas de progresso de cada missão (preenchidas pelos módulos). */
export const PROGRESSO = {};

function icone(p, m) {
  if (feita(p, m.id)) return "§2✔ ";
  if (!liberada(p, m.id)) return "§8🔒 ";
  if (ativa(p, m.id)) return "§6➤ ";
  return "§0";
}

export function menuMissoes(p, saudacao) {
  const n = MISSOES.filter((m) => feita(p, m.id)).length;
  const f = new ActionFormData().title("§lMissões Extras").body((saudacao ? saudacao + "\n\n" : "") + `§7Concluídas: §f${n}/10§r\n§7Escolha uma missão:`);
  for (const m of MISSOES) f.button(`${icone(p, m)}${m.id}. ${m.nome}\n§8${m.onde}`);
  f.button("Fechar");
  f.show(p).then((r) => {
    if (r.canceled || r.selection === undefined || r.selection >= MISSOES.length) return;
    seguro(() => menuMissao(p, MISSOES[r.selection].id), "menu");
  }).catch(() => {});
}

export function menuMissao(p, id) {
  const m = missao(id);
  const st = status(p, id);
  let corpo = `${m.cor}§l${m.nome}§r\n§8📍 ${m.onde}§r\n\n§f${m.historia}\n\n§l§0Passo a passo:§r\n` + m.passos.map((t, i) => `§0${i + 1}. ${t}`).join("\n");
  const prog = seguro(() => PROGRESSO[id]?.(p), "progresso");
  if (st === 1 && prog) corpo += `\n\n§l§6Seu progresso:§r\n${prog}`;
  if (st === 2) corpo += "\n\n§2§l✔ Missão concluída!§r §8Você pode jogar de novo pelo botão Recomeçar (sem prêmio).";
  if (!liberada(p, id)) corpo += `\n\n§c🔒 Primeiro conclua a Missão Extra ${m.precisa} para conseguir o Chip do Robô.`;
  const f = new ActionFormData().title(`§lMissão ${id}`).body(corpo);
  const botoes = [];
  if (liberada(p, id) && st !== 2) { f.button(st === 1 ? "Continuar missão" : "§lComeçar missão"); botoes.push("comecar"); }
  if (liberada(p, id)) { f.button("Ir até lá (viagem rápida)"); botoes.push("ir"); }
  if (st >= 1) { f.button("Recomeçar"); botoes.push("reiniciar"); }
  f.button("Voltar"); botoes.push("voltar");
  f.show(p).then((r) => {
    if (r.canceled || r.selection === undefined) return;
    const b = botoes[r.selection];
    seguro(() => {
      if (b === "comecar") iniciar(p, id);
      else if (b === "ir") irPara(p, id);
      else if (b === "reiniciar") { if (st === 2) { estado(p).s[id] = 1; salvar(p); } reiniciar(p, id); }
      else menuMissoes(p);
    }, "menu missao");
  }).catch(() => {});
}

export function irPara(p, id) {
  const m = missao(id);
  const destino = lugar(m.ir) ?? DADOS.lugares[m.ir];
  if (!destino) { dizer(p, "§cNão encontrei o lugar desta missão."); return; }
  if (!ativa(p, id) && !feita(p, id)) iniciar(p, id);
  particula(p.dimension, NB + "teleporte", V.add(p.location, { x: 0, y: 0.8, z: 0 }));
  seguro(() => p.addEffect("slowness", 20, { amplifier: 6, showParticles: false }));
  system.runTimeout(() => seguro(() => {
    if (!p.isValid) return;
    p.teleport({ x: destino.x, y: destino.y + 0.1, z: destino.z }, { dimension: world.getDimension("overworld"), checkForBlocks: false });
    som(p, "mob.shulker.teleport", 1.2);
    particula(p.dimension, NB + "teleporte", V.add(destino, { x: 0, y: 0.8, z: 0 }));
  }, "ir"), 20);
}

world.afterEvents.playerLeave.subscribe((ev) => cache.delete(ev.playerId));
