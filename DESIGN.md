# DESIGN.md — Eagles App

Fonte única de verdade para tokens de interface, arquitetura de UI e regras de uso. Todas as telas do SPA são **modo Operate** (sistema, dashboard, formulários, admin). Nunca aplicar ritmo ou estética de landing page dentro de telas operacionais.

> Sincronizado com [`src/lib/styles/tokens.css`](src/lib/styles/tokens.css) e [`src/lib/styles/app.css`](src/lib/styles/app.css).

## 1. Modo de operação

| Superfície                                                                                                                   | Modo        | Regra                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Telas autenticadas (`Moldura`): todas as rotas autenticadas                                                                  | **Operate** | Sistema/dashboard. Hierarquia tipográfica, superfícies limpas, alvos de toque ≥ 44 px, animação só onde tem propósito (feedback, estado, transição de tela), sem copy de marketing. |
| Telas sem sessão (`PainelEntrada`): `/entrar`, `/convite/[token]`, `/esqueci-senha`, `/resetar-senha`, `/solicitar-cadastro` | **Operate** | Fora da moldura. Desktop: painel da marca à esquerda. Celular: centralizado e limpo.                                                                                                |
| `/cadastro/[token]`, `/cadastro`                                                                                             | **Operate** | Formulário público de cadastro pelo link. Sem enfeite de landing.                                                                                                                   |
| `docs/site/*.html`                                                                                                           | **Read**    | Documentação estática.                                                                                                                                                              |

## 2. Tokens de cor (WCAG 2.1 AA)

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

- Títulos, botões e marca: Archivo auto-hospedado (`font-src 'self'`, pesos `400–500` e `600–800`). ~25 KB.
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

| Token              | Valor                                  | Uso                                     |
| ------------------ | -------------------------------------- | --------------------------------------- |
| `--transicao`      | `150ms cubic-bezier(0.23, 1, 0.32, 1)` | Cor, borda, hover                       |
| `--ease-saida`     | `cubic-bezier(0.23, 1, 0.32, 1)`       | Entrar e sair (padrão da UI)            |
| `--ease-movimento` | `cubic-bezier(0.77, 0, 0.175, 1)`      | Algo que muda de lugar/tamanho          |
| `--ease-gaveta`    | `cubic-bezier(0.32, 0.72, 0, 1)`       | Drawer / bottom sheet (curva tipo iOS)  |
| `--dur-toque`      | 110ms                                  | Compressão tátil `:active`              |
| `--dur-rapida`     | 150ms                                  | Troca de tela                           |
| `--dur-entrada`    | 200ms                                  | `.surgir`: aviso, resultado, valor novo |
| `--dur-etapa`      | 260ms                                  | Etapa de formulário em passos           |
| `--dur-gaveta`     | 420ms                                  | Abertura/fechamento da gaveta           |

### O que anima e o que não anima (filtro `animate`)

| Frequência           | Exemplo                               | Decisão                                                                 |
| -------------------- | ------------------------------------- | ----------------------------------------------------------------------- |
| Dezenas de vezes/dia | Trocar de tela                        | Esmaecer 150 ms (View Transitions nativo); menu e barra parados         |
| Dezenas de vezes/dia | Listas de dados                       | **Nada.** Dado que se lê não se mexe por estilo; sem cascata de entrada |
| Ocasional            | Aviso sucesso/erro, valor que aparece | `.surgir` (220 ms, 4px + opacidade)                                     |
| Uma vez por pessoa   | Etapas do cadastro                    | Entra no sentido em que a pessoa anda (24px, 280 ms)                    |
| Raro                 | Ficha enviada                         | "Visto" se desenha e cartão chega (onde cabe capricho)                  |
| Manipulação direta   | Arrastar nota 0–10                    | **Sem transição:** a barra segue o dedo na hora                         |

- Barras de proporção usam `transform: scaleX()`, nunca `width`.
- Nenhuma biblioteca de animação: CSS e API nativa do navegador.
- `@media (prefers-reduced-motion: reduce)` → desativar animações, exceto spinner (estado, não enfeite).
- `@media (hover: hover)` → `:hover` só em dispositivo com apontador real (não prender hover no touch).
- Atalhos de teclado e command palettes abrem instantaneamente (`0 ms`).
- Zero loops infinitos (`pulse`/`glow`/`shimmer`) em elementos persistentes.

## 7. Regras de uso (anti "cara de IA")

1. **Não há cards aninhados.** Uma superfície por nível.
2. **Não há faixa lateral (`border-left` + raio) como enfeite.** Hierarquia tipográfica e alinhamento rigoroso.
3. **Não há ícone acima de todo título.** Título direto, legenda opcional abaixo.
4. **Não há grids simétricos idênticos em toda seção.** Cada seção tem uma função; o layout segue a função.
5. **Não há sombra genérica em tudo.** Sombra só onde há elevação real.
6. **Cores nunca como único sinal.** Todo estado (erro, sucesso, aviso) tem ícone + texto.
7. **Microcopy direto.** Sem travessão decorativo, sem negrito de efeito, sem jargão técnico vazando para o usuário.
8. **Estados completos:** vazio útil, carregamento sem layout shift, erro acionável, offline com botão de recarregar, sucesso, permissão negada.

## 8. Primitivas de interface (`src/lib/ui/`)

| Componente              | Responsabilidade                                                                                           |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `Botao.svelte`          | Variantes `primario`, `secundario`, `fantasma`, `perigo`; `tamanho="compacto"`; spinner sem shift.         |
| `Campo.svelte`          | Input 16px, busca limpa (`limpavel`), alternador de senha, erro/ajuda acessíveis.                          |
| `Abas.svelte`           | Abas com indicador inferior deslizante em `transform`, rolagem horizontal limpa e `role="tablist"`.        |
| `Segmentos.svelte`      | Controle segmentado com pílula deslizante em `transform` (`tablist` ou `radiogroup`).                      |
| `Interruptor.svelte`    | Switch `role="switch"` acessível com pino deslizante em `transform` e alvo de toque ≥ 44 px.               |
| `Gaveta.svelte`         | Bottom sheet interrompível por arraste (`--ease-gaveta`, zero `@keyframes` durante o arraste).             |
| `PaletaComandos.svelte` | Busca rápida `Ctrl+K` / `⌘K` com abertura instantânea (`0 ms`), filtragem por teclado e rotas/ações.       |
| `Toaster.svelte`        | Notificações efêmeras (`src/lib/toasts.svelte.ts`) no canto/topo, sem travar a leitura.                    |
| `Esqueleto.svelte`      | Skeletons leves combinados ao layout (`inicio`, `lista`, `grade`, `perfil`, `detalhe`), sem shimmer.       |
| `Vazio.svelte`          | Empty state limpo e acionável com ícone discreto, título, orientação e botão opcional.                     |
| `Moldura.svelte`        | Sidebar com indicador ativo deslizante + tema + `Ctrl+K` no desktop; barra inferior + `Gaveta` no celular. |

## 9. Marca, ícones e prévia de links

- Arte: águia da `Eagles.png`, recortada sem o letreiro, sobre `#A91825`.
- Ícones: `icone-192/512` (`any`, águia ~88% do quadro) e `icone-maskable-192/512` (~72%, área segura Android), `apple-touch-icon` (180), `favicon` (64).
- Marca no app: `marca-96/192.png` em quadrado arredondado (`Marca.svelte`).
- Prévia de links (WhatsApp): `og-eagles.jpg` (1200×630, < 100 KB) e metatags Open Graph em `src/app.html`, endereço absoluto de `PUBLIC_SITE_URL`.
- `theme-color` separado para claro (`#A91825`) e escuro (`#17090C`).
- Pendente: logo vetorial (SVG).
