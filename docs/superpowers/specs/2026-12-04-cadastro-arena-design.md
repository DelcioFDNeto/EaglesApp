# Cadastro "Arena": a primeira impressão dos Eagles

**Data:** 04/12/2026
**Status:** implementado em 04/12/2026 (plano: `docs/superpowers/plans/2026-12-04-cadastro-arena.md`)
**Telas:** `/cadastro/[token]` (cadastro pelo link, ver `docs/08-cadastro-pelo-link.md`), `/entrar`,
`/convite/[token]` e, pelo layout que dividem, `/esqueci-senha`, `/resetar-senha` e
`/solicitar-cadastro`
**Direção escolhida:** A, "Arena" (decisão do usuário em 04/12/2026)

## Por quê

O cadastro pelo link é a primeira coisa que a pessoa vê dos Eagles, antes mesmo de ter conta. Hoje
ele parece um formulário de sistema: fundo liso, lista com marcadores, pílulas iguais às do resto do
app, e um final em que o cartão só esmaece na tela. A ideia é que a pessoa sinta que está **entrando
na equipe**: marca forte, movimento com propósito, escolhas que respondem ao toque e um final em que
o cartão de jogador é "revelado".

## Objetivos

1. Cenário próprio da marca em toda a jornada: fundo vinho escuro com a águia, igual em qualquer
   tema do aparelho.
2. Troca de etapa com saída e entrada no sentido em que a pessoa anda, e o conteúdo da etapa nova
   entrando em cascata curta.
3. Escolhas com resposta visual: opções com ícone, "pop" ao marcar e um visto que se desenha.
4. Progresso como trajeto de voo: uma águia pequena avança pela trilha das etapas.
5. Cartão do Draft com cara de carta de jogador, montado ao vivo durante o preenchimento.
6. Final com revelação do cartão (vira, um brilho passa, as barras enchem, penas caem uma vez) e
   "o que acontece agora" em 3 passos.
7. Responsivo de 360 a 1440 px e leve em celular simples.
8. Entrada (login) e convite no mesmo cenário, com a águia de corpo inteiro e o brasão.
9. Novas variações da águia, desenhadas a partir da logo (ver "Arte").

## Fora do escopo

- `/esqueci-senha`, `/resetar-senha` e `/solicitar-cadastro`: ganham só o cenário, por dividirem o
  layout com a entrada; o conteúdo e o comportamento ficam como estão.
- Telas de dentro do app (com sessão): continuam seguindo o tema claro/escuro.
- Campos, regras, validação, rascunho no aparelho, API, banco e o que é enviado: nada muda.
- Baixar ou compartilhar o cartão como imagem; virar o cartão com toque; som; vibração.
- Imagens de águia baixadas da internet: licença incerta e estilo diferente da logo. Toda a arte
  sai da logo oficial ou é desenhada em SVG.

## O que faria isto falhar, mesmo funcionando

- Ficar pesado ou engasgar em celular simples com rede fraca.
- Atrapalhar quem preenche: toque que espera animação, foco perdido, botão que muda de lugar.
- Texto ilegível sobre o cenário.
- Cara genérica: degradê aleatório, brilho em tudo, animação em loop.
- Quebrar o teste E2E do cadastro, o login que todos os E2E usam ou o rascunho salvo no aparelho.

## Restrições

- Svelte 5 + CSS. Sem biblioteca de animação: CSS, transições do Svelte com `css` e Web Animations.
- Só `transform`, `opacity` e cor animam. Nada em loop infinito.
- `prefers-reduced-motion`: sem deslizar, virar, cascata, penas ou paralaxe; só esmaecer.
- Imagens novas entram no cache do service worker de todo mundo: teto de ~30 KB somadas.
- CSP atual: imagens só do próprio app.
- WCAG 2.1 AA: 4,5:1 em texto, 3:1 em bordas de controle, alvos ≥ 44 px, foco visível, etapa e
  escolhas anunciadas ao leitor de tela, nenhum estado só por cor.
- Menores de 18: as mesmas 4 etapas de hoje; o cartão final mostra só nome e idade.
- Mesmos rótulos e ids que o E2E usa (`#nome`, `p.idade`, `#cep-situacao`, `label.aceite`,
  "Começar", "Continuar", "Enviar minha ficha", "Ficha enviada!" etc.).
- Login: o primeiro `input` da página continua sendo o identificador, há um só campo de senha, um
  só botão `submit` e um só `alert` no erro (é o que o `entrarComo` dos E2E usa).

## Abordagens consideradas

| Abordagem                | Como fica                                                                                                       | Troca                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| **A) Arena (escolhida)** | Cenário vinho escuro próprio da tela, águia grande ao fundo, trilha de voo, carta de jogador revelada no final. | Impressão forte, combina com Draft e gincanas. Ignora o tema claro aqui. |
| B) Acolhedor             | Respeita claro/escuro, águia em pontos menores, transições suaves, comemoração curta.                           | Coerente com o resto do app, impressiona menos.                          |

Escolha do usuário: **A**.

Para a troca de etapa, também havia duas formas:

- **Transições do Svelte com as duas etapas empilhadas na mesma célula de grade (escolhida):** a
  etapa que sai fica inerte e escondida do leitor de tela até sumir; dá para fazer a cascata dos
  blocos da etapa nova.
- View Transitions do navegador: fotografa antes e depois, mas a foto não permite a cascata e
  "voa" quando a página está rolada (problema já registrado no `DESIGN.md` §6).

## O desenho

### Cenário

- Um invólucro `.arena` em volta da tela força os tokens do tema escuro (o bloco escuro de
  `tokens.css` passa a valer também para a classe `.tema-escuro`) e `color-scheme: dark`, para data
  e caixa de seleção nativas também ficarem escuras.
- Enquanto a tela está aberta, o fundo do `<html>` e a cor da barra do navegador (`theme-color`)
  acompanham o cenário. Ao sair, voltam ao que eram. Isso evita um clarão no "puxar" do iPhone.
- Camadas fixas atrás do conteúdo, decorativas (`aria-hidden`):
  1. luz vinho vinda do alto (degradê radial);
  2. silhueta gigante da águia, traçada em SVG a partir da logo, num vinho um pouco mais claro e
     parcialmente fora da tela;
  3. três a cinco penas em SVG, em profundidades diferentes.
- A cada etapa a "câmera" anda: as camadas se deslocam um pouco (paralaxe, ~900 ms) e param. No
  final, a composição muda para a de comemoração.

### Abertura (etapa "inicio")

- A águia da logo, grande, com fundo transparente e um halo de luz atrás; ela sobe e se assenta.
- "Sua ficha nos Eagles", o texto atual e o roteiro em 4 itens numerados com ícone, em cascata.
- "Começar" largo, no vermelho da marca com texto branco.
- Desktop: à direita, o cartão em branco esperando, como hoje.

### Etapas

- Cabeçalho: marca, "Etapa X de N" e a trilha de voo (um ponto por etapa, linha que enche por
  `scaleX`, águia pequena que avança por `translateX`).
- Troca: a etapa atual sai para o lado oposto (~180 ms); a nova entra (~320 ms) com os blocos em
  cascata (60 ms entre eles, no máximo ~240 ms). Voltar inverte o sentido. O foco vai para o título
  da etapa nova, como hoje.
- Campos: os de hoje, com fundo levemente destacado do cenário e foco com brilho da marca.
- O selo de idade surge com um "pop". No CEP, quando o bairro é encontrado, um pino cai ao lado.
- Notas de 0 a 10: o controle continua seguindo o dedo sem atraso; só a palavra ("Bom", "Forte")
  troca com esmaecer.
- Revisão: o resumo vira uma "ficha" do cenário; a caixa de aceite ganha um visto que se desenha
  (continua sendo uma caixa de seleção de verdade).

### Escolhas

Um componente novo do cadastro. O `Chips` atual não muda, porque a tela de revisão da liderança
também o usa.

| Pergunta                 | Formato                                                 |
| ------------------------ | ------------------------------------------------------- |
| Como você conheceu       | cartões com ícone (amigo, redes, igreja, evento, outro) |
| Dias                     | 7 botões redondos numa linha                            |
| Turnos                   | 3 cartões com ícone (manhã, tarde, noite)               |
| Condução e carona        | 2 cartões Sim/Não com ícone                             |
| Talentos                 | grade de cartões com ícone (10)                         |
| Lado dominante, camiseta | pílulas                                                 |

Ao marcar: o cartão faz um "pop" (escala 0,96 → 1,03 → 1, ~260 ms), a borda acende e um selo com
visto se desenha. Ao desmarcar, volta sem "pop". Teclado e leitor de tela seguem o padrão do
`Chips`: grupo de rádio com setas para escolha única, botões com `aria-pressed` para várias.

### Cartão ao vivo (`CartaoEagles`)

- Visual de carta de jogador: fundo vinho com a silhueta da águia em marca-d'água, faixa "EAGLES"
  com o emblema e o tamanho da camiseta, avatar maior com anel, nome em destaque, apelido,
  idade · bairro, até 3 talentos e as 4 barras (FIS, BIB, MEN, MOT) com a legenda "Autoavaliação".
- Cada informação nova surge quando é preenchida (como hoje); as barras seguem o dedo.
- Celular: a versão compacta no topo continua, com o mesmo estilo.
- Sem nota geral em destaque: a autoavaliação não é nota oficial (regra C-07), e um número grande
  convida a inflar a resposta.

### Final: o cartão revelado

Sequência única de ~1,6 s:

1. "Ficha enviada!" aparece no topo; atrás do cartão, um feixe de luz se abre.
2. O cartão chega de baixo, de costas (verso com a águia), e gira para a frente (~700 ms).
3. Um brilho atravessa o cartão uma vez e as barras enchem em cascata.
4. Penas pequenas caem por trás, uma vez só (~12).
5. A mensagem, "O que acontece agora" (3 passos) e os botões surgem.

- Os passos: adulto, "A liderança confere sua ficha → Você recebe o convite no WhatsApp → Você
  entra no app e encontra seu PG". Menor, "A liderança confere sua ficha → Ela fala com seu
  responsável → Vocês combinam os próximos passos".
- Desktop com mouse: o cartão inclina levemente seguindo o ponteiro (só `transform`, sem estado
  reativo).
- Movimento reduzido: o cartão aparece já de frente, sem feixe, brilho nem penas.

### Arte

- `static/cadastro/aguia.webp` (~21 KB): a águia da logo com fundo transparente, recortada da
  própria arte. O teste de recorte já foi feito, e as bordas saíram limpas.
- Silhueta da cabeça traçada da logo, um caminho SVG de poucos KB, para as camadas grandes do
  fundo e a marca-d'água do cartão. Fica nítida em qualquer tamanho.
- **Variações novas (pedido do usuário), desenhadas em SVG no estilo da logo** (chapado, contorno
  escuro, cabeça branca, corpo vinho e vermelho):
  1. **Águia planando:** corpo inteiro, asas abertas com as penas da ponta separadas, cabeça e
     cauda brancas. Usada na entrada (desktop), na abertura do cadastro e como voo ao fundo.
  2. **Brasão de asas abertas:** a cabeça da logo ao centro e duas asas simétricas abertas atrás.
     Usado no convite, no topo da entrada no celular, no verso do cartão e na tela final.
  3. **Penas:** três formatos, para o fundo e a chuva de penas do final.
- Essas variações são desenhadas à mão em código: ficam no estilo da logo, mas são mais simples
  que o trabalho de um ilustrador. As capturas vão para o usuário conferir antes do fim. Se um dia
  houver uma versão profissional, ela troca estas sem mexer nas telas.
- Ícones das opções e do roteiro desenhados em SVG (traço, mesma grade e peso do `Icone.svelte`).

### Entrada, convite e o layout que dividem (`PainelEntrada`)

- O `PainelEntrada` vira o cenário Arena (mesmo invólucro `.arena`, mesmas camadas de fundo).
- Desktop (≥ 960 px): à esquerda, a cena com a águia de corpo inteiro planando sobre a luz, o nome
  "Eagles" e a frase; à direita, o formulário numa superfície escura levemente destacada.
- Celular: o cenário ao fundo; no topo do formulário, o brasão de asas abertas no lugar da marca
  pequena.
- `/entrar`: ao abrir, a águia entra planando (uma vez, ~900 ms) e o formulário sobe em cascata
  curta. Erro: o mesmo aviso de hoje. Nada segura o toque nem atrasa a ida para `/inicio`.
- `/convite/[token]`: "Oi, Nome!" com o brasão abrindo as asas (uma vez) e a mesma cascata. O
  restante (senha, confirmação, mensagens) fica igual.
- `/esqueci-senha`, `/resetar-senha`, `/solicitar-cadastro`: só o cenário, sem animação extra.

### Documentação

- `DESIGN.md` e `PRODUCT.md`: o cadastro e as telas de entrada passam a ser a exceção "Arena"
  (cenário próprio, regras de movimento destas telas). O resto do app continua "Operate".
- `docs/08-cadastro-pelo-link.md`: a seção "Movimento" é atualizada.

### Verificação

- `npm run format:check`, `npm run check`, `npm test`, `npm run build`, `npm run build:api` e os
  E2E (o 04 e os que entram pelo login).
- Capturas em 360, 390 e 1440 px de cada etapa, do final, da entrada e do convite, com o aparelho em
  tema claro e escuro (o cenário deve sair igual), checando que não há rolagem lateral.
- Conferência de contraste das cores novas e do modo "movimento reduzido".

## Decisões tomadas por quem constrói (para o usuário conferir)

1. Sem imagens baixadas da internet: só arte derivada da logo e SVG desenhado.
2. Sem nota geral grande no cartão (ver "Cartão ao vivo").
3. Sem "virar o cartão" por toque; a virada acontece uma vez, na revelação.
4. Talentos, turnos, condução e "como conheceu" viram cartões com ícone; dias viram botões
   redondos; o resto fica em pílulas.
5. As três telas que dividem o layout com a entrada ganham o cenário, para a entrada não mudar de
   cara no meio do caminho (ex.: "Esqueci minha senha").
6. As variações da águia são: planando (corpo inteiro), brasão de asas abertas e penas.

## Fica com quem constrói

Tons exatos dos degradês, desenho dos ícones e das penas, e o ajuste fino dos tempos dentro dos
limites acima.
