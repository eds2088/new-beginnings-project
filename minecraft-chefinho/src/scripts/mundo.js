// Mundo vivo: blocos interativos, NPCs (conversa, lojas, rotinas), inimigos, defesa da sede, colecionáveis.
import { world, system, TimeOfDay } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import {
  NS, OW, V, agora, seguro, dizer, barra, titulo, som, somEm, particula, wget, wset, inventario, maoItem, dar, tirar, tem, recarga,
  MARCAS, marcas, lugar, naBabyCorp, chunkCarregado, jogadoresPerto, ehInimigo, familia,
} from "./util.js";
import { DATA } from "./data.js";
import { evento, falaDeMissao, estado, secundaria, salvarEstado, passoAtual, missaoAtual } from "./missoes.js";
import { mudarAmor } from "./amor.js";
import { menuComputador, menuLoja } from "./menus.js";
import { pisouPortal } from "./viagem.js";

const I = (id) => NS + id;
const VILOES = ["francis", "eugene", "bootsy", "estes", "armstrong"];

// =====================================================================================================
// BLOCOS INTERATIVOS (componente personalizado "chefinho:interagir")
// =====================================================================================================
const BAUS = {
  quarto_tim: [["chapinha_babycorp", 1], ["moeda", 5], ["blocos_montar", 8]],
  parque: [["moeda", 8], ["ursinho_confete", 4], ["mamadeira", 2]],
  cidade: [["moeda", 10], ["binoculo", 1]],
  puppyco: [["moeda", 12], ["flecha_efeito", 8], ["minecraft:cooked_beef", 4]],
  labirinto: [["moeda", 15], ["mamadeira_superpulo", 2], ["dino_capuz", 1], ["dino_corpo", 1], ["dino_pernas", 1]],
  po_de_ouro: [["po_de_ouro", 1], ["moeda", 10]],
  deposito: [["lancador_fraldas", 1], ["moeda", 8], ["flecha_brinquedo", 16]],
  arquivos: [["leite_estelar", 1], ["moeda", 8]],
  babycorp_telhado: [["moeda", 20], ["mamadeira_dourada", 1], ["cobertor", 1]],
};
const ALTURA_ASSENTO = { [I("cadeira")]: 0.2, [I("banco")]: 0.25, [I("cadeirao")]: 0.5 };

function marcaPerto(kind, loc, raio = 2.5) {
  let melhor, d = raio;
  for (const m of MARCAS) {
    if (m.k !== kind) continue;
    const dd = V.dist(m, loc);
    if (dd <= d) { d = dd; melhor = m; }
  }
  return melhor;
}

function encherMamadeira(p, bloco) {
  const c = inventario(p);
  const slot = p.selectedSlotIndex;
  const it = c?.getItem(slot);
  if (!c || !it || it.typeId !== I("mamadeira_vazia")) {
    barra(p, "§7Segure uma §fMamadeira Vazia§7 e toque no leite para encher.");
    return;
  }
  if (it.amount > 1) { it.amount -= 1; c.setItem(slot, it); } else c.setItem(slot, undefined);
  dar(p, I("mamadeira"), 1);
  const loc = V.add(bloco.location, { x: 0.5, y: 0.6, z: 0.5 });
  particula(p.dimension, I("leite"), loc);
  somEm(p.dimension, loc, "bucket.fill_water", 1.5);
  barra(p, "§fMamadeira cheia de leite!");
  evento(p, "encher");
}

function sentar(p, bloco) {
  const dim = p.dimension;
  const loc = { x: bloco.location.x + 0.5, y: bloco.location.y + (ALTURA_ASSENTO[bloco.typeId] ?? 0.2), z: bloco.location.z + 0.5 };
  for (const e of dim.getEntities({ type: I("assento"), location: loc, maxDistance: 0.6 })) {
    if (e.getComponent("minecraft:rideable")?.getRiders().length) { barra(p, "§7Este lugar já está ocupado."); return; }
    e.remove();
  }
  const a = dim.spawnEntity(I("assento"), loc);
  if (bloco.typeId === I("cadeirao")) a.addTag("cadeirao");
  a.getComponent("minecraft:rideable")?.addRider(p);
  barra(p, "§7Sentado. Agache (ou pule) para levantar.");
}

function abrirBau(p, bloco) {
  const m = marcaPerto("bau", bloco.location);
  if (!m) { barra(p, "§7Este baú de brinquedos está vazio."); return; }
  const s = secundaria(p);
  s.bau ??= [];
  if (!s.bau.includes(m.n)) {
    s.bau.push(m.n);
    salvarEstado(p);
    const itens = BAUS[m.n] ?? [["moeda", 5]];
    for (const [id, n] of itens) dar(p, id.includes(":") ? id : I(id), n);
    somEm(p.dimension, bloco.location, "random.chestopen", 1.2);
    particula(p.dimension, I("estrela"), V.add(bloco.location, { x: 0.5, y: 1.1, z: 0.5 }));
    dizer(p, "§6Baú de brinquedos:§r " + itens.map(([id, n]) => `${DATA.itens[I(id)]?.nome ?? id}${n > 1 ? " x" + n : ""}`).join(", "));
  } else barra(p, "§7Você já pegou os presentes deste baú.");
  evento(p, "bau", m.n);
}

function usarMaquina(p, bloco) {
  const ls = lugar("lab_secreto");
  const local = ls && V.dist(bloco.location, ls) < 14 ? "lab_secreto" : naBabyCorp(bloco.location) ? "laboratorio" : "outro";
  const passo = passoAtual(p);
  const t = passo?.tarefas.find((x) => x.ev === "maquina");
  if (t && t.alvo === local) {
    if (local === "laboratorio") {
      const ing = [I("bico_dourado"), I("leite_estelar"), I("po_de_ouro")];
      if (ing.every((id) => tem(p, id))) {
        ing.forEach((id) => tirar(p, id, 1));
        dar(p, I("mamadeira_dourada"), 3);
        titulo(p, "§6§lMAMADEIRA DOURADA", "§fFórmula desbloqueada!");
      } else if (tem(p, I("mamadeira_dourada"))) {
        // já fez a mamadeira na bancada: a máquina só confirma a fórmula
        titulo(p, "§6§lFÓRMULA CONFIRMADA", "§fSua Mamadeira Dourada está perfeita!");
      } else {
        const nomes = { [I("bico_dourado")]: "Bico Dourado", [I("leite_estelar")]: "Leite Estelar", [I("po_de_ouro")]: "Pó de Ouro" };
        dizer(p, "§cFalta: " + ing.filter((id) => !tem(p, id)).map((id) => nomes[id]).join(", ") + ".");
        return;
      }
    }
    particula(p.dimension, I("dourado"), V.add(bloco.location, { x: 0.5, y: 1.2, z: 0.5 }));
    somEm(p.dimension, bloco.location, "beacon.activate", 1.4);
    evento(p, "maquina", local);
    return;
  }
  // fora de missão: quem já desbloqueou a fórmula pode fabricar mais
  if (estado(p).m >= 7 && [I("bico_dourado"), I("leite_estelar"), I("po_de_ouro")].every((id) => tem(p, id))) {
    [I("bico_dourado"), I("leite_estelar"), I("po_de_ouro")].forEach((id) => tirar(p, id, 1));
    dar(p, I("mamadeira_dourada"), 3);
    somEm(p.dimension, bloco.location, "beacon.activate", 1.4);
    return;
  }
  barra(p, "§7A máquina zumbe... Ela mistura fórmulas especiais durante as missões do laboratório.");
  som(p, "random.click");
}

function usarArquivo(p, bloco) {
  const doc = lugar("puppyco_documentos");
  const passo = passoAtual(p);
  if (doc && V.dist(bloco.location, doc) < 3 && passo?.tarefas.some((x) => x.ev === "arquivo")) {
    somEm(p.dimension, bloco.location, "block.barrel.open", 1.0);
    titulo(p, "§c§lDOCUMENTOS SECRETOS", "§fAgora leve para o Chefinho!");
    evento(p, "arquivo", "puppyco");
    return;
  }
  const frases = ["Relatórios de fraldas do 3º trimestre.", "Pasta: 'Planos de soneca estratégica'.", "Um desenho de giz de cera muito bem arquivado.", "Fichas de funcionários: todos bebês.", "Memorando: 'Mais leite no refeitório'."];
  barra(p, "§7" + frases[Math.floor(Math.random() * frases.length)]);
  som(p, "block.barrel.open", 1.3);
}

function descansar(p, bloco) {
  seguro(() => p.setSpawnPoint({ dimension: p.dimension, x: bloco.location.x, y: bloco.location.y + 1, z: bloco.location.z }), "berco/spawn");
  p.addEffect("regeneration", 120, { amplifier: 1, showParticles: false });
  som(p, "chefinho.bebe", 0.8);
  const t = world.getTimeOfDay();
  if (t > 12500 && t < 23500) { world.setTimeOfDay(TimeOfDay.Sunrise); dizer(p, "§eVocê tirou uma soneca no berço. Bom dia!"); }
  else dizer(p, "§eDescansou no berço. §7Ponto de renascimento definido aqui.");
}

const INTERACOES = {
  leite: encherMamadeira,
  computador: (p) => menuComputador(p),
  sentar,
  cadeirao: sentar,
  berco: descansar,
  maquina: usarMaquina,
  arquivo: usarArquivo,
  bau: abrirBau,
  pista: (p, bloco) => {
    const m = marcaPerto("pista", bloco.location);
    som(p, "random.orb", 1.5);
    const dicas = { pista_1: "Um frasco vazio com etiqueta rasgada: \"...levado para as ruínas da floresta\".", pista_2: "Pegadas pequenas e um bilhete: \"O resto está no laboratório escondido na cidade\".", pista_3: "Anotações: \"A fórmula está dentro da Máquina de Fórmulas deste laboratório\"." };
    dizer(p, "§e§lPISTA:§r §f" + (m ? dicas[m.n] ?? "Algo suspeito..." : "Um papel sem importância."));
    if (m) evento(p, "pista", m.n);
  },
  portal: (p) => pisouPortal(p),
};

export function registrarBlocos(reg) {
  reg.registerCustomComponent("chefinho:interagir", {
    onPlayerInteract: (ev, pr) => {
      const a = /** @type {any} */ (pr.params) ?? {};
      const p = ev.player;
      if (!p || !recarga(p, "bloco", 6)) return;
      const fn = INTERACOES[a.tipo];
      if (fn) seguro(() => fn(p, ev.block), "bloco/" + a.tipo);
    },
    onStepOn: (ev, pr) => {
      const a = /** @type {any} */ (pr.params) ?? {};
      if (a.tipo === "portal" && ev.entity && ev.entity.typeId === "minecraft:player") seguro(() => pisouPortal(ev.entity), "portal");
    },
  });
}

// =====================================================================================================
// NPCs: aparecem a partir dos marcadores do mapa, têm casa/raio de passeio, conversam e vendem.
// =====================================================================================================
const FALAS = {
  chefinho: ["Tempo é leite, agente. O que você quer?", "Um bebê de terno resolve qualquer problema.", "Cookies são para quem fecha negócio."],
  staci: ["Treinar todo dia! Arco, martelo e gancho!", "Eu anoto tudo. TUDO.", "Quer apostar corrida até o topo da torre?"],
  jimbo: ["Jimbo forte! Jimbo ajuda!", "Tem lanchinho?", "Eu seguro a porta. E a parede."],
  trigemeo: ["Você me achou! ...Concordo!", "Sim, chefe! Ah, é você.", "Ótima ideia! Qual era a ideia?"],
  mega_fat: ["Eu sou o presidente desta empresa! Wunderbar!", "Os números do amor precisam subir, ja?", "Meu andador é de última geração."],
  magnus: ["O senhor presidente está muito ocupado.", "Agende um horário comigo."],
  hendershot: ["Relatório na minha mesa até a hora da soneca.", "A simulação diz que você é promissor."],
  simmons: ["Ciência de bebê é coisa séria.", "Não toque nos tubos. Bom, pode tocar um pouco."],
  amal: ["As contas de fraldas não fecham sozinhas.", "Planilhas, planilhas, planilhas."],
  funcionario: ["Mais um dia de trabalho na Baby Corp!", "Você viu o Telão do Amor hoje?", "Hora do leite já passou?", "Reunião às três. Depois da soneca."],
  cientista: ["Estamos testando uma mamadeira nova.", "A fórmula precisa de mais 2 ml de fofura.", "Cuidado, piso recém-esterilizado."],
  guarda: ["Área segura, agente.", "Nenhum filhote passa por mim.", "Crachá, por favor. Brincadeira."],
  tina: ["Eu também sou da Baby Corp, sabia?", "Família é o melhor negócio."],
  bebe: ["Gu-gu!", "Dá-dá!", "Bola! Bola!", "(risadinha de bebê)"],
  tim: ["Meu irmãozinho é um espião? Eu sabia!", "Quer brincar de aventura comigo?", "O Lam-Lam é o melhor bicho de pelúcia."],
  tabitha: ["Estou estudando para a apresentação da escola.", "Meu tio Ted é o máximo!"],
  danny: ["E aí! Quer andar de bicicleta?", "O Tim tem a imaginação mais doida."],
  janice: ["Quem é o bebê mais lindo? É você!", "Cuidado para não se sujar, tá?"],
  ted: ["Ah, um bife cairia bem agora...", "Que bebê esperto! Parece até que entende tudo."],
  gigi: ["No meu tempo bebê trabalhava na siderúrgica! Brincadeira.", "Vem cá dar um abraço na vovó."],
  marsha: ["Aqui é Marsha Krinkle, ao vivo, do Canal 8!", "Bebês fofos: a notícia do momento."],
  francis: ["Os filhotes vão ficar com TODO o amor! Muahaha!", "Saia do meu escritório, bebê!"],
  eugene: ["...", "(Eugene olha para você em silêncio.)"],
  bootsy: ["Gatinhos são melhores que bebês! Miau!", "Meus gatinhos vão dominar a cidade!"],
  estes: ["No meu tempo ninguém ligava para bebês!", "Os idosos merecem mais amor. Hunf."],
  armstrong: ["Bem-vindo ao Centro Acorn, pequenino.", "Crianças devem ser... aperfeiçoadas."],
  morador: ["Que bebê fofo!", "Bom dia! Que dia lindo.", "Você viu aquele filhote? Uma graça... ops.", "Cuidado na rua, pequeno."],
};
const feitos = new Set();
let feitosSujo = false;

function nomeNpc(m) {
  const base = m.label ?? DATA.npcs[m.n]?.nome ?? m.n;
  const tipo = DATA.npcs[m.n]?.tipo;
  const cor = VILOES.includes(m.n) ? "§c" : tipo === "baby" ? "§b" : tipo === "kid" ? "§e" : "§f";
  let extra = "";
  if (m.role === "choro") extra = "\n§7(chorando: quer mamadeira)";
  else if (m.role && m.role.startsWith("loja")) extra = "\n§6[Loja]";
  else if (m.role === "acougue") extra = "\n§6[Bifes]";
  return cor + base + extra;
}

function criar(dim, m, i) {
  const loc = V.centro(m);
  if (m.k === "npc") {
    const info = DATA.npcs[m.n];
    if (!info) return;
    const e = dim.spawnEntity(I(m.n), loc, { initialRotation: m.yaw ?? 0 });
    const v = info.variantes > 1 ? i % info.variantes : 0;
    if (v) e.triggerEvent("chefinho:v" + v);
    if ((m.wander ?? 4) > 0) e.triggerEvent("chefinho:anda");
    e.nameTag = nomeNpc(m);
    e.addTag("mk" + i);
    if (m.role) e.addTag("papel_" + m.role);
    e.setDynamicProperty("casa", loc);
    e.setDynamicProperty("raio", m.wander ?? 4);
    e.setDynamicProperty("mk", i);
  } else if (m.k === "text" || m.k === "taxi") {
    const e = dim.spawnEntity(I("texto"), V.add(loc, { x: 0, y: m.k === "taxi" ? 1.6 : 0.4, z: 0 }));
    e.nameTag = m.k === "taxi" ? `§e§lCarrinho-Táxi§r\n§f${m.label ?? m.n}\n§7Pise aqui para viajar` : String(m.text ?? "");
    e.addTag("mk" + i);
  } else if (m.k === "dummy") {
    dim.spawnEntity(I("boneco_treino"), loc).addTag("mk" + i);
  } else if (m.k === "collect") {
    dim.spawnEntity(I("chupeta_dourada"), V.add(loc, { x: 0, y: 0.3, z: 0 })).addTag("mk" + i);
  }
}

function tickCriacao() {
  const dim = OW();
  const jogadores = world.getAllPlayers().filter((p) => p.dimension.id === "minecraft:overworld");
  if (!jogadores.length) return;
  let criados = 0;
  for (let i = 0; i < MARCAS.length && criados < 6; i++) {
    const m = MARCAS[i];
    if (feitos.has(i) || !["npc", "text", "taxi", "dummy", "collect"].includes(m.k)) continue;
    if (!jogadores.some((p) => V.distXZ(p.location, m) < 56 && Math.abs(p.location.y - m.y) < 80)) continue;
    if (!chunkCarregado(dim, m)) continue;
    const ok = seguro(() => { criar(dim, m, i); return true; }, "criar/" + m.k + "/" + m.n);
    if (ok) { feitos.add(i); feitosSujo = true; criados++; }
  }
  if (feitosSujo) { wset("feitos", [...feitos].join(",")); feitosSujo = false; }
}

function tickColeira() {
  const dim = OW();
  for (const e of seguro(() => dim.getEntities({ families: ["chefinho_npc"] }), "coleira") ?? []) {
    seguro(() => {
      const casa = /** @type {any} */ (e.getDynamicProperty("casa"));
      if (!casa) return;
      const raio = Number(e.getDynamicProperty("raio") ?? 4);
      if (V.dist(e.location, casa) > raio + 4) e.teleport(casa, { dimension: dim });
    }, "coleira/npc");
  }
  // assentos vazios somem; cadeira de alimentação recupera a fome
  for (const a of seguro(() => dim.getEntities({ type: I("assento") }), "assentos") ?? []) {
    seguro(() => {
      const r = a.getComponent("minecraft:rideable")?.getRiders() ?? [];
      if (!r.length) a.remove();
      else if (a.hasTag("cadeirao")) r.forEach((p) => p.addEffect("saturation", 20, { amplifier: 0, showParticles: false }));
    }, "assento");
  }
}

function conversar(p, npc) {
  const id = npc.typeId.slice(NS.length);
  const papel = npc.getTags().find((t) => t.startsWith("papel_"))?.slice(6);
  const nome = npc.nameTag.split("\n")[0] || (DATA.npcs[id]?.nome ?? id);
  const mk = Number(npc.getDynamicProperty("mk") ?? -1);
  const mao = maoItem(p)?.typeId;
  // bebês chorões: querem mamadeira
  if (papel === "choro") {
    if (npc.hasTag("alimentado_" + p.name)) {
      // alimentado antes da missão começar: conta agora, sem gastar outra mamadeira
      if (evento(p, "choro", mk)) dizer(p, "§dEste bebê já tomou a sua mamadeira e continua feliz. Conta para a missão!");
      else barra(p, "§7Este bebê já está feliz com a mamadeira que você deu.");
      return;
    }
    if (mao === I("mamadeira")) {
      tirar(p, I("mamadeira"), 1);
      npc.addTag("alimentado_" + p.name);
      particula(npc.dimension, "minecraft:heart_particle", V.add(npc.location, { x: 0, y: 1.2, z: 0 }));
      somEm(npc.dimension, npc.location, "chefinho.bebe", 1.2);
      dizer(p, "§dO bebê parou de chorar e está tomando a mamadeira. Que fofo!");
      mudarAmor(2, "bebê do parque alimentado");
      evento(p, "choro", mk);
    } else dizer(p, `${nome}§r: §fBuáááá! §7(Segure uma §fMamadeira§7 e toque nele para dar.)`);
    return;
  }
  if (id === "trigemeo") evento(p, "trigemeo", mk);
  if (id === "ted" && mao === "minecraft:cooked_beef" && !secundaria(p).bife) {
    tirar(p, "minecraft:cooked_beef", 1);
    secundaria(p).bife = true;
    salvarEstado(p);
    dar(p, I("moeda"), 8);
    som(p, "chefinho.moeda");
    dizer(p, "§fTed§r: Um bife! Como você sabia? Que bebê genial! §7(+8 moedas)");
    mudarAmor(1, "papai Ted ganhou um bife");
    return;
  }
  const fm = falaDeMissao(p, id, papel);
  if (fm) {
    new ActionFormData().title("§l" + nome.replace(/§./g, "")).body(fm.texto).button(fm.ok ? "Entendido!" : "Vou buscar").show(p).catch(() => {});
    som(p, "mob.villager.yes", 1.6, 0.5);
    return;
  }
  const lista = FALAS[id] ?? ["..."];
  const fala = lista[Math.floor(Math.random() * lista.length)];
  if (papel && (papel.startsWith("loja") || papel === "acougue")) {
    const f = new ActionFormData().title("§l" + nome.replace(/§./g, "")).body(papel === "acougue" ? "Bife fresquinho para os adultos (e para bebês espertos)!" : "Bem-vindo à loja da Baby Corp! Aceitamos Moedas Baby Corp.").button("Ver produtos").button("Tchau");
    f.show(p).then((r) => { if (!r.canceled && r.selection === 0) menuLoja(p, papel); }).catch(() => {});
    return;
  }
  let dica = "";
  const m = missaoAtual(p);
  if (id === "chefinho" && m) dica = "\n\n§7Sua missão agora: §f" + m.nome;
  new ActionFormData().title("§l" + nome.replace(/§./g, "")).body(fala + dica).button("Tchau").show(p).catch(() => {});
  if (id === "bebe" || id === "trigemeo") somEm(npc.dimension, npc.location, "chefinho.bebe", 1.3, 0.6);
}

// =====================================================================================================
// INIMIGOS que reaparecem + EVENTO "Defesa da Baby Corp" (3 ondas)
// =====================================================================================================
const ultimoSpawn = new Map();
const defesa = { ativa: false, onda: 0, t: 0, fase: 0 };
export const estadoDefesa = () => ({ ativa: defesa.ativa, onda: defesa.onda });
const ONDAS = [
  [["filhote", 6], ["gatinho", 4]],
  [["filhote", 6], ["gatinho", 5], ["guarda_puppyco", 3]],
  [["guarda_puppyco", 6], ["filhote", 8], ["gatinho", 4]],
];

function tickInimigos() {
  const dim = OW();
  const t = agora();
  MARCAS.forEach((m, i) => {
    if (m.k !== "enemy") return;
    if (t - (ultimoSpawn.get(i) ?? -99999) < 20 * 100) return;
    const perto = jogadoresPerto(m, 44);
    if (!perto.length || perto.some((p) => V.dist(p.location, m) < 10)) return;
    if (!chunkCarregado(dim, m)) return;
    seguro(() => {
      if (dim.getEntities({ tags: ["en" + i], location: m, maxDistance: 70 }).length) { ultimoSpawn.set(i, t - 20 * 80); return; }
      const e = dim.spawnEntity(I(m.n), V.centro(m));
      e.addTag("en" + i);
      ultimoSpawn.set(i, t);
    }, "inimigo/spawn");
  });
}

function anunciarSede(t1, t2) {
  for (const p of world.getAllPlayers()) if (naBabyCorp(p.location)) { titulo(p, t1, t2); som(p, "raid.horn", 1.0, 0.7); }
}

function tickDefesa() {
  const dim = OW();
  const centro = lugar("babycorp_defesa");
  if (!centro) return;
  const jogadores = world.getAllPlayers().filter((p) => naBabyCorp(p.location));
  if (!defesa.ativa) {
    // começa quando alguém na etapa "defesa" chega à praça
    const pronto = jogadores.find((p) => passoAtual(p)?.tarefas.some((x) => x.ev === "defesa") && V.dist(p.location, centro) < 28);
    if (pronto) { defesa.ativa = true; defesa.onda = 0; defesa.fase = 0; defesa.t = agora(); anunciarSede("§c§lATAQUE À BABY CORP!", "§fDefenda a praça: 3 ondas de invasores"); }
    return;
  }
  if (!jogadores.length) {   // todos saíram: cancela e limpa
    for (const e of dim.getEntities({ tags: ["onda"] })) seguro(() => e.remove());
    defesa.ativa = false;
    return;
  }
  const vivos = seguro(() => dim.getEntities({ tags: ["onda"], location: centro, maxDistance: 120 }).length, "defesa/vivos") ?? 0;
  const t = agora() - defesa.t;
  if (defesa.fase === 0 && t > 80) {          // lança a próxima onda
    const pontos = MARCAS.filter((m) => m.k === "place" && m.n.startsWith("defesa_spawn"));
    const lista = ONDAS[defesa.onda];
    let k = 0;
    for (const [tipo, n] of lista) for (let j = 0; j < Number(n) + Math.max(0, jogadores.length - 1) * 2; j++) {
      const m = pontos.length ? pontos[k++ % pontos.length] : { x: centro.x + 14, y: centro.y, z: centro.z };
      seguro(() => { const e = dim.spawnEntity(I(tipo), V.add(V.centro(m), { x: (Math.random() - 0.5) * 3, y: 0, z: (Math.random() - 0.5) * 3 })); e.addTag("onda"); }, "onda/spawn");
    }
    defesa.onda++;
    defesa.fase = 1;
    defesa.t = agora();
    anunciarSede(`§e§lONDA ${defesa.onda} DE 3`, "§fOs guardas da Baby Corp lutam ao seu lado!");
  } else if (defesa.fase === 1 && ((vivos === 0 && t > 60) || t > 20 * 110)) {
    for (const e of dim.getEntities({ tags: ["onda"] })) seguro(() => e.remove());
    if (defesa.onda >= ONDAS.length) {
      defesa.ativa = false;
      anunciarSede("§a§lA BABY CORP ESTÁ SALVA!", "§fOs invasores fugiram");
      for (const p of jogadores) { particula(p.dimension, I("confete"), V.add(p.location, { x: 0, y: 2, z: 0 })); dar(p, I("moeda"), 10); evento(p, "defesa"); }
    } else { defesa.fase = 0; defesa.t = agora(); for (const p of jogadores) { dizer(p, "§aOnda vencida! Prepare-se para a próxima..."); dar(p, I("mamadeira"), 2); } }
  }
}

// =====================================================================================================
// COLECIONÁVEIS, PISTA DE OBSTÁCULOS e conserto automático das construções
// =====================================================================================================
const cronometro = new Map();

function tickColeta() {
  const total = marcas("collect").length;
  const ini = lugar("treino_pista_inicio"), fim = lugar("treino_pista_fim");
  for (const p of world.getAllPlayers()) {
    seguro(() => {
      const s = secundaria(p);
      s.col ??= [];
      MARCAS.forEach((m, i) => {
        if (m.k !== "collect" || s.col.includes(i) || V.dist(p.location, V.centro(m)) > 1.8) return;
        s.col.push(i);
        salvarEstado(p);
        dar(p, I("chupeta_dourada"), 1);
        dar(p, I("moeda"), 3);
        particula(p.dimension, I("dourado"), V.add(V.centro(m), { x: 0, y: 0.6, z: 0 }));
        som(p, "chefinho.moeda", 1.2);
        titulo(p, "§6Chupeta Dourada!", `§f${s.col.length} de ${total} encontradas (+3 moedas)`);
        mudarAmor(0.5, undefined);
        if (s.col.length === total) { dar(p, I("mamadeira_dourada"), 3); dar(p, I("moeda"), 30); titulo(p, "§6§lCOLEÇÃO COMPLETA!", "§f+3 Mamadeiras Douradas e 30 moedas"); }
      });
      if (ini && fim) {
        if (V.dist(p.location, ini) < 2) { if (!cronometro.has(p.id)) barra(p, "§ePista de obstáculos: valendo!"); cronometro.set(p.id, agora()); }
        else if (cronometro.has(p.id) && V.dist(p.location, fim) < 2.5) {
          const seg = Math.round((agora() - cronometro.get(p.id)) / 2) / 10;
          cronometro.delete(p.id);
          const primeira = !s.pista;
          if (!s.pista || seg < s.pista) s.pista = seg;
          salvarEstado(p);
          titulo(p, "§a§lPISTA COMPLETA!", `§fTempo: ${seg}s  •  melhor: ${s.pista}s`);
          som(p, "chefinho.missao");
          if (primeira) dar(p, I("moeda"), 10);
        }
      }
    }, "coleta");
  }
}

const regioesOk = new Set();
function tickConserto() {
  const dim = OW();
  const regs = DATA.regioes ?? [];
  for (let i = 0; i < regs.length; i++) {
    if (regioesOk.has(i)) continue;
    const r = regs[i];
    const c = { x: r.c[0], y: r.c[1], z: r.c[2] };
    if (!jogadoresPerto(c, 96).length) continue;
    const b = seguro(() => dim.getBlock(c), "conserto/bloco");
    if (!b) continue;
    if (b.typeId === r.t) { regioesOk.add(i); continue; }
    const ok = seguro(() => { world.structureManager.place(r.s, dim, { x: r.o[0], y: r.o[1], z: r.o[2] }); return true; }, "conserto/" + r.s);
    if (ok) { regioesOk.add(i); console.warn(`[Chefinho] construção restaurada: ${r.s}`); }
  }
  wset("regioes", [...regioesOk].join(","));
}

// =====================================================================================================
export function iniciarMundo() {
  for (const s of String(wget("feitos", "")).split(",")) if (s !== "") feitos.add(Number(s));
  for (const s of String(wget("regioes", "")).split(",")) if (s !== "") regioesOk.add(Number(s));

  world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
    const alvo = ev.target, p = ev.player;
    if (!alvo.typeId.startsWith(NS)) return;
    system.run(() => seguro(() => {
      if (!alvo.isValid || !p.isValid || !familia(alvo, "chefinho_npc")) return;
      if (!recarga(p, "conversa", 12)) return;
      conversar(p, alvo);
    }, "conversar"));
  });

  system.runInterval(() => seguro(tickCriacao, "criacao"), 40);
  system.runInterval(() => seguro(tickColeira, "coleira"), 100);
  system.runInterval(() => seguro(tickInimigos, "inimigos"), 60);
  system.runInterval(() => seguro(tickDefesa, "defesa"), 20);
  system.runInterval(() => seguro(tickColeta, "coleta"), 10);
  system.runInterval(() => seguro(tickConserto, "conserto"), 100);

  system.afterEvents.scriptEventReceive.subscribe((ev) => seguro(() => {
    if (ev.id === "chefinho:reset_npcs") {
      for (const e of OW().getEntities({ families: ["chefinho_npc"] })) e.remove();
      for (const e of OW().getEntities({ type: I("texto") })) e.remove();
      feitos.clear(); wset("feitos", "");
    } else if (ev.id === "chefinho:reconstruir") {
      regioesOk.clear(); wset("regioes", "");
      (DATA.regioes ?? []).forEach((r) => seguro(() => world.structureManager.place(r.s, OW(), { x: r.o[0], y: r.o[1], z: r.o[2] }), "reconstruir"));
    } else if (ev.id === "chefinho:amor") mudarAmor(Number(ev.message) || 5, "comando");
  }, "scriptevent"));
}
export { ehInimigo };
