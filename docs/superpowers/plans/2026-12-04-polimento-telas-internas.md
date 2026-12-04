# Polimento das telas internas — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** levar a identidade da Arena às telas de dentro do app, sem o cenário: águias nas telas
vazias, na saudação e nas conquistas; cartões e números com o acabamento da carta de jogador;
"pop" e visto desenhado ao confirmar; o próximo encontro como ingresso; a carta no perfil.

**Architecture:** primeiro a base que todas as telas usam (tokens, `CardKpi`, `.cabecalho-tela`,
`Vazio`, `Toaster`, um `VistoDesenhado` e a classe global `.pop`), depois as telas mais usadas
(Início, Eventos, Perfil, Menu). As conquistas são um módulo pequeno (`src/lib/conquistas/`):
regras puras testadas em unidade, um estado global e um aviso montado no layout, como o `Toaster`.
A arte entra em versões pequenas (`static/arte/p/`), geradas por script a partir das originais.

**Tech Stack:** SvelteKit 2, Svelte 5 (runes), CSS, `sharp` (já dependência, só no script de
arte), Vitest (ambiente `node`), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-04-polimento-telas-internas-design.md`

## Global Constraints

- Tema claro e escuro continuam valendo; nada força fundo escuro. (A carta de jogador é escura nos
  dois temas, como no cadastro: é um objeto, não o fundo.)
- Movimento só quando a pessoa age (confirmar presença, concluir, salvar) e nas conquistas. Nada em
  loop, nada em listas de dados. Só `transform`, `opacity` e `stroke-dashoffset` animam.
- `prefers-reduced-motion: reduce`: sem pop, sem desenho do visto, sem pouso da águia; só esmaecer.
- JS inicial do Início < 100 KB comprimido (`node deploy/peso-inicial.mjs`; medido hoje: 77,8 KB).
- Imagens em WebP com `width`/`height` fixos no `<img>`; `loading="lazy"` em toda imagem que pode
  não aparecer; versões de no máximo 2× o tamanho exibido e até 30 KB cada.
- Nenhuma biblioteca nem fonte nova. Dados, regras, API e banco não mudam.
- Contraste (4,5:1 texto, 3:1 bordas de controle), foco visível e leitor de tela não pioram;
  imagem decorativa sempre com `alt=""`.
- Os E2E 01–07 seguem passando sem mudar seletor: títulos "Eventos", "Tarefas", "Financeiro";
  botões "Novo evento", "Novo lançamento", "Confirmar participação", "Editar perfil", "Salvar
  alterações", "Criar evento"; ids `#tx-tipo`, `#tx-cat`, `#tx-valor`, `#tx-desc`, `#altura`,
  `#peso`, `#lateralidade`, `#camiseta`.
- Commits terminam com as linhas de atribuição da sessão. Push só em `claude/cool-rubin-tzyvq1`.

## Review Focus

1. Tema escuro do sistema e tema escuro escolhido divergindo depois de um token novo (cores erradas
   só para parte das pessoas) → Task 2, `tokens-tema.test.ts`.
2. Encontro às 23h30 aparecendo no dia seguinte no bloco de data (data calculada em UTC) → Task 7,
   `bloco-data.test.ts`, caso "23h30 ainda é dia 9".
3. `localStorage` bloqueado ou cheio (navegação privada): a conquista some em silêncio e a ação da
   pessoa (presença, perfil) termina normalmente → Task 5, `reivindicar` com armazenamento que
   lança erro.
4. Sessão sem token, token vencido ou corrompido: nenhuma conquista e nenhum erro → Task 5,
   `pessoaDoToken`.
5. "Não vou" ou "Talvez" nunca celebram presença, e confirmar de novo não repete a conquista →
   Task 5, E2E "presença".

---

### Task 1: Versões leves das águias

**Files:**

- Create: `src/lib/ui/arte.ts`
- Create: `deploy/arte-pequena.mjs`
- Create: `static/arte/p/aguia-asas-abertas-240.webp`, `static/arte/p/aguia-mergulho-160.webp`,
  `static/arte/p/aguia-com-estrela-176.webp` (saída do script, versionadas)
- Test: `tests/unit/arte-pequena.test.ts`

**Interfaces:**

- Produces: `ARTE` em `src/lib/ui/arte.ts`, tamanhos de exibição em px (o arquivo tem o dobro):

```ts
export const ARTE = {
	asas: { src: '/arte/p/aguia-asas-abertas-240.webp', largura: 120, altura: 75 },
	mergulho: { src: '/arte/p/aguia-mergulho-160.webp', largura: 80, altura: 84 },
	estrela: { src: '/arte/p/aguia-com-estrela-176.webp', largura: 88, altura: 83 }
} as const;
export type NomeArte = keyof typeof ARTE;
```

- [ ] **Step 1: Write the failing test** `tests/unit/arte-pequena.test.ts`

```ts
for (const [nome, a] of Object.entries(ARTE)) {
	it(`${nome}: 2× o tamanho exibido, com transparência, até 30 KB`, async () => {
		const arquivo = join('static', a.src);
		expect(statSync(arquivo).size).toBeLessThanOrEqual(30 * 1024);
		const meta = await sharp(arquivo).metadata();
		expect(meta.format).toBe('webp');
		expect(meta.width).toBe(a.largura * 2);
		expect(Math.abs(meta.height! - a.altura * 2)).toBeLessThanOrEqual(1);
		expect(meta.hasAlpha).toBe(true);
	});
}
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/arte-pequena.test.ts`
Expected: FAIL (`src/lib/ui/arte.ts` não existe)

- [ ] **Step 3: Create `arte.ts` and `deploy/arte-pequena.mjs`**

O script lê `static/arte/{aguia-asas-abertas,aguia-mergulho,aguia-com-estrela}.webp`, reduz para
as larguras 240, 160 e 176 (`resize({ width })`, proporção mantida) e grava WebP
(`quality: 80, alphaQuality: 90, effort: 6`) em `static/arte/p/<nome>-<largura>.webp`. Rodar
`node deploy/arte-pequena.mjs`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/arte-pequena.test.ts`
Expected: PASS (3 testes)

- [ ] **Step 5: Commit** `feat(arte): versões leves das águias para as telas internas`

---

### Task 2: Base — realce de cartão, números alinhados e cabeçalho de tela

**Files:**

- Modify: `src/lib/styles/tokens.css` (`:root`, bloco `@media (prefers-color-scheme: dark)` e
  `.tema-escuro`)
- Modify: `src/lib/ui/CardKpi.svelte`
- Modify: `src/lib/styles/app.css` (`.cabecalho-tela`, perto da linha 557)
- Modify (cabeçalhos): `src/routes/financeiro/+page.svelte:526`, `src/routes/perfil/+page.svelte:327`,
  `src/routes/notificacoes/+page.svelte:432`, `src/routes/responsabilidades/+page.svelte:426`,
  `src/routes/eventos/+page.svelte:381`
- Test: `tests/unit/tokens-tema.test.ts`

**Interfaces:**

- Produces: token `--realce-cartao` (claro: `inset 0 1px 0 rgb(255 255 255 / 0.7)`; os dois
  escuros: `inset 0 1px 0 rgb(244 238 238 / 0.06)`). Padrão de cabeçalho:
  `<header class="cabecalho-tela"><h1>…</h1><p class="sub">…</p><div class="acoes">…</div></header>`
  (`.acoes` opcional).

- [ ] **Step 1: Write the failing test** `tests/unit/tokens-tema.test.ts`

```ts
const css = readFileSync('src/lib/styles/tokens.css', 'utf8');
const iSistema = css.indexOf('@media (prefers-color-scheme: dark)');
const iEscolhido = css.indexOf('.tema-escuro {');
const nomes = (t: string) => new Set(t.match(/--[\w-]+(?=\s*:)/g));
const claro = nomes(css.slice(0, iSistema));
const sistema = nomes(css.slice(iSistema, iEscolhido));
const escolhido = nomes(css.slice(iEscolhido));

it('escuro do sistema e escuro escolhido definem as mesmas variáveis', () => {
	expect([...sistema].sort()).toEqual([...escolhido].sort());
});
it('todo token do escuro existe no claro', () => {
	expect([...sistema].filter((n) => !claro.has(n))).toEqual([]);
});
it('o realce de cartão existe nos três temas', () => {
	for (const tema of [claro, sistema, escolhido]) expect(tema.has('--realce-cartao')).toBe(true);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/tokens-tema.test.ts`
Expected: FAIL só em "o realce de cartão existe nos três temas" (os outros dois já passam hoje)

- [ ] **Step 3: Add `--realce-cartao` to the three blocks**

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/tokens-tema.test.ts`
Expected: PASS (3 testes)

- [ ] **Step 5: `CardKpi`** — raio `var(--raio-lg)`; `box-shadow: var(--realce-cartao)` (no
      `.destaque` e no hover: `var(--realce-cartao), var(--sombra-1)`); `.valor` com
      `font-variant-numeric: tabular-nums`.

- [ ] **Step 6: `.cabecalho-tela` em `app.css`** — `.acoes`: flex, wrap, `gap: var(--esp-2)`,
      `align-items: center`. A partir de 720px: `h1` em `var(--texto-3xl)` com
      `letter-spacing: -0.03em`; com `.acoes` (`:has(> .acoes)`), grade
      `minmax(0, 1fr) auto` com `column-gap: var(--esp-4)`: os outros filhos na coluna 1, `.acoes` na
      coluna 2 ocupando as duas linhas, centrada na vertical. No celular continua empilhado.

- [ ] **Step 7: Os cinco cabeçalhos passam ao padrão** — Financeiro, Perfil e Responsabilidades:
      só a classe. Notificações: o `div` interno sai, as ações atuais do cabeçalho vão para `.acoes`.
      Eventos: o `.cabecalho-topo` sai, "Novo evento" e "Tipos de evento" vão para `.acoes`; o CSS
      local que fica sem uso sai junto.

- [ ] **Step 8: Verify**

Run: `npm run check` → 0 erros. Run:
`CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test tests/e2e/01-auth-e-navegacao.spec.ts tests/e2e/02-eventos-tarefas-financeiro.spec.ts --trace off --reporter=line`
Expected: 3 passed. Captura de `/eventos` e `/financeiro` em 390 e 1440 px: ações à direita no
desktop, empilhadas no celular.

- [ ] **Step 9: Commit** `feat(ui): realce de cartão, números alinhados e cabeçalho de tela padrão`

---

### Task 3: Tela vazia com águia

**Files:**

- Modify: `src/lib/ui/Vazio.svelte`
- Modify: as telas da tabela abaixo
- Test: `tests/e2e/08-telas-internas.spec.ts` (novo)

**Interfaces:**

- Consumes: `ARTE` (Task 1).
- Produces: `Vazio` aceita `aguia?: 'asas' | 'mergulho'`. Com ela, um
  `<img class="aguia" src={ARTE[aguia].src} alt="" width={ARTE[aguia].largura}
height={ARTE[aguia].altura} loading="lazy" decoding="async">` toma o lugar do `.selo-icone`; sem
  ela, nada muda.

Qual águia em cada tela (decisão de quem constrói; o resto fica com o ícone: erros, buscas,
filtros, "Acesso restrito", admin):

| Águia                       | Onde                                                                                                                                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mergulho` ("comece agora") | `eventos:447`, `pessoas:677`, `grupos:128`, `grupos/[id]:313`, `eventos/tipos:252`, `draft:1018`, `comunicacao:667`, `responsabilidades:482` e `:710`, `financeiro:847` só sem filtro (`temFiltroAtivo`) |
| `asas` ("nada por aqui")    | `tarefas:241` só com `filtro === 'aberta'`, `notificacoes:533` só sem busca e com `filtroTipo === 'todos'`, `aniversariantes:256`, `responsabilidades:448`, `lideranca:459`, `assistente:573`            |

- [ ] **Step 1: Write the failing test** — em `08-telas-internas.spec.ts`, teste
      `telas vazias mostram a águia`: entra como `ana@eagles.local` em 360×780; intercepta só o `GET`
      cujo `pathname` é `/api/eventos` → `{ eventos: [] }` e o `GET` de `/api/tarefas` →
      `{ tarefas: [] }`.

```ts
await page.goto('/eventos', { waitUntil: 'networkidle' });
const mergulho = page.locator('.vazio-ui img[src$="aguia-mergulho-160.webp"]');
await expect(mergulho).toBeVisible();
await expect(mergulho).toHaveAttribute('loading', 'lazy');
await verificarSemOverflow(page, 'eventos-vazio-360');
await page.goto('/tarefas', { waitUntil: 'networkidle' });
await expect(page.locator('.vazio-ui img[src$="aguia-asas-abertas-240.webp"]')).toBeVisible();
```

Encerra com as mesmas checagens de `monitorarErros` do E2E 02.

- [ ] **Step 2: Run it to verify it fails**

Run: `CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test tests/e2e/08-telas-internas.spec.ts --trace off --reporter=line`
Expected: FAIL esperando a imagem do mergulho

- [ ] **Step 3: Implement** — `Vazio` com a prop; a águia sem fundo nem círculo, centrada, com
      `margin-bottom: var(--esp-1)`; aplicar a tabela.

- [ ] **Step 4: Run the test to verify it passes** — mesmo comando. Expected: 1 passed

- [ ] **Step 5: Commit** `feat(ui): águia nas telas vazias`

---

### Task 4: Visto desenhado e "pop" nas confirmações

**Files:**

- Create: `src/lib/ui/VistoDesenhado.svelte`
- Modify: `src/lib/styles/app.css` (junto de `@keyframes surgir`)
- Modify: `src/lib/ui/Toaster.svelte`
- Modify: `src/routes/eventos/[id]/+page.svelte` (`fazerInscricao`, perto da linha 646; bloco
  `.rsvp-confirmado`, perto da linha 1021)
- Test: `tests/e2e/08-telas-internas.spec.ts`

**Interfaces:**

- Produces: `VistoDesenhado` (`{ tamanho?: number }`, padrão 22): `<span class="visto-desenhado"
aria-hidden="true">` com círculo em `--cor-sucesso` e o visto branco
  (`d="M6 10.5l2.6 2.6L14 7.8"`, `viewBox="0 0 20 20"`), que se desenha ao montar
  (`stroke-dasharray: 14`, de `stroke-dashoffset: 14` a `0`, 280 ms, `--ease-saida`, atraso
  80 ms). Classe global `.pop` (uma vez, 260 ms, `--ease-saida`; escala 0,96 → 1,03 → 1).
- Produces (para a Task 5): em `eventos/[id]`, o estado `recemConfirmada` (verdadeiro só depois de
  salvar a resposta nesta visita; volta a falso ao tocar "Alterar resposta").

- [ ] **Step 1: Write the failing tests** — no spec 08, três auxiliares:
      `daquiADias(dias: number, hora: number, minuto: number): Date` (data local, N dias à frente);
      `criarEvento(page, titulo, quando: Date): Promise<void>` com os seletores do E2E 02
      (`input[placeholder*="PG de quinta-feira"]`, primeiro `input[type="datetime-local"]` com o
      valor local `AAAA-MM-DDTHH:MM`, botão "Criar evento", espera a URL `/eventos/<uuid>`); e
      `responder(page, rotulo: string)`: clica em `label.opcao-label` com o texto exato e no botão
      `Confirmar participação|Atualizar participação`.

Teste `confirmar presença: pop e visto`:

```ts
await criarEvento(page, 'Encontro do visto (E2E)', daquiADias(10, 19, 30));
await responder(page, 'Confirmado');
await expect(page.locator('.rsvp-confirmado.pop')).toBeVisible();
await expect(page.locator('.rsvp-confirmado .visto-desenhado')).toBeVisible();
```

Teste `movimento reduzido: sem pop nem desenho` (contexto com `reducedMotion: 'reduce'`): o mesmo
fluxo e então

```ts
const animacao = (seletor: string) =>
	page
		.locator(seletor)
		.first()
		.evaluate((el) => getComputedStyle(el).animationName);
expect(await animacao('.rsvp-confirmado')).toBe('none');
expect(await animacao('.visto-desenhado path')).toBe('none');
```

- [ ] **Step 2: Run them to verify they fail** — comando do spec 08. Expected: os dois novos
      falham procurando `.rsvp-confirmado.pop`

- [ ] **Step 3: Implement** — `VistoDesenhado`, `.pop` + `@keyframes pop` em `app.css` (com
      `animation: none` em movimento reduzido), o ícone de sucesso do `Toaster` desenhando o visto do
      mesmo jeito (cobre "concluir tarefa" e "salvar", que já avisam por toast), e o bloco
      `.rsvp-confirmado` com `class:pop={recemConfirmada}` e o `VistoDesenhado` antes de "Sua resposta"
      quando `recemConfirmada`.

- [ ] **Step 4: Run the tests to verify they pass** — Expected: 3 passed no spec 08

- [ ] **Step 5: Commit** `feat(ui): pop e visto desenhado ao confirmar e salvar`

---

### Task 5: Conquistas

**Files:**

- Create: `src/lib/conquistas/regras.ts`
- Create: `src/lib/conquistas/conquista.svelte.ts`
- Create: `src/lib/conquistas/Conquista.svelte`
- Modify: `src/routes/+layout.svelte:80` (montar depois do `<Toaster />`)
- Modify: `src/routes/inicio/+page.svelte`, `src/routes/eventos/[id]/+page.svelte`,
  `src/routes/perfil/+page.svelte` (`salvarPerfil`, perto da linha 229)
- Test: `tests/unit/conquistas.test.ts`, `tests/e2e/08-telas-internas.spec.ts`

**Interfaces:**

- Consumes: `ARTE.estrela` (Task 1); `.pop` e `recemConfirmada` (Task 4); `opcaoConfirma` de
  `$shared/rsvp`; `AtributosPessoa` de `$shared/atributos`.
- Produces, em `regras.ts`:
  - `type ChaveConquista = 'primeiros-passos' | 'presenca' | 'ficha-draft'`
  - `CONQUISTAS: Record<ChaveConquista, { titulo: string; texto: string }>`, texto fixo:
    - `primeiros-passos`: "Primeiros passos completos" / "Os Eagles estão prontos para voar. Agora
      é viver os encontros."
    - `presenca`: "Presença confirmada" / "Você confirmou presença pelo app. Nos vemos lá!"
    - `ficha-draft`: "Ficha do Draft completa" / "Altura, peso, lado dominante e camiseta: a
      liderança já pode contar com você nos times."
  - `pessoaDoToken(token: string | null | undefined): string | null` — o `personId` do meio do
    JWT (base64url); qualquer outra coisa dá `null`, nunca lança. Só serve para separar as
    conquistas por pessoa no aparelho; o servidor nunca confia nisso.
  - `reivindicar(armazenamento: Pick<Storage, 'getItem' | 'setItem'>, personId: string | null,
chave: ChaveConquista): boolean` — chave `eagles:conquista:<personId>:<chave>`; verdadeiro só
    na primeira vez (e marca); `null` ou armazenamento que lança → falso.
  - `fichaDraftCompleta(a: Pick<AtributosPessoa, 'alturaCm' | 'pesoKg' | 'lateralidade' |
'tamanhoCamiseta'> | null | undefined): boolean` — os quatro preenchidos.
- Produces, em `conquista.svelte.ts`: `conquista` com `atual: ChaveConquista | null` (leitura),
  `celebrar(chave)` (no servidor não faz nada; lê `eagles_token` do `localStorage` e só mostra se
  `reivindicar` deixar) e `fechar()`.

- [ ] **Step 1: Write the failing unit tests** `tests/unit/conquistas.test.ts`

```ts
const jwt = (payload: object) =>
	`cab.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.ass`;
it('lê o personId do token', () => {
	expect(pessoaDoToken(jwt({ personId: 'p-1', email: 'x@y' }))).toBe('p-1');
	for (const ruim of [null, undefined, '', 'abc', 'a.%%%.c', jwt({}), jwt({ personId: 7 })])
		expect(pessoaDoToken(ruim)).toBeNull();
});
it('cada conquista vale uma vez por pessoa', () => {
	const mem = memoria(); // Map por trás de getItem/setItem
	expect(reivindicar(mem, 'p-1', 'presenca')).toBe(true);
	expect(reivindicar(mem, 'p-1', 'presenca')).toBe(false);
	expect(reivindicar(mem, 'p-2', 'presenca')).toBe(true);
	expect(reivindicar(mem, 'p-1', 'ficha-draft')).toBe(true);
	expect(reivindicar(mem, null, 'presenca')).toBe(false);
});
it('armazenamento bloqueado: sem conquista e sem erro', () => {
	const bloqueado = {
		getItem: () => {
			throw new Error('x');
		},
		setItem: () => {
			throw new Error('x');
		}
	};
	expect(reivindicar(bloqueado, 'p-1', 'presenca')).toBe(false);
});
it('ficha do Draft completa só com os quatro campos', () => {
	const cheia = {
		alturaCm: 178,
		pesoKg: 72.5,
		lateralidade: 'destro',
		tamanhoCamiseta: 'M'
	} as const;
	expect(fichaDraftCompleta(cheia)).toBe(true);
	for (const campo of Object.keys(cheia))
		expect(fichaDraftCompleta({ ...cheia, [campo]: null })).toBe(false);
	expect(fichaDraftCompleta(null)).toBe(false);
	expect(fichaDraftCompleta(undefined)).toBe(false);
});
it('textos das conquistas', () => {
	expect(CONQUISTAS.presenca.titulo).toBe('Presença confirmada');
	expect(CONQUISTAS['primeiros-passos'].titulo).toBe('Primeiros passos completos');
	expect(CONQUISTAS['ficha-draft'].titulo).toBe('Ficha do Draft completa');
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run tests/unit/conquistas.test.ts`
Expected: FAIL (módulo não existe)

- [ ] **Step 3: Implement `regras.ts`**

- [ ] **Step 4: Run the unit tests to verify they pass** — Expected: PASS (5 testes)

- [ ] **Step 5: Write the failing E2E tests** (spec 08)
  - `presença: "Não vou" não celebra; confirmar celebra uma vez` — cria evento; `responder('Não vou')`;
    espera o toast "Participação registrada." e `getByText('Presença confirmada')` com contagem 0;
    "Alterar resposta" → `responder('Confirmado')` → `.conquista` com "Presença confirmada"
    visível; fecha pelo botão "Fechar conquista"; "Alterar resposta" → `responder('Talvez')` → "Alterar
    resposta" → `responder('Confirmado')` → contagem 0 depois do toast.
  - `primeiros passos: conquista uma vez` — cria um evento (garante o passo "Marcar o primeiro PG
    ou encontro"); `/inicio` → "Primeiros passos completos" visível; recarrega; com o `h1` da
    tela visível, contagem 0.
  - `ficha do Draft: conquista ao completar` — `/perfil` → "Editar perfil" → limpa `#altura` e
    `#peso`, `#lateralidade` e `#camiseta` em `''` → "Salvar alterações" → toast "Perfil
    atualizado." e contagem 0 de "Ficha do Draft completa"; "Editar perfil" → `#altura` 178,
    `#peso` 72,5, `#lateralidade` `destro`, `#camiseta` `M` → salvar → "Ficha do Draft completa"
    visível.
  - No teste de movimento reduzido da Task 4: `expect(await animacao('.conquista')).toBe('none')`.

- [ ] **Step 6: Run them to verify they fail** — Expected: os três novos falham esperando o texto
      da conquista; o de movimento reduzido falha em `.conquista`

- [ ] **Step 7: Implement the state, the notice and the triggers**
  - `Conquista.svelte`: `<div class="conquistas" role="status" aria-live="polite">` sempre montado
    (o leitor de tela anuncia o que entra); com `conquista.atual`, o cartão `.conquista` com a
    águia de `ARTE.estrela` (sem `lazy`: só existe quando aparece; `decoding="async"`), o rótulo
    "Conquista", título, texto e o botão `aria-label="Fechar conquista"` (o do toast é "Fechar
    aviso"). Fecha sozinho em 6 s.
    Posição fixa, `top: calc(env(safe-area-inset-top, 0px) + 64px)` (abaixo da barra do topo),
    centrado com `left`/`right` `var(--esp-4)` e `max-width: 420px` no celular; a partir de 960px
    à direita (`right: var(--esp-5)`, `width: 360px`); `z-index: 85` (os toasts usam 80).
    Entrada: o cartão com `pop`; a águia pousa (de `translateY(-12px) scale(1.06)` a nada,
    600 ms). Movimento reduzido: só esmaece.
  - Início: `$effect` — com `passos.length > 0 && !faltaAlgumPasso`,
    `conquista.celebrar('primeiros-passos')`.
  - `eventos/[id]`, no sucesso de `fazerInscricao` e antes de recarregar o evento: a opção
    escolhida em `evento.rsvpOptions`; se `opcaoConfirma(opcao)`, `conquista.celebrar('presenca')`.
  - Perfil, em `salvarPerfil`: `const antes = fichaDraftCompleta(perfil?.atributos)` antes do
    `PUT`; depois de `carregarPerfil(true)`, se `!antes && fichaDraftCompleta(perfil?.atributos)`,
    `conquista.celebrar('ficha-draft')`.

- [ ] **Step 8: Run all of spec 08 and E2E 01–07**

Run: `CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test --trace off --reporter=line`
Expected: todos passam (o aviso some sozinho e não pode travar cliques dos outros specs)

- [ ] **Step 9: Commit** `feat(ui): conquistas com a águia da estrela`

---

### Task 6: Saudação com a águia (Início e Menu)

**Files:**

- Modify: `src/lib/ui/nav/Saudacao.svelte`
- Modify: `src/routes/inicio/+page.svelte` (`header.saudacao`, perto da linha 285; `hoje`, linha 160)
- Modify: `src/routes/menu/+page.svelte`
- Test: `tests/e2e/08-telas-internas.spec.ts`

**Interfaces:**

- Produces: `Saudacao` ganha `comoTitulo?: boolean` (padrão `false`): com ela, a linha do
  cumprimento é `<h1 class="ola">`; sem ela, `<p class="ola">` como hoje.

- [ ] **Step 1: Write the failing test** `saudação com a águia no Início e no Menu`:

```ts
await page.goto('/inicio', { waitUntil: 'networkidle' });
const saudacao = page.locator('section.saudacao');
await expect(saudacao.getByRole('heading', { level: 1 })).toHaveText(
	/(Bom dia|Boa tarde|Boa noite), Ana/
);
await expect(saudacao.locator('img.marca')).toHaveCount(1);
await verificarSemOverflow(page, 'inicio-saudacao-360');
await page.goto('/menu', { waitUntil: 'networkidle' });
await expect(page.getByRole('region', { name: 'Saudação' })).toContainText('Ana');
```

- [ ] **Step 2: Run it to verify it fails** — Expected: FAIL (não há `section.saudacao` no Início)

- [ ] **Step 3: Implement**
  - `Saudacao`: o SVG das três penas sai; entra `<img class="marca" src="/arte/aguia-marca-dagua.svg"
alt="" width="742" height="779" decoding="async">` no canto inferior direito, 128px de
    largura, `opacity: 0.18`, atrás do texto (`z-index: -1`), cortada pela borda
    (`right: -16px; bottom: -28px`).
  - Início: o `header.saudacao` vira `<Saudacao nome={inicio?.nome ?? ''} comoTitulo />`, sem
    `proximoEvento` (o ingresso da Task 7 já mostra o encontro); `hoje` e o CSS de `.saudacao` e
    `.hoje` saem.
  - `/menu`: `MapaModulos` recebe `nome={sessao.dados?.nome ?? null}` e
    `proximoEvento={sessao.dados?.proximoEvento ?? null}`.

- [ ] **Step 4: Run spec 08 and E2E 06** — Expected: todos passam

- [ ] **Step 5: Commit** `feat(ui): saudação com a águia no Início e no Menu`

---

### Task 7: Ingresso — a data em bloco (Início e Eventos)

**Files:**

- Create: `src/lib/ui/bloco-data.ts`
- Create: `src/lib/ui/BlocoData.svelte`
- Modify: `src/routes/eventos/+page.svelte` (snippet `cartaoEvento`, linha 319, e o CSS de
  `.evento-icone`, linha 1065)
- Modify: `src/routes/inicio/+page.svelte` (`section.destaque` do próximo encontro)
- Test: `tests/unit/bloco-data.test.ts`, `tests/e2e/08-telas-internas.spec.ts`

**Interfaces:**

- Consumes: `--realce-cartao` (Task 2).
- Produces:
  - `type PartesData = { semana: string; dia: string; mes: string }` e
    `partesDaData(iso: string, timeZone?: string): PartesData | null` — `Intl` em pt-BR, sem o
    ponto das abreviações, maiúsculas; dia com dois dígitos; data inválida → `null`. Sem
    `timeZone`, o fuso do aparelho (como o resto das datas do app).
  - `BlocoData` (`{ iso: string; cor?: string; compacto?: boolean }`): `<span class="bloco-data"
aria-hidden="true">` com `.semana`, `.dia` (Archivo 800, `--texto-xl`, tabular) e `.mes`;
    52px de largura (compacto: 42px); fundo, borda e texto misturados de `--cor` (padrão
    `var(--cor-marca)`) como o `.evento-icone` de hoje. A data por extenso continua no texto do
    cartão, para o leitor de tela.

- [ ] **Step 1: Write the failing unit test** `tests/unit/bloco-data.test.ts`

```ts
const SP = 'America/Sao_Paulo';
it('quarta, 9 de dezembro', () => {
	expect(partesDaData('2026-12-09T22:30:00.000Z', SP)).toEqual({
		semana: 'QUA',
		dia: '09',
		mes: 'DEZ'
	});
});
it('23h30 ainda é dia 9 no fuso do encontro', () => {
	expect(partesDaData('2026-12-10T02:30:00.000Z', SP)).toEqual({
		semana: 'QUA',
		dia: '09',
		mes: 'DEZ'
	});
});
it('segunda, 1º de março', () => {
	expect(partesDaData('2027-03-01T13:00:00.000Z', SP)).toEqual({
		semana: 'SEG',
		dia: '01',
		mes: 'MAR'
	});
});
it('data inválida', () => {
	expect(partesDaData('não é data')).toBeNull();
});
```

- [ ] **Step 2: Run it to verify it fails** — `npx vitest run tests/unit/bloco-data.test.ts` →
      FAIL (módulo não existe)

- [ ] **Step 3: Implement `bloco-data.ts`** — Run again → PASS (4 testes)

- [ ] **Step 4: Write the failing E2E test** `ingresso: data em bloco no Início e nos Eventos`:
      cria "Ingresso do PG (E2E)" para `daquiADias(12, 19, 30)`;

```ts
const dia = String(quando.getDate()).padStart(2, '0');
await page.goto('/eventos', { waitUntil: 'networkidle' });
const item = page.locator('.evento-item', { hasText: 'Ingresso do PG (E2E)' });
await expect(item.locator('.bloco-data .dia')).toHaveText(dia);
await page.goto('/inicio', { waitUntil: 'networkidle' });
await expect(page.locator('.destaque .bloco-data .dia')).toHaveText(/^\d{2}$/);
await expect(page.locator('.destaque .bloco-data .mes')).toHaveText(/^[A-Z]{3}$/);
await expect(page.getByRole('link', { name: 'Confirmar presença' })).toBeVisible();
```

(O Início mostra o encontro mais próximo, que pode ser de outro spec; por isso só o formato.)

- [ ] **Step 5: Run it to verify it fails** — Expected: FAIL em `.bloco-data`

- [ ] **Step 6: Implement**
  - Eventos: o `.evento-icone` vira `BlocoData` (`cor` do tipo do evento); o snippet ganha um
    segundo parâmetro `compacto = false`, passado `true` na semana (`.dia-semana`). O `.evento-item`
    ganha a classe `ingresso`: raio `--raio-lg`, `box-shadow: var(--realce-cartao)`, e a borda
    picotada entre o bloco e o texto (linha tracejada de 1,5px em `--cor-linha` e dois recortes
    de 12px em `--cor-fundo`, em cima e embaixo da linha). Toque e hover como hoje.
  - Início: o próximo encontro vira o mesmo ingresso — `BlocoData` à esquerda; tipo, título, hora
    e local à direita; "Confirmar presença" (mesmo link) embaixo, largura cheia.

- [ ] **Step 7: Run spec 08 and E2E 02 and 05** — Expected: todos passam; capturas de `/eventos`
      (lista e semana) e `/inicio` em 360 e 1440 px, claro e escuro

- [ ] **Step 8: Commit** `feat(ui): ingresso com a data em bloco no Início e nos Eventos`

---

### Task 8: Perfil com a carta de jogador

**Files:**

- Create: `src/lib/cadastro/ficha-do-perfil.ts`
- Modify: `src/lib/cadastro/CartaoEagles.svelte`
- Modify: `src/routes/perfil/+page.svelte` (`.cabecalho-perfil`, perto da linha 517)
- Test: `tests/unit/ficha-do-perfil.test.ts`, `tests/e2e/08-telas-internas.spec.ts`

**Interfaces:**

- Consumes: `Ficha`, `FICHA_VAZIA`, `ehMenor` de `src/lib/cadastro/estado.ts`; `Perfil` de
  `$lib/api`.
- Produces:
  - `fichaDoPerfil(perfil: Pick<Perfil, 'nome' | 'dataNascimento' | 'perfil' | 'atributos'>): Ficha`
    — parte de `FICHA_VAZIA`: `nome`; `apelido` (ou `''`); `nascimento` = primeiros 10 caracteres
    de `perfil.perfil?.dataNascimento ?? perfil.dataNascimento` (ou `''`); `fotoUrl`; `alturaCm`
    em texto; `pesoKg` em pt-BR (`72.5` → `'72,5'`); `lateralidade`; `tamanhoCamiseta`;
    `pontosFortes`; `auto` = as quatro notas de `atributos.autoavaliacao` (sem ela, todas `null`).
    Talentos e região não vêm na API do perfil: a carta mostra o que existe.
  - `CartaoEagles` ganha `contexto?: 'cadastro' | 'perfil'` (padrão `'cadastro'`). Em `'perfil'`:
    `aria-label="Seu cartão Eagles"`; nada surge animado (classe `parado`); sem autoavaliação, o
    bloco dos eixos some (a nota oficial já aparece logo abaixo, no "Perfil de atributos"); com
    ela, a legenda é "Autoavaliação do cadastro. A nota oficial fica no Draft."; a frase "Que bom
    ter você aqui…" nunca aparece.

- [ ] **Step 1: Write the failing unit test** `tests/unit/ficha-do-perfil.test.ts`

```ts
it('leva o perfil para a carta', () => {
	expect(fichaDoPerfil(perfilCompleto)).toMatchObject({
		nome: 'Ana Beatriz Nogueira',
		apelido: 'Bia',
		nascimento: '2001-05-20',
		fotoUrl: '/api/arquivos/foto.webp',
		alturaCm: '178',
		pesoKg: '72,5',
		lateralidade: 'destro',
		tamanhoCamiseta: 'M',
		auto: { fisico: 7, biblico: 9, mental: 8, coordenacaoMotora: 6 }
	});
});
it('perfil vazio vira carta vazia', () => {
	const f = fichaDoPerfil({ nome: 'Rui', dataNascimento: null, perfil: null });
	expect(f).toMatchObject({
		nome: 'Rui',
		apelido: '',
		nascimento: '',
		fotoUrl: null,
		alturaCm: ''
	});
	expect(Object.values(f.auto)).toEqual([null, null, null, null]);
});
it('data com hora vira só a data', () => {
	expect(
		fichaDoPerfil({
			...perfilCompleto,
			perfil: { ...perfilCompleto.perfil!, dataNascimento: '2001-05-20T00:00:00.000Z' }
		}).nascimento
	).toBe('2001-05-20');
});
it('menor de 18 continua menor na carta', () => {
	const menor = fichaDoPerfil({ nome: 'Leo', dataNascimento: '2010-03-02', perfil: null });
	expect(ehMenor(menor, new Date('2026-12-04T12:00:00'))).toBe(true);
});
```

(`perfilCompleto` montado no teste com os valores acima, `atributos` a partir de `ATRIBUTOS_VAZIOS`.)

- [ ] **Step 2: Run it to verify it fails** — `npx vitest run tests/unit/ficha-do-perfil.test.ts`
      → FAIL (módulo não existe)

- [ ] **Step 3: Implement `fichaDoPerfil`** — Run again → PASS (4 testes)

- [ ] **Step 4: Write the failing E2E test** `perfil mostra a carta de jogador` (360×780):

```ts
await page.goto('/perfil', { waitUntil: 'networkidle' });
const carta = page.getByRole('article', { name: 'Seu cartão Eagles' });
await expect(carta).toContainText('Ana Beatriz');
await expect(page.getByText('Que bom ter você aqui')).toHaveCount(0);
await verificarSemOverflow(page, 'perfil-carta-360');
```

- [ ] **Step 5: Run it to verify it fails** — Expected: FAIL (não há a carta)

- [ ] **Step 6: Implement** — `CartaoEagles` com `contexto`; no Perfil,
      `const fichaCarta = $derived(perfil ? fichaDoPerfil(perfil) : null)` e o `.cabecalho-perfil`
      vira a carta (`ficha={fichaCarta}`, `contexto="perfil"`, `semDraft={ehMenor(fichaCarta)}`) com o
      selo de situação logo abaixo; no celular a carta centrada; a partir de 720px, carta à esquerda
      (até 340px) e os dados (`dl.dados`) à direita.

- [ ] **Step 7: Run spec 08** — Expected: todos passam

- [ ] **Step 8: Commit** `feat(perfil): a carta de jogador do cadastro no topo do perfil`

---

### Task 9: Verificação final

**Files:**

- Modify: `docs/superpowers/specs/2026-12-04-polimento-telas-internas-design.md` (status:
  aprovado em 04/12/2026; implementado)

- [ ] **Step 1: Full checks**

Run, nesta ordem: `npx prettier --check . '!.superpowers/**'`, `npm run check`, `npm test`,
`npm run build`, `npm run build:api`, `node deploy/peso-inicial.mjs`.
Expected: tudo verde; peso < 100 KB (anotar o número).

- [ ] **Step 2: E2E 01–08**

Run: `CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test --trace off --reporter=line`
Expected: todos passam

- [ ] **Step 3: Capturas** — Início, Eventos, Perfil, Menu, Tarefas vazia e Financeiro em 360, 390
      e 1440 px, claro e escuro, e uma rodada com movimento reduzido. Conferir: nada estoura a
      largura, a águia não cobre texto, o aviso de conquista não cobre a barra do topo, contraste do
      texto sobre a saudação vermelha.

- [ ] **Step 4: Commit and push** `docs: polimento das telas internas implementado`; push em
      `claude/cool-rubin-tzyvq1`
