# DESIGN.md — Eagles App

Fonte única de verdade para tokens de interface, arquitetura de UI e regras de uso. As telas do SPA são **modo Operate** (sistema, dashboard, formulários, admin), com duas exceções (§1): as telas de entrada usam o cenário **Arena**, e o Hall da Fama, a cerimônia do Eagles Awards, a revelação do Draft e a festa de aniversário são **cenas** próprias. Nunca aplicar ritmo ou estética de landing page dentro de telas operacionais.

> Sincronizado com [`src/lib/styles/tokens.css`](src/lib/styles/tokens.css) e [`src/lib/styles/app.css`](src/lib/styles/app.css).

## 1. Modo de operação

| Superfície                                                                                                                   | Modo        | Regra                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Telas autenticadas (`Moldura`): todas as rotas autenticadas                                                                  | **Operate** | Sistema/dashboard. Hierarquia tipográfica, superfícies limpas, alvos de toque ≥ 44 px, animação só onde tem propósito (feedback, estado, transição de tela), sem copy de marketing.                                                                                                              |
| Telas sem sessão (`PainelEntrada`): `/entrar`, `/convite/[token]`, `/esqueci-senha`, `/resetar-senha`, `/solicitar-cadastro` | **Arena**   | Fora da moldura, no cenário Arena. Desktop: a águia das quatro estrelas no painel da esquerda, formulário à direita. Celular: cenário ao fundo; entrar com a mesma águia e convite com o brasão no topo.                                                                                         |
| `/cadastro/[token]`                                                                                                          | **Arena**   | Primeiro contato com os Eagles: cenário próprio, uma pergunta por tela em três partes, botão sempre no mesmo lugar e a carta de jogador que se completa a cada resposta e é revelada no final. Diz na abertura e no envio quem guarda os dados e para quê. Continua formulário: nada de landing. |
| Hall da Fama (estante, visão Detalhe, cards de resultados e mural dos líderes) e cerimônia (`/hall-da-fama/cerimonia/[ano]`) | **Cena**    | Escuras nos dois temas, com o visual do Estúdio 3D (cores, luzes, 3D, partículas, tempos). O Hall fica dentro da Moldura; a cerimônia é uma página só dela, em tela cheia, desenhada em 1280×720. As telas de cadastro do Hall continuam **Operate**.                                            |
| Revelação do Draft (`Palco.svelte`)                                                                                          | **Cena**    | Tela cheia e escura nos dois temas, aberta por quem quer assistir. Termina sozinha, com "Pausar" e "Pular para o fim" sempre à vista; quem apresenta passa de toque em toque. O resto do `/draft` é **Operate**; só o cartão do Draft ainda fechado usa a mesma luz.                             |
| Festa de hoje (`FestaDeHoje.svelte`, em `/aniversariantes`)                                                                  | **Cena**    | Um cartão escuro nos dois temas dentro de uma tela **Operate**: com as velas acesas, só elas iluminam. Só existe no dia do aniversário de alguém.                                                                                                                                                |
| `docs/site/*.html`                                                                                                           | **Read**    | Documentação estática.                                                                                                                                                                                                                                                                           |

## 2. Tokens de cor (WCAG 2.2 AA)

Contraste mínimo 4,5:1 texto normal sobre fundo claro e escuro. Mínimo 3:1 para bordas de campo e componentes (WCAG 1.4.11).

### Marca (extraída dos pixels da logo)

| Token               | Claro     | Escuro    | Uso                                    |
| ------------------- | --------- | --------- | -------------------------------------- |
| `--cor-marca`       | `#A91825` | `#EF5A66` | Ação primária preenchida, links, ativo |
| `--cor-marca-hover` | `#8E1420` | `#F47A84` | Hover da ação primária                 |
| `--cor-marca-suave` | `#F6E4E5` | `#33141A` | Fundo sutil de marca, ativo suave      |
| `--cor-sobre-marca` | `#FFFFFF` | `#1A0207` | Texto sobre marca                      |

### Neutros com viés quente

| Token                      | Claro                    | Escuro                 | Uso                                                    |
| -------------------------- | ------------------------ | ---------------------- | ------------------------------------------------------ |
| `--cor-fundo`              | `#FAF6F5`                | `#14080B`              | Fundo da página                                        |
| `--cor-superficie`         | `#FFFFFF`                | `#1D0D11`              | Cartão / superfície base                               |
| `--cor-superficie-2`       | `#F4ECEB`                | `#271217`              | Superfície secundária, linhas suaves                   |
| `--cor-superficie-3`       | `#EADFDE`                | `#341920`              | Superfície terciária, tags, pinos                      |
| `--cor-superficie-elevada` | `#FFFFFF`                | `#231015`              | Gavetas, paleta de comandos, toasts                    |
| `--cor-overlay`            | `rgba(36, 20, 22, 0.44)` | `rgba(8, 2, 4, 0.66)`  | Scrim de gavetas e paleta                              |
| `--cor-texto`              | `#221215`                | `#F4EEEE`              | Texto primário (4,5:1+)                                |
| `--cor-texto-2`            | `#4C3337`                | `#CBB5B8`              | Texto secundário (legenda, rótulo)                     |
| `--cor-texto-3`            | `#6C4F54`                | `#A2898D`              | Texto terciário / ajuda (≥ 1rem ou fundo de contraste) |
| `--cor-linha`              | `#DFD0CF`                | `#3B1E25`              | Borda padrão                                           |
| `--cor-linha-sutil`        | `#ECE1E0`                | `#2C151A`              | Divisores internos leves                               |
| `--cor-linha-forte`        | `#9B7A7E`                | `#8B666D`              | Borda de campo ativa (≥ 3:1)                           |
| `--cor-marca-borda`        | `rgba(169,24,37,0.24)`   | `rgba(239,90,102,0.3)` | Destaque sutil de estado ativo                         |

### Estados semânticos (ícone + texto, nunca cor sozinha)

| Token                 | Claro     | Escuro    | Uso                                                        |
| --------------------- | --------- | --------- | ---------------------------------------------------------- |
| `--cor-sucesso`       | `#0D5C34` | `#5DD48B` | Confirmação, presença, ativo                               |
| `--cor-sucesso-suave` | `#DCF3E0` | `#17301F` | Fundo de sucesso                                           |
| `--cor-aviso`         | `#7A4A0C` | `#E9A03C` | Aviso, pendência, cancelado                                |
| `--cor-aviso-suave`   | `#FBEEDD` | `#33230F` | Fundo de aviso                                             |
| `--cor-erro`          | `#7A1C1C` | `#F4757F` | Erro de validação / falha                                  |
| `--cor-erro-suave`    | `#FDEAEA` | `#331013` | Fundo de erro                                              |
| `--cor-perigo`        | `#580F20` | `#F0A9AF` | Ação destrutiva: SEMPRE contorno + ícone, nunca preenchido |
| `--cor-perigo-suave`  | `#F6E4E5` | `#33141A` | Fundo suave de destrutivo                                  |

### Foco e sombra

| Token        | Claro                                                                 | Escuro                                                        | Uso                       |
| ------------ | --------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------- |
| `--cor-foco` | `#A91825`                                                             | `#EF5A66`                                                     | Anel de foco por teclado  |
| `--sombra-1` | `0 1px 2px rgba(88,15,32,0.06)`                                       | `0 1px 2px rgba(0,0,0,0.4)`                                   | Elevação discreta         |
| `--sombra-2` | `0 1px 2px rgba(88,15,32,0.06), 0 8px 24px -12px rgba(88,15,32,0.18)` | `0 1px 2px rgba(0,0,0,0.4), 0 8px 28px -14px rgba(0,0,0,0.7)` | Superfície elevada apenas |

> Regra: sombra só em superfície elevada (`--sombra-2`). Cartões planos usam apenas borda `--cor-linha` + fundo `--cor-superficie`.

### Identidade dos módulos (navegação)

Cada módulo tem um tom, usado **só no ícone** da navegação (menu lateral, barra inferior, grade do Menu, busca rápida). Reconhecer pela cor e pela forma é mais rápido do que ler, e ajuda quem usa pouco o app. O tom nunca é o único sinal: o rótulo está sempre ao lado (ou na dica do trilho recolhido). Texto e botões continuam com os tokens de marca e neutros.

| Token               | Claro     | Escuro    | Módulo                   |
| ------------------- | --------- | --------- | ------------------------ |
| `--mod-inicio`      | `#A91825` | `#EF5A66` | Início                   |
| `--mod-eventos`     | `#C2410C` | `#FB923C` | Eventos                  |
| `--mod-grupos`      | `#0F766E` | `#2DD4BF` | Subgrupos                |
| `--mod-escalas`     | `#4338CA` | `#A5B4FC` | Escalas                  |
| `--mod-tarefas`     | `#6D28D9` | `#C4B5FD` | Tarefas                  |
| `--mod-comunicacao` | `#0369A1` | `#7DD3FC` | Avisos                   |
| `--mod-draft`       | `#BE185D` | `#F9A8D4` | Draft                    |
| `--mod-pessoas`     | `#15803D` | `#86EFAC` | Pessoas                  |
| `--mod-frequencia`  | `#1D4ED8` | `#93C5FD` | Frequência               |
| `--mod-financeiro`  | `#A16207` | `#FCD34D` | Financeiro               |
| `--mod-assistente`  | `#0E7490` | `#67E8F9` | Asa (a cor dos olhos)    |
| `--mod-lideranca`   | `#741221` | `#F47A84` | Liderança                |
| `--mod-calendario`  | `#DB2777` | `#F472B6` | Aniversariantes          |
| `--mod-hall`        | `#8B6914` | `#E9C46A` | Hall da Fama             |
| `--mod-emblemas`    | `#A21CAF` | `#F0ABFC` | Emblemas                 |
| `--mod-neutro`      | `#57534E` | `#D6D3D1` | Administração, sua conta |

- Ícone sobre o fundo tingido (`.tile-mod`, `--mod-mistura` = 12% claro / 16% escuro): ≥ 3,8:1. Ícone `--mod-sobre` sobre o tom cheio (`.tile-mod.cheio`, item ativo): ≥ 4,6:1. O menor dos dois é o de Aniversariantes no tema claro; a WCAG pede 3:1 para ícone.
- O Asa não tem ícone de traço: `Icone nome="assistente"` mostra o rosto dele, 1,75 vez o tamanho pedido, para encher o ladrilho. O tom fica só no fundo.
- O tom de cada item vem de `tom` em `src/lib/navegacao.ts`; no HTML, `style="--mod: var(--mod-eventos)"`.
- Cartão de saudação do menu: `--cor-destaque-de` → `--cor-destaque-ate` (vermelho da marca em degradê curto) com `--cor-sobre-destaque` (≥ 7:1).

## 3. Tipografia

| Escala         | Uso                             | Fonte     | Tamanho  | Peso    |
| -------------- | ------------------------------- | --------- | -------- | ------- |
| `--texto-xs`   | Legenda, ajuda, código          | system-ui | 0.75rem  | 500     |
| `--texto-sm`   | Rótulo, legenda, aviso          | system-ui | 0.875rem | 500     |
| `--texto-base` | Corpo, input, botão             | system-ui | 1rem     | 400–600 |
| `--texto-lg`   | Subtítulo                       | Archivo   | 1.125rem | 600     |
| `--texto-xl`   | Seção / h2                      | Archivo   | 1.375rem | 700     |
| `--texto-2xl`  | Título de página / h1           | Archivo   | 1.75rem  | 800     |
| `--texto-3xl`  | Marca grande (entrar / convite) | Archivo   | 2.25rem  | 800     |

- Títulos, botões e marca: Archivo auto-hospedado (`font-src 'self'`, pesos `400–500` e `600–800`), em WOFF2: 28 KB cada arquivo.
- Corpo, inputs, rótulos: `system-ui` (sem flash de fonte na hidratação).
- Linha do corpo: `1.55`. Títulos: `1.2`. `text-wrap: pretty` em parágrafos; `text-wrap: balance` em títulos.

## 4. Espaçamento e layout

| Token     | Valor   | Uso                              |
| --------- | ------- | -------------------------------- |
| `--esp-1` | 0.25rem | Gap interno ícone/texto          |
| `--esp-2` | 0.5rem  | Gap label/input                  |
| `--esp-3` | 0.75rem | Padding padrão, gap entre seções |
| `--esp-4` | 1rem    | Padding de cartão, seção         |
| `--esp-5` | 1.5rem  | Padding inline botão cheio       |
| `--esp-6` | 2rem    | Padding de vazio centralizado    |
| `--esp-7` | 3rem    | Espaço entre blocos grandes      |

Conteúdo operacional sempre dentro de `.conteudo` (`margin-inline: auto`, padding `var(--esp-4)`):

- Celular (< 960px): 560px
- Desktop (≥ 960px): 760px ao lado do menu lateral de 256px
- Desktop `.conteudo.largo`: 1080px

## 5. Formas

| Token          | Valor | Uso                                |
| -------------- | ----- | ---------------------------------- |
| `--raio-sm`    | 6px   | Input, badge pequeno               |
| `--raio`       | 10px  | Botão, cartão, aviso               |
| `--raio-lg`    | 14px  | Cartão de vazio, instalar PWA      |
| `--raio-cheio` | 999px | Pílula, marcador                   |
| `--toque-min`  | 44px  | Alvo mínimo de toque (não reduzir) |

## 6. Motion — regras rígidas (leveza e performance)

Transições **apenas** em propriedades compostas: `transform`, `opacity`, `background-color`, `border-color`. Proibido `transition: all`. Proibido animar `width`, `height`, `top`, `left`, `margin`, `padding` ou `box-shadow` contínuo pesado.

| Token              | Valor                                  | Uso                                      |
| ------------------ | -------------------------------------- | ---------------------------------------- |
| `--transicao`      | `150ms cubic-bezier(0.23, 1, 0.32, 1)` | Cor, borda, hover                        |
| `--ease-saida`     | `cubic-bezier(0.23, 1, 0.32, 1)`       | Entrar e sair (padrão da UI)             |
| `--ease-movimento` | `cubic-bezier(0.77, 0, 0.175, 1)`      | Algo que muda de lugar/tamanho           |
| `--ease-gaveta`    | `cubic-bezier(0.32, 0.72, 0, 1)`       | Drawer / bottom sheet (curva tipo iOS)   |
| `--dur-toque`      | 110ms                                  | Compressão tátil `:active`               |
| `--dur-rapida`     | 150ms                                  | Troca de tela                            |
| `--dur-entrada`    | 200ms                                  | `.surgir`: aviso, resultado, valor novo  |
| `--dur-etapa`      | 260ms                                  | Etapa de formulário em passos            |
| `--dur-gaveta`     | 420ms                                  | Abertura/fechamento da gaveta            |
| `--dur-indicador`  | 240ms                                  | Indicador ativo que desliza (menu/barra) |
| `--dur-tela`       | 200ms                                  | Conteúdo que entra ao trocar de tela     |

### O que anima e o que não anima (filtro `animate`)

| Frequência           | Exemplo                               | Decisão                                                                                                                                                                                                                                                                                                                                    |
| -------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dezenas de vezes/dia | Trocar de tela                        | Só o conteúdo entra (200 ms, 12–20 px + opacidade) na direção em que a pessoa andou: abrir detalhe → da direita; voltar → da esquerda; descer no menu → de baixo (no celular, módulo seguinte → da direita). Menu e barra parados                                                                                                          |
| Dezenas de vezes/dia | Trocar de aba ou de visão             | O conteúdo novo entra do lado em que a aba está (14 px + opacidade, 200 ms), e o indicador desliza junto. Só no toque: pelo teclado, na hora. Vale para `Abas` e `Segmentos` (`src/lib/ui/entrada-de-lado.ts`)                                                                                                                             |
| Dezenas de vezes/dia | Item ativo do menu e da barra         | Indicador desliza até o novo item (`--dur-indicador`, `--ease-movimento`) e assume o tom do módulo. Sem quique                                                                                                                                                                                                                             |
| Ocasional            | Recolher/abrir o menu lateral         | Pelo botão: View Transition de 280 ms (menu recorta, conteúdo acompanha). Pela tecla `[`: instantâneo                                                                                                                                                                                                                                      |
| Ocasional            | Abrir o "Menu" no celular             | Ladrilhos em cascata curta (atraso √n × 46 ms, máx. ~160 ms), nunca bloqueia o toque                                                                                                                                                                                                                                                       |
| Ocasional            | Notificação nova                      | O sino balança uma vez (560 ms). Nada em loop                                                                                                                                                                                                                                                                                              |
| Raro                 | Trocar o tema pelo botão              | O novo tema se espalha em círculo a partir do botão (420 ms). Pelo teclado/busca: instantâneo                                                                                                                                                                                                                                              |
| Dezenas de vezes/dia | Listas de dados                       | **Nada.** Dado que se lê não se mexe por estilo; sem cascata de entrada                                                                                                                                                                                                                                                                    |
| Ocasional            | Aviso sucesso/erro, valor que aparece | `.surgir` (220 ms, 4px + opacidade)                                                                                                                                                                                                                                                                                                        |
| Uma vez por pessoa   | Etapas do cadastro (Arena)            | A etapa atual sai (24 px, 140 ms) e a nova entra uma vez só: os blocos vêm 24 px do lado para onde a pessoa anda (`--dur-etapa`, atrasos de 0, 40, 70 e 90 ms). As duas dividem a célula da grade, a que sai fica inerte e o botão não se mexe                                                                                             |
| Duas vezes por ficha | Retrato que pousa (Arena)             | Em "Começar", o retrato em branco vai da carta da abertura ao topo; depois do enquadramento, a foto pousa nele. 320 ms, `--ease-movimento`, só `transform`: mostra que é a mesma coisa                                                                                                                                                     |
| Uma vez por pessoa   | Trilha de voo e "câmera" do cenário   | A águia da trilha avança por `translateX` (600 ms); as camadas do fundo deslocam um pouco a cada etapa (900 ms, `--ease-movimento`) e param                                                                                                                                                                                                |
| Três vezes por ficha | Parte terminada (Arena)               | Um brilho cruza a carta (600 ms) e a luz do cenário abre um nível. Nada de confete: na segunda vez já cansa                                                                                                                                                                                                                                |
| Dezenas por ficha    | Escolhas do cadastro                  | Cede ao toque (0,97) e volta em 160 ms, por transição, para o toque seguinte interromper; o visto se desenha (`stroke-dashoffset`, 240 ms). Ao desmarcar, some junto                                                                                                                                                                       |
| Dezenas por ficha    | Campo corrigido (Arena)               | O erro sai em 120 ms e o visto se desenha, no espaço que já era dele: nada empurra nada                                                                                                                                                                                                                                                    |
| Raro                 | Ficha enviada (Arena)                 | Sequência única (~2 s): feixe de luz abre, o cartão chega de costas (brasão) e vira, as barras enchem em cascata, a águia pousa no canto dele com as estrelas, um brilho passa e 12 penas caem uma vez. Com mouse, o cartão inclina até 6°                                                                                                 |
| Ocasional            | Entrada e convite (Arena)             | Desktop: a águia entra uma vez (900 ms), quando a imagem carrega. Convite: o brasão abre as asas (760 ms). Conteúdo em cascata curta                                                                                                                                                                                                       |
| Ocasional            | O Asa                                 | Boas-vindas: entra quando a imagem carrega (420 ms) e pisca. Cartão gravado: o braço sobe num joinha (1,1 s). Resposta com a conversa fechada: a cabeça se levanta (480 ms). Uma vez cada. O bico só mexe enquanto a resposta é escrita                                                                                                    |
| Raro                 | Emblema novo                          | O cartão entra com `.pop`, e o patch pousa (`.pousar`: 600 ms, de cima, girando 8°). Vários pousam com 50 ms entre um e outro. Uma vez cada, em qualquer aparelho. Com movimento reduzido, só a opacidade                                                                                                                                  |
| Uma vez por Draft    | Revelação dos times                   | A cada rodada, uma carta fechada voa para a mesa de cada time (440 ms, 70 ms entre um time e outro), começa a virar antes de pousar (500 ms) e vai para a fila. A de quem assiste é a última, depois de 1,4 s de suspense, com uma chuva curta de penas. Tocar em "Próxima rodada", ou na seta para a direita, termina o movimento na hora |
| Ocasional            | Carta do Draft e retrato do mural     | O que foi tocado voa do lugar dele até o centro (`voarDe`, 520 ms). A carta vira (560 ms, em 3D); a luminária do retrato acende. Nas setas e no dedo, o próximo entra do lado em que se andou (72 px). Pelo teclado, na hora                                                                                                               |
| Ocasional            | Mesa de montagem do Draft             | As cartas chegam aos times em menos de um segundo. Quem muda de time desliza até o lugar novo (`guardarLugares`, 420 ms), e os pontos do equilíbrio acompanham por `transform`                                                                                                                                                             |
| Uma vez por visita   | Mural dos líderes                     | Dois focos varrem e param (1,1 s), e a luminária de cada retrato pisca e acende quando ele entra na tela. O fio da linha do tempo cresce junto. Com movimento reduzido, a parede já aparece acesa                                                                                                                                          |
| Uma vez por dia      | A festa de hoje                       | A luz da sala baixa (1,1 s) e as cinco velas se acendem, uma a cada 130 ms. Voltando no mesmo dia, já estão acesas. Soprar apaga as velas, a luz volta e o confete cai (3,6 s): é quem toca que dispara                                                                                                                                    |
| Ocasional            | Mês dos aniversariantes               | Os rostos chegam na ordem do mês (38 ms entre um e outro). Trocar de mês entra 28 px do lado em que se andou (260 ms). A linha escolhida pisca uma vez                                                                                                                                                                                     |
| Ocasional            | Tour guiado                           | A luz vai de um botão a outro em 260 a 460 ms, conforme a distância, e acompanha a rolagem sem atraso (`src/lib/tour/mira.ts`). Antes de abrir uma aba, ela mostra o toque. O texto entra do lado em que se andou (10 px). "Próximo" não muda de lugar. Pelo teclado, tudo na hora                                                         |
| Manipulação direta   | Nota 0–10 e enquadramento da foto     | **Sem transição:** a barra e a foto seguem o dedo na hora. Só o toque que centraliza a foto anima (200 ms)                                                                                                                                                                                                                                 |

- Barras de proporção usam `transform: scaleX()`, nunca `width`.
- Luz que acende ou apaga é um véu que muda de `opacity`, nunca `filter`. O que só enfeita espera entrar na tela (`aoEntrarNaTela`), e a foto só baixa perto de aparecer (`aoChegarPerto`), as duas em `src/lib/ui/ao-chegar.ts`.
- Nas telas Operate e na Arena, nenhuma biblioteca de animação: CSS e API nativa do navegador. Só as cenas usam biblioteca: Three.js no Hall e na cerimônia, GSAP na cerimônia. As duas ficam fora do JS de entrada.
- `@media (prefers-reduced-motion: reduce)` → desativar animações, exceto spinner (estado, não enfeite). Na Arena: sem deslizar, virar, cascata, penas, feixe, brilho ou paralaxe; o cartão final aparece já de frente.
- Opacidade animada nunca no mesmo elemento que tem `transform-style: preserve-3d`: ela achata o 3D e o verso deixa de esconder a frente (o cartão revelado anima a opacidade no invólucro).
- `@media (hover: hover)` → `:hover` só em dispositivo com apontador real (não prender hover no touch). No código vale o mesmo: o aviso que espera com o mouse em cima usa `pointerenter`/`pointerleave` e ignora `pointerType === 'touch'`. Com `mouseenter`, o toque vira um mouse que nunca sai, e o aviso não some mais.
- Peteleco: vale a velocidade dos últimos 100 ms (`src/lib/ui/velocidade.ts`), e não a média do gesto. Descer devagar e jogar para baixo fecha; parar antes de soltar é desistir.
- Atalhos de teclado e command palettes abrem instantaneamente (`0 ms`). Ação disparada pelo teclado nunca anima, mesmo quando a mesma ação pelo mouse anima.
- Transições de tela ficam em `src/lib/transicoes.ts` (tipo em `<html data-vt>`) e `app.css` (seção "Transições de tela"). Nomes de transição: `.vt-conteudo`, `.vt-menu`, `.vt-barra`, `.vt-assistente` e `.vt-tour` (o tour fica por cima, parado, do começo ao fim). O conteúdo antigo some na hora (animá-lo com a página rolada o faria voar desde a rolagem).
- Zero loops infinitos (`pulse`/`glow`/`shimmer`) em elementos persistentes. As exceções são o que mostra trabalho em andamento e acaba com ele (spinner, os pontos de "Pensando…", o bico do Asa enquanto escreve) e as cenas do Hall e da cerimônia (poeira, luzes, troféu girando). A revelação do Draft e a festa de hoje acabam sozinhas. O bico e as cenas ficam parados com movimento reduzido.

## 7. Regras de uso (anti "cara de IA")

1. **Não há cards aninhados.** Uma superfície por nível.
2. **Não há faixa lateral (`border-left` + raio) como enfeite.** Hierarquia tipográfica e alinhamento rigoroso.
3. **Não há ícone acima de todo título.** Título direto, legenda opcional abaixo.
4. **Não há grids simétricos idênticos em toda seção.** Cada seção tem uma função; o layout segue a função.
5. **Não há sombra genérica em tudo.** Sombra só onde há elevação real.
6. **Cores nunca como único sinal.** Todo estado (erro, sucesso, aviso) tem ícone + texto.
7. **Microcopy direto.** Sem travessão decorativo, sem negrito de efeito, sem jargão técnico vazando para o usuário.
8. **Estados completos:** vazio útil, carregamento sem layout shift, erro acionável, offline com botão de recarregar, sucesso, permissão negada. O que não carregou nunca mostra a frase de lista vazia ("Nenhuma tarefa aberta"): a tela não sabe se há ou não. No lugar do conteúdo entra `FalhaAoCarregar`, com o motivo e "Tentar de novo". Numa página de várias partes, cada parte diz a sua falha. Se a falha é ao atualizar, o que já estava na tela fica, com o erro acima; a atualização que o app faz sozinho falha em silêncio. Depois de gravar, o que foi salvo aparece na hora, sem esperar a releitura, e ela não mexe num formulário aberto. Cópia guardada no aparelho aparece com a hora dela (`AvisoDaCopia` e `Atualizando`). Quem cuida disso em toda tela com dados é `carregamento` (`src/lib/carregamento.svelte.ts`), e um teste cobra.
9. **Formulário comprido mostra só o essencial.** O resto fica num bloco que abre no lugar (`<details>`), diz numa linha o que está valendo e se abre sozinho quando o erro está lá dentro.
10. **Página com trabalhos de momentos diferentes usa abas,** com a aba no endereço (`?aba=`) e os painéis montados, para trocar de aba não perder nada.
11. **O assistente é o Asa.** Com artigo, como a equipe fala: "Escrever com o Asa", "O Asa respondeu". O nome mora em `src/lib/shared/assistente.ts`; nas telas, usar a constante. "Assistente" diz o que ele é ("Assistente ligado"), e "IA" fica para a tecnologia (Configurar IA, modelo). Ele não finge ser gente: quando perguntam, diz que é um programa.
12. **O rosto do Asa é sempre o mesmo** (`ROSTO_DO_ASA`, em `src/lib/ui/arte.ts`): no botão do canto, no menu, na busca, no tour, no topo da conversa e em "Pensando…", onde fica de bico fechado. Inteiro, só na boas-vindas, no cartão gravado e na capa e no fim do tour. Não se repete em cada resposta.

## 8. Primitivas de interface (`src/lib/ui/`)

| Componente                                                                | Responsabilidade                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Botao.svelte`                                                            | Variantes `primario`, `secundario`, `fantasma`, `perigo`; `tamanho="compacto"`; spinner sem shift.                                                                                                                                                                                                                  |
| `Campo.svelte`                                                            | Input 16px, busca limpa (`limpavel`), alternador de senha, erro/ajuda acessíveis.                                                                                                                                                                                                                                   |
| `CampoLogin.svelte`                                                       | O e-mail ou telefone de entrar, à vista e só para leitura, no mesmo formulário em que a senha é criada: o gerenciador de senhas do aparelho guarda os dois.                                                                                                                                                         |
| `Abas.svelte`                                                             | Abas com indicador inferior deslizante em `transform`, rolagem horizontal limpa e `role="tablist"`. Com `cheia`, dividem a largura toda, para poucas abas caberem num celular estreito.                                                                                                                             |
| `Segmentos.svelte`                                                        | Controle segmentado com pílula deslizante em `transform` (`tablist` ou `radiogroup`).                                                                                                                                                                                                                               |
| `Interruptor.svelte`                                                      | Switch `role="switch"` acessível com pino deslizante em `transform` e alvo de toque ≥ 44 px.                                                                                                                                                                                                                        |
| `Gaveta.svelte`                                                           | Bottom sheet interrompível por arraste (`--ease-gaveta`, zero `@keyframes` durante o arraste). Com `variante="painel"`, a altura é fixa e o conteúdo rola por dentro; no computador, fica no canto, com a tela à vista. `antes` e `acoes` põem algo dos dois lados do título.                                       |
| `PaletaComandos.svelte`                                                   | Busca rápida `Ctrl+K` / `⌘K`, sem animação ao abrir (`0 ms`), com filtragem por teclado e rotas/ações. A lista acompanha as setas, e o mouse só escolhe quando se mexe. Baixa só na primeira vez que alguém a abre, para não pesar na abertura do app.                                                              |
| `Toaster.svelte`                                                          | Notificações efêmeras (`src/lib/toasts.svelte.ts`) no canto/topo, sem travar a leitura. Esperam enquanto o mouse está em cima ou o foco está dentro; o toque não os prende.                                                                                                                                         |
| `Esqueleto.svelte`                                                        | Skeletons leves combinados ao layout (`inicio`, `lista`, `cartoes`, `perfil`, `blocos`), sem shimmer.                                                                                                                                                                                                               |
| `Vazio.svelte`                                                            | Empty state limpo e acionável com ícone discreto, título, orientação e botão opcional.                                                                                                                                                                                                                              |
| `FalhaAoCarregar.svelte`                                                  | O que entra no lugar do conteúdo que não veio: o que faltou, o motivo e "Tentar de novo". Nunca ao lado de uma lista vazia.                                                                                                                                                                                         |
| `AvisoDaCopia.svelte`                                                     | Diz que a tela é a última cópia guardada no aparelho e de quando ela é ("hoje, 8h05"), e busca de novo quando a internet volta.                                                                                                                                                                                     |
| `Atualizando.svelte`                                                      | Com a cópia na tela e a resposta a caminho, diz que está atualizando e de quando é a cópia. Só depois de meio segundo de espera, e sem empurrar nada.                                                                                                                                                               |
| `Moldura.svelte`                                                          | Orquestra a navegação: `MenuLateral` (desktop), faixa da marca + `BarraInferior` + `Gaveta` com `MapaModulos` (celular), lembrete de senha provisória, "visitados recentemente".                                                                                                                                    |
| `nav/MenuLateral.svelte`                                                  | Ícones com tom do módulo, indicador deslizante que muda de cor, pendências por módulo, cartão de saudação, recolhível em trilho de 76 px (tecla `[`) com dica flutuante.                                                                                                                                            |
| `nav/BarraInferior.svelte`                                                | 4 atalhos + "Menu"; pílula que desliza por `translateX(i × 100%)` (nada a medir).                                                                                                                                                                                                                                   |
| `nav/MapaModulos.svelte`                                                  | Grade de ladrilhos coloridos por seção, recentes, conta, aparência e saída. Usada na gaveta e em `/menu`. A letra do nome acompanha a largura do ladrilho, para o mais comprido caber numa linha. No celular, baixa logo depois da abertura; se o toque vier antes, a gaveta abre com o lugar dela reservado.       |
| `nav/Saudacao.svelte`                                                     | "Boa tarde, Ana", a data e o próximo encontro a um toque. Parado. Enquanto a sessão não chega, guarda o lugar dela no menu.                                                                                                                                                                                         |
| `Confirmacao.svelte`                                                      | `<dialog>` nativo para ações importantes; `exigirTexto` pede que se digite o nome antes de remover. Entra em 200 ms (escala 0,96 + opacidade).                                                                                                                                                                      |
| `BotaoAssistente.svelte` (`src/lib/assistente/`)                          | O Asa em todas as telas: 48 px no canto, com o topete para fora do círculo; no computador, o nome ao lado. Quem já ocupa o canto marca `data-no-canto`, e ele sobe; barra que atravessa o rodapé marca `data-no-rodape`, e ele sai. O fim da tela rola até passar dele.                                             |
| `RostoDoAsa.svelte` e `AsaInteiro.svelte` (`src/lib/assistente/`)         | O Asa que se mexe, em camadas do mesmo tamanho. O rosto fecha o bico enquanto ele pensa e o mexe enquanto a resposta é escrita. Inteiro: `oi` (entra e pisca) e `joinha` (o braço sobe). Só aparece quando a imagem terminou de baixar.                                                                             |
| `BarraDaVoz.svelte` (`src/lib/assistente/`)                               | No lugar do campo enquanto a pessoa fala com o Asa: a altura da voz correndo da direita, o tempo ("Faltam 5 s" no fim), Cancelar e Pronto. O foco vai para ela e volta ao campo; Esc cancela só a gravação. Com movimento reduzido, a palavra "Gravando" no lugar da onda.                                          |
| `QuadroDaFoto.svelte` e `FolhaDaFoto.svelte` (`src/lib/foto/`)            | Onde a pessoa enquadra a foto: o quadrado é o que fica guardado, e o círculo, o que as listas mostram. Arrastar, dois dedos, o controle "Aproximar", tocar para centralizar e controles próprios no teclado. O quadro serve à ficha de cadastro e à folha "Sua foto".                                               |
| `Emblema.svelte` (`src/lib/emblemas/`)                                    | O patch: borda, pano, linha da costura e símbolo, montados de 6 formas, 9 cores e 36 símbolos (`desenhos.ts`). A linha tem 4,5:1 sobre o pano, e o patch, 3:1 sobre os fundos dos dois temas, conferidos por teste. Apagado, só o contorno tracejado: ainda não é da pessoa. Leva sempre o nome ao lado ou embaixo. |
| `Grade.svelte`, `Detalhe.svelte` e `NaCarta.svelte` (`src/lib/emblemas/`) | A lista de patches com o nome, a folha de um só (o que ele pede, o motivo e o dia) e os até três da carta de jogador.                                                                                                                                                                                               |
| `CartaoDoAviso.svelte` (`src/lib/emblemas/`)                              | Emblema novo, em qualquer tela menos na cerimônia. Some sozinho, espera enquanto alguém lê e fecha com Esc.                                                                                                                                                                                                         |
| `CartaoDaAcao.svelte` e `CamposDaAcao.svelte` (`src/lib/assistente/`)     | O que o Asa preencheu, com os campos editáveis no lugar. O botão diz o que grava ("Criar tarefa"), o resultado repete ("Tarefa criada"), e ao lado fica "Agora não". Não é um `<form>`: Enter não grava. O que falta recebe o foco e é dito em texto.                                                               |
| `MarcaFeriado.svelte` e `LinhaFeriado.svelte` (`src/lib/eventos/`)        | A marca do feriado no calendário: traço cheio para feriado, tracejado para ponto facultativo, para não depender só da cor. A linha junta a marca, o nome, o horário e "previsto".                                                                                                                                   |
| `FotoCheia.svelte`                                                        | A foto que preenche a carta, o retrato ou o dia do calendário; sem foto, as iniciais. Só baixa perto de aparecer. É decorativa: o nome fica escrito ao lado.                                                                                                                                                        |
| `Folhear.svelte`                                                          | O que foi tocado, de perto, em tela cheia: setas, dedo e teclado passam para o próximo, e o foco volta para onde estava. Base da carta aberta do Draft e do retrato do mural. O voo do lugar de origem é o `voarDe` (`voar.ts`).                                                                                    |
| `Festa.svelte`                                                            | Confete ou penas, uma vez, num `canvas` só, que se apaga e avisa quando acaba. O movimento é fórmula do tempo (`pedacos.ts`): celular lento pula quadros, mas a festa dura o mesmo. Não aparece com movimento reduzido.                                                                                             |
| `CartaDraft.svelte` e `NaipeIcone.svelte` (`src/lib/draft/`)              | A carta com a foto, o nome e o naipe: no que a pessoa é boa (Físico, Bíblico, Mental, Coordenação ou Coringa). Naipe é cor, símbolo e palavra juntos. A média não aparece na frente.                                                                                                                                |
| `Quadro.svelte` (`src/lib/hall/lideres/`)                                 | O retrato do mural: moldura dourada, luminária e plaquinha com o nome e o período.                                                                                                                                                                                                                                  |
| `MesEmRostos.svelte` e `FestaDeHoje.svelte` (`src/lib/aniversariantes/`)  | O calendário em que o dia de aniversário é a foto de quem faz, e o bolo com as velas que se sopram. O bolo é um botão só, com o rótulo à vista.                                                                                                                                                                     |

Lista de escolha (`select`): a setinha vem do `app.css`. Para mudar a cor do fundo numa tela, usar `background-color`; `background` apaga a posição da setinha (`tests/unit/listas-de-escolha.test.ts`).

## 9. Marca, ícones e prévia de links

- Arte: águia da logo (o desenho da `Eagles.png`, em alta), recortada sem o letreiro, sobre `#A91825`.
- Ícones: `icone-192/512` (`any`, águia com 80% da altura do quadro) e `icone-maskable-192/512` (65%, área segura Android), `apple-touch-icon` (180), `favicon` (64).
- Barra de status do Android: `selo-notificacao.png` (96), branco sobre transparente. O sistema só usa a transparência; imagem opaca vira um quadrado branco.
- Marca no app: `marca-96/192.png` em quadrado arredondado (`Marca.svelte`).
- Prévia de links (WhatsApp): `og-eagles.jpg` (1200×630, < 100 KB; tudo cabe no quadrado central, que vira a miniatura) e metatags Open Graph em `src/app.html`, endereço absoluto de `PUBLIC_SITE_URL`.
- `theme-color` separado para claro (`#A91825`) e escuro (`#17090C`).
- Pendente: logo vetorial (SVG) da cabeça completa, em cores.

### Arena (cenário das telas de entrada)

- `src/lib/arena/Arena.svelte` envolve a tela, força os tokens escuros com `.tema-escuro` (o bloco escuro de `tokens.css` vale também para essa classe) e `color-scheme: dark`. Cor base `#14080b`; ação principal `#c8202f` com texto branco (5,7:1), hover `#d92a3a`.
- `ativarArena` (`src/lib/arena/arena.ts`) põe `arena-ativa` no `<html>` e troca o `theme-color` enquanto alguma tela da Arena está aberta; é contado, e a última a sair restaura tudo.
- Camadas do fundo (decorativas): uma luz radial vinda do alto, a silhueta gigante da cabeça quase apagada e, no cadastro, três penas (no celular, uma). A luz tem um nível por parte pronta da ficha (`luz`, de 0 a 1). Na abertura do cadastro, a águia em mergulho atravessa o fundo uma vez (1,7 s). Nada em loop.

### Arte em `static/arte/` (~3 MB, baixada na tela em que aparece)

Recortes com fundo transparente das imagens da equipe (04/12/2026; as águias com estrelas foram trocadas em 18/12/2026, com o mesmo nome de arquivo). Fica fora da instalação do app (`src/lib/cache/fora-do-cache.ts`), menos o rosto do Asa, que está em todas as telas. Ao exportar de novo: o dobro do tamanho em que aparece (o triplo no rosto do Asa), e WebP com transparência em qualidade 100 (menos que isso, o brilho vira degraus).

| Arquivo                                | O que é                                                          | Onde aparece                                                                                                 |
| -------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `aguia-logo.webp`                      | Cabeça da logo                                                   | Origem da versão pequena (`p/aguia-logo-56.webp`): trilha de voo e faixa da carta                            |
| `aguia-marca-dagua.svg`                | A mesma cabeça em vetor, numa cor só                             | Fundo da Arena, marca-d'água do cartão                                                                       |
| `aguia-tres-estrelas.webp`             | Águia com brilho e quatro estrelas, duas de ouro e duas de prata | Telas de entrada no desktop; em 640 px, `/entrar` no celular                                                 |
| `aguia-asas-abertas.webp`              | Águia de asas abertas, com brilho                                | Encerramento da cerimônia do Eagles Awards                                                                   |
| `aguia-mergulho.webp`                  | Águia em mergulho                                                | Voo no fundo da abertura do cadastro                                                                         |
| `aguia-com-estrela.webp`               | Águia segurando duas estrelas                                    | Cartão revelado no fim do cadastro, vencedor da cerimônia                                                    |
| `brasao-asa.webp`, `brasao-corpo.webp` | Águia de frente em partes; a asa direita é a mesma, espelhada    | `BrasaoAguia`: convite no celular, verso do cartão                                                           |
| `pena.webp`, `pena-clara.webp`         | Penas com a textura das águias                                   | Fundo da Arena e chuva de penas do final                                                                     |
| `asa.webp`                             | O Asa, recortado no contorno vermelho (24/12/2026)               | Origem de `p/asa-320.webp` (boas-vindas da conversa) e de `p/asa-rosto-162.webp` (o rosto)                   |
| `asa-{corpo,braco,olhos,bico}.webp`    | O Asa em partes, na mesma tela, para mexer (24/12/2026)          | Origem de `p/asa-{corpo,braco,olhos}` (`AsaInteiro`) e `p/asa-bico` (`RostoDoAsa`)                           |
| `p/`                                   | As mesmas águias, pequenas (`node deploy/arte-pequena.mjs`)      | Telas vazias, conquistas, obrigado a quem serviu, carta de jogador, catálogo de águias, `/entrar` no celular |
| `awards/`, `awards/p/`                 | As 18 águias das categorias do Eagles Awards e as miniaturas     | Cerimônia, cards de resultados, cadastro da premiação                                                        |
| `temas/star-wars/`                     | Fundo, brasão e portas da cortina do tema Star Wars              | Hall da Fama e cerimônia, quando o tema está em uso                                                          |
| `trofeus/*.glb`                        | Modelos 3D dos troféus Enigma e Bible Games                      | Visão Detalhe, cerimônia e cadastro do troféu                                                                |
