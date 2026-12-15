# Direção de design (OBRIGATÓRIA para todo agente que tocar na interface)

Pedido direto do dono do produto: **layout fluido, moderno, voltado para a geração Z, fácil de usar e mobile friendly.**
Isto vale para toda UI nova e o grupo "Aparência e uso" (item 48) deve aplicar a direção ao site inteiro, inclusive ao que os grupos anteriores criaram.

## Princípios
- **Mobile-first de verdade**: desenhar para 360–430px primeiro; desktop é a adaptação. Alvos de toque ≥ 44px. Ações principais ao alcance do polegar (barra inferior fixa com Buscar / Filtros / Favoritos / Milhas no celular). Filtros, passageiros, calendário e comparador abrem como *bottom sheet* com gesto de arrastar/fechar.
- **Fluido**: tipografia e espaçamentos com `clamp()`, grids com `auto-fit/minmax`, container queries onde ajudar. Nada de largura fixa nem rolagem horizontal. Respeitar `env(safe-area-inset-*)`.
- **Uma coisa por vez**: busca em tela limpa (origem → destino → datas → quem vai), opções avançadas recolhidas em "Mais opções". Padrões inteligentes; o mínimo de digitação; chips tocáveis em vez de selects sempre que possível.
- **Linguagem**: pt-BR informal, curta e direta ("Bora viajar?", "Pra onde?", "Achamos 23 voos"), sem burocratês. Avisos longos viram texto pequeno ou tooltip "saiba mais". Emojis com moderação.

## Visual
- Estética atual (2026): cantos bem arredondados (16–28px), cartões com profundidade suave, gradiente vibrante de marca (ex.: violeta → rosa → laranja) em hero, botões principais e destaques; fundo neutro limpo. **Modo escuro como cidadão de primeira classe** (padrão segue o sistema; alternador visível).
- Tipografia expressiva: títulos grandes e pesados (fonte variável via Google Fonts, ex. "Plus Jakarta Sans" ou "Outfit"; corpo legível), números de preço em destaque.
- Microinterações: transições de 150–250ms, *skeletons* no carregamento, feedback tátil visual ao tocar, contagem animada de resultados, *toasts* em vez de alert(). Respeitar `prefers-reduced-motion`.
- Cartões de voo escaneáveis: preço grande, logo da cia, linha do tempo compacta, selos coloridos (Mais barato / Mais rápido / Melhor custo-benefício); detalhes expandem ao toque.
- Explorar destinos em cartões com foto (imagem do provedor quando houver) em carrossel horizontal com scroll-snap.
- Compartilhar é central: botão de compartilhar (Web Share API, com WhatsApp/copiar link como alternativa) em busca e em cada voo.
- Acessibilidade: contraste AA nos dois temas, foco visível, rótulos e aria corretos, navegação por teclado.

## Verificação
Tirar screenshots (Playwright) em 360x780 e 1280x800, claro e escuro, e **olhar as imagens**: se não parecer um app moderno que um jovem de 20 anos usaria no lugar do Skyscanner, refazer.
