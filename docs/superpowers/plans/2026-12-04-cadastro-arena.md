# Cadastro "Arena" — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dar ao cadastro pelo link, à entrada e ao convite um cenário próprio da marca (Arena), com
transições, escolhas animadas, a águia em novas poses e um cartão de jogador revelado no final.

**Architecture:** um invólucro `Arena.svelte` força os tokens escuros (`.tema-escuro`), desenha o
cenário (camadas fixas, decorativas) e troca cor do navegador e fundo do `<html>` enquanto está
montado. A arte é estática (`static/arte/`, via `<img>`), para não pesar no JS. O cadastro ganha
componentes próprios (`Escolhas`, `TrilhaVoo`, `CartaoRevelado`, `FichaEnviada`); o `PainelEntrada`
passa a usar a Arena, o que leva o cenário à entrada, ao convite e às telas que dividem o layout.

**Tech Stack:** SvelteKit 2, Svelte 5 (runes, `in:`/`out:` com `css`), CSS, Vitest (ambiente
`node`), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-cadastro-arena-design.md`

## Global Constraints

- Sem biblioteca nova. Só `transform`, `opacity` e cor animam. Nada em loop infinito.
- `prefers-reduced-motion`: sem deslizar, virar, cascata, penas ou paralaxe; só esmaecer.
- Imagens novas somadas: até ~30 KB. CSP: imagens só do próprio app (`/arte/...`).
- WCAG 2.1 AA: 4,5:1 texto, 3:1 bordas de controle, alvos ≥ 44 px, foco visível, nenhum estado só
  por cor.
- Campos, regras, validação, rascunho, API, banco e corpo enviado não mudam (`estado.ts` intocado).
- Menores de 18: as 4 etapas de hoje; o cartão final mostra só nome e idade.
- E2E: mesmos ids e rótulos (`#nome`, `#nascimento`, `p.idade`, `#telefone`, `#email`, `#cep`,
  `#cep-situacao`, `#convidadoPor`, `#altura`, `#peso`, `#fortes`, `label.aceite input`,
  `#responsavelNome`, `#responsavelTelefone`, "Começar", "Continuar", "Enviar minha ficha",
  "Ficha enviada!", "Menor de 18 anos"). Login: primeiro `input` = identificador, um campo de senha,
  um `submit`, um `alert` no erro.
- JS inicial do Início < 100 KB comprimido (`node deploy/peso-inicial.mjs`; hoje 74,3 KB). O
  `PainelEntrada` está no layout, então conta.
- Cor base do cenário: `#14080b`. Botão primário na Arena: fundo `#c8202f`, texto `#ffffff`
  (5,7:1), hover `#d92a3a`.
- Paleta da arte (da logo): contorno `#2e0d18`, `#580f20`, `#741221`, `#a91825`, `#ae9195`,
  `#e4d8d8`, `#f2ecec`.

## Review Focus

1. Sair da Arena (entrada → `/inicio`, convite → `/inicio`): o `<html>` perde `arena-ativa` e o
   `theme-color` volta ao original; senão o app por dentro fica com o fundo errado. (Tarefas 3 e 9)
2. Aparelho em tema claro: a Arena continua escura, campos inclusive. (Tarefa 4)
3. Movimento reduzido: o cartão final aparece de frente e legível na hora; nada preso em
   opacidade 0. (Tarefa 8)
4. Toque duplo em "Continuar" durante a troca: a etapa que sai fica inerte e fora do leitor de tela;
   só existe um "Continuar" alcançável. (Tarefa 4)
5. Nome longo em 360 px: cartão, trilha e opções quebram linha sem rolagem lateral. (Tarefas 5 e 7)

## Arquivos

| Arquivo                                                                              | Papel                                                       |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| `static/arte/aguia-cabeca.webp`                                                      | Cabeça da logo, fundo transparente (recorte)                |
| `static/arte/aguia-silhueta.svg`                                                     | Silhueta da cabeça (traçada), preenchimento `#f2ecec`       |
| `static/arte/aguia-planando.svg`                                                     | Águia de corpo inteiro planando (desenho novo)              |
| `static/arte/asa.svg`                                                                | Asa esquerda do brasão; a direita é a mesma espelhada       |
| `static/arte/pena.svg`, `pena-clara.svg`                                             | Penas (fundo e chuva de penas)                              |
| `src/lib/arena/arena.ts`                                                             | `ativarArena` (classe no `<html>` + `theme-color`, contado) |
| `src/lib/arena/Arena.svelte`                                                         | Invólucro + cenário por `cena` e `passo`                    |
| `src/lib/arena/BrasaoAguia.svelte`                                                   | Cabeça + duas asas; abre as asas uma vez                    |
| `src/lib/styles/tokens.css`, `app.css`                                               | `.tema-escuro`; seção "Arena" (html, botão, cascata)        |
| `src/lib/cadastro/transicoes.ts`                                                     | Transições de etapa (`entrarEtapa`, `sairEtapa`)            |
| `src/lib/cadastro/icones.ts`                                                         | Caminhos SVG dos ícones das opções e do roteiro             |
| `src/lib/cadastro/Escolhas.svelte`                                                   | Opções em cartões/redondos/pílulas com "pop" e visto        |
| `src/lib/cadastro/TrilhaVoo.svelte`                                                  | Progresso como trilha com a águia                           |
| `src/lib/cadastro/CartaoEagles.svelte`                                               | Carta de jogador ao vivo (+ `revelar`)                      |
| `src/lib/cadastro/CartaoRevelado.svelte`                                             | Feixe, virada, brilho, penas, inclinação                    |
| `src/lib/cadastro/FichaEnviada.svelte`                                               | Tela final                                                  |
| `src/lib/cadastro/NotaEixo.svelte`                                                   | Estilo novo; palavra troca com esmaecer                     |
| `src/routes/cadastro/[token]/+page.svelte`                                           | Orquestra Arena, etapas, escolhas e final                   |
| `src/lib/ui/PainelEntrada.svelte`                                                    | Arena na entrada; painel com a águia planando               |
| `src/routes/entrar/+page.svelte`, `src/routes/convite/[token]/+page.svelte`          | Brasão + cascata                                            |
| `tests/unit/arena.test.ts`, `cadastro-transicoes.test.ts`, `cadastro-icones.test.ts` | Unidade                                                     |
| `tests/e2e/04-cadastro-pelo-link.spec.ts`                                            | Novas verificações + fluxo do convite                       |
| `DESIGN.md`, `PRODUCT.md`, `docs/08-cadastro-pelo-link.md`                           | Exceção "Arena" e movimento                                 |

Para rodar o E2E neste ambiente (o Playwright do projeto procura o Chromium 1234; aqui há o 1243):

```bash
mkdir -p /tmp/pw && ln -sfn /opt/pw-browsers/chromium-1243 /tmp/pw/chromium-1234 && ln -sfn /opt/pw-browsers/chromium_headless_shell-1243 /tmp/pw/chromium_headless_shell-1234 && ln -sfn /opt/pw-browsers/ffmpeg-1011 /tmp/pw/ffmpeg-1011
```

```bash
PLAYWRIGHT_BROWSERS_PATH=/tmp/pw npx playwright test tests/e2e/04-cadastro-pelo-link.spec.ts --trace off
```

---

### Task 1: Arte derivada da logo

**Files:**

- Create: `static/arte/aguia-cabeca.webp`, `static/arte/aguia-silhueta.svg`

**Interfaces:**

- Produces: `/arte/aguia-cabeca.webp` (371×401, fundo transparente), `/arte/aguia-silhueta.svg`
  (um `<path>` com `fill="#f2ecec"`, `viewBox` do traçado).

- [ ] **Step 1:** Recortar a águia de `static/icone-512.png`: preenchimento por inundação a partir
      das bordas com limiar 30 na distância de cor ao fundo `#a91825`, alfa parcial na faixa da borda
      e descontaminação do vermelho. Salvar em WebP qualidade 80 (sharp). Scripts ficam fora do
      repositório.
- [ ] **Step 2:** Traçar a silhueta (alfa do recorte, ×2 e desfoque 1,5) com potrace, `turdSize`
      60, coordenadas com 1 casa, `fill="#f2ecec"`.
- [ ] **Step 3:** Conferir: render de cada arquivo sobre `#14080b` e sobre `#faf6f5`, bordas sem
      halo vermelho. `aguia-cabeca.webp` ≤ 16 KB; `aguia-silhueta.svg` ≤ 10 KB.
- [ ] **Step 4:** Commit `feat(arte): recorte e silhueta da águia a partir da logo`.

### Task 2: Arte nova (águia planando, asa do brasão, penas)

**Files:**

- Create: `static/arte/aguia-planando.svg`, `static/arte/asa.svg`, `static/arte/pena.svg`,
  `static/arte/pena-clara.svg`

**Interfaces:**

- Produces: `aguia-planando.svg` (proporção ~2:1, voltada para a esquerda como a logo);
  `asa.svg` (asa esquerda, a raiz encosta na borda direita do quadro, na altura de 60% dele);
  penas com a ponta para cima.

- [ ] **Step 1:** Desenhar `aguia-planando.svg`: corpo inteiro de perfil 3/4, asas abertas com as
      penas da ponta separadas ("dedos"), cabeça e cauda brancas (`#f2ecec`/`#e4d8d8`), bico
      `#a91825`, corpo e asas em `#580f20`/`#741221` com contorno `#2e0d18`. Estilo chapado como a logo.
- [ ] **Step 2:** Desenhar `asa.svg`: asa de brasão (heráldica, erguida), 3 fileiras de penas
      serrilhadas em `#741221`, `#a91825` e pontas `#e4d8d8`, contorno `#2e0d18`.
- [ ] **Step 3:** Desenhar `pena.svg` (`#a91825` com raque `#580f20`) e `pena-clara.svg`
      (`#e4d8d8` com raque `#ae9195`).
- [ ] **Step 4:** Renderizar no Chromium sobre `#14080b`: cada peça sozinha e o brasão montado
      (asa + asa espelhada + `aguia-cabeca.webp` ao centro). Tamanhos: planando ≤ 8 KB, asa ≤ 4 KB,
      cada pena ≤ 1,5 KB. Mandar as capturas ao usuário.
- [ ] **Step 5:** Commit `feat(arte): águia planando, asa do brasão e penas`.

### Task 3: Base da Arena

**Files:**

- Modify: `src/lib/styles/tokens.css` (bloco `:root[data-tema='escuro']`), `src/lib/styles/app.css`
- Create: `src/lib/arena/arena.ts`, `src/lib/arena/Arena.svelte`, `src/lib/arena/BrasaoAguia.svelte`
- Test: `tests/unit/arena.test.ts`

**Interfaces:**

- Produces:
  - `COR_ARENA = '#14080b'`; `ativarArena(doc?: Document): () => void`. Contado: a primeira
    ativação guarda o `content` de cada `meta[name="theme-color"]`, troca por `COR_ARENA` e põe
    `arena-ativa` no `documentElement`; a liberação é idempotente; a última restaura tudo.
  - `Arena.svelte`: `{ cena?: 'abertura' | 'etapas' | 'final' | 'entrada'; passo?: number; children: Snippet }`.
    Raiz `<div class="arena tema-escuro" data-cena={cena} style="--passo: {passo}">`, camadas
    `aria-hidden` (luz radial, silhueta gigante, 3 penas; em `abertura`, a águia planando
    atravessa o fundo uma vez, ~2,4 s; em `final`, a silhueta sobe e recua e a luz se concentra no
    centro). As camadas deslocam com `--passo` (900 ms, `--ease-movimento`). Sem `overflow`
    horizontal (`overflow-x: clip`).
  - `BrasaoAguia.svelte`: `{ tamanho?: number (=120); abrir?: boolean (=false) }`, raiz
    `class="brasao"`; `abrir` gira as asas de 35° fechadas até 0° (~700 ms) uma vez.
  - `app.css`, seção "Arena": `html.arena-ativa, html.arena-ativa body { background: #14080b;
color-scheme: dark }`; `.arena .botao.primario` redefine `--cor-marca: #c8202f`,
    `--cor-sobre-marca: #fff`, `--cor-marca-hover: #d92a3a`; utilitário `.cascata > *` (sobe 12 px
    e aparece, 420 ms, atraso `n × 60 ms` até o 6º filho; movimento reduzido: só opacidade).
  - `tokens.css`: o seletor do bloco escuro explícito passa a ser
    `:root[data-tema='escuro'], .tema-escuro`.

- [ ] **Step 1: Write the failing test** `tests/unit/arena.test.ts` com documento falso
      (`documentoFalso(cores)` devolve `{ documento, metas, classes }`: `classList` sobre o `Set`
      `classes`, `querySelectorAll` devolvendo as `metas` `{ content }`, `documento` com
      `as unknown as Document`):

```ts
it('troca o theme-color e marca o html; a última liberação restaura', () => {
	const doc = documentoFalso(['#FBF7F6', '#17090C']);
	const soltarA = ativarArena(doc.documento);
	const soltarB = ativarArena(doc.documento);
	expect(doc.metas.map((m) => m.content)).toEqual([COR_ARENA, COR_ARENA]);
	expect(doc.classes.has('arena-ativa')).toBe(true);
	soltarA();
	soltarA(); // idempotente
	expect(doc.classes.has('arena-ativa')).toBe(true);
	soltarB();
	expect(doc.classes.has('arena-ativa')).toBe(false);
	expect(doc.metas.map((m) => m.content)).toEqual(['#FBF7F6', '#17090C']);
});
```

- [ ] **Step 2:** `npx vitest run tests/unit/arena.test.ts` → FAIL (módulo não existe).
- [ ] **Step 3:** Implementar `arena.ts`, o seletor em `tokens.css`, a seção "Arena" do `app.css`,
      `Arena.svelte` (chama `ativarArena()` no `onMount` e devolve a liberação) e `BrasaoAguia.svelte`.
- [ ] **Step 4:** `npx vitest run tests/unit/arena.test.ts` → PASS; `npm run check` → 0 erros.
- [ ] **Step 5:** Commit `feat(arena): cenário da marca com tema escuro forçado e brasão`.

### Task 4: Cadastro na Arena — etapas, trilha de voo e abertura

**Files:**

- Create: `src/lib/cadastro/transicoes.ts`, `src/lib/cadastro/TrilhaVoo.svelte`
- Modify: `src/routes/cadastro/[token]/+page.svelte`, `tests/e2e/04-cadastro-pelo-link.spec.ts`
- Test: `tests/unit/cadastro-transicoes.test.ts`

**Interfaces:**

- Consumes: `Arena.svelte`, `.cascata`, `movimentoReduzido()` de `$lib/transicoes`.
- Produces:
  - `type Direcao = 'frente' | 'tras'`;
    `entrarEtapa(node: Element, p: { direcao: Direcao; reduzido?: boolean }): TransitionConfig`
    (320 ms, `quintOut`, entra de `±40px` e escala 0,985; reduzido: 150 ms, só opacidade);
    `sairEtapa(node, p)` (180 ms, sai `∓32px`; reduzido: 100 ms; põe `aria-hidden="true"` e
    `inert` no nó). `frente`: entra pela direita, sai pela esquerda; `tras`: o contrário.
  - `TrilhaVoo.svelte`: `{ posicao: number; total: number }`, `role="progressbar"`,
    `aria-label="Progresso da ficha"`, `aria-valuemin=0`, `aria-valuemax={total}`,
    `aria-valuenow={posicao}`, `aria-valuetext="Etapa {posicao} de {total}"`, texto visível
    "Etapa {posicao} de {total}"; um ponto por etapa,
    linha por `scaleX(posicao/total)`, cabeça da águia (`aguia-cabeca.webp`, 28 px) por
    `translateX`.
  - Página: `cena` = `abertura` (carregando, inválido, início), `etapas` (`passo = posicao`),
    `final` (enviado). Etapas empilhadas em `.palco` (grade 1×1); título com `id="titulo-{etapa}"`.
    Abertura: `aguia-cabeca.webp` grande com halo, título, texto, roteiro em `<ol>` com os
    ícones `ficha`, `mapa`, `agenda`, `cartao` (Tarefa 5 entrega os caminhos; até lá, só número),
    tudo em `.cascata`.

- [ ] **Step 1: Write the failing test** `tests/unit/cadastro-transicoes.test.ts`:

```ts
const no = () => ({ setAttribute: vi.fn(), inert: false }) as unknown as HTMLElement;
it('frente entra pela direita e sai pela esquerda', () => {
	expect(entrarEtapa(no(), { direcao: 'frente' }).css!(0, 1)).toContain('translateX(40px)');
	expect(sairEtapa(no(), { direcao: 'frente' }).css!(0, 1)).toContain('translateX(-32px)');
});
it('tras inverte', () => {
	expect(entrarEtapa(no(), { direcao: 'tras' }).css!(0, 1)).toContain('translateX(-40px)');
	expect(sairEtapa(no(), { direcao: 'tras' }).css!(0, 1)).toContain('translateX(32px)');
});
it('movimento reduzido só esmaece', () => {
	expect(entrarEtapa(no(), { direcao: 'frente', reduzido: true }).css!(0.5, 0.5)).not.toContain(
		'translate'
	);
});
it('a etapa que sai fica inerte e fora do leitor de tela', () => {
	const n = no();
	sairEtapa(n, { direcao: 'frente' });
	expect(n.setAttribute).toHaveBeenCalledWith('aria-hidden', 'true');
	expect((n as unknown as { inert: boolean }).inert).toBe(true);
});
```

- [ ] **Step 2:** `npx vitest run tests/unit/cadastro-transicoes.test.ts` → FAIL.
- [ ] **Step 3:** Implementar `transicoes.ts`.
- [ ] **Step 4:** `npx vitest run tests/unit/cadastro-transicoes.test.ts` → PASS.
- [ ] **Step 5:** Montar a página na Arena (abertura, `.palco`, `in:`/`out:`, `TrilhaVoo` no lugar
      da barra atual, cartão compacto como hoje) e acrescentar ao E2E 04, no contexto do adulto
      (criar o contexto com `colorScheme: 'light'`):

```ts
const continuar = async () => {
	await pageAdulto.getByRole('button', { name: /^Continuar$/i }).click();
	await expect(pageAdulto.getByRole('button', { name: /^Continuar$/i })).toHaveCount(1);
};
// logo depois de "Começar":
const fundo = await pageAdulto
	.locator('.arena')
	.evaluate((e) => getComputedStyle(e).backgroundColor);
expect(fundo).toBe('rgb(20, 8, 11)');
const campo = await pageAdulto
	.locator('#nome')
	.evaluate((e) => getComputedStyle(e).backgroundColor);
expect(campo).not.toBe('rgb(255, 255, 255)');
```

      e trocar os cliques em "Continuar" do adulto por `await continuar()`.

- [ ] **Step 6:** `npm run check` → 0 erros; E2E 04 → PASS.
- [ ] **Step 7:** Commit `feat(cadastro): Arena, etapas animadas e trilha de voo`.

### Task 5: Escolhas com ícones

**Files:**

- Create: `src/lib/cadastro/icones.ts`, `src/lib/cadastro/Escolhas.svelte`
- Modify: `src/routes/cadastro/[token]/+page.svelte`, `tests/e2e/04-cadastro-pelo-link.spec.ts`
- Test: `tests/unit/cadastro-icones.test.ts`

**Interfaces:**

- Produces:
  - `ICONES: Record<string, string>`: caminho `d` (grade 24×24, traço 1,75, `currentColor`) para
    cada chave de `COMO_CONHECEU`, `TURNOS` e `TALENTOS`, mais `carro`, `a_pe`, `joinha`, `nao`,
    `ficha`, `mapa`, `agenda`, `cartao`, `pino`.
  - `Escolhas.svelte`: `{ id: string; rotulo: string; opcoes: ReadonlyArray<{ chave: string; rotulo: string }>;
multiplo?: boolean; selecionadas?: string[] ($bindable); selecionada?: string | null ($bindable);
formato?: 'cartoes' | 'redondos' | 'pilulas' (='pilulas'); icones?: Record<string, string>;
minimo?: number (=140, largura mínima do cartão em px); ajuda?: string; podeLimpar?: boolean (=true) }`.
    Mesma semântica do `Chips` (`fieldset`/`legend`; várias: `button[aria-pressed]`; uma:
    `role="radiogroup"` com `role="radio"`, `aria-checked`, `tabindex` móvel e setas). "Pop" via
    animação CSS ligada ao estado marcado (sem "pop" ao desmarcar) e visto desenhado por
    `stroke-dashoffset`.
  - Uso na página: como conheceu (`cartoes`, `minimo` 220), dias (`redondos`, 7 numa linha, ≥ 44 px
    em 360 px), turnos (`cartoes`, `minimo` 96), condução `{ sim: carro, nao: a_pe }` e carona
    `{ sim: joinha, nao: nao }` (`cartoes`, `minimo` 96), talentos (`cartoes`), lado e camiseta
    (`pilulas`). Roteiro da abertura usa `ficha`, `mapa`, `agenda`, `cartao`.

- [ ] **Step 1: Write the failing test** `tests/unit/cadastro-icones.test.ts`:

```ts
it.each([...COMO_CONHECEU, ...TURNOS, ...TALENTOS].map((o) => o.chave))('%s tem ícone', (c) => {
	expect(ICONES[c]).toMatch(/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/);
});
it('ícones de apoio existem', () => {
	for (const c of ['carro', 'a_pe', 'joinha', 'nao', 'ficha', 'mapa', 'agenda', 'cartao', 'pino'])
		expect(ICONES[c], c).toBeTruthy();
});
```

- [ ] **Step 2:** `npx vitest run tests/unit/cadastro-icones.test.ts` → FAIL.
- [ ] **Step 3:** Desenhar os ícones em `icones.ts`.
- [ ] **Step 4:** `npx vitest run tests/unit/cadastro-icones.test.ts` → PASS.
- [ ] **Step 5:** Criar `Escolhas.svelte`, trocar os `Chips` da página e acrescentar ao E2E 04
      (adulto, etapas agenda e talentos) e um contexto de 360 px:

```ts
const qua = pageAdulto.getByRole('button', { name: 'Qua', exact: true });
await qua.click();
await expect(qua).toHaveAttribute('aria-pressed', 'true');
const sim = pageAdulto.getByRole('radio', { name: /Sim/ }).first();
await sim.click();
await expect(sim).toHaveAttribute('aria-checked', 'true');
await sim.press('ArrowRight');
await expect(pageAdulto.getByRole('radio', { name: /Não/ }).first()).toHaveAttribute(
	'aria-checked',
	'true'
);
// talentos
const musica = pageAdulto.getByRole('button', { name: /Música e louvor/ });
await musica.click();
await expect(musica).toHaveAttribute('aria-pressed', 'true');
// 360 px, nome longo
const ctx360 = await browser.newContext({ viewport: { width: 360, height: 740 } });
const p360 = await ctx360.newPage();
await p360.goto(caminhoPublico, { waitUntil: 'networkidle' });
await p360.getByRole('button', { name: /^Começar$/i }).click();
await p360.locator('#nome').fill('Maria Aparecida dos Santos Albuquerque Figueiredo');
await p360.locator('#nascimento').fill('1999-01-20');
await verificarSemOverflow(p360, 'cadastro-360-nome-longo');
await ctx360.close();
```

- [ ] **Step 6:** `npm run check` → 0 erros; E2E 04 → PASS.
- [ ] **Step 7:** Commit `feat(cadastro): escolhas com ícones, pop e visto desenhado`.

### Task 6: Campos, notas e revisão

**Files:**

- Modify: `src/routes/cadastro/[token]/+page.svelte`, `src/lib/cadastro/NotaEixo.svelte`

**Interfaces:**

- Consumes: `ICONES.pino`.

- [ ] **Step 1:** `p.idade` surge com "pop"; no CEP achado, o pino cai (translateY −10 px → 0) ao
      lado do texto, que continua dentro de `#cep-situacao`; `label.aceite` com caixa
      `appearance: none` e visto em SVG desenhado por `stroke-dashoffset` (o `input` continua
      visível e clicável); resumo da revisão como ficha escura com rótulos em versalete; campos com
      brilho da marca no foco (`.arena .campo input:focus-visible`, sombra estática, não animada).
- [ ] **Step 2:** `NotaEixo`: estilo da Arena, número grande, trilho sem transição (segue o dedo);
      a palavra troca por `{#key}` com esmaecer de 150 ms.
- [ ] **Step 3:** `npm run check` → 0 erros; E2E 04 → PASS.
- [ ] **Step 4:** Commit `feat(cadastro): campos, notas e revisão no cenário`.

### Task 7: Cartão ao vivo como carta de jogador

**Files:**

- Modify: `src/lib/cadastro/CartaoEagles.svelte`

**Interfaces:**

- Produces: `CartaoEagles`: `{ ficha: Ficha; compacto?: boolean; revelar?: boolean (=false) }`.
  Raiz `article.cartao`. Com `revelar`, as barras enchem de `scaleX(0)` até a nota, em cascata de
  80 ms, começando em 900 ms; sem `revelar`, seguem o dedo como hoje. Legenda "Autoavaliação".
  Sem nota geral.

- [ ] **Step 1:** Redesenhar: fundo vinho com `aguia-silhueta.svg` em marca-d'água, faixa
      "EAGLES" com `aguia-cabeca.webp` e camiseta, avatar 64 px com anel, nome, apelido,
      idade · bairro, até 3 talentos, barras FIS/BIB/MEN/MOT. Compacto continua horizontal.
- [ ] **Step 2:** `npm run check` → 0 erros; E2E 04 (inclui o 360 px) → PASS.
- [ ] **Step 3:** Commit `feat(cadastro): cartão ao vivo com cara de carta de jogador`.

### Task 8: Final — o cartão revelado

**Files:**

- Create: `src/lib/cadastro/CartaoRevelado.svelte`, `src/lib/cadastro/FichaEnviada.svelte`
- Modify: `src/routes/cadastro/[token]/+page.svelte`, `tests/e2e/04-cadastro-pelo-link.spec.ts`

**Interfaces:**

- Consumes: `CartaoEagles` (`revelar`), `BrasaoAguia`, `pena.svg`, `pena-clara.svg`.
- Produces:
  - `CartaoRevelado.svelte`: `{ ficha: Ficha; menor: boolean }`; frente `div.carta-frente`
    (contém `CartaoEagles revelar`), verso `div.carta-verso` (`BrasaoAguia`). Sequência: feixe
    0–300 ms; chega de baixo de costas e vira (`rotateY(180deg)` → 0, 700 ms, a partir de 150 ms);
    brilho atravessa uma vez em ~900 ms; 12 penas caem uma vez por trás. Inclinação até 6° só com
    `(hover: hover) and (pointer: fine)`, via `style.setProperty` em `requestAnimationFrame`.
    Menor: cartão sem Draft (o próprio `CartaoEagles` já esconde o que está vazio).
  - `FichaEnviada.svelte`: `{ ficha: Ficha; menor: boolean; onrecomecar: () => void }`. Ordem:
    `<h1>Ficha enviada!</h1>`, `CartaoRevelado`, a mensagem atual, `<h2>O que acontece agora</h2>`
    com `<ol>` (adulto: "A liderança confere sua ficha", "Você recebe o convite no WhatsApp",
    "Você entra no app e encontra seu PG"; menor: "A liderança confere sua ficha", "Ela fala com seu
    responsável", "Vocês combinam os próximos passos"), "Já tenho acesso. Entrar" (`/entrar`) e
    "Voltar ao início" (`onrecomecar`).
  - Movimento reduzido: frente visível na hora, sem feixe, brilho nem penas.

- [ ] **Step 1:** Criar os dois componentes e usar `FichaEnviada` na página.
- [ ] **Step 2:** No E2E 04: adulto, depois de "Ficha enviada!":
      `await expect(pageAdulto.locator('.carta-frente').getByText('Mariana Costa E2E')).toBeVisible();`.
      Menor: criar o contexto com `reducedMotion: 'reduce'` e conferir

```ts
await expect(pageMenor.locator('.carta-frente').getByText('Gabriel Silva Menor E2E')).toBeVisible();
const opacidade = await pageMenor
	.locator('.carta-frente')
	.evaluate((e) => getComputedStyle(e).opacity);
expect(opacidade).toBe('1');
await expect(pageMenor.getByText('Ela fala com seu responsável')).toBeVisible();
```

- [ ] **Step 3:** `npm run check` → 0 erros; E2E 04 → PASS.
- [ ] **Step 4:** Commit `feat(cadastro): revelação do cartão e próximos passos`.

### Task 9: Entrada e convite

**Files:**

- Modify: `src/lib/ui/PainelEntrada.svelte`, `src/routes/entrar/+page.svelte`,
  `src/routes/convite/[token]/+page.svelte`, `tests/e2e/04-cadastro-pelo-link.spec.ts`

**Interfaces:**

- Consumes: `Arena` (`cena="entrada"`), `BrasaoAguia`, `.cascata`, `aguia-planando.svg`.
- Produces: `PainelEntrada` envolve tudo em `Arena`; desktop ≥ 960 px: painel esquerdo com a águia
  planando (entra uma vez, ~900 ms), "Eagles" e a frase atual; direita: o formulário. No desktop,
  `header .marca` e `header .brasao` do formulário ficam ocultos (como hoje com `.marca`).
  `/entrar`: `BrasaoAguia tamanho={96}` no lugar de `Marca`, `.cascata` no conteúdo, o resto igual.
  `/convite/[token]`: `BrasaoAguia tamanho={112} abrir`, `.cascata`, o resto igual.

- [ ] **Step 1:** Implementar as três mudanças.
- [ ] **Step 2:** No E2E 04, depois do líder entrar (logo após `entrarComo`):

```ts
expect(await page.evaluate(() => document.documentElement.classList.contains('arena-ativa'))).toBe(
	false
);
await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute(
	'content',
	'#FBF7F6'
);
```

      e, depois de "Mandar convite no WhatsApp", abrir o convite:

```ts
const href = await page
	.getByRole('link', { name: /Mandar convite no WhatsApp/i })
	.getAttribute('href');
const caminhoConvite = decodeURIComponent(href!).match(/\/convite\/[A-Za-z0-9_-]+/)![0];
const ctxConvite = await browser.newContext({ viewport: { width: 390, height: 844 } });
const pc = await ctxConvite.newPage();
await pc.goto(caminhoConvite, { waitUntil: 'networkidle' });
await expect(pc.getByRole('heading', { name: /Oi, Mariana!/ })).toBeVisible();
await verificarSemOverflow(pc, 'convite-mobile');
await pc.locator('#senha').fill('uma frase longa de teste 2026');
await pc.locator('#confirmacao').fill('uma frase longa de teste 2026');
await pc.getByRole('button', { name: /Criar meu acesso/i }).click();
await pc.waitForURL(/\/inicio/);
expect(await pc.evaluate(() => document.documentElement.classList.contains('arena-ativa'))).toBe(
	false
);
await ctxConvite.close();
```

      (com `test.setTimeout(120_000)` no começo do teste).

- [ ] **Step 3:** `npm run check` → 0 erros; E2E 01, 04 e 06 → PASS; `npm run build` e
      `node deploy/peso-inicial.mjs` → abaixo de 100 KB.
- [ ] **Step 4:** Commit `feat(entrada): Arena na entrada e no convite`.

### Task 10: Documentação, verificação completa e capturas

**Files:**

- Modify: `DESIGN.md` (§1, §6, §9), `PRODUCT.md` (mapa de telas), `docs/08-cadastro-pelo-link.md`
  ("Movimento"), `docs/superpowers/specs/2026-12-04-cadastro-arena-design.md` (status)

- [ ] **Step 1:** Documentar a exceção "Arena" (telas, cor base, tema forçado), as linhas novas de
      movimento (etapas, escolhas, revelação, voo da entrada) e a arte em `static/arte/` (origem do
      recorte e da silhueta; desenhos novos e onde aparecem).
- [ ] **Step 2:** Rodar tudo: `npm run format:check && npm run check && npm test && npm run build &&
npm run build:api && node deploy/peso-inicial.mjs` → tudo verde; E2E 01–07 → PASS.
- [ ] **Step 3:** Capturas (deviceScaleFactor 2) em 360, 390 e 1440 px: abertura, uma etapa com
      escolhas, revisão, final (adulto e menor), entrada e convite; uma rodada com
      `colorScheme: 'light'`. Conferir que não há rolagem lateral e mandar ao usuário.
- [ ] **Step 4:** Commit `docs(arena): exceção de cenário, movimento e arte` e push.
