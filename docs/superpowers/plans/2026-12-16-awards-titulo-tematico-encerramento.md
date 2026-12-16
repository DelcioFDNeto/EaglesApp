# Eagles Awards: título temático e encerramento animado — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** cada categoria do Eagles Awards ganha um título temático opcional, mostrado na cerimônia e nos cards, e a cerimônia ganha um encerramento animado (águia que volta e pousa, fogos dourados, despedida e mensagem da equipe), créditos com cada categoria e quem venceu, e um rodapé nas telas, tudo configurável na aba nova "Encerramento" do estúdio visual.

**Architecture:** `award_category.themed_title` viaja como `tituloTematico` pela API, pelo rascunho local e pelas telas. Os textos da noite são o grupo novo `encerramento` da configuração visual da equipe (`setting` `hall.visual`), editados numa aba do `EstudioVisual`. A sequência ganha a etapa `creditos` depois do `encerramento`. As regras novas ficam em módulos puros testáveis (`textos.ts`, `encerramento.ts`, `colunasDaGrade` em `palco.ts`). A cena dos créditos é um componente próprio (`CreditosCerimonia.svelte`), para não inchar o `CenaEtapa.svelte` (2,7 mil linhas).

**Tech Stack:** SvelteKit 2 (Svelte 5 runes), TypeScript, zod, Drizzle/Postgres (PGlite nos testes), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-awards-titulo-tematico-encerramento-design.md`

## Global Constraints

- **Textos do cadastro:**
  - rótulo `Título temático (opcional)`;
  - ajuda `Aparece acima do nome na cerimônia e nos resultados, como título de filme ou episódio.`;
  - até 60 caracteres, com a mensagem `Use no máximo 60 caracteres.`
- **Textos do estúdio:**
  - aba `Encerramento`, logo depois de `Intro`;
  - campo `Despedida`: até 60 caracteres, placeholder `Fim da premiação`;
  - campo `Mensagem`: textarea de até 200 caracteres;
  - campo `Rodapé das telas`: até 80 caracteres, com a ajuda `Aparece embaixo, nas telas das categorias. Em branco, sem rodapé.`;
  - caixa `Rolar os créditos no fim, com cada categoria e quem venceu`.
- **Textos da cerimônia:**
  - botão `Ver créditos`;
  - anúncios `Categoria: {título temático} — {nome}`, `{despedida} — {mensagem}` (sem mensagem, só a despedida) e `Créditos da noite`;
  - nos créditos, categoria sem vencedor mostra `—`;
  - despedida padrão `Fim da premiação`.
- **Padrões do grupo `encerramento`:** `{ despedida: 'Fim da premiação', mensagem: '', rodape: '', creditos: true }`.
- **Migração `0044_awards_titulo_tematico.sql`:** no journal, `when: 1799300000000` (a 0043 tem `1799200000000`).
- **O título temático fica fora** do selo, de "Começar por" e da cópia do ano anterior. O nome acessível dos cards de resultado não muda.
- **Palco 1280×720:**
  - os cards começam em y 236; o card de um vencedor só, ampliado, começa em y ≈ 196;
  - o cabeçalho com título temático ocupa a mesma altura da linha de hoje (≤ 46 px);
  - na grade densa (mais de 15 categorias), o painel "Categorias da noite" não mostra o título temático.
- **Camadas:** as partículas sobem para z-index 7 só no encerramento e nos créditos. A cortina está em 6 e o bandô em 8.
- **Fogos:** 4 explosões do tipo `ouro`. A primeira sai 1,5 s depois de a cena do encerramento entrar; as outras, a cada 0,7 s. Só indo para a frente e sem movimento reduzido.
- **Créditos:**
  - sobem a 48 px/s vezes a velocidade geral, limitada a 0,5–2, e param com o fecho no meio do palco;
  - em perspectiva só no estilo de introdução `crawl-star-wars`;
  - com movimento reduzido, viram uma lista parada em colunas (`colunasDaGrade`), com os vencedores juntados por `juntarNomes`.
- **Nada do protótipo entra no app:** nem nomes, nem fotos, nem textos.
  - Nos testes, só nomes fictícios: Fulano de Tal, Ciclano Souza, Beltrano, Beltrana.
  - Textos genéricos dos testes: `A Grande Estreia`, `Até a próxima temporada`, `Obrigado por esta noite`, `Edição de testes`.
- **Regras do repositório:**
  - nenhum ID de modelo no repositório;
  - commits com as linhas `Co-Authored-By` e `Claude-Session` desta sessão;
  - push só em `claude/cool-rubin-tzyvq1`, sem PR;
  - não enfraquecer `tests/unit/rotas-declaram-permissao.test.ts`;
  - specs temporários `tests/e2e/zz-*.spec.ts` são apagados antes de cada commit;
  - não mexer em `src/` durante uma rodada de E2E.
- **Comandos:**
  - checagem de tipos: `npm run check`;
  - unitários e integração: `npx vitest run <arquivos>`;
  - E2E: `CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test <arquivos> --trace off --reporter=line --retries=0`, com `-g "<título>"` para um teste só.

## Review Focus

1. **Título temático só de espaços** vira `''`, e a categoria fica como hoje: sem linha vazia e sem " — " no anúncio. Testes nas Tasks 1 e 4.
2. **Despedida apagada no estúdio** (vazia ou só espaços): a tela e o anúncio usam `Fim da premiação`. Teste na Task 4.
3. **Configuração salva antes desta mudança**, sem o grupo `encerramento`: entra com os padrões, créditos ligados. Um grupo parcial é mesclado sem perder o que veio. Teste na Task 2.
4. **Voltar dos créditos para o encerramento** (seta para a esquerda): a tela aparece pronta, sem repetir o mergulho. Teste E2E na Task 7.
5. **Premiação sem categorias**, ou começando por uma categoria: sem categorias, não há créditos; começando por uma categoria, os créditos continuam no fim. Teste na Task 3.

---

### Task 1: Título temático nos dados (banco, API e rascunho local)

**Files:**

- Create: `src/lib/server/db/migrations/0044_awards_titulo_tematico.sql`
- Modify: `src/lib/server/db/migrations/meta/_journal.json` (entrada `idx` 44, `tag` `0044_awards_titulo_tematico`, `when` 1799300000000, no formato da 0043)
- Modify: `src/lib/server/db/schema/index.ts` (`awardCategory.themedTitle`)
- Modify: `src/lib/shared/hall/esquemas.ts` (`categoriaEntrada`), `src/lib/shared/hall/tipos.ts` (`CategoriaApi`)
- Modify: `src/lib/server/hall/premiacoes.ts` (`carregarEdicao` lê; o salvar grava; `criarEdicao` fica como está)
- Modify: `src/lib/hall/edicao-local.ts` (`CategoriaLocal`, `paraLocal`, `paraEntrada`)
- Modify: `src/routes/hall-da-fama/premiacoes/[ano]/+page.svelte`: só o literal da categoria nova ganha `tituloTematico: ''`. O campo na tela vem na Task 5.
- Test: `tests/unit/hall-regras.test.ts`, `tests/unit/hall-edicao-local.test.ts`, `tests/integration/api-hall-premiacoes.test.ts`, e as fixtures `EdicaoApi` tipadas que o `npm run check` apontar

**Interfaces:**

- Produces:
  - `CategoriaApi.tituloTematico: string` (`''` sem título);
  - `CategoriaLocal.tituloTematico: string`;
  - `categoriaEntrada`: `tituloTematico: z.string().trim().max(60, 'Use no máximo 60 caracteres.').default('')`.

- [ ] **Step 0: Instalar as dependências da main**

Run: `npm install`
Expected: termina sem erro; `node_modules/three` e `node_modules/gsap` existem.

- [ ] **Step 1: Escrever os testes**

Em `tests/unit/hall-regras.test.ts`, no `describe('esquemas')`, importando `categoriaEntrada`:

```ts
it('categoria: título temático opcional, sem espaços nas pontas e com até 60 caracteres', () => {
	const cat = (extra: object) =>
		categoriaEntrada.safeParse({ nome: 'Liderança', registros: [], ...extra });
	expect(cat({}).data?.tituloTematico).toBe('');
	expect(cat({ tituloTematico: '  A Grande Estreia  ' }).data?.tituloTematico).toBe(
		'A Grande Estreia'
	);
	expect(cat({ tituloTematico: '   ' }).data?.tituloTematico).toBe('');
	expect(mensagens(cat({ tituloTematico: 'x'.repeat(61) }))).toContain(
		'Use no máximo 60 caracteres.'
	);
});
```

Em `tests/unit/hall-edicao-local.test.ts`: na fixture `edicao`, a categoria 0 ganha `tituloTematico: 'A Grande Estreia'` e a categoria 1 ganha `tituloTematico: ''`. Teste novo:

```ts
it('o título temático vai e volta intacto', () => {
	const local = paraLocal(edicao);
	expect(local.map((c) => c.tituloTematico)).toEqual(['A Grande Estreia', '']);
	expect(paraEntrada(local, 0).categorias.map((c) => c.tituloTematico)).toEqual([
		'A Grande Estreia',
		''
	]);
});
```

Em `tests/integration/api-hall-premiacoes.test.ts`. Os anos 24 e 23 atrás não são usados por outro teste do arquivo.

```ts
it('cada categoria guarda o título temático; sem o campo fica vazio; a cópia do ano anterior não leva', async () => {
	const ano = anoAtual() - 24;
	await criar(ano);
	const conteudo = {
		revisao: 0,
		categorias: [
			{
				...categoria('Liderança', registro(true, pessoa(c.pessoas.membro))),
				tituloTematico: '  A Grande Estreia '
			},
			categoria('Melhor amigo', registro(true, pessoa(c.pessoas.membro)))
		]
	};
	expect((await salvar(ano, conteudo)).status).toBe(200);
	const titulos = async (a: number) =>
		(await abrir(a)).corpo.categorias.map((x: { tituloTematico: string }) => x.tituloTematico);
	expect(await titulos(ano)).toEqual(['A Grande Estreia', '']);
	expect((await criar(ano + 1, true)).status).toBe(201);
	expect(await titulos(ano + 1)).toEqual(['', '']);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/hall-regras.test.ts tests/unit/hall-edicao-local.test.ts tests/integration/api-hall-premiacoes.test.ts`
Expected: os 3 testes novos falham, com `tituloTematico` `undefined`. Os outros passam.

- [ ] **Step 3: Implementar**

- Migração: `ALTER TABLE "award_category" ADD COLUMN IF NOT EXISTS "themed_title" text DEFAULT '' NOT NULL;`, com um comentário de cabeçalho no estilo da 0042.
- Schema: `themedTitle: text('themed_title').notNull().default('')`, com um comentário de uma linha.
- Campo `tituloTematico` no esquema, com o comentário `Sem o campo (app antigo), a categoria fica sem título temático.`, e no tipo.
- `carregarEdicao` seleciona `tituloTematico: awardCategory.themedTitle` e devolve no `CategoriaApi`.
- O salvar grava `themedTitle: c.tituloTematico`.
- `edicao-local`: o campo vai e volta.
- Literal da categoria nova na tela do cadastro.
- Fixtures `EdicaoApi` tipadas: `tituloTematico: ''`.

- [ ] **Step 4: Rodar e ver passar**

Run:

- `npx vitest run tests/unit/hall-regras.test.ts tests/unit/hall-edicao-local.test.ts tests/integration/api-hall-premiacoes.test.ts tests/integration/api-hall-resultados.test.ts tests/integration/migracoes-batem-com-schema.test.ts`
- `npm run check`

Expected: tudo passa; check com 0 erros.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/db/migrations/0044_awards_titulo_tematico.sql src/lib/server/db/migrations/meta/_journal.json src/lib/server/db/schema/index.ts src/lib/shared/hall/esquemas.ts src/lib/shared/hall/tipos.ts src/lib/server/hall/premiacoes.ts src/lib/hall/edicao-local.ts "src/routes/hall-da-fama/premiacoes/[ano]/+page.svelte" tests/
git commit -m "feat(hall): título temático opcional em cada categoria do Eagles Awards (dados e API)"
```

---

### Task 2: Textos da noite na configuração visual e na aba "Encerramento"

**Files:**

- Modify: `src/lib/shared/hall/visual.ts`
- Modify: `src/lib/hall/EstudioVisual.svelte`
- Test: `tests/unit/hall-visual.test.ts`, `tests/integration/api-hall-visual.test.ts`
- Create: `tests/e2e/18-awards-titulo-tematico-encerramento.spec.ts`, com `test.describe('E2E 18 — Título temático e encerramento do Eagles Awards')`

**Interfaces:**

- Produces:
  - `DESPEDIDA_PADRAO = 'Fim da premiação'`;
  - `encerramentoHallSchema`;
  - `ConfigVisualHall['encerramento']: { despedida: string; mensagem: string; rodape: string; creditos: boolean }`.

- [ ] **Step 1: Escrever os testes**

Em `tests/unit/hall-visual.test.ts`:

```ts
it('textos da noite: padrões, limites e configuração antiga sem o grupo', () => {
	expect(CONFIG_VISUAL_PADRAO.encerramento).toEqual({
		despedida: 'Fim da premiação',
		mensagem: '',
		rodape: '',
		creditos: true
	});
	expect(normalizarConfigVisual({ tempos: { suspenseMs: 5200 } }).encerramento).toEqual(
		CONFIG_VISUAL_PADRAO.encerramento
	);
	const parcial = normalizarConfigVisual({
		encerramento: { despedida: '  Até a próxima temporada ', creditos: false }
	});
	expect(parcial.encerramento).toEqual({
		despedida: 'Até a próxima temporada',
		mensagem: '',
		rodape: '',
		creditos: false
	});
	for (const [campo, tamanho] of [
		['despedida', 61],
		['mensagem', 201],
		['rodape', 81]
	] as const) {
		expect(
			configVisualHallSchema.safeParse({ encerramento: { [campo]: 'x'.repeat(tamanho) } }).success
		).toBe(false);
	}
});
it('trocar de tema mantém os textos da noite, mesmo sem preservar os tempos', () => {
	const atual = normalizarConfigVisual({
		encerramento: {
			despedida: 'Até a próxima temporada',
			mensagem: 'Obrigado por esta noite',
			rodape: 'Edição de testes',
			creditos: false
		}
	});
	for (const preservar of [true, false]) {
		expect(aplicarPresetVisual('star-wars', atual, preservar).encerramento).toEqual(
			atual.encerramento
		);
	}
});
```

Em `tests/integration/api-hall-visual.test.ts`, no fim do `describe`:

```ts
it('os textos da noite salvos pela liderança voltam na leitura; texto longo demais dá 400', async () => {
	const cfg = structuredClone(CONFIG_VISUAL_PADRAO);
	cfg.encerramento = {
		despedida: 'Até a próxima temporada',
		mensagem: 'Obrigado por esta noite',
		rodape: 'Edição de testes',
		creditos: false
	};
	expect((await salvar(c.tokens.conselheira, cfg)).status).toBe(200);
	expect((await ler(c.tokens.membro)).corpo.visual.encerramento).toEqual(cfg.encerramento);
	expect(
		(await salvar(c.tokens.conselheira, { ...cfg, encerramento: { despedida: 'x'.repeat(61) } }))
			.status
	).toBe(400);
});
```

No E2E 18, o teste A e o helper `abrirAbaEncerramento(page)`. O helper clica no botão `Estúdio 3D` e depois no botão `Encerramento` dentro de `getByLabel('Estúdio Visual do Hall da Fama e Eagles Awards')`.

```ts
test('estúdio: a aba Encerramento guarda os textos da noite e cabe no celular', async ({
	page
}) => {
	const erros = monitorarErros(page);
	await page.setViewportSize({ width: 390, height: 844 });
	await entrarComo(page, 'ana@eagles.local');
	await page.goto('/hall-da-fama?visao=detalhe', { waitUntil: 'networkidle' });
	const estudio = await abrirAbaEncerramento(page);
	await estudio.getByLabel('Despedida', { exact: true }).fill('Até a próxima temporada');
	await estudio.getByLabel('Mensagem', { exact: true }).fill('Obrigado por esta noite');
	await estudio.getByLabel('Rodapé das telas', { exact: true }).fill('Edição de testes');
	await estudio.getByLabel('Rolar os créditos no fim, com cada categoria e quem venceu').uncheck();
	await verificarSemOverflow(page, 'estudio-encerramento-390');
	await page.reload({ waitUntil: 'networkidle' });
	const depois = await abrirAbaEncerramento(page);
	await expect(depois.getByLabel('Despedida', { exact: true })).toHaveValue(
		'Até a próxima temporada'
	);
	await expect(depois.getByLabel('Mensagem', { exact: true })).toHaveValue(
		'Obrigado por esta noite'
	);
	await expect(depois.getByLabel('Rodapé das telas', { exact: true })).toHaveValue(
		'Edição de testes'
	);
	await expect(
		depois.getByLabel('Rolar os créditos no fim, com cada categoria e quem venceu')
	).not.toBeChecked();
	erros.verificar();
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run:

- `npx vitest run tests/unit/hall-visual.test.ts tests/integration/api-hall-visual.test.ts`
- o E2E com `tests/e2e/18-awards-titulo-tematico-encerramento.spec.ts -g "aba Encerramento"`

Expected:

- unitários: falham porque `encerramento` é `undefined`;
- integração: falha a igualdade, e o texto longo volta 200 em vez de 400;
- E2E: falha porque não acha o botão `Encerramento`.

- [ ] **Step 3: Implementar em `visual.ts`**

- `encerramentoHallSchema`, com os padrões e os limites (60, 200, 80) das Global Constraints e `.trim()` nos textos.
- O grupo entra em `configVisualHallSchema` como `encerramento: encerramentoHallSchema.default({})`.
- `normalizarConfigVisual` mescla `encerramento` como mescla `introducao`.
- `aplicarPresetVisual` copia `atual.encerramento` sempre que houver `atual`, com ou sem `preservarTemposEQualidade`.

- [ ] **Step 4: Implementar a aba em `EstudioVisual.svelte`**

- `Secao` ganha `'encerramento'`, com o rótulo `Encerramento`, logo depois de `intro` em `SECOES`.
- O painel usa as classes da aba Intro (`bloco`, `ajuda`, `grupo-textos`, `campo-texto`, `toggle-linha`) e os textos das Global Constraints.
- Parágrafo de ajuda no topo: `O fim da cerimônia e o rodapé das telas. Valem para a equipe quando salvos.`
- Cada campo grava com `visualHall.atualizar((c) => (c.encerramento.<campo> = v), false)`. O `false` evita marcar o tema como "personalizado", porque os textos não são do tema.
- A fileira de abas continua cabendo, ou rolando, em 390 px.

- [ ] **Step 5: Rodar e ver passar**

Run: os mesmos comandos do Step 2, mais `npm run check`.
Expected: tudo passa; check com 0 erros.

- [ ] **Step 6: Commit**

```bash
git add src/lib/shared/hall/visual.ts src/lib/hall/EstudioVisual.svelte tests/unit/hall-visual.test.ts tests/integration/api-hall-visual.test.ts tests/e2e/18-awards-titulo-tematico-encerramento.spec.ts
git commit -m "feat(hall): textos da noite na aba Encerramento do estúdio visual"
```

---

### Task 3: Sequência com créditos

**Files:**

- Modify: `src/lib/hall/cerimonia/sequencia.ts`
- Modify: `src/lib/hall/cerimonia/controle.ts`
- Modify: `src/routes/hall-da-fama/cerimonia/[ano]/+page.svelte`: só o anúncio `if (etapa.tipo === 'creditos') return 'Créditos da noite';`, que o tipo exige
- Test: `tests/unit/hall-cerimonia.test.ts`

**Interfaces:**

- Produces:
  - `Etapa` inclui `{ tipo: 'creditos' }`;
  - `montarSequencia({ …, temCreditos?: boolean })`, com padrão `false`: com créditos ligados e pelo menos uma categoria, `{ tipo: 'creditos' }` entra depois de `{ tipo: 'encerramento' }`;
  - `rotuloDoAvanco`: `'Ver créditos'` no encerramento seguido de créditos, `null` na última etapa;
  - `DURACAO_ETAPA_MS.creditos = 2000`.

- [ ] **Step 1: Escrever os testes** (no `describe('sequência')` e no `describe('controle')`, importando `TOQUE_CALMO_MS`)

```ts
it('com os créditos ligados, eles vêm depois do encerramento, que passa a dizer "Ver créditos"', () => {
	const seq = montarSequencia({ temTrofeus: false, temCreditos: true, categorias: cats(2) });
	expect(seq.slice(-2)).toEqual([{ tipo: 'encerramento' }, { tipo: 'creditos' }]);
	expect(rotuloDoAvanco(seq, seq.length - 2)).toBe('Ver créditos');
	expect(rotuloDoAvanco(seq, seq.length - 1)).toBeNull();
	const parcial = montarSequencia({
		temTrofeus: false,
		temCreditos: true,
		categorias: cats(2, 2),
		aPartirDe: 1
	});
	expect(parcial.at(-1)).toEqual({ tipo: 'creditos' });
});
it('sem categorias ou com os créditos desligados, o encerramento é a última etapa', () => {
	for (const args of [
		{ temCreditos: true, categorias: [] },
		{ temCreditos: false, categorias: cats(2) }
	]) {
		const seq = montarSequencia({ temTrofeus: false, ...args });
		expect(seq.at(-1)).toEqual({ tipo: 'encerramento' });
		expect(rotuloDoAvanco(seq, seq.length - 1)).toBeNull();
	}
});
it('os créditos seguram o próximo toque por 2 s, e pelo toque calmo com movimento reduzido', () => {
	expect(bloqueioDaEtapa({ tipo: 'creditos' }, 1000, false)).toBe(3000);
	expect(bloqueioDaEtapa({ tipo: 'creditos' }, 1000, true)).toBe(1000 + TOQUE_CALMO_MS);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/hall-cerimonia.test.ts`
Expected: os 3 testes novos falham; o primeiro, porque a sequência termina em `encerramento`.

- [ ] **Step 3: Implementar**

- O tipo, o argumento e o rótulo, como no Interfaces.
- O comentário de `montarSequencia` passa a citar os créditos.
- A chave e o `case` em `controle.ts`.
- O anúncio na página.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/unit/hall-cerimonia.test.ts tests/unit/hall-visual.test.ts && npm run check`
Expected: tudo passa; check com 0 erros.

- [ ] **Step 5: Commit**

```bash
git add src/lib/hall/cerimonia/sequencia.ts src/lib/hall/cerimonia/controle.ts "src/routes/hall-da-fama/cerimonia/[ano]/+page.svelte" tests/unit/hall-cerimonia.test.ts
git commit -m "feat(hall): etapa de créditos depois do encerramento na sequência da cerimônia"
```

---

### Task 4: Peças puras dos textos, dos créditos e dos fogos

**Files:**

- Create: `src/lib/hall/cerimonia/textos.ts`
- Create: `src/lib/hall/cerimonia/encerramento.ts`
- Modify: `src/lib/hall/cerimonia/palco.ts` (`colunasDaGrade`)
- Modify: `src/lib/hall/cerimonia/CenaEtapa.svelte`: `gradeCategoriasCols` passa a ser `colunasDaGrade(edicao.categorias.length)`, sem mudar o comportamento
- Test: `tests/unit/hall-cerimonia.test.ts`

**Interfaces:**

- Consumes: `CategoriaApi.tituloTematico` (Task 1), `DESPEDIDA_PADRAO` (Task 2), `Etapa['tipo']` com `'creditos'` (Task 3), `nomeDoRegistro` de `$shared/hall/regras`.
- Produces, em `textos.ts`:
  - `nomeDaCategoria(c: { nome: string }, indice: number): string`: o nome sem espaços ou `Categoria {indice+1}`;
  - `anuncioDaCategoria(c: { nome: string; tituloTematico: string }, indice: number): string`;
  - `despedidaDaNoite(e: { despedida: string }): string`;
  - `anuncioDoEncerramento(e: { despedida: string; mensagem: string }): string`;
  - `mostraRodape(tipo: Etapa['tipo']): boolean`.
- Produces, em `encerramento.ts`:
  - `type CreditoCategoria = { tituloTematico: string; nome: string; vencedores: string[] }`;
  - `SEM_VENCEDOR = '—'`;
  - `creditosDaEdicao(categorias: CategoriaApi[]): CreditoCategoria[]`;
  - `VELOCIDADE_CREDITOS_PX_S = 48`;
  - `duracaoDaRolagemMs(distanciaPx: number, velocidadeGeral: number): number`;
  - `type FogoEncerramento = { atrasoMs: number; x: number; y: number }`;
  - `fogosDoEncerramento(): FogoEncerramento[]`.
- Produces, em `palco.ts`: `colunasDaGrade(n: number): number`.

- [ ] **Step 1: Escrever os testes**

```ts
describe('textos da cerimônia', () => {
	it('a categoria se anuncia com o título temático antes do nome; título só de espaços não conta', () => {
		expect(anuncioDaCategoria({ nome: 'Liderança', tituloTematico: 'A Grande Estreia' }, 0)).toBe(
			'Categoria: A Grande Estreia — Liderança'
		);
		expect(anuncioDaCategoria({ nome: 'Liderança', tituloTematico: '   ' }, 0)).toBe(
			'Categoria: Liderança'
		);
		expect(anuncioDaCategoria({ nome: '  ', tituloTematico: '' }, 2)).toBe(
			'Categoria: Categoria 3'
		);
	});
	it('a despedida em branco volta ao padrão, e o anúncio do encerramento junta a mensagem', () => {
		expect(despedidaDaNoite({ despedida: '   ' })).toBe('Fim da premiação');
		expect(
			anuncioDoEncerramento({
				despedida: 'Até a próxima temporada',
				mensagem: 'Obrigado por esta noite'
			})
		).toBe('Até a próxima temporada — Obrigado por esta noite');
		expect(anuncioDoEncerramento({ despedida: '', mensagem: '  ' })).toBe('Fim da premiação');
	});
	it('o rodapé aparece só nas telas com a cortina aberta entre a abertura e o encerramento', () => {
		expect(
			(['categorias', 'trofeus', 'categoria', 'indicados', 'suspense', 'vencedor'] as const).every(
				mostraRodape
			)
		).toBe(true);
		expect(
			(['abertura', 'introducao', 'encerramento', 'creditos'] as const).some(mostraRodape)
		).toBe(false);
	});
});

describe('créditos e fogos', () => {
	it('cada categoria entra com o título temático, o nome e quem venceu; sem vencedor, um travessão', () => {
		const membro = (nome: string) => ({ pessoaId: null, nome, fotoUrl: null, fotoId: null });
		const reg = (venceu: boolean, nomeGrupo: string | null, ...nomes: string[]) => ({
			nomeGrupo,
			venceu,
			membros: nomes.map(membro)
		});
		const cat = (
			nome: string,
			tituloTematico: string,
			...registros: RegistroApi[]
		): CategoriaApi => ({
			nome,
			tituloTematico,
			revelarDireto: false,
			aguia: 'padrao',
			efeitoSom: 'fanfarra',
			registros
		});
		// 'padrao' e 'fanfarra' são AGUIA_AWARD_PADRAO e EFEITO_SOM_PADRAO (aguias-awards.ts).
		const categorias = [
			cat(
				'Liderança',
				' A Grande Estreia ',
				reg(true, null, 'Fulano de Tal'),
				reg(false, null, 'Ciclano Souza')
			),
			cat(
				'Melhor dupla',
				'',
				reg(true, 'Dupla dinâmica', 'Beltrano', 'Beltrana'),
				reg(true, null, 'Ciclano Souza')
			),
			cat('', '', reg(false, null, 'Fulano de Tal'))
		];
		expect(creditosDaEdicao(categorias)).toEqual([
			{ tituloTematico: 'A Grande Estreia', nome: 'Liderança', vencedores: ['Fulano de Tal'] },
			{ tituloTematico: '', nome: 'Melhor dupla', vencedores: ['Dupla dinâmica', 'Ciclano Souza'] },
			{ tituloTematico: '', nome: 'Categoria 3', vencedores: ['—'] }
		]);
	});
	it('os créditos sobem a 48 px/s vezes a velocidade geral, de 0,5 a 2', () => {
		expect(
			[
				[480, 1],
				[480, 2],
				[480, 4],
				[480, 0.25],
				[0, 1],
				[-50, 1]
			].map(([d, v]) => duracaoDaRolagemMs(d!, v!))
		).toEqual([10000, 5000, 5000, 20000, 0, 0]);
	});
	it('quatro fogos dourados espalhados na metade de cima, a cada 0,7 s', () => {
		const fogos = fogosDoEncerramento();
		expect(fogos.map((f) => f.atrasoMs)).toEqual([0, 700, 1400, 2100]);
		for (const f of fogos) {
			expect(f.y).toBeLessThan(360);
			expect(f.x).toBeGreaterThanOrEqual(160);
			expect(f.x).toBeLessThanOrEqual(1120);
		}
		expect(new Set(fogos.map((f) => f.x)).size).toBe(4);
	});
});
```

No `describe` do palco (o mesmo de `arranjoDosIndicados`):

```ts
it('a grade do painel e dos créditos parados vai de 1 a 5 colunas', () => {
	expect([0, 1, 4, 5, 6, 7, 12, 13, 30].map(colunasDaGrade)).toEqual([1, 1, 4, 3, 3, 4, 4, 5, 5]);
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/hall-cerimonia.test.ts`
Expected: falha na importação, porque os módulos e funções ainda não existem.

- [ ] **Step 3: Implementar**

- Os dois módulos e `colunasDaGrade`. A regra de `colunasDaGrade` é a de `gradeCategoriasCols`: até 4, `max(1, n)`; até 6, 3; até 12, 4; acima disso, 5.
- `duracaoDaRolagemMs`: `Math.round(max(0, d) / (48 * clamp(v, 0.5, 2)) * 1000)`.
- `fogosDoEncerramento` devolve valores fixos que satisfaçam o teste, todos com y entre 150 e 340.
- `CenaEtapa` passa a usar `colunasDaGrade`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run tests/unit/hall-cerimonia.test.ts && npm run check`
Expected: tudo passa; check com 0 erros.

- [ ] **Step 5: Commit**

```bash
git add src/lib/hall/cerimonia/textos.ts src/lib/hall/cerimonia/encerramento.ts src/lib/hall/cerimonia/palco.ts src/lib/hall/cerimonia/CenaEtapa.svelte tests/unit/hall-cerimonia.test.ts
git commit -m "feat(hall): regras dos textos, dos créditos e dos fogos do encerramento"
```

---

### Task 5: Título temático no cadastro, na cerimônia e nos cards

**Files:**

- Modify: `src/routes/hall-da-fama/premiacoes/[ano]/+page.svelte`: um `Campo` logo abaixo de "Nome da categoria", com `id="categoria-{categoria.chave}-tema"`, `bind:valor={categoria.tituloTematico}`, `maxlength={60}` e o rótulo e a ajuda das Global Constraints.
- Modify: `src/lib/hall/cerimonia/CenaEtapa.svelte`:
  - **Tela da categoria:** o `h2.titulo-categoria` mostra o título temático quando existe, com o tamanho de `tamanhoDoTexto(texto, 76)`. Logo depois do ornamento vem `p.nome-sob-titulo`, com o nome, em 30 px, creme, entrando antes de "Categoria N de M".
  - **Cabeçalho de indicados, suspense e vencedor:** com título temático, o `h2.titulo-pequeno` empilha `.titulo-tematico-pequeno` (TextoOuro, `tamanhoDoTexto(titulo, 28)`) e `.nome-sob-tema` (13 px, maiúsculas, espaçado). A altura total não passa de 46 px. Sem título, o cabeçalho fica como hoje.
  - **Painel "Categorias da noite":** `span.cat-tema` acima de `.cat-nome`, só fora da grade densa.
  - `nomeCategoria` passa a vir de `nomeDaCategoria`.
- Modify: `src/routes/hall-da-fama/cerimonia/[ano]/+page.svelte`: o anúncio da categoria usa `anuncioDaCategoria`, e o do painel usa `nomeDaCategoria`.
- Modify: `src/lib/hall/CardsResultados.svelte`: `CardResultado.tituloTematico`; `span.categoria-tema` acima de `.categoria` e `span.categoria-tema-verso` acima de `.categoria-verso`. O `rotulo` não muda.
- Test: E2E 18, testes B e B2. No spec, o helper `criarPremiacaoPelaApi(page, ano, categorias)`: o token vem de `localStorage.getItem('eagles_token')`; faz `POST /api/hall/premiacoes` `{ ano, copiarAnterior: false }` → 201 e `PUT /api/hall/premiacoes/{ano}` `{ revisao: 0, categorias }` → 200. Também o helper `cabecaAcimaDe(page, seletorDoCard)`: o fundo da caixa de `.cabeca` ≤ o topo da caixa do card + 0,5.

**Interfaces:**

- Consumes: Tasks 1 (campo e tipos), 2 (aba Intro do estúdio, que já existe), 4 (`nomeDaCategoria`, `anuncioDaCategoria`).

- [ ] **Step 1: Escrever os testes E2E** (movimento reduzido, 1280×720, `ana@eagles.local`)

**Teste B**, `título temático: do cadastro à cerimônia e aos cards de resultados`, com `ano = getFullYear() - 6`:

1. **Cadastro pela tela**, como no E2E 10:
   - criar a premiação; categoria `Liderança` com o título temático `A Grande Estreia`;
   - registros digitados `Fulano de Tal` e `Ciclano Souza`, com `Fulano de Tal` marcado no grupo `Vencedores de Liderança`;
   - `Salvar alterações`;
   - recarregar: o campo `Título temático (opcional)` mostra `A Grande Estreia`.
2. **Estúdio no Hall:** aba `Intro`, marcar `Anunciar todas as categorias após a introdução`.
3. **Cerimônia:** `Começar`; avançar com a seta até cada anúncio e conferir:
   - `Categorias desta noite: Liderança`: `.item-cat-anuncio` contém `A Grande Estreia`;
   - `Categoria: A Grande Estreia — Liderança`: `.titulo-categoria` contém `A Grande Estreia`, e `.nome-sob-titulo` tem `Liderança`;
   - `Indicados: Fulano de Tal e Ciclano Souza`: `cabecaAcimaDe(page, '.card')`;
   - `Vencedor: Fulano de Tal`: `cabecaAcimaDe(page, '.card.vence')`.
4. **Publicar:** seguir até `Publicar resultados`, publicar e ver `Resultados publicados`.
5. **Resultados em 390×844**, em `/hall-da-fama?aba=premios&ano={ano}` (como no E2E 10): o botão `/^Liderança: Fulano de Tal/` contém `A Grande Estreia`; `verificarSemOverflow(page, 'cards-tema-390')`.

**Teste B2**, `título temático: o painel com 15 categorias cabe no palco, e com 30 não mostra o título`:

1. Duas edições pela API:
   - `getFullYear() - 7`: 15 categorias;
   - `getFullYear() - 8`: 30 categorias.
2. Cada categoria:
   - nome `Categoria de teste {i}`;
   - título `Capítulo {ii}: A Longa Jornada Pelas Terras Geladas do Norte` (58 caracteres);
   - registros digitados `Fulano {i}` e `Beltrana {i}`, os dois vencedores.
3. No estúdio, marcar o anúncio das categorias, como no teste B.
4. Para cada edição, `Começar` e avançar até `Categorias desta noite: …`. Conferir:
   - a caixa de `.anuncio-categorias` e a de cada `.item-cat-anuncio` cabem na de `.palco`;
   - `.cat-tema` aparece 15 vezes na edição de 15 e 0 vez na de 30.

- [ ] **Step 2: Rodar e ver falhar**

Run: o E2E com `tests/e2e/18-awards-titulo-tematico-encerramento.spec.ts -g "título temático"`
Expected: B falha porque o campo `Título temático (opcional)` não existe. B2 falha em `.cat-tema` (0 na edição de 15).

- [ ] **Step 3: Implementar as telas como em Files**

- [ ] **Step 4: Conferir com os próprios olhos**

- Num spec temporário `tests/e2e/zz-capturas.spec.ts` (fator de escala 1), capturar em 1280×720:
  - a tela da categoria com título temático;
  - os indicados e o vencedor com título temático;
  - o painel com 15 categorias.
- Conferir:
  - nada passa por baixo do bandô;
  - nenhum texto encosta em card;
  - o título temático de 58 caracteres não quebra no cabeçalho.
- Apagar o spec temporário.

- [ ] **Step 5: Rodar e ver passar**

Run:

- o E2E do Step 2;
- `npm run check`;
- `npx vitest run tests/unit/hall-cerimonia.test.ts`.

Expected: B e B2 passam; check com 0 erros.

- [ ] **Step 6: Commit**

```bash
git add "src/routes/hall-da-fama/premiacoes/[ano]/+page.svelte" src/lib/hall/cerimonia/CenaEtapa.svelte "src/routes/hall-da-fama/cerimonia/[ano]/+page.svelte" src/lib/hall/CardsResultados.svelte tests/e2e/18-awards-titulo-tematico-encerramento.spec.ts
git commit -m "feat(hall): título temático no cadastro, na cerimônia e nos cards de resultados"
```

---

### Task 6: Encerramento animado

**Files:**

- Modify: `src/lib/hall/cerimonia/CenaEtapa.svelte`. O bloco `encerramento` passa a ter:
  - `img.voo-encerramento`, com `/arte/aguia-mergulho.webp` (560×586), mergulhando até o ponto do pouso. Só sem movimento reduzido.
  - `.encerramento` com:
    - `img.aguia-pousada` (`/arte/aguia-asas-abertas.webp`, 760×475, exibida com cerca de 300 px de largura);
    - os louros (`louros('brota-encerramento')`) atrás da águia; com `starWarsAssets`, o `.brasao-galatico-encerramento` no lugar dos louros;
    - `p.fim`, com `despedidaDaNoite(config.encerramento)` em TextoOuro;
    - `p.mensagem-encerramento`, só se houver mensagem, com `white-space: pre-line` e largura de até 900 px;
    - `p.assinatura`.
  - O estado final é o estilo base (com movimento reduzido, `.cena.calmo` corta as animações).
  - Sai o CSS de `.aguia-partida` e `@keyframes partir`.
- Modify: `src/lib/hall/cerimonia/ParticulasPalco.svelte`: prop `acimaDaCortina?: boolean`, com padrão `false`; `class:acima-da-cortina`, que põe `z-index: 7`.
- Modify: `src/lib/hall/cerimonia/Palco.svelte`: `acimaDaCortina={etapa === 'encerramento' || etapa === 'creditos'}`.
- Modify: `src/routes/hall-da-fama/cerimonia/[ano]/+page.svelte`:
  - `let timersFogos: ReturnType<typeof setTimeout>[]`, `pararFogos(): void` e `dispararFogos(atrasoInicialMs: number): void`. Este último usa `fogosDoEncerramento()`, com `tipo: 'ouro'`, e não faz nada com movimento reduzido.
  - `pararFogos()` é chamado onde hoje se chama `clearTimeout(timerExplosao)`: em `irParaCena`, `sair` e na limpeza do `$effect`.
  - Em `irParaCena`, com `frente && !calmo` e `etapa.tipo === 'encerramento'`: `dispararFogos((aberta ? trocaMs : 0) + 1500)`.
  - O anúncio do encerramento passa a ser `anuncioDoEncerramento(cfgVisual.encerramento)`.
- Test: E2E 18, teste C.

**Interfaces:**

- Consumes: Task 2 (`config.encerramento`) e Task 4 (`despedidaDaNoite`, `anuncioDoEncerramento`, `fogosDoEncerramento`).

- [ ] **Step 1: Escrever o teste E2E C**

Título: `encerramento: a despedida e a mensagem da equipe; com movimento, a águia volta e os fogos passam na frente da cortina`.

1. Movimento reduzido, 1280×720, `ana@eagles.local`.
2. Edição `getFullYear() - 9` pela API, com `Liderança`: `Fulano de Tal` vence, `Ciclano Souza` não.
3. Na cerimônia, `Começar por` = `Liderança`, `Começar`.
4. Tecla `c`, aba `Encerramento`, Despedida `Até a próxima temporada`, Mensagem `Obrigado por esta noite`, `Escape`.
5. Avançar até o anúncio `Até a próxima temporada — Obrigado por esta noite`. Conferir que `.fim` contém a despedida e `.mensagem-encerramento` contém a mensagem.
6. Com movimento: `page.emulateMedia({ reducedMotion: 'no-preference' })`, `Escape` (volta ao preparo), `Começar por` = `Liderança`, `Começar`.
7. Avançar até o mesmo anúncio, com laço de seta e espera de 700 ms e até 25 tentativas. Conferir:
   - `img.voo-encerramento` carregada (`complete && naturalWidth > 0`);
   - `img.aguia-pousada` visível;
   - `.particulas-palco` tem a classe `acima-da-cortina`.

- [ ] **Step 2: Rodar e ver falhar**

Run: o E2E com `-g "encerramento: a despedida"`
Expected: falha no anúncio. Ainda vem `Fim da premiação`, porque o anúncio não lê os textos da equipe.

- [ ] **Step 3: Implementar como em Files**

- [ ] **Step 4: Conferir com os próprios olhos**

- Capturas em 1280×720, num spec `zz-` temporário:
  - o encerramento depois das animações, com e sem mensagem de 200 caracteres;
  - o encerramento com movimento reduzido;
  - o encerramento no tema galáctico.
- Conferir:
  - a águia pousa acima do texto;
  - nada fica sob o bandô;
  - com a barra de controles visível, nada é coberto.
- Apagar o spec temporário.

- [ ] **Step 5: Rodar e ver passar**

Run: o E2E do Step 2, mais `-g "cerimônia: a águia mergulha"` do E2E 10, mais `npm run check`.
Expected: passam; check com 0 erros.

- [ ] **Step 6: Commit**

```bash
git add src/lib/hall/cerimonia/CenaEtapa.svelte src/lib/hall/cerimonia/ParticulasPalco.svelte src/lib/hall/cerimonia/Palco.svelte "src/routes/hall-da-fama/cerimonia/[ano]/+page.svelte" tests/e2e/18-awards-titulo-tematico-encerramento.spec.ts
git commit -m "feat(hall): encerramento com a águia que volta e pousa, fogos dourados e a despedida da equipe"
```

---

### Task 7: Créditos

**Files:**

- Create: `src/lib/hall/cerimonia/CreditosCerimonia.svelte`, com as props `{ creditos: CreditoCategoria[]; perspectiva: boolean; calmo: boolean; velocidadeGeral: number; children: Snippet }`. O `children` é o fecho.
  - **Estrutura:**
    - raiz `.creditos` (cobre o palco, z-index 9, `class:parado={calmo}`, `class:perspectiva`);
    - `.creditos-plano` (inclinado em `rotateX` quando há perspectiva, como o crawl da introdução);
    - `.creditos-rolo`;
    - dentro dele, `ol.lista-creditos` com um `li.credito` por categoria, contendo `.credito-tema` (só se houver), `.credito-nome` e `.credito-vencedor`;
    - por fim, `.creditos-fecho` com `{@render children()}`.
  - **Rolagem (sem `calmo`):**
    - depois de montar, mede o rolo e o fecho e define `--inicio: 720px` e `--fim` de modo que o centro do fecho pare em y 360;
    - `--duracao` vem de `duracaoDaRolagemMs(inicio - fim, velocidadeGeral)`;
    - só então liga a classe `rolando`, que aplica a animação com `fill-mode: both`;
    - um `.credito-vencedor` por vencedor.
  - **Lista parada (`calmo`):**
    - grade com `--cols: colunasDaGrade(n)` e as classes `compacta` (mais de 8) e `densa` (mais de 15), como o painel;
    - um `.credito-vencedor` com `juntarNomes(vencedores)`;
    - o fecho embaixo;
    - tudo dentro do palco.
- Modify: `src/lib/hall/cerimonia/CenaEtapa.svelte`: `{:else if etapa.tipo === 'creditos'}` renderiza o componente com:
  - `creditos={creditosDaEdicao(edicao.categorias)}`;
  - `perspectiva={config.introducao.estilo === 'crawl-star-wars'}`;
  - `velocidadeGeral={config.tempos.velocidadeGeral}`;
  - como filho, os louros (ou o brasão galáctico com `starWarsAssets`) e `p.assinatura-creditos` com `Eagles Awards {edicao.ano}`.
- Modify: `src/routes/hall-da-fama/cerimonia/[ano]/+page.svelte`:
  - `comecar()` passa `temCreditos: cfgVisual.encerramento.creditos`;
  - em `irParaCena`, `fechada` inclui `'creditos'`;
  - `const ultimaEtapa = $derived(estado.indice === seq.length - 1)` substitui as duas condições sobre `'encerramento'` que mantêm a barra visível (`class:escondidos` e `.botao-mostrar-barra`).
- Test: E2E 18, teste D, e o E2E 10 inteiro.

**Interfaces:**

- Consumes: Task 3 (`temCreditos`, `'creditos'`), Task 4 (`creditosDaEdicao`, `duracaoDaRolagemMs`, `colunasDaGrade`) e Task 6 (partículas acima da cortina nos créditos).

- [ ] **Step 1: Escrever o teste E2E D**

Título: `créditos: parados e dentro do palco com 30 categorias e publicar neles; com movimento, sobem; voltar não repete o mergulho`.

1. Movimento reduzido, 1280×720, `ana@eagles.local`.
2. Edição `getFullYear() - 10` pela API, com as 30 categorias do teste B2.
3. `Começar por` = `Categoria de teste 30`.
4. Avançar até o anúncio `Fim da premiação`. Ali, `Publicar resultados` não aparece e o botão `Ver créditos` aparece.
5. Seta para a direita, até o anúncio `Créditos da noite`. Conferir:
   - `.credito` aparece 30 vezes;
   - o primeiro contém `Capítulo 01`, `Categoria de teste 1` e `Fulano 1 e Beltrana 1`;
   - `.creditos` tem a classe `parado`;
   - as caixas de cada `.credito` e de `.creditos-fecho` cabem na de `.palco`;
   - `Publicar resultados` está visível.
6. Com movimento: `emulateMedia` com `no-preference`, `Escape`, `Começar por` = `Categoria de teste 30`, `Começar`. Avançar até `Créditos da noite`, em laço de até 25 tentativas. Conferir:
   - `.creditos-rolo.rolando` existe e tem `getComputedStyle(el).animationName !== 'none'`;
   - `.particulas-palco` tem `acima-da-cortina`.
7. Seta para a esquerda: o anúncio volta a `Fim da premiação` e `img.voo-encerramento` não aparece.

- [ ] **Step 2: Rodar e ver falhar**

Run: o E2E com `-g "créditos:"`
Expected: falha porque `Ver créditos` não aparece; os créditos ainda não estão ligados na página.

- [ ] **Step 3: Implementar como em Files**

- [ ] **Step 4: Conferir com os próprios olhos**

- Capturas em 1280×720, num spec `zz-` temporário:
  - os créditos rolando, no meio e no fim parados no fecho;
  - os créditos em perspectiva (estilo `crawl-star-wars`);
  - a lista parada com 30 categorias.
- Conferir que tudo é legível sobre a cortina e não há sobreposição.
- Apagar o spec temporário.

- [ ] **Step 5: Rodar e ver passar**

Run:

- o E2E do Step 2;
- o E2E de `tests/e2e/10-hall-da-fama.spec.ts` inteiro;
- `npm run check`.

Expected: tudo passa; check com 0 erros. Se algum laço do E2E 10 que busca `Publicar resultados` ficar sem tentativas por causa da etapa a mais, aumentar só o número de tentativas e registrar no ledger como `Ruling`.

- [ ] **Step 6: Commit**

```bash
git add src/lib/hall/cerimonia/CreditosCerimonia.svelte src/lib/hall/cerimonia/CenaEtapa.svelte "src/routes/hall-da-fama/cerimonia/[ano]/+page.svelte" tests/e2e/
git commit -m "feat(hall): créditos com cada categoria e quem venceu no fim da cerimônia"
```

---

### Task 8: Rodapé das telas

**Files:**

- Modify: `src/routes/hall-da-fama/cerimonia/[ano]/+page.svelte`:
  - dentro do `<Palco>`, depois do bloco da cena: `{#if rodape && tipoDaCena && mostraRodape(tipoDaCena)}<p class="rodape-palco">{rodape}</p>{/if}`;
  - `rodape = cfgVisual.encerramento.rodape.trim()` e `tipoDaCena = cena ? seq[cena.indice]?.tipo : undefined`;
  - estilo: absoluto, a cerca de 16 px do fundo, centralizado, 15 px, creme com sombra dourada, uma linha com reticências, até 1000 px; acima da cena e abaixo da barra de controles.
  - folga medida no código: os cards terminam até y ≈ 576, a grade de troféus em y 624 (`bottom: 96px`) e a grade de categorias em y 648 (`padding-bottom: 72px`). Com o rodapé a 16 px do fundo, o topo dele fica perto de y 684, sem encostar em nada.
- Test: E2E 18, teste E.

**Interfaces:**

- Consumes: Task 2 (`encerramento.rodape`) e Task 4 (`mostraRodape`).

- [ ] **Step 1: Escrever o teste E2E E**

Título: `rodapé: aparece nas telas das categorias sem encostar na grade nem nos cards, e some na abertura, no encerramento e nos créditos`.

1. Movimento reduzido, 1280×720, `ana@eagles.local`.
2. Edição `getFullYear() - 11` pela API, com as 30 categorias do teste B2 (a grade mais densa).
3. Na cerimônia, tecla `c`:
   - aba `Intro`, marcar `Anunciar todas as categorias após a introdução`;
   - aba `Encerramento`, Rodapé das telas `Edição de testes`;
   - `Escape`.
4. `Começar` do início. Na abertura, `.rodape-palco` não aparece (contagem 0).
5. Avançar até `Categorias desta noite: …`. Conferir:
   - `.rodape-palco` visível com `Edição de testes`;
   - o fundo da caixa de cada `.item-cat-anuncio` ≤ o topo da caixa do rodapé.
6. Avançar até `Vencedores: Fulano 1 e Beltrana 1`: rodapé visível, e o fundo de cada `.card.vence` ≤ o topo do rodapé.
7. `Escape`, `Começar por` = `Categoria de teste 30`, `Começar`. Avançar até `Fim da premiação`: rodapé com contagem 0. `Ver créditos`, até `Créditos da noite`: contagem 0.

- [ ] **Step 2: Rodar e ver falhar**

Run: o E2E com `-g "rodapé:"`
Expected: falha porque `.rodape-palco` não existe.

- [ ] **Step 3: Implementar como em Files**

- [ ] **Step 4: Rodar e ver passar**

Run: o E2E do Step 2, mais `npm run check`.
Expected: passa; check com 0 erros.

- [ ] **Step 5: Commit**

```bash
git add "src/routes/hall-da-fama/cerimonia/[ano]/+page.svelte" tests/e2e/18-awards-titulo-tematico-encerramento.spec.ts
git commit -m "feat(hall): rodapé da equipe nas telas das categorias"
```

---

### Task 9: Verificação final, documentos e baseline

**Files:**

- Modify: `docs/superpowers/specs/2026-12-16-awards-titulo-tematico-encerramento-design.md`: a situação passa a ser `implementado em 16/12/2026 (aprovado em 16/12/2026)`.
- Modify: `docs/07-roadmap-proximas-ondas.md`, seção Hall da Fama:
  - **título da seção:** passa a ir até `0044_awards_titulo_tematico.sql`;
  - **item novo** "Título temático e encerramento animado (`0044_awards_titulo_tematico.sql`)", com D1–D5 do design;
  - **frases que a main tornou falsas:**
    - "exatamente um vencedor por categoria" e "O banco garante no máximo um vencedor por categoria" passam a dizer que há um ou mais vencedores (`0042_awards_multiplos_vencedores.sql`);
    - "no encerramento, ela vai embora por trás do bandô" passa a dizer que ela volta mergulhando e pousa com os louros;
    - "No encerramento, 'Publicar resultados'" passa a ser "Na última etapa (os créditos, quando ligados)";
  - **trilha sonora:** uma linha sobre a trilha da cerimônia (`0043_awards_trilha_sonora.sql`: tipo e momento `trilha`, até 12 MB, em loop e mais baixa durante os efeitos);
  - **linha de baseline:** com os números medidos.

- [ ] **Step 1: Verificar tudo**

Run, um por vez, guardando a saída em arquivos do scratchpad:

- `npm run check`;
- `npm test`;
- o E2E inteiro, sem filtro;
- `npm run build`;
- `npm run build:api`;
- `node deploy/peso-inicial.mjs`.

Expected:

- check com 0 erros;
- todos os testes passam;
- 18 arquivos E2E passam;
- os dois builds terminam bem;
- o peso inicial fica até 100 KB.

- [ ] **Step 2: Medir a baseline**

Rotas (`src/routes/api/**/+server.ts`), telas (`+page.svelte`), migrações (`.sql`), tabelas (`pgTable(` no schema), suítes de integração e de unidade, testes do Vitest e do Playwright (das saídas do Step 1) e o peso.

- [ ] **Step 3: Escrever os documentos como em Files**

- [ ] **Step 4: Revisão final do branch**

Ler o diff inteiro desde `5db3580` contra o design, sem subagente (preferência do usuário); registrar no ledger `Final review: self-review (no subagent tool)`. Cada problema Critical ou Important é corrigido com um teste que falha antes. Os menores vão para o ledger como "deferred".

- [ ] **Step 5: Commit e push**

```bash
git add docs/superpowers/specs/2026-12-16-awards-titulo-tematico-encerramento-design.md docs/07-roadmap-proximas-ondas.md
git commit -m "docs: título temático e encerramento no roadmap; baseline"
git push -u origin claude/cool-rubin-tzyvq1
```
