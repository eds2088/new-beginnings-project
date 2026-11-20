// Campanha: 8 missões principais + missões secundárias. Progresso salvo por jogador (funciona em multiplayer).
import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { NS, V, dar, tirar, tem, contar, dizer, titulo, som, barra, pjson, psetJson, lugar, seguro, SLOTS_ROUPA, equipado, marcas } from "./util.js";
import { mudarAmor } from "./amor.js";

const I = (id) => NS + id;
const M = "§e";

/** Cada passo tem uma ou mais tarefas; todas precisam ser concluídas. */
export const MISSOES = [
  {
    nome: "Primeiro Dia de Bebê",
    resumo: "Conheça o bairro e aprenda a usar mamadeira, roupinhas e mochila.",
    premio: { moedas: 10, itens: [[I("chupeta_especial"), 1], [I("mamadeira"), 4]], amor: 2 },
    passos: [
      { txt: "Fale com o Poderoso Chefinho, no jardim em frente à casa.", ev: "falar", alvo: "chefinho",
        fala: "Bem-vindo, novato. Eu sou o Chefinho. Aqui você é um bebê agente da Baby Corp!\n\nPrimeira lição: bebê forte toma mamadeira. Você já tem 12 no inventário.\n\nTome também esta §bMochila§r e este §bPijama§r. Vamos ver se você aprende rápido.",
        dar: [[I("mochila_azul"), 1], [I("pijama_camisa"), 1], [I("pijama_calca"), 1]] },
      { txt: "Beba uma mamadeira (segure o dedo na tela com ela na mão).", ev: "beber" },
      { txt: "Vista uma roupinha (toque e segure com a roupa na mão, ou use o inventário).", ev: "vestir" },
      { txt: "Use a Mochila para colocá-la no chão.", ev: "mochila_colocar" },
      { txt: "Bata na mochila para guardá-la de volta (os itens ficam dentro!).", ev: "mochila_pegar" },
      { txt: "Volte e fale com o Poderoso Chefinho.", ev: "falar", alvo: "chefinho",
        fala: "Nada mal. Tome esta §bChupeta Especial§r: equipe na cabeça (ela aparece na boca) e agache 2 vezes rápido para ativar o Modo Bebê Inocente. Os adultos e inimigos param de te perseguir!" },
    ],
  },
  {
    nome: "Acesso Secreto",
    resumo: "Consiga o dispositivo e visite a Baby Corp.",
    premio: { moedas: 10, itens: [[I("chupeta_teleporte"), 1]], amor: 2 },
    chave: [[I("chapinha_babycorp"), 1]],
    passos: [
      { txt: "Procure a Chapinha Baby Corp no baú de brinquedos do quarto do Tim (2º andar da casa).", ev: "bau", alvo: "quarto_tim",
        intro: "O Chefinho cochicha: §o\"Escondi o dispositivo secreto no baú de brinquedos do meu irmão Tim. Lá em cima.\"" },
      { txt: "Use a Chapinha Baby Corp para viajar até a Baby Corp.", ev: "babycorp" },
      { txt: "Fale com a recepcionista da Baby Corp.", ev: "falar", alvo: "papel:recepcao",
        fala: "Bem-vindo à Baby Corp! Seu crachá de agente está ativado.\n\nO elevador leva a todos os andares. A Staci está no 1º andar e quer falar com você.\n\nLeve também esta §bChupeta de Teletransporte§r: equipada, agache 2 vezes para vir e voltar." },
    ],
  },
  {
    nome: "Os Equipamentos da Staci",
    resumo: "Treine com arco, martelo e gancho.",
    premio: { moedas: 15, itens: [[I("flecha_espuma"), 16], [I("flecha_efeito"), 8], [I("staci_camiseta"), 1], [I("staci_tutu"), 1], [I("staci_sapatilhas"), 1]], amor: 3 },
    chave: [[I("arco_staci"), 1], [I("martelo_staci"), 1], [I("gancho_staci"), 1]],
    passos: [
      { txt: "Fale com a Staci na sala dela (1º andar da Baby Corp).", ev: "falar", alvo: "staci",
        fala: "Oi! Eu sou a Staci, agente de campo. Vou te emprestar meus equipamentos: §bArco§r, §bMartelo§r e a §bCordinha com Gancho§r.\n\nVá ao Centro de Treinamento (siga o caminho ao lado da sede) e mostre do que você é capaz!",
        dar: [[I("arco_staci"), 1], [I("flecha_brinquedo"), 32], [I("martelo_staci"), 1], [I("gancho_staci"), 1]] },
      { txt: "Centro de Treinamento: acerte 3 alvos com o Arco da Staci.", ev: "alvo", n: 3 },
      { txt: "Bata 3 vezes nos bonecos de treino com o Martelo da Staci.", ev: "boneco", n: 3 },
      { txt: "Suba ao topo da torre de escalada usando o Gancho.", ev: "lugar", alvo: "treino_gancho_topo", raio: 4 },
      { txt: "Volte e fale com a Staci.", ev: "falar", alvo: "staci",
        fala: "Uau! Você aprende rápido. Pode ficar com os equipamentos. E leve também uma roupa igual à minha!" },
    ],
  },
  {
    nome: "A Fórmula Perdida",
    resumo: "Investigue o desaparecimento de uma fórmula especial.",
    premio: { moedas: 20, itens: [[I("mamadeira_velocidade"), 2], [I("mamadeira_superpulo"), 2], [I("jaleco"), 1]], amor: 4 },
    passos: [
      { txt: "Fale com a Simmons no laboratório (2º andar da Baby Corp).", ev: "falar", alvo: "simmons",
        fala: "Que desastre! A Fórmula Secreta sumiu do laboratório!\n\nEncontre §e3 pistas§r: uma aqui no laboratório, uma nas ruínas da Área de Aventuras e outra num laboratório secreto escondido na cidade." },
      { txt: "Encontre as 3 pistas: laboratório da Baby Corp, ruínas da Área de Aventuras e laboratório secreto da cidade.", ev: "pista", n: 3, unico: true },
      { txt: "Pegue a Fórmula Perdida na Máquina de Fórmulas do laboratório secreto da cidade.", ev: "maquina", alvo: "lab_secreto", dar: [[I("formula_perdida"), 1]] },
      { txt: "Entregue a Fórmula Perdida à Simmons.", ev: "falar", alvo: "simmons", item: I("formula_perdida"),
        fala: "Você recuperou a fórmula! A Baby Corp está salva (por enquanto). Tome estas mamadeiras especiais do laboratório." },
    ],
  },
  {
    nome: "Operação Puppy Co",
    resumo: "Entre na empresa rival e recupere os documentos.",
    premio: { moedas: 25, itens: [[I("seg_colete"), 1], [I("seg_calca"), 1], [I("seg_quepe"), 1]], amor: 8 },
    passos: [
      { txt: "Fale com o Poderoso Chefinho (na casa dele).", ev: "falar", alvo: "chefinho",
        fala: "A Puppy Co, do Francis Francis, está roubando o amor dos bebês!\n\nEntre lá e pegue os §edocumentos secretos§r no arquivo da sala dele, no último andar. Cuidado com os guardas e os filhotes. Use a chupeta para parecer inocente." },
      { txt: "Vá até a Puppy Co (a leste da cidade).", ev: "lugar", alvo: "puppyco_entrada", raio: 8 },
      { txt: "Pegue os documentos no arquivo da sala do Francis Francis (último andar).", ev: "arquivo", alvo: "puppyco", dar: [[I("documentos_puppyco"), 1]] },
      { txt: "Entregue os documentos ao Poderoso Chefinho.", ev: "falar", alvo: "chefinho", item: I("documentos_puppyco"),
        fala: "Excelente trabalho, agente. Com estes documentos sabemos tudo sobre os planos deles. Você ganhou um uniforme da segurança." },
    ],
  },
  {
    nome: "Salve o Amor pelos Bebês",
    resumo: "Faça boas ações para aumentar o Medidor de Amor.",
    premio: { moedas: 30, itens: [[I("bico_dourado"), 1], [I("fralda_protecao"), 1]], amor: 15 },
    chave: [[I("chocalho_distracao"), 1]],
    passos: [
      { txt: "Fale com o Mega Fat CEO Baby na sala do presidente (3º andar).", ev: "falar", alvo: "mega_fat",
        fala: "O medidor de amor está em perigo! Precisamos que as pessoas amem os bebês de novo.\n\nLeve este §bChocalho que Distrai§r e faça três coisas: dê mamadeira aos bebês chorões do parque, alegre os adultos com o chocalho e encontre os trigêmeos que se esconderam.",
        dar: [[I("chocalho_distracao"), 1]] },
      { tarefas: [
        { txt: "Dê uma mamadeira a 2 bebês chorões (parque).", ev: "choro", n: 2, unico: true },
        { txt: "Alegre 3 adultos usando o Chocalho que Distrai perto deles.", ev: "distrair", n: 3, unico: true },
        { txt: "Encontre os 3 trigêmeos escondidos (parque e bairro).", ev: "trigemeo", n: 3, unico: true },
      ] },
      { txt: "Volte e fale com o Mega Fat CEO Baby.", ev: "falar", alvo: "mega_fat",
        fala: "Wunderbar! O amor pelos bebês subiu! Tome este §eBico Dourado§r: é um dos ingredientes da lendária Mamadeira Dourada." },
    ],
  },
  {
    nome: "O Segredo da Mamadeira Dourada",
    resumo: "Reúna os materiais e desbloqueie a fórmula especial.",
    premio: { moedas: 20, itens: [[I("mamadeira_dourada"), 2]], amor: 5 },
    passos: [
      { txt: "Fale com o cientista das fórmulas no laboratório (2º andar).", ev: "falar", alvo: "papel:formulas",
        fala: "A Mamadeira Dourada dá §e9 corações extras§r! Preciso de três ingredientes:\n\n§f• Bico Dourado§7 (o presidente já te deu)\n§f• Leite Estelar§7 (guardado no baú dos Arquivos Secretos, aqui no 2º andar)\n§f• Pó de Ouro§7 (num baú dentro da caverna do morro, na Área de Aventuras)" },
      { txt: "Junte: Bico Dourado, Leite Estelar (baú dos Arquivos Secretos) e Pó de Ouro (caverna da Área de Aventuras).", ev: "itens",
        itens: [I("bico_dourado"), I("leite_estelar"), I("po_de_ouro")] },
      { txt: "Use a Máquina de Fórmulas no laboratório da Baby Corp com os 3 ingredientes.", ev: "maquina", alvo: "laboratorio" },
      { txt: "Beba uma Mamadeira Dourada.", ev: "dourada" },
    ],
  },
  {
    nome: "Defesa da Baby Corp",
    resumo: "Proteja a empresa do ataque da Puppy Co.",
    premio: { moedas: 60, itens: [[I("martelo_gigante"), 1], [I("terno_paleto"), 1], [I("terno_calca"), 1], [I("terno_sapatos"), 1], [I("mamadeira_dourada"), 3]], amor: 20 },
    passos: [
      { txt: "Fale com a Staci (1º andar da Baby Corp).", ev: "falar", alvo: "staci",
        fala: "Emergência! A Puppy Co descobriu a nossa sede e está mandando guardas, filhotes e os gatinhos do Bootsy Calico!\n\nVá para a praça de chegada e ajude os guardas a defender a Baby Corp. São 3 ondas!" },
      { txt: "Vá para a praça da Baby Corp e sobreviva às 3 ondas de ataque.", ev: "defesa" },
      { txt: "Fale com o Mega Fat CEO Baby para receber sua promoção.", ev: "falar", alvo: "mega_fat",
        fala: "Você salvou a Baby Corp! Eu o promovo a §6§lAGENTE LENDÁRIO§r.\n\nTome o terno do Chefinho, o Martelo Gigante e mamadeiras douradas. Parabéns!" },
    ],
  },
];

for (const m of MISSOES) for (const p of m.passos) if (!p.tarefas) p.tarefas = [{ txt: p.txt, ev: p.ev, alvo: p.alvo, n: p.n, unico: p.unico, raio: p.raio, item: p.item, itens: p.itens }];

// ------------------------------------------------------------ estado
const cache = new Map();
/** @returns {{m:number,p:number,c:number[],u:string[][],s:Record<string,any>}} */
export function estado(p) {
  let e = cache.get(p.id);
  if (!e) {
    e = pjson(p, "missoes", { m: 0, p: 0, c: [], u: [], s: {} });
    e.c ??= []; e.u ??= []; e.s ??= {};
    cache.set(p.id, e);
  }
  return e;
}
const salvar = (p) => psetJson(p, "missoes", estado(p));
export const campanhaCompleta = (p) => estado(p).m >= MISSOES.length;
export const missaoAtual = (p) => MISSOES[estado(p).m];
export const passoAtual = (p) => missaoAtual(p)?.passos[estado(p).p];
/** true se o jogador já passou do início da missão n (1-based). */
export const passou = (p, n) => estado(p).m >= n;

export function objetivo(p) {
  const e = estado(p);
  const m = MISSOES[e.m];
  if (!m) return "§aTodas as missões principais concluídas! Procure as Chupetas Douradas e os baús escondidos.";
  const passo = m.passos[e.p];
  return passo.tarefas.map((t, i) => {
    const n = t.n ?? 1;
    const feito = (e.c[i] ?? 0) >= n;
    return `${feito ? "§a✔" : "§e➤"} §f${t.txt}${n > 1 ? ` §7(${Math.min(e.c[i] ?? 0, n)}/${n})` : ""}`;
  }).join("\n");
}

function anunciarPasso(p) {
  const e = estado(p);
  const m = MISSOES[e.m];
  if (!m) return;
  const passo = m.passos[e.p];
  if (passo.intro) dizer(p, "§7" + passo.intro);
  dizer(p, `§6[Missão ${e.m + 1}: ${m.nome}]§r\n${objetivo(p)}`);
}

function concluirPasso(p, falaDe) {
  const e = estado(p);
  const m = MISSOES[e.m];
  const passo = m.passos[e.p];
  for (const [id, n] of passo.dar ?? []) dar(p, String(id), Number(n));
  som(p, "random.orb", 1.2);
  e.p++; e.c = []; e.u = [];
  if (e.p >= m.passos.length) {
    const pr = m.premio;
    if (pr.moedas) dar(p, I("moeda"), pr.moedas);
    for (const [id, n] of pr.itens ?? []) dar(p, String(id), Number(n));
    if (pr.amor) mudarAmor(pr.amor, `missão "${m.nome}" concluída por ${p.name}`);
    e.m++; e.p = 0;
    titulo(p, "§a§lMISSÃO CONCLUÍDA!", `§f${m.nome}`);
    som(p, "chefinho.missao");
    seguro(() => p.dimension.spawnParticle(NS + "confete", V.add(p.location, { x: 0, y: 1.2, z: 0 })), "confete");
    dizer(p, `§a§l✔ Missão concluída: ${m.nome}§r §7(+${pr.moedas ?? 0} moedas e prêmios no inventário)`);
    for (const o of world.getAllPlayers()) if (o.id !== p.id) dizer(o, `§7${p.name} concluiu a missão §f${m.nome}§7!`);
    if (e.m >= MISSOES.length) {
      titulo(p, "§6§lAGENTE LENDÁRIO", "§fVocê concluiu a campanha da Baby Corp!");
      seguro(() => p.addTag("agente_lendario"));
    } else {
      system.runTimeout(() => seguro(() => { if (p.isValid) { titulo(p, `§e§lMissão ${e.m + 1}`, `§f${MISSOES[e.m].nome}`); anunciarPasso(p); } }), 70);
    }
  } else {
    anunciarPasso(p);
  }
  salvar(p);
}

/** Registra um acontecimento do jogo; avança a missão se ele era o esperado. */
export function evento(p, ev, dado) {
  const e = estado(p);
  const m = MISSOES[e.m];
  if (!m) return false;
  const passo = m.passos[e.p];
  let mudou = false;
  passo.tarefas.forEach((t, i) => {
    if (t.ev !== ev) return;
    if (t.alvo !== undefined && t.alvo !== dado) return;
    const n = t.n ?? 1;
    if ((e.c[i] ?? 0) >= n) return;
    if (t.unico) {
      e.u[i] ??= [];
      if (e.u[i].includes(String(dado))) return;
      e.u[i].push(String(dado));
    }
    e.c[i] = (e.c[i] ?? 0) + 1;
    mudou = true;
    if (n > 1) barra(p, `${M}${t.txt} §f${e.c[i]}/${n}`);
  });
  if (!mudou) return false;
  if (passo.tarefas.every((t, i) => (e.c[i] ?? 0) >= (t.n ?? 1))) concluirPasso(p);
  else { som(p, "random.orb", 1.0); salvar(p); }
  return true;
}

/** Conversa com NPC: devolve o texto da fala de missão (ou undefined se este NPC não é o esperado agora). */
export function falaDeMissao(p, npcId, papel) {
  const e = estado(p);
  const m = MISSOES[e.m];
  if (!m) return undefined;
  const passo = m.passos[e.p];
  const t = passo.tarefas.find((x) => x.ev === "falar" && (x.alvo === npcId || (papel && x.alvo === "papel:" + papel)));
  if (!t) return undefined;
  if (t.item) {
    if (!tem(p, t.item)) return { texto: "§cVocê ainda não está com o item que eu preciso. Volte quando estiver com ele!", ok: false };
    tirar(p, t.item, 1);
  }
  const texto = passo.fala ?? "Muito bem!";
  system.run(() => seguro(() => evento(p, "falar", t.alvo), "falar/evento"));
  return { texto, ok: true };
}

/** Reentrega itens-chave de missões já iniciadas (evita travar se o jogador perder algo). */
export function reemitir(p) {
  const e = estado(p);
  const dados = [];
  MISSOES.forEach((m, i) => {
    if (!m.chave) return;
    const liberado = i < e.m || (i === e.m && e.p >= 1);
    if (!liberado) return;
    for (const [id, n] of m.chave) if (!tem(p, String(id)) && !SLOTS_ROUPA.some((s) => equipado(p, s)?.typeId === id)) { dar(p, String(id), Number(n)); dados.push(String(id)); }
  });
  // itens de missão do passo atual que já deveriam estar com o jogador
  const m = MISSOES[e.m];
  if (m) for (let i = 0; i < e.p; i++) for (const [id, n] of m.passos[i].dar ?? []) {
    if (String(id).includes("flecha") || String(id).includes("pijama")) continue;
    if (!tem(p, String(id)) && !SLOTS_ROUPA.some((s) => equipado(p, s)?.typeId === id)) { dar(p, String(id), Number(n)); dados.push(String(id)); }
  }
  if (!tem(p, I("manual"))) { dar(p, I("manual"), 1); dados.push(I("manual")); }
  if (!tem(p, I("radio"))) { dar(p, I("radio"), 1); dados.push(I("radio")); }
  return dados;
}

// ------------------------------------------------------------ verificações periódicas (lugares, roupas, itens)
export function iniciarMissoes() {
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) {
      seguro(() => {
        const e = estado(p);
        const m = MISSOES[e.m];
        if (!m) return;
        for (const t of m.passos[e.p].tarefas) {
          if (t.ev === "lugar") {
            const l = lugar(t.alvo);
            if (l && V.dist(p.location, l) <= (t.raio ?? 3)) evento(p, "lugar", t.alvo);
          } else if (t.ev === "vestir") {
            if (SLOTS_ROUPA.some((s) => equipado(p, s)?.typeId.startsWith(NS))) evento(p, "vestir");
          } else if (t.ev === "itens") {
            // quem já fez a Mamadeira Dourada na bancada também conclui este passo
            if (t.itens.every((id) => tem(p, id)) || tem(p, I("mamadeira_dourada"))) evento(p, "itens");
          }
        }
      }, "missoes/tick");
    }
  }, 20);
  world.afterEvents.playerLeave.subscribe((ev) => cache.delete(ev.playerId));
}

export function mostrarMissoes(p) {
  const e = estado(p);
  let corpo = "";
  MISSOES.forEach((m, i) => {
    if (i < e.m) corpo += `§a✔ Missão ${i + 1}: ${m.nome}§r\n`;
    else if (i === e.m) corpo += `\n§6§l➤ Missão ${i + 1}: ${m.nome}§r\n§7${m.resumo}§r\n${objetivo(p)}\n\n`;
    else corpo += `§8🔒 Missão ${i + 1}: ${m.nome}§r\n`;
  });
  const col = marcas("collect").length;
  const s = e.s;
  corpo += `\n§b§lMissões secundárias§r\n§f• Chupetas Douradas: ${(s.col ?? []).length}/${col}\n§f• Baús de brinquedos abertos: ${(s.bau ?? []).length}/${marcas("bau").length}\n` +
    `§f• Inimigos afastados: ${s.ini ?? 0}\n§f• Bife para o papai Ted: ${s.bife ? "§a✔" : "§7leve um bife assado para ele"}\n§f• Pista de obstáculos: ${s.pista ? `§a✔ melhor tempo ${s.pista}s` : "§7complete no Centro de Treinamento"}`;
  new ActionFormData().title("§lMissões").body(corpo).button("Fechar").show(p).catch(() => {});
}

/** Missões secundárias simples (contadores/flags em e.s). */
export function secundaria(p) {
  return estado(p).s;
}
export const salvarEstado = salvar;
export function definirMissao(p, n) {
  const e = estado(p);
  e.m = Math.max(0, Math.min(MISSOES.length, n)); e.p = 0; e.c = []; e.u = [];
  salvar(p);
  anunciarPasso(p);
}
export { anunciarPasso, contar };
