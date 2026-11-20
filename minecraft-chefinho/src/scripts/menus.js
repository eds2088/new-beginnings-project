// Menus em português com botões grandes (formularios nativos do Bedrock, bons para tela de toque).
import { world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { NS, V, seguro, dizer, som, dar, tirar, contar, pget, pset, agora, nomeItem, naBabyCorp, lugar, OW } from "./util.js";
import { DATA } from "./data.js";
import { mostrarMissoes, reemitir, passou, objetivo, estado } from "./missoes.js";
import { resumoAmor, amorBebes, emAlerta } from "./amor.js";
import { poderChupeta, chamarMochilas } from "./itens.js";
import { estadoDefesa } from "./mundo.js";

const I = (id) => NS + id;
const form = (t, corpo) => new ActionFormData().title("§l" + t).body(corpo);
const abrir = (f, p, fn) => f.show(p).then((r) => { if (!r.canceled && r.selection !== undefined) seguro(() => fn(r.selection), "menu"); }).catch(() => {});

// ------------------------------------------------------------ aparência
export function menuAparencia(p) {
  const f = form("Aparência do Bebê", "Escolha o tom de pele e o cabelo do seu bebê. Todos os jogadores veem a mudança.");
  f.button("Tom de pele").button("Cabelo").button("Voltar");
  abrir(f, p, (s) => {
    if (s === 0) {
      const g = form("Tom de pele", "Escolha:");
      const nomes = ["Clara", "Rosada", "Morena", "Parda", "Escura"];
      nomes.forEach((n) => g.button(n));
      abrir(g, p, (i) => { p.setProperty("chefinho:pele", i); pset(p, "pele", i); som(p, "random.pop"); menuAparencia(p); });
    } else if (s === 1) {
      const g = form("Cabelo", "Escolha:");
      DATA.cabelos.forEach((n) => g.button(n));
      abrir(g, p, (i) => { p.setProperty("chefinho:cabelo", i); pset(p, "cabelo", i); som(p, "random.pop"); menuAparencia(p); });
    }
  });
}

// ------------------------------------------------------------ câmera e colisão
// O Bedrock não abaixa a câmera de 1ª pessoa quando o jogador é reduzido (bug MCPE-160813 da Mojang).
// Por isso existe a "Câmera de bebê": 3ª pessoa oficial (follow_orbit) presa na altura da cabeça do bebê.
export function aplicarCamera(p) {
  seguro(() => {
    if (Number(pget(p, "camera", 0)) === 1) p.camera.setCamera("minecraft:follow_orbit", { entityOffset: { x: 0, y: -0.45, z: 0 }, viewOffset: { x: 0, y: 0 } });
    else p.camera.clear();
  }, "camera");
}

export function menuCamera(p) {
  const f = form("Câmera e tamanho", "Seu bebê tem metade do tamanho de um adulto.\n\n§7O Minecraft não abaixa a câmera de 1ª pessoa quando o jogador é pequeno. Se preferir ver o mundo da altura do bebê, use a §fCâmera de bebê§7.\n\nSe em lugares baixos a tela entrar no teto, ative a §fColisão alta§7.");
  f.button("Câmera normal (1ª pessoa)").button("Câmera de bebê (3ª pessoa, baixa)").button("Colisão de bebê (padrão)").button("Colisão alta (igual a um adulto)").button("Voltar");
  abrir(f, p, (s) => {
    if (s === 0 || s === 1) { pset(p, "camera", s); aplicarCamera(p); dizer(p, s ? "§bCâmera de bebê ligada." : "§bCâmera normal."); }
    else if (s === 2) { p.triggerEvent("chefinho:colisao_bebe"); dizer(p, "§bColisão de bebê: você cabe em lugares baixos."); }
    else if (s === 3) { p.triggerEvent("chefinho:colisao_alta"); dizer(p, "§bColisão alta: a câmera nunca entra no teto."); }
    else menuRadio(p);
  });
}

// ------------------------------------------------------------ manual
const PAGINAS = [
  ["Como jogar no celular", "§lVocê é um bebê agente da Baby Corp!§r\n\n• §eUsar item§r: segure o dedo na tela (ou toque no botão de usar).\n• §eBater§r: toque rápido.\n• §eConversar / abrir§r: toque no botão que aparece ao chegar perto.\n• §eAgachar 2x rápido§r: ativa o poder da chupeta equipada.\n• §eRádio Comunicador§r: abre o Menu do Bebê em qualquer lugar.\n\nVocê é pequeno (metade de um adulto) e os móveis são do seu tamanho. No Rádio → §eCâmera e tamanho§r dá para ligar a Câmera de bebê (vista baixa)."],
  ["Mamadeiras e comida", "• §fMamadeira§r: mata a fome. Depois de beber vira §fMamadeira Vazia§r.\n• Encha a vazia na §bEstação de Leite§r (mamadeira gigante da casa e da Baby Corp) ou num §bGalão de Leite§r: segure a vazia e toque no leite. O leite nunca acaba.\n• §6Mamadeira Dourada§r: dá exatamente §69 corações extras§r. Eles absorvem dano, não se regeneram e §lnão acumulam§r: beber outra só recarrega até 9.\n• Velocidade, Superpulo e Visão Noturna: poderes temporários.\n• Adultos comem §fbife§r: o açougue da cidade vende."],
  ["Mochila da Staci", "A mochila tem §e27 espaços§r e funciona como uma caixa portátil:\n\n1. §eUse§r o item para colocá-la no chão.\n2. §eToque§r nela para abrir e guardar itens.\n3. §eBata§r nela para guardar de volta no inventário.\n\nOs itens §lnunca caem§r e ficam dentro da mochila. Com ela no inventário, ela aparece nas suas costas. Esqueceu a mochila no chão? Rádio → Chamar minha mochila."],
  ["Roupas e chupetas", "As roupas são armaduras com modelo 3D próprio: terno do Chefinho, tutu da Staci, uniformes da Baby Corp, pijama, dinossauro e mais.\n\n§bChupeta Especial§r: equipe na cabeça (aparece na boca). Agache 2x rápido: §dModo Bebê Inocente§r por 10 s — inimigos param de perseguir e você ganha resistência. Recarga: 30 s.\n\n§bChupeta de Teletransporte§r: equipada, agache 2x para ir à Baby Corp e voltar."],
  ["Equipamentos da Staci", "• §fArco§r: segure para puxar, solte para atirar. Flechas de brinquedo, de espuma (empurra) e soneca (deixa lento).\n• §fMartelo§r: bate e afasta os inimigos em volta.\n• §fCordinha com Gancho§r: mire numa parede, árvore ou teto (até 24 blocos) e use. O gancho prende, a corda aparece e puxa você. Use de novo ou agache para soltar. Sem dano de queda durante a escalada."],
  ["Baby Corp e viagens", "• §fChapinha Baby Corp§r: use para viajar à sede nas nuvens. Use de novo (ou pise numa plataforma azul) para voltar exatamente de onde saiu.\n• §fElevador§r: entre na cabine e escolha o andar.\n• §fCarrinho-Táxi§r: pise no ponto de táxi para viajar entre bairro, parque, cidade, Puppy Co e Área de Aventuras.\n• §fComputadores§r: missões, informações, equipamentos, amor e segurança.\n• §fTelão do Amor§r: mostra em tempo real o amor pelos bebês e pelos filhotes."],
  ["Dicas de sobrevivência", "• Você não perde itens ao cair (o inventário é mantido).\n• O §fBerço§r define seu ponto de renascimento e cura.\n• Sente em cadeiras e bancos tocando neles. A §fCadeira de Alimentação§r recupera a fome.\n• Perdeu um item de missão? Use um computador → Solicitar equipamentos.\n• Moedas: ganhe em missões, baús, chupetas douradas e afastando inimigos. Gaste nas lojas."],
];

export function menuManual(p) {
  const f = form("Manual do Bebê Agente", "Escolha um assunto:");
  PAGINAS.forEach(([t]) => f.button(t));
  f.button("Lista de itens e poderes");
  abrir(f, p, (s) => {
    if (s < PAGINAS.length) abrir(form(PAGINAS[s][0], PAGINAS[s][1]).button("Voltar"), p, () => menuManual(p));
    else {
      let corpo = "";
      for (const [id, d] of Object.entries(DATA.itens)) corpo += `§e${d.nome}§r\n§7${d.desc}§r\n\n`;
      abrir(form("Itens e poderes", corpo).button("Voltar"), p, () => menuManual(p));
    }
  });
}

// ------------------------------------------------------------ rádio (menu do bebê)
export function menuRadio(p) {
  const f = form("Menu do Bebê", `§7Agente: §f${p.name}\n§7Moedas: §e${contar(p, I("moeda"))}\n§7Amor pelos bebês: §d${amorBebes()}%§r\n\n${objetivo(p)}`);
  f.button("Missões").button("Poder da chupeta").button("Aparência do bebê").button("Chamar minha mochila").button("Amigos online").button("Câmera e tamanho").button("Manual");
  abrir(f, p, (s) => {
    if (s === 0) mostrarMissoes(p);
    else if (s === 1) poderChupeta(p);
    else if (s === 2) menuAparencia(p);
    else if (s === 3) chamarMochilas(p);
    else if (s === 5) menuCamera(p);
    else if (s === 4) {
      const linhas = world.getAllPlayers().map((o) => `§f${o.name}§7: ${naBabyCorp(o.location) ? "§bBaby Corp" : "§amundo"} §7(${Math.floor(o.location.x)}, ${Math.floor(o.location.y)}, ${Math.floor(o.location.z)}) — missão ${Math.min(estado(o).m + 1, 8)}`);
      abrir(form("Amigos online", linhas.join("\n")).button("Voltar"), p, () => menuRadio(p));
    } else menuManual(p);
  });
}

// ------------------------------------------------------------ lojas
export const LOJAS = {
  loja_equip: { nome: "Loja Baby Corp — Equipamentos", itens: [
    ["flecha_brinquedo", 16, 4], ["flecha_espuma", 16, 5], ["flecha_efeito", 8, 6], ["arco_staci", 1, 20], ["martelo_staci", 1, 20], ["gancho_staci", 1, 30],
    ["chocalho_impacto", 1, 18], ["lancador_fraldas", 1, 22], ["pistola_bolhas", 1, 22], ["estilingue_chupetas", 1, 25], ["canhao_mamadeiras", 1, 35],
    ["ursinho_confete", 4, 12], ["bumerangue_babador", 1, 20], ["martelo_gigante", 1, 45], ["pa_brinquedo", 1, 8], ["picareta_colorida", 1, 10],
    ["tesoura_infantil", 1, 8], ["ferramenta_babycorp", 1, 15], ["lanterna_bebe", 1, 10], ["binoculo", 1, 12], ["carrinho_bebe", 1, 25], ["mochila_staci", 1, 30]] },
  loja_roupas: { nome: "Loja Baby Corp — Roupas", itens: [
    ["staci_camiseta", 1, 10], ["staci_tutu", 1, 12], ["staci_sapatilhas", 1, 8], ["terno_paleto", 1, 20], ["terno_calca", 1, 15], ["terno_sapatos", 1, 10],
    ["jimbo_fralda", 1, 8], ["jimbo_babador", 1, 6], ["func_camisa", 1, 8], ["func_short", 1, 8], ["exec_paleto", 1, 16], ["exec_calca", 1, 12],
    ["jaleco", 1, 10], ["pijama_camisa", 1, 6], ["pijama_calca", 1, 6], ["pantufas", 1, 5], ["dino_capuz", 1, 10], ["dino_corpo", 1, 12], ["dino_pernas", 1, 8],
    ["tina_terninho", 1, 20], ["cobertor", 1, 15], ["fralda_protecao", 1, 18], ["chupeta_especial", 1, 20]] },
  loja_mamadeiras: { nome: "Doutor das Mamadeiras", itens: [
    ["mamadeira", 4, 3], ["mamadeira_vazia", 4, 2], ["mamadeira_velocidade", 1, 6], ["mamadeira_superpulo", 1, 6], ["mamadeira_visao", 1, 6],
    ["galao_leite", 1, 15], ["mamadeira_dourada", 1, 30, 7]] },
  acougue: { nome: "Bife do Ted — Açougue e Lanchonete", itens: [["minecraft:cooked_beef", 4, 3], ["minecraft:cooked_beef", 16, 10], ["minecraft:bread", 4, 2], ["minecraft:apple", 4, 2]] },
};

export function menuLoja(p, chave) {
  const loja = LOJAS[chave];
  if (!loja) return;
  const itens = loja.itens.filter((x) => x[3] === undefined || passou(p, x[3]));
  const f = form(loja.nome, `Você tem §e${contar(p, I("moeda"))} moedas§r. Toque para comprar:` + (itens.length < loja.itens.length ? "\n§8(alguns itens são liberados ao avançar nas missões)" : ""));
  for (const [id, n, preco] of itens) {
    const tipo = id.includes(":") ? id : I(id);
    const nome = DATA.itens[tipo]?.nome ?? { "minecraft:cooked_beef": "Bife Assado", "minecraft:bread": "Pão", "minecraft:apple": "Maçã" }[tipo] ?? tipo;
    f.button(`${nome}${n > 1 ? " x" + n : ""}\n§6${preco} moeda${preco > 1 ? "s" : ""}`, id.includes(":") ? undefined : `textures/chefinho/items/${id}`);
  }
  f.button("Sair");
  abrir(f, p, (s) => {
    if (s >= itens.length) return;
    const [id, n, preco] = itens[s];
    const tipo = id.includes(":") ? id : I(id);
    if (!tirar(p, I("moeda"), preco)) { dizer(p, `§cFaltam moedas: custa ${preco} e você tem ${contar(p, I("moeda"))}.`); som(p, "note.bass"); }
    else { dar(p, tipo, n); som(p, "chefinho.moeda"); dizer(p, `§aComprado: §f${nomeItem(tipo)}${n > 1 ? " x" + n : ""}`); }
    menuLoja(p, chave);
  });
}

// ------------------------------------------------------------ computador
const INFO = [
  ["A Baby Corp", "A Baby Corp é a empresa secreta dos bebês, escondida nas nuvens. Sua missão: garantir que os bebês recebam todo o amor do mundo.\n\nAndares:\n• Térreo: recepção, grande salão com o Telão do Amor, loja, refeitório, fábrica de mamadeiras e a Estação de Leite gigante.\n• 1º: escritórios, salas de reunião, sala da Staci e do Jimbo, área de descanso.\n• 2º: laboratórios, segurança, depósito, berçário e arquivos secretos.\n• 3º: presidência e sala do Poderoso Chefinho.\n• Fora: Centro de Treinamento de Bebês."],
  ["Personagens", "§bPoderoso Chefinho§r: executivo de terno, mora na casa dos Templeton.\n§bStaci§r: agente de campo, tutu rosa e rabo de cavalo.\n§bJimbo§r: o músculo do time.\n§bTrigêmeos§r: sempre concordam com tudo.\n§bMega Fat CEO Baby§r: presidente da Baby Corp, com seu assistente §bMagnus§r.\n§bSimmons§r: chefe de pesquisa. §bHendershot§r e §bAmal§r: escritório.\n§fTim, Janice, Ted e Vovó Gigi§r: a família Templeton.\n§cFrancis Francis e Eugene§r: Puppy Co.\n§cBootsy Calico§r: o vilão dos gatinhos. §cFrederic Estes§r: o líder dos idosos.\n§fTina, Tabitha e Dr. Armstrong§r: do segundo filme, perto do Centro Acorn."],
  ["Lugares do mundo", "• Bairro Templeton (início): casa do Chefinho, vizinhos.\n• Parque infantil ao sul.\n• Cidade a leste: Loja Baby Corp, açougue, Canal 8, Centro Acorn... e um laboratório secreto escondido.\n• Puppy Co mais a leste: empresa rival.\n• Área de Aventuras a oeste: labirinto, ruínas, casa na árvore, caverna e a Toca do Bootsy.\n• Use os pontos de Carrinho-Táxi para viajar rápido."],
];

export function menuComputador(p) {
  const f = form("Sistema Baby Corp", `§bBem-vindo, agente ${p.name}.§r\n§7Selecione uma opção:`);
  f.button("Ver missões").button("Consultar informações").button("Solicitar equipamentos").button("Pontuação de amor").button("Sistema de segurança").button("Sair");
  abrir(f, p, (s) => {
    if (s === 0) mostrarMissoes(p);
    else if (s === 1) {
      const g = form("Informações", "Arquivos disponíveis:");
      INFO.forEach(([t]) => g.button(t));
      abrir(g, p, (i) => abrir(form(INFO[i][0], INFO[i][1]).button("Voltar"), p, () => menuComputador(p)));
    } else if (s === 2) {
      const dados = reemitir(p);
      let txt = dados.length ? "§aItens de missão reenviados:§r\n" + dados.map((d) => "• " + nomeItem(d)).join("\n") : "§7Você já está com todos os equipamentos das suas missões.";
      const dia = Math.floor(agora() / 24000);
      if (Number(pget(p, "racao_dia", -1)) !== dia) {
        pset(p, "racao_dia", dia);
        dar(p, I("mamadeira"), 4);
        txt += "\n\n§bRação diária: +4 mamadeiras.";
      } else txt += "\n\n§8Ração diária de mamadeiras já retirada hoje.";
      abrir(form("Solicitar equipamentos", txt).button("Voltar"), p, () => menuComputador(p));
    } else if (s === 3) abrir(form("Pontuação de Amor", resumoAmor()).button("Voltar"), p, () => menuComputador(p));
    else if (s === 4) {
      const dim = OW();
      const base = lugar("babycorp_defesa") ?? { x: 2000, y: 151, z: 2000 };
      const inim = seguro(() => dim.getEntities({ families: ["chefinho_inimigo"], location: base, maxDistance: 150 }).length, "seg") ?? 0;
      const guardas = seguro(() => dim.getEntities({ type: I("guarda"), location: base, maxDistance: 150 }).length, "seg") ?? 0;
      const d = estadoDefesa();
      const txt = `§lStatus da sede§r\n• Guardas em serviço: §f${guardas}§r\n• Invasores detectados na sede: ${inim ? "§c" + inim : "§a0"}§r\n• Alerta de popularidade: ${emAlerta() ? "§cATIVO" : "§anormal"}§r\n• Defesa da sede: ${d.ativa ? `§cATAQUE EM ANDAMENTO (onda ${d.onda}/3)` : "§asem ataques"}§r\n\n§lAgentes online§r\n` +
        world.getAllPlayers().map((o) => `• §f${o.name}§7 — ${naBabyCorp(o.location) ? "na sede" : "em campo"}`).join("\n");
      const g = form("Sistema de Segurança", txt).button("Chamar um guarda até mim").button("Voltar");
      abrir(g, p, (i) => {
        if (i !== 0) { menuComputador(p); return; }
        const gds = seguro(() => dim.getEntities({ type: I("guarda"), location: p.location, maxDistance: 120, closest: 1 }), "seg") ?? [];
        if (gds.length && naBabyCorp(p.location)) { gds[0].teleport(V.add(p.location, { x: 1, y: 0, z: 1 }), { dimension: dim }); dizer(p, "§bUm guarda veio te acompanhar."); }
        else dizer(p, "§7Nenhum guarda disponível por perto (só funciona dentro da sede).");
      });
    }
  });
}
