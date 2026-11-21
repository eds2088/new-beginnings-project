// Missões 4 (Show de Talentos), 5 (Detetive), 7 (Cofre de Laser) e 8 (Parkour nas Nuvens).
import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { NX, NB, OW, V, agora, seguro, dizer, barra, titulo, som, somEm, particula, lugar, marcas, jogadores, tirarFoto } from "./util.js";
import { ACOES, PROGRESSO, ativa, dados, salvar, concluir } from "./missoes.js";

// =====================================================================================================
// 4. SHOW DE TALENTOS (sequência de notas)
// =====================================================================================================
const CORES = ["vermelha", "azul", "verde", "amarela"];
const NOME_COR = { vermelha: "§c♥ Vermelho", azul: "§9★ Azul", verde: "§a♣ Verde", amarela: "§e● Amarelo" };
const TOM = { vermelha: 0.7, azul: 0.9, verde: 1.12, amarela: 1.4 };
const RODADAS = [3, 4, 5, 6, 7];
let show = null;   // {p, seq, rodada, fase:'mostra'|'espera', i, t, pisada}
export const estadoShow = () => (show ? { seq: [...show.seq], fase: show.fase, rodada: show.rodada } : null);

const pad = (cor) => marcas("nota", cor)[0];
function acender(cor, ligado) {
  const m = pad(cor);
  if (!m) return;
  seguro(() => {
    const b = OW().getBlock(m);
    if (b && b.typeId === NX + "nota_" + cor) b.setPermutation(b.permutation.withState(/** @type {any} */ ("chefinhox:aceso"), ligado));
  }, "nota/acender");
}
function tocar(cor) {
  const m = pad(cor);
  acender(cor, true);
  if (m) {
    somEm(OW(), V.centro(m), "note.harp", TOM[cor], 1.2);
    particula(OW(), NB + "estrela", V.add(V.centro(m), { x: 0, y: 1.2, z: 0 }));
  }
  system.runTimeout(() => acender(cor, false), 9);
}
function novaRodada(p, rodada, repetir) {
  const d = dados(p, 4);
  if (!repetir || !show?.seq) {
    const seq = [];
    for (let i = 0; i < RODADAS[rodada]; i++) seq.push(CORES[Math.floor(Math.random() * 4)]);
    show = { p, seq, rodada, fase: "mostra", i: 0, t: agora() + 30, pisada: undefined };
  } else show = { ...show, fase: "mostra", i: 0, t: agora() + 30, pisada: undefined };
  d.rodada = rodada;
  titulo(p, `§b§lMÚSICA ${rodada + 1} DE ${RODADAS.length}`, "§fOuça e preste atenção nas luzes...", 26);
}
ACOES[4] = { reiniciar: () => { if (show) show = null; } };
PROGRESSO[4] = (p) => `§f🎵 Músicas acertadas: ${dados(p, 4).rodada ?? 0}/${RODADAS.length}`;

function padSobPe(p) {
  const pe = { x: Math.floor(p.location.x), y: Math.floor(p.location.y - 0.2), z: Math.floor(p.location.z) };
  return CORES.find((c) => { const m = pad(c); return m && m.x === pe.x && m.y === pe.y && m.z === pe.z; });
}
function tickShow() {
  const palco = lugar("palco");
  if (!palco) return;
  if (show && (!show.p.isValid || V.distXZ(show.p.location, palco) > 14 || !ativa(show.p, 4))) {
    if (show.p.isValid) barra(show.p, "§7O show foi pausado. Volte ao palco para continuar.");
    show = null;
  }
  if (!show) {
    const p = jogadores().find((x) => ativa(x, 4) && V.distXZ(x.location, palco) < 3);
    if (p) novaRodada(p, dados(p, 4).rodada ?? 0, false);
    return;
  }
  const p = show.p;
  if (show.fase === "mostra") {
    if (agora() < show.t) return;
    if (show.i < show.seq.length) {
      tocar(show.seq[show.i]);
      barra(p, `§bOuça: ${show.seq.slice(0, show.i + 1).map((c) => NOME_COR[c]).join(" §7• ")}`);
      show.i++;
      show.t = agora() + 16;
    } else {
      show.fase = "espera"; show.i = 0;
      titulo(p, "§e§lSUA VEZ!", "§fPise nos quadrados na mesma ordem", 24);
      som(p, "note.pling", 1.5);
    }
    return;
  }
  const cor = padSobPe(p);
  if (cor && cor !== show.pisada) {
    tocar(cor);
    if (cor === show.seq[show.i]) {
      show.i++;
      barra(p, `§a✔ ${NOME_COR[cor]} §f(${show.i}/${show.seq.length})`);
      if (show.i >= show.seq.length) {
        const d = dados(p, 4);
        const prox = show.rodada + 1;
        d.rodada = prox;
        salvar(p);
        particula(OW(), NB + "confete", V.add(palco, { x: 0, y: 2, z: 0 }));
        if (prox >= RODADAS.length) {
          titulo(p, "§b§lBRAVO! 👏", "§fA plateia aplaude de pé!");
          show = null;
          concluir(p, 4);
          return;
        }
        titulo(p, "§a§lMUITO BEM!", "§fPróxima música...", 24);
        som(p, "random.levelup", 1.5);
        const r = prox;
        show.fase = "pausa";
        system.runTimeout(() => seguro(() => { if (show && show.p.id === p.id) novaRodada(p, r, false); }), 50);
      }
    } else {
      titulo(p, "§c§lOPS!", "§fNota errada. Vamos ouvir de novo!", 24);
      som(p, "note.bass", 0.6);
      show.fase = "pausa";
      system.runTimeout(() => seguro(() => { if (show && show.p.id === p.id) novaRodada(p, show.rodada, true); }), 40);
    }
  }
  show && (show.pisada = cor);
}

// =====================================================================================================
// 5. O MISTÉRIO DO LEITE AZUL
// =====================================================================================================
export const SUSPEITOS = {
  suspeito_jimbo: { nome: "Jimbo", variante: 0,
    fala: "Jimbo NÃO pintou leite! Jimbo só bebe leite BRANCO.\n\nJimbo passou a manhã inteira no treino com a Staci. Pode perguntar pra ela!" },
  suspeito_cozinheiro: { nome: "Cozinheiro Bebê", variante: 1,
    fala: "Eu servi o leite às 10 horas e estava BRANQUINHO!\n\nDepois fui buscar fraldas no depósito. Quando voltei... tudo azul! E o meu avental está limpinho, olha só." },
  suspeito_estagiario: { nome: "Estagiário do Laboratório", variante: 2,
    fala: "Eu? Hã... eu estava no laboratório. O dia todo. Testando... nada! Nenhum corante azul. Nadinha.\n\n§7(Ele está suando e esconde as mãos atrás do jaleco.)" },
  suspeito_trigemeo: { nome: "Trigêmeo", variante: 3,
    fala: "Concordo com tudo que você disser!\n\nMas... eu vi alguém de JALECO BRANCO saindo correndo da cozinha. Concordo com isso também." },
};
const PROVAS = {
  prova_1: "Um frasco vazio com o rótulo: §b\"Corante Azul Brilhante — PROPRIEDADE DO LABORATÓRIO\"§r.",
  prova_2: "Uma folha de horários: §b\"Estagiário — 10h15: teste da Fórmula Azul na COZINHA (o laboratório estava ocupado)\"§r.",
  prova_3: "Pegadas azuis de bebê... e um §bbotão de jaleco§r caído no chão.",
};
const CULPADO = "suspeito_estagiario";
PROGRESSO[5] = (p) => {
  const d = dados(p, 5);
  const fs = d.falou ?? [], pv = d.provas ?? [];
  return Object.entries(SUSPEITOS).map(([k, s]) => `${fs.includes(k) ? "§2✔" : "§0☐"} Conversar com ${s.nome}`).join("\n") + "\n" +
    Object.keys(PROVAS).map((k, i) => `${pv.includes(k) ? "§2✔" : "§0☐"} Prova ${i + 1}`).join("\n");
};

export function conversarSuspeito(p, chave) {
  const s = SUSPEITOS[chave];
  if (!s) return;
  if (!ativa(p, 5)) {
    new ActionFormData().title("§l" + s.nome).body("Oi! Estamos esperando o detetive chegar...\n\n§7(Comece a Missão Extra 5 no Relógio.)").button("Tchau").show(p).catch(() => {});
    return;
  }
  const d = dados(p, 5);
  d.falou ??= []; d.provas ??= [];
  if (!d.falou.includes(chave)) { d.falou.push(chave); salvar(p); }
  const pronto = d.falou.length >= 4 && d.provas.length >= 3;
  const f = new ActionFormData().title("§l" + s.nome).body(s.fala + (pronto ? "\n\n§e§lVocê já tem todas as pistas! Quer acusar alguém?" : `\n\n§8Suspeitos ouvidos: ${d.falou.length}/4 • Provas: ${d.provas.length}/3`));
  f.button("Obrigado!");
  if (pronto) f.button("§l🔎 Acusar o culpado");
  f.show(p).then((r) => { if (!r.canceled && r.selection === 1) seguro(() => acusar(p), "acusar"); }).catch(() => {});
}

function acusar(p) {
  const ks = Object.keys(SUSPEITOS);
  const f = new ActionFormData().title("§lQuem deixou o leite azul?").body("Pense nas pistas:\n• o frasco era do laboratório\n• o teste foi feito na cozinha\n• alguém de jaleco saiu correndo\n• um botão de jaleco caído\n\nQuem é o culpado?");
  ks.forEach((k) => f.button(SUSPEITOS[k].nome));
  f.show(p).then((r) => {
    if (r.canceled || r.selection === undefined) return;
    const k = ks[r.selection];
    seguro(() => {
      if (k === CULPADO) {
        new ActionFormData().title("§a§lCASO RESOLVIDO!").body("§fO Estagiário confessou:\n\n\"Desculpa! Eu queria fazer uma mamadeira AZUL de surpresa para o aniversário da Simmons... e o corante caiu no leite todo!\"\n\n§aMistério resolvido, bebê detetive! O leite já voltou a ser branquinho.").button("Uhul!").show(p).catch(() => {});
        concluir(p, 5);
      } else {
        const motivo = { suspeito_jimbo: "O Jimbo estava no treino com a Staci a manhã toda.", suspeito_cozinheiro: "O cozinheiro estava no depósito e o avental dele está limpo.", suspeito_trigemeo: "O trigêmeo foi quem viu o culpado de jaleco!" }[k];
        new ActionFormData().title("§c§lHmm... não foi!").body(`${motivo}\n\nReveja as pistas e tente de novo.`).button("Tentar de novo").show(p).then(() => acusar(p)).catch(() => {});
        som(p, "note.bass", 0.7);
      }
    }, "acusar/escolha");
  }).catch(() => {});
}

export function examinarProva(p, bloco) {
  const m = marcas("prova").find((x) => x.x === bloco.location.x && x.y === bloco.location.y && x.z === bloco.location.z);
  if (!m) return;
  som(p, "random.orb", 1.4);
  dizer(p, `§e§l🔎 PROVA:§r §f${PROVAS[m.n] ?? "Algo suspeito..."}`);
  if (!ativa(p, 5)) return;
  const d = dados(p, 5);
  d.provas ??= [];
  if (!d.provas.includes(m.n)) { d.provas.push(m.n); salvar(p); barra(p, `§eProvas encontradas: ${d.provas.length}/3`); }
}

// =====================================================================================================
// 7. COFRE DE LASER   e   8. PARKOUR NAS NUVENS
// =====================================================================================================
const pontosSeguros = new Map();   // `${id}:${missao}` -> local
const ultimoAlarme = new Map();
function cpDe(p, id, base) { return pontosSeguros.get(p.id + ":" + id) ?? lugar(base); }

function laserLigado(l, t) {
  if (l.modo !== "pisca") return true;
  const per = Number(l.periodo ?? 70);
  return ((t + Number(l.fase ?? 0)) % per) < per / 2;
}
function tocaLaser(p, l) {
  const y = l.y + 0.5;
  const pe = p.location.y, cabeca = p.location.y + 1.05;
  if (y < pe || y > cabeca) return false;
  const x1 = Math.min(l.x, l.x2), x2 = Math.max(l.x, l.x2) + 1, z1 = Math.min(l.z, l.z2), z2 = Math.max(l.z, l.z2) + 1;
  const largo = 0.25;
  if (l.x === l.x2) return Math.abs(p.location.x - (l.x + 0.5)) < largo + 0.2 && p.location.z >= z1 && p.location.z <= z2;
  return Math.abs(p.location.z - (l.z + 0.5)) < largo + 0.2 && p.location.x >= x1 && p.location.x <= x2;
}
function desenhar(l) {
  const ini = { x: l.x + 0.5, y: l.y + 0.5, z: l.z + 0.5 };
  const fim = { x: l.x2 + 0.5, y: l.y + 0.5, z: l.z2 + 0.5 };
  const d = V.sub(fim, ini);
  const n = Math.max(2, Math.ceil(V.len(d) * 2));
  for (let i = 0; i <= n; i++) particula(OW(), NX + "laser", V.add(ini, V.mul(d, i / n)));
}
const LASERS = () => marcas("region", "laser");
ACOES[7] = { reiniciar: (p) => pontosSeguros.delete(p.id + ":7") };
PROGRESSO[7] = (p) => (pontosSeguros.has(p.id + ":7") ? "§fVocê já passou de um ponto seguro." : "§fComece pela entrada do cofre.");
ACOES[8] = { reiniciar: (p) => pontosSeguros.delete(p.id + ":8") };
PROGRESSO[8] = (p) => `§f☁ Pontos seguros alcançados: ${dados(p, 8).cp ?? 0}/4`;

let qL = 0;
function tickLaser() {
  qL += 2;
  const t = agora();
  const ls = LASERS();
  const ini = lugar("cofre_inicio");
  if (!ini) return;
  const perto = jogadores().filter((p) => V.distXZ(p.location, ini) < 80);
  if (!perto.length) return;
  if (qL % 4 === 0) for (const l of ls) if (laserLigado(l, t)) desenhar(l);
  for (const p of perto) {
    if (!ativa(p, 7)) continue;
    for (const n of [1, 2, 3]) {
      const cp = lugar("cofre_cp_" + n);
      if (cp && V.dist(p.location, cp) < 2.2 && pontosSeguros.get(p.id + ":7") !== cp) {
        pontosSeguros.set(p.id + ":7", cp);
        barra(p, `§a✔ Ponto seguro ${n}/3`);
        som(p, "random.orb", 1.2);
      }
    }
    const fim = lugar("cofre_fim");
    if (fim && V.dist(p.location, fim) < 2.2) {
      pontosSeguros.delete(p.id + ":7");
      dizer(p, "§cUm cofre se abre... §fVocê pegou o §lChip do Robô§r§f! Agora dá para enfrentar o Robô Gigante (Missão Extra 10).");
      concluir(p, 7);
      continue;
    }
    for (const l of ls) {
      if (!laserLigado(l, t) || !tocaLaser(p, l)) continue;
      if (t - (ultimoAlarme.get(p.id) ?? -99) < 20) break;
      ultimoAlarme.set(p.id, t);
      tirarFoto(p, { red: 1, green: 0, blue: 0 });
      som(p, "chefinhox.alarme");
      titulo(p, "§c§l🚨 ALARME!", "§fVocê encostou num laser. Volte e tente de novo!", 26);
      const volta = cpDe(p, 7, "cofre_inicio");
      seguro(() => p.teleport(volta, { dimension: OW() }), "laser/volta");
      break;
    }
  }
}

function tickParkour() {
  const ini = lugar("parkour_inicio");
  if (!ini) return;
  for (const p of jogadores()) {
    if (V.distXZ(p.location, ini) > 140 || p.location.y < 60) continue;
    if (!ativa(p, 8)) continue;
    const d = dados(p, 8);
    for (const n of [1, 2, 3, 4]) {
      const cp = lugar("parkour_cp_" + n);
      if (cp && V.dist(p.location, cp) < 3.5 && (d.cp ?? 0) < n) {
        d.cp = n;
        salvar(p);
        pontosSeguros.set(p.id + ":8", cp);
        titulo(p, `§b☁ Ponto seguro ${n}/4`, "§fSe cair, você volta para cá", 24);
        som(p, "random.orb", 1.2 + n * 0.1);
      }
    }
    const fim = lugar("parkour_fim");
    if (fim && V.dist(p.location, fim) < 3.5) {
      particula(OW(), NB + "confete", V.add(fim, { x: 0, y: 2, z: 0 }));
      concluir(p, 8);
      continue;
    }
    const volta = (d.cp && lugar("parkour_cp_" + d.cp)) || ini;
    if (p.location.y < volta.y - 12) {
      seguro(() => { p.teleport(volta, { dimension: OW() }); p.addEffect("slow_falling", 20, { amplifier: 0, showParticles: false }); }, "parkour/volta");
      barra(p, "§bOps! De volta ao ponto seguro.");
    }
  }
}

export function iniciarDesafios() {
  system.runInterval(() => seguro(tickShow, "show"), 2);
  system.runInterval(() => seguro(tickLaser, "laser"), 2);
  system.runInterval(() => seguro(tickParkour, "parkour"), 4);
}
