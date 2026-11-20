// Medidor de Amor: pontuação real do mundo (bebês x filhotes) + Telão do Amor na Baby Corp.
import { world, system } from "@minecraft/server";
import { OW, V, wget, wset, marcas, seguro, titulo, som, chunkCarregado, naBabyCorp, NS } from "./util.js";

const MIN = 20, MAX = 100, INICIAL = 55, ALERTA = 45;
let valor = INICIAL;
let desenhado = -1;
let pisca = false;

export const amorBebes = () => Math.round(valor);
export const amorFilhotes = () => 100 - Math.round(valor);
export const emAlerta = () => valor < ALERTA;

export function iniciarAmor() {
  valor = Number(wget("amor", INICIAL));
  placar();
}

export function mudarAmor(delta, motivo) {
  const antes = Math.round(valor);
  valor = Math.max(MIN, Math.min(MAX, valor + delta));
  wset("amor", valor);
  const depois = Math.round(valor);
  if (depois !== antes) {
    placar();
    if (motivo) {
      const cor = delta > 0 ? "§d" : "§c";
      for (const p of world.getAllPlayers()) {
        seguro(() => p.onScreenDisplay.setActionBar(`${cor}Amor pelos bebês ${delta > 0 ? "+" : ""}${depois - antes}% §7(${motivo}) §f→ ${depois}%`));
      }
    }
    if (antes >= ALERTA && depois < ALERTA) alerta();
  }
}

function alerta() {
  for (const p of world.getAllPlayers()) {
    titulo(p, "§c§lALERTA NA BABY CORP", "§fOs bebês estão perdendo popularidade!");
    som(p, "note.pling", 0.6);
  }
}

function placar() {
  seguro(() => {
    const sb = world.scoreboard;
    const obj = sb.getObjective("chefinho_amor") ?? sb.addObjective("chefinho_amor", "§d§lMedidor de Amor");
    obj.setScore("§dAmor pelos Bebês", amorBebes());
    obj.setScore("§bAmor pelos Filhotes", amorFilhotes());
  }, "placar");
}

// ------------------------------------------------------------ telão
const COR_BEBES = "minecraft:pink_concrete";
const COR_FILHOTES = "minecraft:light_blue_concrete";
const VAZIO = "minecraft:gray_concrete";
const TELA = NS + "tela";

function celulas(t) {
  // devolve função (coluna, linha) -> posição, com coluna 0 = esquerda de quem olha e linha 0 = base
  const eixoX = t.x !== t.x2;
  const n = eixoX ? Math.abs(t.x2 - t.x) + 1 : Math.abs(t.z2 - t.z) + 1;
  const sx = Math.sign(t.x2 - t.x), sz = Math.sign(t.z2 - t.z);
  return { colunas: n, linhas: Math.abs(t.y2 - t.y) + 1, pos: (c, l) => ({ x: t.x + (eixoX ? sx * c : 0), y: Math.min(t.y, t.y2) + l, z: t.z + (eixoX ? 0 : sz * c) }) };
}

function desenhar(forcar) {
  const telas = marcas("region", "telao");
  if (!telas.length) return;
  const b = amorBebes();
  const chave = b * 2 + (emAlerta() && pisca ? 1 : 0);
  if (!forcar && chave === desenhado) return;
  const dim = OW();
  for (const t of telas) {
    if (!chunkCarregado(dim, t) || !chunkCarregado(dim, { x: t.x2, y: t.y2, z: t.z2 })) return;
    const g = celulas(t);
    const util = g.colunas - 2;
    const cheioB = Math.round((util * b) / 100);
    const cheioF = Math.round((util * (100 - b)) / 100);
    const topo = g.linhas - 1;
    for (let c = 0; c < g.colunas; c++) {
      for (let l = 0; l < g.linhas; l++) {
        let tipo = TELA;
        const dentro = c >= 1 && c <= util;
        if (l === topo) tipo = "minecraft:white_concrete";
        else if (l === topo - 2 || l === topo - 3) tipo = dentro ? (c <= cheioB ? COR_BEBES : VAZIO) : TELA;
        else if (l === topo - 5 || l === topo - 6) tipo = dentro ? (c <= cheioF ? COR_FILHOTES : VAZIO) : TELA;
        else if (l === 0) tipo = emAlerta() ? (pisca ? "minecraft:red_concrete" : TELA) : b >= 50 ? "minecraft:lime_concrete" : "minecraft:yellow_concrete";
        seguro(() => {
          const bl = dim.getBlock(g.pos(c, l));
          if (bl && bl.typeId !== tipo) bl.setType(tipo);
        }, "telao/bloco");
      }
    }
    textoTelao(dim, t, g, b);
  }
  desenhado = chave;
}

function textoTelao(dim, t, g, b) {
  const frente = { south: { x: 0, z: 1 }, north: { x: 0, z: -1 }, east: { x: 1, z: 0 }, west: { x: -1, z: 0 } }[t.viewer ?? "south"] ?? { x: 0, z: 1 };
  const meio = g.pos(Math.floor(g.colunas / 2), 0);
  const topo = g.linhas - 1;
  const linhas = [
    [topo + 0.2, `§f§lMEDIDOR DE AMOR §7— Baby Corp`],
    [topo - 2.3, `§d§lAMOR PELOS BEBÊS: ${b}%`],
    [topo - 5.3, `§b§lAMOR PELOS FILHOTES: ${100 - b}%`],
    [0.2, emAlerta() ? "§c§l⚠ ALERTA: os bebês estão perdendo popularidade! Façam missões!" : b >= 50 ? "§a§lOs bebês estão na frente! Continue assim." : "§e§lAtenção: os filhotes estão passando na frente!"],
  ];
  const base = { x: meio.x + 0.5 + frente.x * 0.9, y: meio.y, z: meio.z + 0.5 + frente.z * 0.9 };
  const existentes = dim.getEntities({ type: NS + "texto", tags: ["telao_txt"], location: base, maxDistance: 20 });
  linhas.forEach(([dy, txt], i) => {
    let e = existentes.find((x) => x.hasTag("telao_" + i));
    if (!e) {
      e = dim.spawnEntity(NS + "texto", { x: base.x, y: base.y + dy, z: base.z });
      e.addTag("telao_txt");
      e.addTag("telao_" + i);
    }
    if (e.nameTag !== txt) e.nameTag = txt;
  });
}

export function iniciarTelao() {
  system.runInterval(() => {
    pisca = !pisca;
    seguro(() => desenhar(false), "telao");
  }, 20);
  // popularidade cai devagar se ninguém ajuda os bebês (só enquanto há jogadores)
  system.runInterval(() => {
    if (world.getAllPlayers().length && valor > 35) mudarAmor(-1, "o tempo passa e os filhotes fazem sucesso");
  }, 20 * 60 * 8);
}

export function resumoAmor() {
  const b = amorBebes();
  const barra = (v, cor) => cor + "█".repeat(Math.round(v / 5)) + "§8" + "█".repeat(20 - Math.round(v / 5));
  return `§d§lAmor pelos Bebês: ${b}%§r\n${barra(b, "§d")}\n\n§b§lAmor pelos Filhotes: ${100 - b}%§r\n${barra(100 - b, "§b")}\n\n` +
    (emAlerta() ? "§c⚠ ALERTA: os bebês estão perdendo popularidade!§r\nComplete missões e ajude os bebês do parque para subir o medidor."
      : "§aSituação sob controle.§r Missões e boas ações aumentam o amor pelos bebês.");
}
export { naBabyCorp, V };
