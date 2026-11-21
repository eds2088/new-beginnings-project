#!/usr/bin/env python3
"""Guia ilustrado (PDF) das 10 Missões Extras.  python3 tools/guia_extras.py
Reaproveita o visual do guia principal (tools/guia.py). Ilustrações em build/guia_x e build/guia."""
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import guia  # noqa: E402

ROOT = os.path.dirname(HERE)
GX = os.path.join(ROOT, "build", "guia_x")
GB = os.path.join(ROOT, "build", "guia")
OUT = os.path.join(ROOT, "entrega", "Guia_das_Missoes_Extras_Charlie_e_Chloe.pdf")


def img(name, cls="", style=""):
    p = os.path.join(GX, name + ".png")
    if not os.path.isfile(p):
        p = os.path.join(GB, name + ".png")
    return f'<img class="{cls}" style="{style}" src="file://{p}">'


def item(n, label):
    return f'<div class="it">{img("item_" + n)}<span>{label}</span></div>'


CORES = ["#ef6c00", "#d81b60", "#f9a825", "#1e88e5", "#3949ab", "#2e7d32", "#c62828", "#0097a7", "#8d6e63", "#b71c1c"]
M = [
    dict(nome="O Ursinho Fujão", onde="Parque Infantil (nº 1 no mapa)", quem=("ursinho", "Ursinho Fujão"), fala="Hihihi! Não me pega!",
         passos=[("Use o <b>Relógio de Missões</b>, escolha a missão 1 e toque em <b>Começar</b>.", "", ["relogio"]),
                 ("Vá ao <b>Parque Infantil</b> (ou toque em <b>Ir até lá</b> no Relógio).", "", []),
                 ("Ache o <b>Ursinho Fujão</b>: um ursinho de pelúcia grande, marrom, com gravata azul.", "", []),
                 ("Ele <b>foge</b> quando você chega perto! Corra atrás dele e <b>bata 3 vezes</b>.", "A cada batida ele dá um pulo para longe.", [])],
         premio=[("mamadeira_arcoiris", "3 Mamadeiras Arco-Íris"), ("moeda", "15 moedas")],
         dica="Encurrale o ursinho num canto do parque (perto da cerca) para ele não ter para onde fugir. Jogando em dupla, um espanta e o outro pega!"),
    dict(nome="Clique! Fotos para a Marsha", onde="O mundo todo", quem=("marsha", "Marsha Krinkle, repórter do Canal 8"), fala="Preciso das fotos dos bebês mais famosos para o jornal de hoje!",
         passos=[("Comece a missão 2 no Relógio: você ganha a <b>Câmera Instantânea</b>.", "", ["camera"]),
                 ("Para tirar uma foto: <b>mire</b> no personagem e <b>use</b> a câmera (dedo apertado na tela).", "A tela pisca branco quando a foto sai.", []),
                 ("Fotografe o <b>Poderoso Chefinho</b> (jardim da casa Templeton).", "", []),
                 ("Fotografe a <b>Staci</b> e o <b>Jimbo</b> (1º andar da Baby Corp).", "", []),
                 ("Fotografe o <b>Mega Fat CEO Baby</b> (3º andar da Baby Corp).", "", []),
                 ("Fotografe o <b>Bootsy Calico</b> (Toca do Bootsy, na Área de Aventuras).", "", []),
                 ("Fotografe a <b>Mamadeira Gigante</b> (quintal da casa ou pátio da Baby Corp).", "", [])],
         premio=[("oculos_espiao", "Óculos de Espião"), ("moeda", "20 moedas")],
         dica="Chegue perto (até uns 25 blocos) e deixe o personagem bem no meio da tela. No Relógio, a missão mostra quais fotos ainda faltam."),
    dict(nome="Corrida Maluca de Carrinhos", onde="Rua Templeton e cidade (nº 3 no mapa)", quem=("carrinho", "Grande Prêmio dos Bebês"), fala="Prepare o carrinho: é hora de correr!",
         passos=[("Comece a missão 3. Se não tiver, você ganha um <b>Carrinho de Bebê</b>.", "Pode correr a pé ou de carrinho.", []),
                 ("Vá até a <b>largada</b>, na Rua Templeton, a oeste da casa (pontinhos dourados no chão).", "", []),
                 ("Fique <b>parado</b> na largada: 3... 2... 1... <b>JÁ!</b>", "Se sair antes do JÁ, a largada é cancelada.", []),
                 ("Siga os <b>pontos dourados</b> que brilham: são 8. A tela mostra a distância e o tempo.", "", []),
                 ("Passe por todos em menos de <b>3 minutos e 20 segundos</b>.", "", [])],
         premio=[("mamadeira_arcoiris", "3 Mamadeiras Arco-Íris"), ("mamadeira", "2 de Velocidade"), ("moeda", "20 moedas")],
         dica="Beba uma <b>Mamadeira de Velocidade</b> ou <b>Arco-Íris</b> logo antes do JÁ. Se o tempo acabar, é só voltar à largada e tentar de novo."),
    dict(nome="Show de Talentos dos Bebês", onde="Palco dos Bebês — Distrito das Missões (nº 4)", quem=("tina", "Tina Templeton"), fala="O palco é seu! Preste atenção na música!",
         passos=[("Comece a missão 4 e vá ao <b>Palco dos Bebês</b>, no Distrito das Missões.", "", []),
                 ("Suba no palco e fique <b>na frente dos 4 quadrados coloridos</b>.", "", []),
                 ("Os quadrados <b>acendem e tocam</b> uma música. Preste atenção na ordem!", "", []),
                 ("Quando aparecer <b>SUA VEZ</b>, pise nos quadrados na <b>mesma ordem</b>.", "Errou? Sem problema: a música toca de novo.", []),
                 ("Acerte as <b>5 músicas</b> (a primeira tem 3 notas, a última tem 7).", "", [])],
         premio=[("capa_heroi", "Capa de Herói"), ("moeda", "20 moedas")],
         dica="Fale as cores em voz alta enquanto a música toca: “vermelho, azul, azul, verde”. Em dupla, um decora a primeira metade e o outro a segunda!",
         extra="notas"),
    dict(nome="O Mistério do Leite Azul", onde="Delegacia dos Bebês — Distrito das Missões (nº 5)", quem=("trigemeo", "Trigêmeo (testemunha)"), fala="Eu vi alguém saindo correndo da cozinha!",
         passos=[("Comece a missão 5 e vá à <b>Delegacia dos Bebês</b>.", "", []),
                 ("Converse com os <b>4 suspeitos</b>: Jimbo, Cozinheiro, Estagiário e Trigêmeo.", "", []),
                 ("Examine as <b>3 provas</b> no chão (toque nelas): na cozinha, perto da mesa e na porta dos fundos.", "", []),
                 ("Pense nas pistas e converse com qualquer suspeito: escolha <b>Acusar o culpado</b>.", "Errou? Ele explica por que não foi e você tenta de novo.", [])],
         premio=[("mamadeira_dourada", "2 Mamadeiras Douradas"), ("moeda", "25 moedas")],
         dica="Leia as provas com atenção: de onde veio o corante? Quem usa jaleco? Ainda com dúvida? A resposta está de cabeça para baixo aqui embaixo.",
         extra="suspeitos"),
    dict(nome="Resgate dos Filhotes Perdidos", onde="Abrigo de Filhotes — norte da Área de Aventuras (nº 6)", quem=("rosa", "Dona Rosa"), fala="Os filhotinhos fugiram e estão perdidos na floresta!",
         passos=[("Comece a missão 6: você ganha <b>ossos</b>.", "", []),
                 ("Vá ao <b>Abrigo de Filhotes</b> (Ir até lá no Relógio).", "", []),
                 ("Os <b>5 filhotes perdidos</b> estão na floresta ao sul do abrigo.", "", ["filhote"]),
                 ("Segure um <b>osso na mão</b>: os filhotes seguem você!", "Ande devagar para eles não ficarem para trás.", []),
                 ("Leve os filhotes para <b>dentro do cercado</b> (entrada aberta, sem portão).", "", [])],
         premio=[("mamadeira", "6 mamadeiras"), ("moeda", "25 moedas + 4 ursinhos de confete")],
         dica="Dá para levar vários filhotes de uma vez. Se um se perder, use <b>Recomeçar</b> no Relógio que os que faltam aparecem de novo."),
    dict(nome="Missão Laser na Puppy Co", onde="Cofre de Laser — norte da Puppy Co (nº 7)", quem=("francis", "Francis Francis"), fala="Ninguém passa pelos meus lasers! Muahaha!",
         passos=[("Comece a missão 7 e vá até a <b>entrada do cofre</b>.", "", []),
                 ("<b>Lasers altos</b>: você é um bebê pequeno, passe por baixo andando!", "", []),
                 ("<b>Lasers baixos</b>, perto do chão: <b>pule</b> por cima.", "", []),
                 ("<b>Lasers que piscam</b>: espere apagar e passe correndo.", "", []),
                 ("Encostou num laser? Toca o <b>alarme</b> e você volta ao último <b>ponto seguro</b>.", "", []),
                 ("Chegue ao cofre no final: você pega o <b>Chip do Robô</b>!", "", ["chip_robo"])],
         premio=[("chip_robo", "Chip do Robô"), ("moeda", "30 moedas")],
         dica="Não tenha pressa nos lasers que piscam: conte “um, dois” quando eles apagam e vá. Sem o Chip do Robô não dá para fazer a missão 10."),
    dict(nome="Parkour nas Nuvens", onde="Céu ao lado da Baby Corp", quem=("staci", "Staci"), fala="Circuito de treino nas nuvens! Quero ver chegar ao topo!",
         passos=[("Comece a missão 8 e use <b>Ir até lá</b> no Relógio (ela fica no céu).", "", []),
                 ("Pule de nuvem em nuvem. Os blocos verdes de <b>slime</b> te jogam para cima.", "", []),
                 ("Nas <b>paredes altas</b>, use a <b>Cordinha com Gancho</b> da Staci: mire na parede e use.", "", ["gancho_staci"]),
                 ("Caiu? Você volta para o último <b>ponto seguro</b> (são 4 plataformas grandes).", "", []),
                 ("Chegue ao <b>troféu</b> no topo!", "", ["trofeu"])],
         premio=[("trofeu", "Troféu de Campeão"), ("mamadeira", "3 de Superpulo"), ("moeda", "30 moedas")],
         dica="Uma <b>Mamadeira de Superpulo</b> ajuda muito. Leve o Gancho da Staci (da missão 3 do mundo principal).",
         extra="parkour"),
    dict(nome="Caça ao Tesouro do Bebê Pirata", onde="Área de Aventuras (nº 9)", quem=("tesouro", "Tesouro do Bebê Pirata"), fala="Arrr! Cinco baús enterrados... quem achar fica rico!",
         passos=[("Comece a missão 9: você ganha o <b>Detector de Tesouros</b>.", "", ["detector"]),
                 ("Vá à <b>Área de Aventuras</b> e <b>segure o detector</b> na mão.", "", []),
                 ("Siga as dicas na tela: <b>❄ Frio → 🌤 Morno → 🔥 Quente → 🔥 Muito quente!</b>", "A tela também mostra a direção (Norte, Sul, Leste, Oeste).", []),
                 ("Quando aparecer <b>CAVE AQUI</b>, quebre a grama embaixo de você.", "", []),
                 ("Toque no <b>baú</b> enterrado para abrir. Ache os <b>5 baús</b>.", "", ["tesouro"])],
         premio=[("mamadeira_dourada", "3 Mamadeiras Douradas"), ("moeda", "40 moedas + prêmios dos baús")],
         dica="O detector apita mais rápido e mais agudo quanto mais perto você está. Escute o som!"),
    dict(nome="O Robô Gigante do Francis", onde="Arena do Robô — Distrito das Missões (nº 10)", quem=("robo", "Robô Gigante do Francis"), fala="BIP-BOP! DESTRUIR... BABY CORP!",
         passos=[("Tenha o <b>Chip do Robô</b> (missão 7) e comece a missão 10.", "", ["chip_robo"]),
                 ("Entre na <b>Arena do Robô</b>: o chão treme e o robô aparece!", "", []),
                 ("Quando ele <b>pular</b>, afaste-se: vem uma <b>onda de choque</b>.", "", []),
                 ("Ele liga um <b>ESCUDO</b>. Destrua os <b>3 geradores vermelhos</b> em volta da arena!", "Sem os geradores, o escudo desliga e o robô fica tonto.", []),
                 ("No fim ele fica bravo e chama <b>filhotes robóticos</b>. Continue batendo até vencer!", "", [])],
         premio=[("coroa", "Coroa do Chefinho"), ("trofeu", "Troféu"), ("mamadeira_dourada", "5 Douradas"), ("moeda", "100 moedas")],
         dica="Antes de entrar: bebam uma <b>Mamadeira Dourada</b> (9 corações extras) e levem o <b>Martelo</b> e o <b>Arco</b>. Se perderem, é só voltar à arena e tentar de novo.",
         extra="gerador"),
]


def pagina(i, m):
    cor = CORES[i]
    passos = ""
    for k, (txt, obs, its) in enumerate(m["passos"], 1):
        icons = "".join(img("item_" + x if x not in ("filhote", "tesouro") else x, "mini") for x in its)
        passos += (f'<li><div class="chk">☐</div><div class="num" style="background:{cor}">{k}</div>'
                   f'<div class="txt">{txt}{f"<small>{obs}</small>" if obs else ""}</div><div class="icons">{icons}</div></li>')
    extra = ""
    if m.get("extra") == "notas":
        extra = '<div class="faixa">' + "".join(img(f"nota_{c}", "", "width:20mm;border-radius:6px") for c in ("vermelha", "azul", "verde", "amarela")) + "</div>"
    elif m.get("extra") == "suspeitos":
        extra = '<div class="faixa">' + "".join(f'<div class="sus">{img(n, "", "width:24mm")}<br>{t}</div>' for n, t in (("jimbo", "Jimbo"), ("cozinheiro", "Cozinheiro"), ("estagiario", "Estagiário"), ("trigemeo", "Trigêmeo"))) + "</div>"
    elif m.get("extra") == "parkour":
        extra = f'<div class="faixa">{img("parkour", "", "height:46mm;border-radius:10px")}</div>'
    elif m.get("extra") == "gerador":
        extra = f'<div class="faixa">{img("gerador", "", "width:24mm")}<div style="align-self:center;font-weight:700;font-size:15px">← Gerador do Escudo: destrua os 3!</div></div>'
    spoiler = '<div class="spoiler">Foi o Estagiário do Laboratório!</div>' if i == 4 else ""
    quem, nome = m["quem"]
    premio = "".join(item(a, b) for a, b in m["premio"])
    return f"""<section class="page missao">
<header style="background:{cor}"><div class="mn">MISSÃO EXTRA {i + 1}</div><h1>{m['nome']}</h1><div class="onde">📍 {m['onde']}</div></header>
<div class="quem">{img(quem, "retrato")}<div class="balao"><b>{nome}</b><br>“{m['fala']}”</div></div>
<ol class="passos">{passos}</ol>{extra}
<div class="rodape"><div class="premio"><h3>🎁 Prêmio</h3><div class="its">{premio}</div></div>
<div class="dica"><h3>💡 Dica</h3><p>{m['dica']}</p>{spoiler}</div></div>
</section>"""


def main():
    base = guia.html()
    css = re.search(r"<style>(.*?)</style>", base, re.S).group(1)
    css += """
.faixa{display:flex;gap:10px;justify-content:center;align-items:flex-end;margin:4mm 0 0}
.sus{text-align:center;font-weight:700;font-size:13px}
.spoiler{transform:rotate(180deg);margin-top:6px;font-weight:700;color:#3949ab;text-align:center}
.capa2{background:linear-gradient(#ffd166,#ffe9b0 55%,#fffdf7);text-align:center;padding-top:16mm}
.capa2 h1{font-size:44px;color:#7a3e00;line-height:1.05} .capa2 h2{font-size:28px;color:#c62828;margin-top:8px}
"""
    lista = "".join(f"<li><b>{i + 1}.</b> {m['nome']}</li>" for i, m in enumerate(M))
    capa = f"""<section class="page capa2"><h1>Missões Extras</h1><h2>O Poderoso Chefinho — Baby Corp</h2>
<div class="tag" style="display:inline-block;margin-top:12px;background:#fff;border-radius:30px;padding:8px 22px;font-weight:700;font-size:18px;color:#7a3e00">Guia do Charlie e da Chloe 🏆</div>
<div style="display:flex;justify-content:center;align-items:flex-end;margin-top:8mm">{img("tina", "", "width:42mm")}{img("robo", "", "width:78mm")}{img("ursinho", "", "width:40mm")}</div>
<div class="indice" style="margin:6mm auto 0;width:150mm;text-align:left;background:#fff;border-radius:16px;padding:10px 18px"><ol style="list-style:none;padding:0;margin:0;columns:2">{lista}</ol></div>
<div class="nota" style="position:absolute;bottom:14mm;left:14mm;right:14mm;font-size:12px;color:#64748b">Expansão de fã para Minecraft Bedrock. Sem vínculo com a DreamWorks, a Netflix ou a Mojang.</div></section>"""
    leg = [("#ffc107", "T", "QG da Tina (início)"), ("#ef6c00", "1", "Parque: Ursinho Fujão"), ("#f9a825", "3", "Largada da corrida"), ("#1e88e5", "4", "Palco dos Bebês"),
           ("#3949ab", "5", "Delegacia dos Bebês"), ("#2e7d32", "6", "Abrigo de Filhotes"), ("#c62828", "7", "Cofre de Laser"), ("#ef6c00", "9", "Área de Aventuras (tesouros)"),
           ("#b71c1c", "10", "Arena do Robô Gigante")]
    L = "".join(f'<div><b style="background:{c}">{n}</b>{t}</div>' for c, n, t in leg)
    inicio = f"""<section class="page"><h2 class="sec">Como começar</h2>
<div class="grade">
<div class="card">{img("item_relogio")}<div><b>Relógio de Missões</b><p>Todo mundo ganha um. Use para ver as 10 missões, o passo a passo e o seu progresso.</p></div></div>
<div class="card">{img("tina")}<div><b>Tina Templeton</b><p>Agente especial da Baby Corp. Fica no QG do Distrito das Missões, ao norte do bairro.</p></div></div>
<div class="card">{img("item_chip_robo")}<div><b>Ir até lá</b><p>No Relógio, cada missão tem o botão <b>Ir até lá</b>, que leva vocês direto ao lugar.</p></div></div>
<div class="card">{img("item_trofeu")}<div><b>Qualquer ordem</b><p>As missões 1 a 9 podem ser feitas em qualquer ordem. A 10 precisa do Chip do Robô (missão 7).</p></div></div>
</div>
<h2 class="sec" style="margin-top:6mm">Mapa das Missões Extras</h2>
<div class="mapa">{img("mapa")}</div><div class="legenda">{L}</div>
<div class="box" style="margin-top:4mm">🛣️ Para chegar a pé ao <b>Distrito das Missões</b>: siga o caminho novo que sai da Rua Templeton, ao lado esquerdo da casa do Chefinho, e vá para o norte. A missão 8 fica no céu: use <b>Ir até lá</b>.</div>
</section>"""
    fim = f"""<section class="page"><h2 class="sec">Prêmios novos ✨</h2>
<div class="grade">
<div class="card">{img("item_mamadeira_arcoiris")}<div><b>Mamadeira Arco-Íris</b><p>Velocidade, pulo e visão no escuro por 30 segundos, com confete!</p></div></div>
<div class="card">{img("item_oculos_espiao")}<div><b>Óculos de Espião</b><p>Vista na cabeça: enxergue no escuro enquanto estiver com eles.</p></div></div>
<div class="card">{img("item_capa_heroi")}<div><b>Capa de Herói</b><p>Capa azul com o símbolo da Baby Corp. Protege como uma roupa.</p></div></div>
<div class="card">{img("item_trofeu")}<div><b>Troféu de Campeão</b><p>Coloque no quarto para mostrar suas vitórias.</p></div></div>
<div class="card">{img("item_coroa")}<div><b>Coroa do Chefinho</b><p>O prêmio final: derrote o Robô Gigante para ganhar!</p></div></div>
<div class="card">{img("item_moeda")}<div><b>Moedas</b><p>Todas as missões dão moedas para gastar nas lojas da Baby Corp.</p></div></div>
</div>
<h2 class="sec" style="margin-top:7mm">Ficou travado? 🆘</h2>
<div class="passo-ctl">
<div class="box"><h3>Não sei o próximo passo</h3>Relógio → escolha a missão. Ele mostra o passo a passo e o seu <b>progresso</b>.</div>
<div class="box"><h3>Deu algo errado na missão</h3>Relógio → missão → <b>Recomeçar</b>. Reinicia só aquela missão.</div>
<div class="box"><h3>Não acho o lugar</h3>Relógio → missão → <b>Ir até lá</b>. Viagem rápida!</div>
<div class="box"><h3>Para o adulto 🧑</h3>Com comandos ativos:<br><code>/scriptevent chefinhox:concluir 4</code> conclui a missão 4.<br><code>/scriptevent chefinhox:reconstruir</code> recoloca as construções novas.</div>
</div>
<div style="text-align:center;margin-top:8mm">{img("chefinho", "", "width:34mm")}<h2 class="sec" style="font-size:24px">Vocês são Lendas da Baby Corp!</h2></div>
</section>"""
    body = capa + inicio + "".join(pagina(i, m) for i, m in enumerate(M)) + fim
    html = f"<!doctype html><html lang='pt-BR'><head><meta charset='utf-8'><style>{css}</style></head><body>{body}</body></html>"
    p = os.path.join(GX, "guia_extras.html")
    open(p, "w", encoding="utf-8").write(html)
    js = f"""const {{chromium}}=require('playwright');(async()=>{{const b=await chromium.launch();const pg=await b.newPage();
await pg.goto('file://{p}');await pg.waitForLoadState('networkidle');await pg.evaluate(()=>document.fonts.ready);
await pg.pdf({{path:'{OUT}',format:'A4',printBackground:true,preferCSSPageSize:true}});await b.close();}})();"""
    subprocess.run(["node", "-e", js], check=True, cwd="/tmp")
    print(OUT)


if __name__ == "__main__":
    main()
