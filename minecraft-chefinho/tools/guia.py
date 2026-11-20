#!/usr/bin/env python3
"""Guia ilustrado das missões (PDF) para crianças.  python3 tools/guia.py  (depois de build.py)
As ilustrações vêm de build/guia/ (renderizadas a partir dos modelos do jogo)."""
import os
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
G = os.path.join(ROOT, "build", "guia")
OUT = os.path.join(ROOT, "entrega", "Guia_das_Missoes_Charlie_e_Chloe.pdf")
F = "/usr/share/fonts/opentype/inter/"


def img(name, cls="", alt=""):
    return f'<img class="{cls}" src="file://{G}/{name}.png" alt="{alt}">'


def item(n, label):
    return f'<div class="it">{img("item_" + n)}<span>{label}</span></div>'


CORES = ["#e53935", "#1e88e5", "#ec407a", "#7b1fa2", "#c62828", "#2e7d32", "#f9a825", "#0277bd"]

MISSOES = [
    dict(n=1, nome="Primeiro Dia de Bebê", onde="Bairro Templeton — você nasce aqui", quem=("chefinho", "Poderoso Chefinho"),
         fala="Bem-vindo, novato! Aqui você é um bebê agente da Baby Corp.",
         passos=[
             ("Fale com o <b>Poderoso Chefinho</b>, no jardim em frente à casa. Chegue perto e toque em <b>Conversar</b>.", "Ele te dá uma Mochila e um Pijama.", ["mochila_azul", "pijama_camisa"]),
             ("<b>Beba uma mamadeira</b>: segure a mamadeira na mão e deixe o dedo apertado na tela.", "Você já começa com 12 mamadeiras.", ["mamadeira"]),
             ("<b>Vista uma roupinha</b>: abra o inventário e coloque o pijama no lugar da roupa.", "", []),
             ("<b>Coloque a mochila no chão</b>: segure a mochila e use (dedo apertado na tela).", "", ["mochila_azul"]),
             ("<b>Bata na mochila</b> para guardar de volta. As coisas que estão dentro não caem!", "", []),
             ("Volte e fale de novo com o <b>Poderoso Chefinho</b>.", "", []),
         ],
         premio=[("chupeta_especial", "Chupeta Especial"), ("mamadeira", "4 mamadeiras"), ("moeda", "10 moedas")],
         dica="Mamadeira vazia? Encha na <b>mamadeira gigante</b> do quintal da casa: segure a vazia e toque no leite. O leite nunca acaba!"),
    dict(n=2, nome="Acesso Secreto", onde="Casa Templeton → Baby Corp", quem=("tim", "Tim Templeton"),
         fala="Meu irmãozinho é um espião? Eu sabia!",
         passos=[
             ("Suba a escada da casa até o <b>quarto do Tim</b> (2º andar).", "", []),
             ("Abra o <b>baú de brinquedos</b> laranja e azul. Dentro está a <b>Chapinha Baby Corp</b>.", "", ["chapinha_babycorp"]),
             ("<b>Use a Chapinha</b>: você viaja até a Baby Corp, nas nuvens!", "", []),
             ("Ande até a sede e fale com a <b>Recepcionista</b>, no balcão logo na entrada.", "", []),
         ],
         premio=[("chupeta_teleporte", "Chupeta de Teletransporte"), ("moeda", "10 moedas")],
         dica="Para voltar para casa, use a Chapinha de novo ou pise numa <b>plataforma azul</b> da praça de chegada. Você volta para o mesmo lugar de onde saiu."),
    dict(n=3, nome="Os Equipamentos da Staci", onde="Baby Corp — 1º andar e Centro de Treinamento", quem=("staci", "Staci"),
         fala="Vou te emprestar meus equipamentos. Mostre do que você é capaz!",
         passos=[
             ("Pegue o <b>elevador</b> (entre na cabine e escolha o andar) e vá ao <b>1º andar</b>. Fale com a <b>Staci</b> na sala dela.", "Ela te dá o arco, flechas, o martelo e o gancho.", ["arco_staci", "martelo_staci", "gancho_staci"]),
             ("Vá ao <b>Centro de Treinamento</b>, à direita da sede (mapa da Baby Corp, nº 5 a 8).", "", []),
             ("<b>Acerte 3 alvos</b> com o arco: segure o dedo para puxar e solte para atirar.", "", ["flecha_brinquedo"]),
             ("<b>Bata 3 vezes nos bonecos de treino</b> com o Martelo da Staci.", "Os bonecos aparecem quando você chega perto.", []),
             ("Suba ao <b>topo da torre</b> usando o gancho: mire na parede ou na beirada e use. Para soltar, agache.", "", ["gancho_staci"]),
             ("Volte e fale com a <b>Staci</b>.", "", []),
         ],
         premio=[("staci_tutu", "Roupa da Staci"), ("flecha_brinquedo", "Flechas especiais"), ("moeda", "15 moedas")],
         dica="O gancho alcança 24 blocos. Enquanto a corda puxa, você não se machuca se cair."),
    dict(n=4, nome="A Fórmula Perdida", onde="Laboratório da Baby Corp, Área de Aventuras e Cidade", quem=("simmons", "Simmons"),
         fala="Que desastre! A Fórmula Secreta sumiu do laboratório!",
         passos=[
             ("Fale com a <b>Simmons</b> no <b>laboratório</b>, no 2º andar da Baby Corp.", "", []),
             ("Encontre as <b>3 pistas</b>: pastinhas amarelas no chão. Toque em cada uma.", "", []),
             ("Pista 1: no próprio <b>laboratório da Baby Corp</b>.", "", []),
             ("Pista 2: nas <b>ruínas da Área de Aventuras</b>. Pegue o táxi “Área de Aventuras” (mapa do mundo, nº 8).", "", []),
             ("Pista 3: no <b>laboratório secreto da cidade</b>. Entre na <b>Biblioteca</b> (mapa nº 5), vá até o fundo à direita, passe por trás da última estante e siga o tapete azul-claro.", "", []),
             ("No laboratório secreto, toque na <b>Máquina de Fórmulas</b> para pegar a <b>Fórmula Perdida</b>.", "", ["formula_perdida"]),
             ("Leve a fórmula para a <b>Simmons</b>.", "", []),
         ],
         premio=[("jaleco", "Jaleco de cientista"), ("mamadeira", "Mamadeiras de velocidade e superpulo"), ("moeda", "20 moedas")],
         dica="A máquina só entrega a fórmula depois que você encontrou as 3 pistas."),
    dict(n=5, nome="Operação Puppy Co", onde="Puppy Co — a empresa rival, depois da cidade", quem=("francis", "Francis Francis (o vilão)"),
         fala="Os filhotes vão ficar com TODO o amor! Muahaha!",
         passos=[
             ("Fale com o <b>Poderoso Chefinho</b>, no bairro.", "", []),
             ("Pegue o táxi “Puppy Co” e chegue ao <b>portão da Puppy Co</b> (mapa nº 6).", "", []),
             ("Entre, suba até o <b>último andar</b> e ache a <b>sala do Francis Francis</b>.", "", []),
             ("Toque no <b>arquivo</b> (o gaveteiro cinza) para pegar os <b>Documentos Secretos</b>.", "", ["documentos_puppyco"]),
             ("Volte e entregue os documentos ao <b>Poderoso Chefinho</b>.", "", []),
         ],
         premio=[("seg_colete", "Uniforme de segurança"), ("moeda", "25 moedas")],
         dica="Cuidado com os guardas e os filhotes! Com a <b>Chupeta Especial</b> na cabeça, <b>agache 2 vezes rápido</b>: por 10 segundos eles param de te perseguir (Modo Bebê Inocente)."),
    dict(n=6, nome="Salve o Amor pelos Bebês", onde="Baby Corp (3º andar), Parque e Bairro", quem=("mega_fat", "Mega Fat CEO Baby"),
         fala="O medidor de amor está em perigo! Precisamos que as pessoas amem os bebês de novo.",
         passos=[
             ("Fale com o <b>Mega Fat CEO Baby</b> na <b>sala do presidente</b>, no 3º andar.", "Ele te dá o Chocalho que Distrai.", ["chocalho_distracao"]),
             ("Faça as 3 tarefas, na ordem que quiser:", "", []),
             ("Dê uma <b>mamadeira</b> para <b>2 bebês chorões</b> do parque: segure a mamadeira e toque no bebê.", "", ["mamadeira"]),
             ("Use o <b>Chocalho</b> perto de <b>3 adultos</b>, no bairro ou na cidade. Ele demora 12 segundos para recarregar.", "", []),
             ("Ache os <b>3 trigêmeos escondidos</b>: um no quintal dos fundos da casa Templeton e dois no parque. Toque em cada um.", "", []),
             ("Volte e fale com o <b>Mega Fat CEO Baby</b>.", "", []),
         ],
         premio=[("bico_dourado", "Bico Dourado"), ("moeda", "30 moedas")],
         dica="Olhe o <b>Telão do Amor</b> no grande salão da Baby Corp: a barra rosa dos bebês sobe quando vocês fazem boas ações!"),
    dict(n=7, nome="O Segredo da Mamadeira Dourada", onde="Baby Corp (2º andar) e Área de Aventuras", quem=("cientista", "Cientista das fórmulas"),
         fala="A Mamadeira Dourada dá 9 corações extras! Preciso de três ingredientes.",
         passos=[
             ("Fale com o <b>cientista das fórmulas</b> no laboratório (2º andar).", "", []),
             ("Junte os 3 ingredientes:", "", []),
             ("<b>Bico Dourado</b>: o presidente te deu na Missão 6.", "", ["bico_dourado"]),
             ("<b>Leite Estelar</b>: no baú dos <b>Arquivos Secretos</b>, no 2º andar da Baby Corp.", "", ["leite_estelar"]),
             ("<b>Pó de Ouro</b>: no baú dentro da <b>caverna do morro</b>, na Área de Aventuras (mapa nº 9).", "", ["po_de_ouro"]),
             ("Toque na <b>Máquina de Fórmulas</b> do laboratório da Baby Corp. Ela faz 3 Mamadeiras Douradas.", "", ["mamadeira_dourada"]),
             ("<b>Beba uma Mamadeira Dourada</b>.", "", []),
         ],
         premio=[("mamadeira_dourada", "+2 Mamadeiras Douradas"), ("moeda", "20 moedas")],
         dica="Os 9 corações dourados aparecem na parte de baixo da tela (♥). Eles protegem você e somem quando acabam. Beber outra só enche de novo até 9."),
    dict(n=8, nome="Defesa da Baby Corp", onde="Praça em frente à sede da Baby Corp", quem=("staci", "Staci"),
         fala="Emergência! A Puppy Co descobriu a nossa sede!",
         passos=[
             ("Fale com a <b>Staci</b> no 1º andar.", "", []),
             ("Vá para a <b>praça em frente à sede</b> (mapa da Baby Corp, nº 2). O ataque começa quando você chega.", "", []),
             ("Vença as <b>3 ondas</b> de filhotes, gatinhos e guardas da Puppy Co. Os guardas da Baby Corp lutam com vocês.", "A cada onda vencida, cada um ganha 2 mamadeiras.", ["martelo_staci", "mamadeira"]),
             ("Fale com o <b>Mega Fat CEO Baby</b> para receber a promoção.", "", []),
         ],
         premio=[("terno_paleto", "Terno do Chefinho"), ("martelo_gigante", "Martelo Gigante"), ("mamadeira_dourada", "3 Mamadeiras Douradas"), ("moeda", "60 moedas")],
         dica="Bebam uma Mamadeira Dourada antes de começar! Se todo mundo sair da Baby Corp no meio do ataque, ele recomeça quando vocês voltarem à praça."),
]


def pagina_missao(m):
    cor = CORES[m["n"] - 1]
    passos = ""
    k = 0
    for txt, obs, its in m["passos"]:
        sub = txt.endswith(":")
        if not sub:
            k += 1
        icons = "".join(img("item_" + i, "mini") for i in its)
        passos += (f'<li class="{"grupo" if sub else ""}"><div class="chk">{"" if sub else "☐"}</div><div class="num" style="background:{cor}">{"" if sub else k}</div>'
                   f'<div class="txt">{txt}{f"<small>{obs}</small>" if obs else ""}</div><div class="icons">{icons}</div></li>')
    premio = "".join(item(i, l) for i, l in m["premio"])
    quem, nome = m["quem"]
    return f"""
<section class="page missao">
  <header style="background:{cor}">
    <div class="mn">MISSÃO {m['n']}</div><h1>{m['nome']}</h1><div class="onde">📍 {m['onde']}</div>
  </header>
  <div class="quem">{img(quem, "retrato")}<div class="balao"><b>{nome}</b><br>“{m['fala']}”</div></div>
  <ol class="passos">{passos}</ol>
  <div class="rodape">
    <div class="premio"><h3>🎁 Prêmio</h3><div class="its">{premio}</div></div>
    <div class="dica"><h3>💡 Dica</h3><p>{m['dica']}</p></div>
  </div>
</section>"""


def html():
    css = f"""
@font-face{{font-family:I;src:url(file://{F}Inter-Regular.otf)}}
@font-face{{font-family:I;font-weight:700;src:url(file://{F}Inter-Bold.otf)}}
@font-face{{font-family:I;font-weight:600;src:url(file://{F}Inter-SemiBold.otf)}}
@font-face{{font-family:D;src:url(file://{F}InterDisplay-Black.otf)}}
@page{{size:A4;margin:0}}
*{{box-sizing:border-box}}
body{{margin:0;font-family:I,'Noto Color Emoji';color:#1f2937;font-size:15px}}
.page{{width:210mm;height:297mm;padding:14mm 14mm 12mm;position:relative;overflow:hidden;page-break-after:always;background:#fffdf7}}
h1,h2,h3,.mn{{font-family:D,'Noto Color Emoji';margin:0}}
img{{image-rendering:pixelated}}
.capa{{background:linear-gradient(#8fd0ff,#cfeaff 55%,#fffdf7);text-align:center;padding-top:18mm}}
.capa h1{{font-size:46px;color:#0b3d6e;line-height:1.05}}
.capa h2{{font-size:30px;color:#e5398a;margin-top:8px}}
.capa .tag{{display:inline-block;margin-top:14px;background:#fff;border-radius:30px;padding:8px 22px;font-weight:700;font-size:18px;color:#0b3d6e;box-shadow:0 3px 0 #0b3d6e33}}
.capa .turma{{display:flex;justify-content:center;align-items:flex-end;margin-top:12mm}}
.capa .turma img{{width:56mm}} .capa .turma img.peq{{width:44mm}}
.capa .nota{{position:absolute;bottom:14mm;left:14mm;right:14mm;font-size:12px;color:#64748b}}
.capa .indice{{margin:8mm auto 0;width:150mm;text-align:left;background:#fff;border-radius:16px;padding:10px 18px;border:3px solid #0b3d6e22}}
.indice li{{font-size:15px;margin:3px 0}}
h2.sec{{font-size:30px;color:#0b3d6e;margin-bottom:8px}}
.grade{{display:grid;grid-template-columns:1fr 1fr;gap:10px}}
.card{{background:#fff;border-radius:14px;border:3px solid #e2e8f0;padding:10px 12px;display:flex;gap:10px;align-items:center}}
.card img{{width:58px;height:58px;flex:none}} .card b{{font-size:16px}} .card p{{margin:2px 0 0;font-size:13.5px;line-height:1.35}}
.pers{{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;text-align:center;font-size:12px;font-weight:600}}
.pers img{{width:100%;}}
.mapa img{{width:100%;border-radius:12px;border:4px solid #0b3d6e}}
.legenda{{columns:2;font-size:14px;margin-top:8px;line-height:1.55}}
.legenda b{{display:inline-block;width:24px;height:24px;border-radius:50%;color:#fff;text-align:center;line-height:24px;font-family:D;font-size:13px;margin-right:6px}}
.missao header{{margin:-14mm -14mm 0;padding:10mm 14mm 7mm;color:#fff;border-radius:0 0 26px 26px}}
.mn{{font-size:16px;letter-spacing:3px;opacity:.9}} .missao h1{{font-size:36px;line-height:1.05}}
.onde{{margin-top:6px;font-weight:600;font-size:15px}}
.quem{{display:flex;align-items:center;gap:12px;margin:6px 0 4px}}
.retrato{{width:42mm;flex:none;margin-top:-4mm}}
.balao{{background:#fff;border:3px solid #1f2937;border-radius:18px;padding:10px 14px;font-size:16px;position:relative;line-height:1.35}}
.balao:before{{content:'';position:absolute;left:-14px;top:22px;border:8px solid transparent;border-right:10px solid #1f2937}}
.passos{{list-style:none;padding:0;margin:4px 0 0}}
.passos li{{display:flex;align-items:center;gap:10px;padding:9px 10px;margin-bottom:8px;background:#fff;border-radius:12px;border:2px solid #e5e7eb;font-size:17px;line-height:1.4}}
.passos li.grupo{{background:transparent;border:none;padding:2px 8px;margin-bottom:2px;font-weight:700}}
.chk{{font-size:22px;width:20px;color:#9ca3af}} .num{{width:28px;height:28px;flex:none;border-radius:50%;color:#fff;font-family:D;text-align:center;line-height:28px}}
.grupo .num{{background:transparent!important}}
.txt{{flex:1}} .txt small{{display:block;color:#6b7280;font-size:14px}}
.icons img.mini{{width:48px;height:48px}}
.rodape{{margin-top:8mm;display:grid;grid-template-columns:1.25fr 1fr;gap:10px}}
.premio,.dica{{border-radius:16px;padding:10px 12px}} .premio{{background:#fff7d6;border:3px solid #f5c542}} .dica{{background:#e3f4ff;border:3px solid #8fd0ff}}
.premio h3,.dica h3{{font-size:18px;margin-bottom:4px}} .dica p{{margin:0;font-size:15px;line-height:1.45}}
.its{{display:flex;flex-wrap:wrap;gap:6px}} .it{{display:flex;flex-direction:column;align-items:center;width:74px;text-align:center;font-size:11.5px;font-weight:600;line-height:1.2}}
.it img{{width:56px;height:56px}}
.passo-ctl{{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}}
.box{{background:#fff;border-radius:14px;border:3px solid #e2e8f0;padding:10px 14px;font-size:14.5px;line-height:1.45}}
.box h3{{font-size:19px;color:#0b3d6e;margin-bottom:4px}} .box ul{{margin:4px 0 0;padding-left:20px}}
"""
    turma = "".join(img(n, "peq" if n in ("bebe_jogador",) else "") for n in ("jogadora_staci", "chefinho", "jimbo", "jogador_terno"))
    ind = "".join(f"<li><b>Missão {m['n']}</b> — {m['nome']}</li>" for m in MISSOES)
    capa = f"""<section class="page capa">
<h1>O Poderoso Chefinho<br>Baby Corp</h1><h2>Guia de Missões</h2>
<div class="tag">do Charlie e da Chloe 🍼</div>
<div class="turma">{turma}</div>
<div class="indice"><ol style="list-style:none;padding:0;margin:0">{ind}</ol></div>
<div class="nota">Guia do mundo “O Poderoso Chefinho — Baby Corp” para Minecraft Bedrock. Projeto de fã, sem vínculo com a DreamWorks, a Netflix ou a Mojang.</div>
</section>"""
    ctl = [("mamadeira", "Usar um item", "Segure o item na mão e <b>deixe o dedo apertado</b> na tela (beber, atirar, usar a Chapinha)."),
           ("martelo_staci", "Bater", "Toque rápido na tela em cima do que quer acertar (mochila, bonecos, inimigos)."),
           ("radio", "Rádio Comunicador", "Use o rádio para abrir o <b>Menu do Bebê</b>: missões, aparência, câmera, chamar a mochila e manual."),
           ("chupeta_especial", "Poder da chupeta", "Com a chupeta na cabeça, <b>agache 2 vezes rápido</b>."),
           ("mamadeira_vazia", "Encher mamadeira", "Segure a mamadeira vazia e toque no <b>leite</b> da mamadeira gigante ou de um galão."),
           ("moeda", "Moedas", "Ganhe em missões, baús e chupetas douradas. Gaste nas lojas da Baby Corp e da cidade.")]
    cards = "".join(f'<div class="card">{img("item_" + i)}<div><b>{t}</b><p>{d}</p></div></div>' for i, t, d in ctl)
    pers = [("chefinho", "Poderoso Chefinho"), ("staci", "Staci"), ("jimbo", "Jimbo"), ("tim", "Tim"), ("simmons", "Simmons"), ("mega_fat", "Mega Fat CEO Baby"),
            ("recepcionista", "Recepcionista"), ("cientista", "Cientista"), ("trigemeo", "Trigêmeo"), ("bebe", "Bebê"), ("francis", "Francis Francis"), ("bootsy", "Bootsy Calico"),
            ("magnus", "Magnus"), ("guarda_puppyco", "Guarda da Puppy Co"), ("filhote", "Filhote"), ("gatinho", "Gatinho"), ("bloco_computador", "Computador"), ("bloco_bau_brinquedos", "Baú de brinquedos")]
    pg = "".join(f"<div>{img(n)}<br>{t}</div>" for n, t in pers)
    comojogar = f"""<section class="page"><h2 class="sec">Como jogar no celular</h2>
<div class="grade">{cards}</div>
<h2 class="sec" style="margin-top:9mm">Quem é quem</h2><div class="pers">{pg}</div>
<div class="box" style="margin-top:5mm"><h3>Jogando juntos 👫</h3>Cada um tem as <b>suas próprias missões</b>. Vocês podem fazer juntos, mas <b>os dois</b> precisam fazer cada passo (por exemplo, cada um conversa com o personagem). Cada baú dá presente uma vez para cada um.</div>
</section>"""
    leg_m = [("#e53935", 1, "Onde vocês nascem"), ("#1e88e5", 2, "Casa Templeton (mamadeira gigante no quintal)"), ("#2e7d32", 3, "Parque infantil"),
             ("#ef6c00", 4, "Loja Baby Corp"), ("#8e24aa", 5, "Biblioteca e laboratório secreto"), ("#e53935", 6, "Puppy Co"), ("#2e7d32", 7, "Labirinto"),
             ("#8e24aa", 8, "Ruínas"), ("#ef6c00", 9, "Morro com caverna"), ("#ef6c00", 10, "Toca do Bootsy Calico"), ("#2e7d32", 11, "Casas na árvore"), ("#1e88e5", 12, "Praça da cidade")]
    leg_b = [("#e53935", 1, "Praça de chegada (plataformas azuis)"), ("#ef6c00", 2, "Praça da defesa (Missão 8)"), ("#1e88e5", 3, "Sede: térreo, 1º, 2º e 3º andar"),
             ("#2e7d32", 4, "Pátio da mamadeira gigante"), ("#8e24aa", 5, "Treino de arco (alvos)"), ("#8e24aa", 6, "Bonecos de treino (martelo)"),
             ("#8e24aa", 7, "Torre de escalada (gancho)"), ("#8e24aa", 8, "Pista de obstáculos")]
    L = lambda ls: "".join(f'<div><b style="background:{c}">{n}</b>{t}</div>' for c, n, t in ls)  # noqa: E731
    mapas = f"""<section class="page"><h2 class="sec">Mapa do mundo</h2>
<div class="mapa">{img("mapa_mundo")}</div><div class="legenda">{L(leg_m)}</div>
<div class="box" style="margin-top:4mm">🚕 <b>Carrinho-Táxi:</b> pise num ponto de táxi (quadrado no chão com placa) para viajar rápido entre Bairro, Parque, Cidade, Puppy Co e Área de Aventuras.</div>
<h2 class="sec" style="margin-top:6mm">Mapa da Baby Corp (nas nuvens)</h2>
<div style="display:grid;grid-template-columns:92mm 1fr;gap:10px;align-items:start"><div class="mapa">{img("mapa_bc")}</div>
<div><div class="legenda" style="columns:1">{L(leg_b)}</div>
<div class="box" style="margin-top:3mm;font-size:13.5px"><b>🛗 Andares da sede</b><br><b>Térreo:</b> recepção, Telão do Amor, loja, refeitório<br><b>1º:</b> escritórios, sala da Staci e do Jimbo<br><b>2º:</b> laboratório, segurança, berçário, arquivos secretos<br><b>3º:</b> sala do presidente e do Chefinho</div></div></div>
</section>"""
    extras = f"""<section class="page"><h2 class="sec">Missões extras ⭐</h2>
<div class="grade">
<div class="card">{img("item_chupeta_especial")}<div><b>Chupetas Douradas (14)</b><p>Estão escondidas pelo mundo e pela Baby Corp, girando no ar. Achou todas? Ganha 3 Mamadeiras Douradas!</p></div></div>
<div class="card">{img("bloco_bau_brinquedos")}<div><b>Baús de brinquedos (9)</b><p>Parque, cidade, Puppy Co, labirinto, caverna, telhado da Baby Corp... Cada um dá presentes.</p></div></div>
<div class="card">{img("boneco")}<div><b>Pista de obstáculos</b><p>No Centro de Treinamento. Corra do começo ao fim e tente bater seu recorde!</p></div></div>
<div class="card">{img("item_moeda")}<div><b>Um bife para o papai Ted</b><p>Compre um bife no açougue da cidade e leve para o Ted, na casa Templeton.</p></div></div>
</div>
<h2 class="sec" style="margin-top:9mm">Ficou travado? 🆘</h2>
<div class="passo-ctl">
<div class="box"><h3>Não sei o que fazer agora</h3>Use o <b>Rádio</b> → <b>Missões</b>. Ele mostra a missão de agora e o próximo passo, com ✔ no que já foi feito.</div>
<div class="box"><h3>Perdi um item da missão</h3>Toque num <b>computador</b> da Baby Corp (ou do quarto do Chefinho) → <b>Solicitar equipamentos</b>. Ele devolve os itens das missões e dá 4 mamadeiras por dia.</div>
<div class="box"><h3>Esqueci a mochila no chão</h3>Rádio → <b>Chamar minha mochila</b>. Ela volta com tudo dentro.</div>
<div class="box"><h3>Caí da nuvem!</h3>Calma: um guarda da Baby Corp te leva de volta para a praça de chegada.</div>
<div class="box"><h3>Não acho um personagem</h3>Os personagens aparecem quando você chega perto. Eles também passeiam um pouco: olhe em volta da sala.</div>
<div class="box"><h3>Para o adulto 🧑</h3>Com comandos ativos:<br><code>/scriptevent chefinho:missao 4</code> pula para a missão 4.<br><code>/scriptevent chefinho:moedas 50</code> dá moedas.<br><code>/scriptevent chefinho:reset_npcs</code> recoloca os personagens.</div>
</div>
<div style="text-align:center;margin-top:10mm"><img src="file://{G}/jogador_terno.png" style="width:38mm"><h2 class="sec" style="font-size:24px">Boa missão, agentes Charlie e Chloe!</h2></div>
</section>"""
    body = capa + comojogar + mapas + "".join(pagina_missao(m) for m in MISSOES) + extras
    return f"<!doctype html><html lang='pt-BR'><head><meta charset='utf-8'><style>{css}</style></head><body>{body}</body></html>"


def main():
    p = os.path.join(G, "guia.html")
    open(p, "w", encoding="utf-8").write(html())
    js = f"""const {{chromium}}=require('playwright');(async()=>{{const b=await chromium.launch();const pg=await b.newPage();
await pg.goto('file://{p}');await pg.waitForLoadState('networkidle');await pg.evaluate(()=>document.fonts.ready);
await pg.pdf({{path:'{OUT}',format:'A4',printBackground:true,preferCSSPageSize:true}});await b.close();}})();"""
    subprocess.run(["node", "-e", js], check=True, cwd="/tmp")
    print(OUT)


if __name__ == "__main__":
    main()
