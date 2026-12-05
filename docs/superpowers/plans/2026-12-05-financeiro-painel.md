# Financeiro com painel — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** trocar a tela única do financeiro por um painel com cartões (saldo por conta,
contribuições do mês, último evento, lançamentos do mês, aprovações) que abrem telas próprias, com
um lançamento rápido em folha, contribuição mensal com mínimo e situação de cada pessoa, saldo
inicial, "entre contas" e resultado por evento.

**Architecture:** primeiro a base que não aparece (folga nos E2E, funções puras de dinheiro, mês e
contribuição, banco e totais), depois a API (lançar, saldo inicial e entre contas, contribuições,
painel e eventos) e por fim as telas, uma por tarefa, sempre com a tela antiga funcionando até o
painel novo entrar. As regras ficam em módulos pequenos: puras em `src/lib/shared/financeiro/`
(testadas em unidade, usadas pela API e pela tela), de servidor em `src/lib/server/financeiro/`, de
tela em `src/lib/financeiro/`. Rotas da API continuam finas.

**Tech Stack:** SvelteKit 2, Svelte 5 (runes), TypeScript, Drizzle + PostgreSQL (PGlite nos
testes), Zod, Vitest (`node`), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-financeiro-painel-design.md`

## Global Constraints

- Livro-caixa imutável (RN-21): `finance_transaction` só recebe INSERT; o único UPDATE permitido é
  a transição de aprovação que o gatilho já aceita. Correção é sempre estorno.
- Valores em centavos inteiros, nunca `float`. Texto em reais vira centavos só por
  `reaisParaCentavos`.
- Mês é texto `AAAA-MM`, calculado no fuso de Brasília, -03:00 fixo (como
  `src/lib/server/eventos/recorrencia.ts`).
- Permissão só por `can`/`groupsWhere` (`src/lib/server/policy/policy.ts`); a tela esconde, a API
  barra.
- "Quem gerencia o financeiro" = `can(actor, 'finance.approve') || can(actor, 'settings.manage')`.
- "Vê tudo" = `can(actor, 'finance.view_all') || can(actor, 'finance.view_group')` (escopo global).
- Quem não vê tudo nunca recebe da API valor de outra pessoa, saldo da equipe nem resultado de
  evento.
- Saldo inicial e "entre contas" ficam fora de arrecadado e despesas em todo o app, e dentro do
  saldo.
- Migração nova: `0030_financeiro_painel.sql`, com entrada no `_journal.json` (idx 30,
  `"when": 1797900000000`).
- Visual do polimento B:
  - `CardKpi` (classe `card-kpi`, já com o `--realce-cartao` da carta de jogador) e `.tabular` nos
    números;
  - `Vazio` com águia, `VistoDesenhado` e `.pop` ao salvar;
  - `Gaveta`, `Segmentos` e `Chips`;
  - tema claro e escuro e movimento reduzido;
  - nenhuma biblioteca nova.
- Celular primeiro (360 px), sem estouro horizontal (`verificarSemOverflow`).
- JS inicial do Início < 100 KB (`node deploy/peso-inicial.mjs`; hoje 81,2 KB).
- Textos da interface em português do Brasil, sem jargão.
- E2E:
  `CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test <spec> --trace off --reporter=line`.
  O banco do E2E é novo a cada execução e compartilhado entre os arquivos, que rodam em ordem
  alfabética: o `09-financeiro.spec.ts` encontra o que o 02 deixou (uma entrada de "Ofertas e
  doações" e a aprovação de despesas ligada).
- Commits terminam com as linhas de atribuição da sessão. Push só em `claude/cool-rubin-tzyvq1`.

## Review Focus

1. Pagamento às 22h do último dia do mês (já é o dia seguinte em UTC) contado no mês errado → Task 2
   (`mesDe`) e Task 5 ("mês de referência vem da data, no fuso de Brasília").
2. Estorno de uma contribuição que não reabre o mês → Task 7 ("estorno reabre o mês").
3. Pessoa com dois papéis e um mínimo para cada → Task 2 (`minimoDaPessoa`, "vale a maior").
4. Duas contas de banco ativas: lançamento em Pix sem conta escolhida → Task 5 (`contaPorMetodo` e
   "duas contas de banco: pede a conta").
5. Membro lendo pela API a situação de outra pessoa, o saldo ou o resultado de evento → Task 7
   ("membro vê só a própria linha") e Task 8 ("membro não vê saldo nem evento").

---

### Task 1: Folga no E2E (uma sessão por pessoa)

A suíte faz 20 logins de 127.0.0.1, o limite do servidor em 5 minutos. `entrarComo` passa a guardar
a sessão de cada pessoa e reaproveitá-la nos testes seguintes. Infra de teste: a prova é a suíte
inteira verde e a contagem de logins.

**Files:**

- Modify: `tests/e2e/helpers.ts` (`entrarComo`)

**Interfaces:**

- Produces: `entrarComo(page, identificador, senha = SENHA_DEV)` com a mesma assinatura; com
  `E2E_CONTAR_LOGINS=1` imprime `[e2e] login real: <identificador>` a cada login de verdade.

- [ ] **Step 1: Medir antes**

Run: `E2E_CONTAR_LOGINS=1 CI=1 PLAYWRIGHT_BROWSERS_PATH=/tmp/claude-0/s/408568641850/scratchpad/pw npx playwright test --trace off --reporter=line 2>&1 | tee /tmp/claude-0/s/408568641850/scratchpad/e2e-antes.txt | tail -3`
Expected: `18 passed` (a variável ainda não imprime nada; pela spec, hoje são 20 logins).

- [ ] **Step 2: Guardar e reaproveitar a sessão**

Em `tests/e2e/helpers.ts`:

- Um `Map<string, Awaited<ReturnType<BrowserContext['storageState']>>>` no módulo, por identificador
  (vale para o worker inteiro; `workers: 1`).
- Com `senha === SENHA_DEV` e sessão guardada:
  1. `page.context().addCookies(estado.cookies)`;
  2. `page.goto('/manifest.webmanifest')` (mesma origem, sem lógica do app);
  3. por `page.evaluate`, grava no `localStorage` cada item da origem do app guardado em
     `estado.origins` (entre eles o `eagles_token`);
  4. `page.goto('/inicio', { waitUntil: 'networkidle' })`.
     Se a URL final não for `/inicio` (sessão revogada, ex.: a Letícia sai no E2E 06), apaga a guardada
     e faz o login de verdade.
- Login de verdade: o corpo atual. Depois dele, com `SENHA_DEV`, guarda
  `await page.context().storageState()`. Com `E2E_CONTAR_LOGINS=1`, imprime a linha.

- [ ] **Step 3: Rodar a suíte e contar**

Run: o comando do Step 1, gravando em `e2e-depois.txt`, e depois
`grep -c "login real" /tmp/claude-0/s/408568641850/scratchpad/e2e-depois.txt`
Expected: `18 passed` e no máximo 8 logins reais.

- [ ] **Step 4: Commit**

```bash
git add tests/e2e/helpers.ts
git commit -m "test(e2e): uma sessão por pessoa, com folga no limite de logins"
```

---

### Task 2: Dinheiro, meses e situação das contribuições (funções puras)

**Files:**

- Create: `src/lib/shared/financeiro/dinheiro.ts`
- Create: `src/lib/shared/financeiro/meses.ts`
- Create: `src/lib/shared/financeiro/contribuicoes.ts`
- Create: `src/lib/shared/financeiro/tipos.ts`
- Modify: `src/lib/server/financeiro/calculos.ts` (passa a reexportar o que mudou de lugar)
- Test: `tests/unit/financeiro-meses.test.ts`, `tests/unit/financeiro-contribuicoes.test.ts`

**Interfaces:**

- Produces (`tipos.ts`):
  - `type Mes = string` (`AAAA-MM`);
  - `type SituacaoMes = 'pago' | 'parcial' | 'falta' | 'fora'`;
  - `type ResumoContribuinte = { situacao: SituacaoMes; pagoCents: number; faltaCents: number; mesesAtrasados: number }`.
- Produces (`dinheiro.ts`): `reaisParaCentavos(texto: string): number | null` e
  `formatarCentavos(cents: number): string`, movidas sem mudança de `calculos.ts`, que passa a fazer
  `export { reaisParaCentavos, formatarCentavos } from '$shared/financeiro/dinheiro'`.
- Produces (`meses.ts`):
  - `ehMes(v: unknown): v is Mes`;
  - `mesDe(instante: Date): Mes`;
  - `somarMeses(mes: Mes, n: number): Mes`;
  - `mesesEntre(inicio: Mes, fim: Mes): Mes[]`;
  - `mesesDoAno(ano: number): Mes[]`;
  - `rotuloMes(mes: Mes): string` (`dezembro/2026`);
  - `rotuloMesCurto(mes: Mes): string` (`dez/26`);
  - `limitesDoMes(mes: Mes): { inicio: Date; fim: Date }` (intervalo `[inicio, fim)`).
- Produces (`contribuicoes.ts`):
  - `type RegraMinimo = { roleKey: string | null; minAmountCents: number }`;
  - `minimoDaPessoa(regras: readonly RegraMinimo[], papeis: readonly string[]): number | null`;
  - `situacaoNoMes(pagoCents: number, minimoCents: number | null): 'pago' | 'parcial' | 'falta'`;
  - `resumoContribuinte(a: { inicio: Mes; fim: Mes | null; minimoCents: number | null; pagoPorMes: Readonly<Record<Mes, number>>; mes: Mes; mesAtual: Mes }): ResumoContribuinte`.

- [ ] **Step 1: Escrever os testes**

```ts
// tests/unit/financeiro-meses.test.ts
import { describe, expect, it } from 'vitest';
import {
	ehMes,
	limitesDoMes,
	mesDe,
	mesesDoAno,
	mesesEntre,
	rotuloMes,
	rotuloMesCurto,
	somarMeses
} from '../../src/lib/shared/financeiro/meses';

describe('meses no fuso de Brasília', () => {
	it('22h de 31 de dezembro em Brasília ainda é dezembro', () => {
		expect(mesDe(new Date('2027-01-01T01:00:00Z'))).toBe('2026-12');
	});
	it('meia-noite de 1º de dezembro em Brasília já é dezembro', () => {
		expect(mesDe(new Date('2026-12-01T03:00:00Z'))).toBe('2026-12');
	});
	it('soma e subtrai meses atravessando o ano', () => {
		expect(somarMeses('2026-11', 2)).toBe('2027-01');
		expect(somarMeses('2026-01', -1)).toBe('2025-12');
	});
	it('lista os meses de um intervalo, inclusive', () => {
		expect(mesesEntre('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
		expect(mesesEntre('2026-12', '2026-11')).toEqual([]);
		expect(mesesDoAno(2027)).toHaveLength(12);
		expect(mesesDoAno(2027)[0]).toBe('2027-01');
	});
	it('escreve o mês por extenso e curto', () => {
		expect(rotuloMes('2026-12')).toBe('dezembro/2026');
		expect(rotuloMesCurto('2026-03')).toBe('mar/26');
	});
	it('limites do mês começam à meia-noite de Brasília', () => {
		const { inicio, fim } = limitesDoMes('2026-12');
		expect(inicio.toISOString()).toBe('2026-12-01T03:00:00.000Z');
		expect(fim.toISOString()).toBe('2027-01-01T03:00:00.000Z');
	});
	it('reconhece só AAAA-MM válido', () => {
		expect(ehMes('2026-01')).toBe(true);
		expect(ehMes('2026-13')).toBe(false);
		expect(ehMes('2026-1')).toBe(false);
		expect(ehMes(202601)).toBe(false);
	});
});
```

```ts
// tests/unit/financeiro-contribuicoes.test.ts
import { describe, expect, it } from 'vitest';
import {
	minimoDaPessoa,
	resumoContribuinte,
	situacaoNoMes
} from '../../src/lib/shared/financeiro/contribuicoes';

const regras = [
	{ roleKey: 'conselheiro', minAmountCents: 3000 },
	{ roleKey: 'lider', minAmountCents: 5000 },
	{ roleKey: null, minAmountCents: 2000 }
];

describe('mínimo de cada pessoa', () => {
	it('dois papéis: vale a maior', () => {
		expect(minimoDaPessoa(regras, ['lider', 'conselheiro'])).toBe(5000);
	});
	it('sem regra do papel, vale a regra para todos', () => {
		expect(minimoDaPessoa(regras, ['membro'])).toBe(2000);
	});
	it('sem regra nenhuma, não há mínimo', () => {
		expect(minimoDaPessoa([], ['conselheiro'])).toBeNull();
		expect(
			minimoDaPessoa([{ roleKey: 'conselheiro', minAmountCents: 3000 }], ['membro'])
		).toBeNull();
	});
});

describe('situação no mês', () => {
	it('compara o que foi pago com o mínimo', () => {
		expect(situacaoNoMes(3000, 3000)).toBe('pago');
		expect(situacaoNoMes(4500, 3000)).toBe('pago');
		expect(situacaoNoMes(1000, 3000)).toBe('parcial');
		expect(situacaoNoMes(0, 3000)).toBe('falta');
	});
	it('sem mínimo, qualquer valor paga', () => {
		expect(situacaoNoMes(1, null)).toBe('pago');
		expect(situacaoNoMes(0, null)).toBe('falta');
	});
});

describe('resumo de quem contribui', () => {
	const base = { fim: null, minimoCents: 3000, mesAtual: '2026-12' };
	it('mês atual sem pagamento é falta, não atraso', () => {
		expect(
			resumoContribuinte({ ...base, inicio: '2026-12', pagoPorMes: {}, mes: '2026-12' })
		).toEqual({ situacao: 'falta', pagoCents: 0, faltaCents: 3000, mesesAtrasados: 0 });
	});
	it('mês passado incompleto vira atraso', () => {
		const r = resumoContribuinte({
			...base,
			inicio: '2026-10',
			pagoPorMes: { '2026-10': 3000, '2026-11': 1000 },
			mes: '2026-12'
		});
		expect(r.situacao).toBe('falta');
		expect(r.mesesAtrasados).toBe(1);
	});
	it('parcial mostra quanto falta', () => {
		const r = resumoContribuinte({
			...base,
			inicio: '2026-12',
			pagoPorMes: { '2026-12': 1000 },
			mes: '2026-12'
		});
		expect(r).toEqual({
			situacao: 'parcial',
			pagoCents: 1000,
			faltaCents: 2000,
			mesesAtrasados: 0
		});
	});
	it('fora da janela da pessoa', () => {
		const r = resumoContribuinte({
			...base,
			inicio: '2026-10',
			pagoPorMes: { '2026-10': 3000, '2026-11': 3000 },
			mes: '2026-09'
		});
		expect(r.situacao).toBe('fora');
		expect(r.mesesAtrasados).toBe(0);
	});
	it('quem saiu da lista não acumula atraso depois do fim', () => {
		const r = resumoContribuinte({
			...base,
			inicio: '2026-08',
			fim: '2026-09',
			pagoPorMes: {},
			mes: '2026-12'
		});
		expect(r.situacao).toBe('fora');
		expect(r.mesesAtrasados).toBe(2);
	});
	it('pagamento adiantado conta no mês dele', () => {
		const r = resumoContribuinte({
			...base,
			inicio: '2026-12',
			pagoPorMes: { '2027-01': 3000 },
			mes: '2027-01'
		});
		expect(r.situacao).toBe('pago');
	});
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/financeiro-meses.test.ts tests/unit/financeiro-contribuicoes.test.ts`
Expected: FAIL (módulos não existem).

- [ ] **Step 3: Implementar**

- `meses.ts`: desloca o instante em -3 h e lê ano e mês em UTC. `limitesDoMes` monta
  `AAAA-MM-01T00:00:00.000-03:00` e o do mês seguinte.
- `rotuloMes`: nomes dos meses em minúsculas, em português; `rotuloMesCurto`: três letras e o ano com
  dois dígitos.
- `resumoContribuinte`:
  - `fora` quando `mes < inicio` ou `mes > fim`; senão `situacaoNoMes`;
  - `faltaCents = max(0, minimo - pago)` em `parcial` e `falta`, e 0 em `pago` e `fora` (ou sem
    mínimo);
  - `mesesAtrasados` conta, de `inicio` até `min(fim, mesAtual - 1)`, os meses que não estão
    `pago`.

- [ ] **Step 4: Rodar e ver passar, com a suíte**

Run: `npx vitest run tests/unit/financeiro-meses.test.ts tests/unit/financeiro-contribuicoes.test.ts && npm test 2>&1 | tail -4`
Expected: PASS, suíte inteira verde (os testes de `calculos.ts` continuam passando pelo
reexport).

- [ ] **Step 5: Commit**

```bash
git add src/lib/shared/financeiro tests/unit/financeiro-meses.test.ts tests/unit/financeiro-contribuicoes.test.ts src/lib/server/financeiro/calculos.ts
git commit -m "feat(financeiro): dinheiro, meses e situação das contribuições"
```

---

### Task 3: Banco: mês de referência, entre contas, contribuintes e dados iniciais

**Files:**

- Modify: `src/lib/server/db/schema/index.ts`:
  - `financeCategory.systemKind`;
  - `financeTransaction.referenceMonth` e `transferId`;
  - tabela `financeContributor` com as relações.
- Create: `src/lib/server/db/migrations/0030_financeiro_painel.sql`
- Modify: `src/lib/server/db/migrations/meta/_journal.json`
- Modify: `src/lib/server/financeiro/categorias-iniciais.ts`
- Modify: `src/lib/server/bootstrap/catalogo.ts` (chama `garantirDadosFinanceiros` depois de
  `garantirCategoriasIniciais`)
- Modify: `src/routes/api/financeiro/categorias/[id]/+server.ts` (PUT e DELETE recusam categoria de
  sistema). O GET de `categorias` já devolve a linha inteira: `systemKind` vem sem mudança.
- Create: `tests/integration/helpers/financeiro.ts`
- Test: `tests/integration/financeiro-dados-iniciais.test.ts`

**Interfaces:**

- Produces (banco):
  - `finance_category.system_kind` (`text`, `null` | `'saldo_inicial'` | `'transferencia'`, com
    CHECK);
  - `finance_transaction.reference_month` (`text`, CHECK `^\d{4}-(0[1-9]|1[0-2])$`);
  - `finance_transaction.transfer_id` (`uuid`);
  - índices `finance_tx_reference_idx` (team, category, person, reference_month) e
    `finance_tx_transfer_idx`;
  - tabela `finance_contributor`:
    - colunas: `id`, `team_id`, `person_id`, `category_id`, `start_month`, `end_month` (null),
      `created_by_person_id`, `created_at`, `updated_at`;
    - UNIQUE (team, person, category);
    - CHECK de formato nos meses e `end_month >= start_month`.
- Produces (Drizzle): `financeContributor`, `financeTransaction.referenceMonth`,
  `financeTransaction.transferId`, `financeCategory.systemKind`.
- Produces (`categorias-iniciais.ts`):
  - `CATEGORIAS_INICIAIS` ganha `{ name: 'Vendas', slug: 'vendas', kind: 'entrada', isDonation: false }`;
  - `CATEGORIAS_DE_SISTEMA`:
    - `saldo-inicial`, entrada, `saldo_inicial`, nome "Saldo inicial";
    - `entre-contas-entrada`, entrada, `transferencia`, nome "Entre contas";
    - `entre-contas-saida`, saída, `transferencia`, nome "Entre contas";
  - `CONTAS_INICIAIS`: `{ name: 'Conta', kind: 'banco' }` e `{ name: 'Espécie', kind: 'especie' }`;
  - `garantirDadosFinanceiros(db, teamId): Promise<void>`: categorias de sistema e Vendas que
    faltarem, pelo slug; contas só se a equipe não tiver nenhuma;
  - `idCategoriaDeSistema(db, teamId, slug): Promise<string>`: lança erro se faltar.
- Produces (testes): `montarCenarioFinanceiro(): Promise<CenarioFinanceiro>`:
  - prepara o ambiente como o `api-financeiro.test.ts`, chama `criarBancoDeTeste`,
    `setTestDatabase`, as duas funções de dados iniciais e cria "Líder Ana" (lider, global),
    "Conselheira Marina" (conselheiro, global) e "Membro João" (membro, self);
  - devolve `{ ctx, pessoas, tokens, categorias: Record<slug, id>, contas: Record<nome, id>, fechar }`;
  - mais `req(method, path, token, body?)` e
    `criarPessoaComPapel(ctx, nome, email, roleKey, scope = 'global'): Promise<{ id; token }>`.

- [ ] **Step 1: Escrever os testes**

`tests/integration/financeiro-dados-iniciais.test.ts`:

- **"equipe nova nasce com Conta, Espécie, Vendas e as categorias de sistema":**
  - contas `['Conta', 'Espécie']` com `kind` `banco` e `especie`;
  - slugs incluem `vendas`, `saldo-inicial`, `entre-contas-entrada` e `entre-contas-saida`;
  - as três de sistema com `systemKind` preenchido.
- **"rodar de novo não duplica e não mexe no que a equipe criou":** depois de criar a conta "Caixa
  da tesouraria" numa equipe sem contas, chamar `garantirDadosFinanceiros` não cria Conta nem
  Espécie; chamar duas vezes mantém as contagens.
- **"a migração 0030 completa uma equipe que já existia":**
  - lê `0030_financeiro_painel.sql`, separa por `--> statement-breakpoint` e executa de novo só os
    `INSERT` (idempotentes) numa equipe criada depois das migrações, com uma categoria só;
  - Vendas, as três de sistema e as duas contas aparecem;
  - repetir não duplica.
- **"o gatilho barra trocar o mês de referência na aprovação":**
  - insere uma saída `pendente_aprovacao` com `reference_month = '2026-12'`;
  - `UPDATE` com `status = 'confirmada'` e `reference_month = '2026-11'` rejeita com `/imutável/`;
  - só `status` passa.
- **"categoria de sistema não se edita nem se apaga":** PUT e DELETE em
  `/api/financeiro/categorias/<saldo-inicial>` respondem 400 com
  `Categoria do sistema não pode ser alterada.`

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/integration/financeiro-dados-iniciais.test.ts`
Expected: FAIL (coluna, tabela e funções não existem).

- [ ] **Step 3: Implementar**

Migração, nesta ordem e separada por `--> statement-breakpoint`:

1. As colunas, os CHECKs e os índices.
2. A tabela `finance_contributor`.
3. `CREATE OR REPLACE FUNCTION impedir_mutacao_financeiro()`: igual à de 0005, com
   `AND NEW.reference_month IS NOT DISTINCT FROM OLD.reference_month AND NEW.transfer_id IS NOT DISTINCT FROM OLD.transfer_id`
   na transição de aprovação.
4. Os `INSERT ... SELECT ... WHERE NOT EXISTS`, como na 0029:
   - Vendas e as categorias de sistema, por slug;
   - as duas contas para equipe sem nenhuma conta.

Schema Drizzle igual à migração. A entrada no `_journal.json` segue a Global Constraint.

- [ ] **Step 4: Rodar e ver passar, com a suíte**

Run: `npx vitest run tests/integration/financeiro-dados-iniciais.test.ts && npm test 2>&1 | tail -4`
Expected: PASS e suíte verde.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/db src/lib/server/financeiro/categorias-iniciais.ts src/lib/server/bootstrap/catalogo.ts src/routes/api/financeiro/categorias tests/integration/helpers/financeiro.ts tests/integration/financeiro-dados-iniciais.test.ts
git commit -m "feat(financeiro): mês de referência, entre contas, contribuintes e dados iniciais"
```

---

### Task 4: Totais com saldo inicial e entre contas, somados sobre tudo

**Files:**

- Modify: `src/lib/server/financeiro/calculos.ts`
- Create: `src/lib/server/financeiro/visibilidade.ts`
- Create: `src/routes/api/financeiro/permissoes/+server.ts` (GET)
- Modify: `src/routes/api/financeiro/movimentacoes/+server.ts` (GET)
- Modify: `src/routes/api/inicio/+server.ts` (~linha 577), `src/lib/server/ia/perguntas.ts`
  (~456), `src/routes/api/ia/analisar/+server.ts` (~98): selecionam `systemKind` pelo join com a
  categoria
- Modify: `src/lib/shared/financeiro/tipos.ts`
- Test: `tests/unit/financeiro.test.ts` (casos novos), `tests/integration/api-financeiro-filtros.test.ts`
  e `tests/integration/api-financeiro.test.ts` (um caso novo em cada)

**Interfaces:**

- Consumes: `financeCategory.systemKind` (Task 3).
- Produces (`calculos.ts`):
  - `MovimentacaoParaCalculo` ganha `systemKind: string | null`, **obrigatório**, para o TypeScript
    apontar todo chamador;
  - `ResumoFinanceiro` ganha `saldoInicialCents`;
  - `saldosPorConta(movs: readonly { accountId: string | null; kind: string; amountCents: number; status: string }[]): Map<string | null, number>`:
    só confirmadas, entrada soma e saída subtrai.
- Produces (`visibilidade.ts`):
  - `type EscopoFinanceiro = { veTudo: boolean; grupos: string[]; proprio: boolean }`;
  - `escopoFinanceiro(actor: Actor): EscopoFinanceiro`;
  - `podeVerMovimentacao(escopo, mov: { groupId: string | null; personId: string | null }, personId: string): boolean`;
  - `podeGerenciarFinanceiro(actor: Actor): boolean`;
  - `permissoesFinanceiro(banco, actor): Promise<PermissoesFinanceiro>` (o bloco que hoje está no
    GET, mais `veTudo` e `podeGerenciar`).
- Produces (`tipos.ts`):
  - `PermissoesFinanceiro = { veTudo; podeLancar; podePedir; podeEstornar; podeGerenciar; podeRevisar; podeAprovar; aprovacaoDespesasAtiva }`
    (todos `boolean`);
  - `LinhaMovimentacao`: o formato atual de cada linha do GET, mais
    `systemKind: 'saldo_inicial' | 'transferencia' | null`, `referenceMonth: Mes | null` e
    `transferId: string | null`.
- Produces (rota): GET `/api/financeiro/permissoes` → `{ permissoes: PermissoesFinanceiro }`, 403
  para quem não tem nenhuma permissão de financeiro. A folha da Task 9 e as telas sem outra fonte
  (Ajustes) leem daí.
- O GET de `/movimentacoes` continua mandando `podeGerenciarCategorias` (igual a `podeGerenciar`)
  até a Task 13 apagar a tela antiga.

- [ ] **Step 1: Escrever os testes**

Em `tests/unit/financeiro.test.ts`, com `mov(kind, cents, extra)` montando
`{ kind, amountCents, status: 'confirmada', reversesTransactionId: null, systemKind: null, ...extra }`:

- **"saldo inicial entra no saldo e não no arrecadado":**
  - movimentos: saldo inicial (entrada, 10000), entrada 3000 e saída 1000;
  - resultado: arrecadado 3000, despesas 1000, saldo inicial 10000, saldo 12000.
- **"entre contas não muda arrecadado, despesas nem saldo":**
  - movimentos: saída 5000 e entrada 5000, as duas `transferencia`;
  - resultado: tudo 0.
- **"estorno do saldo inicial zera o saldo inicial":**
  - movimentos: entrada 10000 `saldo_inicial` e saída 10000 `saldo_inicial` com
    `reversesTransactionId`;
  - resultado: saldo inicial 0 e saldo 0.
- **"saldo por conta soma entradas e tira saídas, só confirmadas":**
  - A: entrada 10000 e saída 5000;
  - B: saída 2000 e entrada 5000;
  - pendente em A: 999 (não conta);
  - resultado: A 5000, B 3000.

Em `tests/integration/api-financeiro-filtros.test.ts`:

- **"o resumo soma além das 200 linhas da página":**
  - insere direto no banco 205 entradas de 100 centavos;
  - o GET devolve `movimentacoes.length === 200` e `resumo.arrecadadoCents === 20500`.

Em `tests/integration/api-financeiro.test.ts`:

- **"permissões do financeiro por papel":**
  - líder: `veTudo`, `podeLancar` e `podeGerenciar` verdadeiros;
  - membro: os três falsos.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/financeiro.test.ts tests/integration/api-financeiro-filtros.test.ts tests/integration/api-financeiro.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

- **`calcularResumoFinanceiro`:**
  - `transferencia` não entra em nada;
  - `saldo_inicial` soma em `saldoInicialCents` (a saída, que é o estorno dele, subtrai);
  - `saldoCents = saldoInicial + arrecadado - despesas`.
- **GET `/movimentacoes`:**
  - aplica `escopoFinanceiro`/`podeVerMovimentacao`;
  - as linhas ganham os três campos;
  - o `resumo` sai de uma segunda consulta com os mesmos filtros e **sem** `limit`, só com as
    colunas do cálculo, filtrada pelo mesmo escopo.
- **Outros chamadores:** cada um faz `innerJoin(financeCategory, …)` e passa `systemKind`.

- [ ] **Step 4: Rodar e ver passar, com `check` e a suíte**

Run: `npx vitest run tests/unit/financeiro.test.ts tests/integration/api-financeiro-filtros.test.ts tests/integration/api-financeiro.test.ts && npm run check 2>&1 | tail -3 && npm test 2>&1 | tail -4`
Expected: PASS, `svelte-check found 0 errors`, suíte verde.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server src/routes/api src/lib/shared/financeiro/tipos.ts tests/unit/financeiro.test.ts tests/integration/api-financeiro-filtros.test.ts tests/integration/api-financeiro.test.ts
git commit -m "fix(financeiro): saldo soma tudo; saldo inicial e entre contas fora de arrecadado e despesas"
```

---

### Task 5: Lançar: conta pela forma de pagamento, meses e vendas em duas partes

**Files:**

- Create: `src/lib/server/financeiro/config-contribuicao.ts`
- Create: `src/lib/server/financeiro/lancamento.ts`
- Modify: `src/routes/api/financeiro/movimentacoes/+server.ts` (POST fica fino e chama
  `registrarLancamento`)
- Modify: `src/routes/api/financeiro/movimentacoes/[id]/estornar/+server.ts` (copia
  `referenceMonth`)
- Modify: `src/lib/shared/financeiro/tipos.ts` (`ConfigContribuicao`)
- Test: `tests/unit/financeiro-lancamento.test.ts`, `tests/integration/financeiro-lancamento.test.ts`

**Interfaces:**

- Consumes: `mesDe`, `rotuloMes`, `ehMes` (Task 2); colunas e categorias de sistema (Task 3);
  `podeGerenciarFinanceiro` (Task 4).
- Produces (`config-contribuicao.ts`):
  - `CHAVE_CONFIG_CONTRIBUICAO = 'financeiro.contribuicao_mensal'`;
  - `configContribuicaoSchema = z.object({ categoriaId: z.string().uuid(), inicio: <Mes> }).strict()`;
  - `type ConfigContribuicao = { categoriaId: string; inicio: Mes }`, declarado em
    `src/lib/shared/financeiro/tipos.ts` (a tela também usa);
  - `lerConfigContribuicao(banco, teamId): Promise<ConfigContribuicao | null>`;
  - `salvarConfigContribuicao(banco, teamId, config, porPersonId): Promise<void>` (mesmo padrão de
    `lerConfigAprovacao`/`salvarConfigAprovacao`).
- Produces (`lancamento.ts`):
  - `lancamentoSchema` (Zod): o corpo atual, mais:
    - `referenceMonths?: Mes[]` (1–24, sem repetição);
    - `partes?: { paymentMethod; amountCents }[]` (1–2, formas diferentes, só entrada);
    - `description` opcional (`''` = automática).
      `amountCents` passa a ser opcional: exatamente um entre `amountCents` e `partes`.
  - `contaPorMetodo(contas: readonly { id: string; kind: string; active: boolean }[], metodo: string): { contaId: string | null } | { erro: 'ambigua' }`:
    - `especie` procura contas `especie`/`caixa`; as outras formas procuram `banco`/`pix`;
    - só contas ativas;
    - 0 achadas → `null`; 1 → ela; mais de uma → `ambigua`.
  - `descricaoAutomatica(a: { categoriaNome: string; mensal: boolean; mes?: Mes; eventoTitulo?: string | null }): string`:
    - mensal → `Contribuição de dezembro/2026`;
    - com evento → `Vendas: Bazar`;
    - senão, o nome da categoria.
  - `registrarLancamento(banco, actor, dados): Promise<ResultadoLancamento>`;
  - `type ResultadoLancamento = { ok: true; movimentacoes: FinanceTransactionRow[]; mensagem: string } | { ok: false; status: 400 | 403 | 404 | 409; erro: string }`.
- POST responde `201 { ok: true, movimentacao: movimentacoes[0], movimentacoes, mensagem }`
  (compatível com quem lia `movimentacao`).

Regras do `registrarLancamento`, além das de hoje (pedido de membro, permissão, grupo, evento,
pessoa, RN-22, plano de aprovação, auditoria):

| Situação                                       | Resposta                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| `occurredAt` mais de 60 s no futuro            | 400 `A data não pode ser no futuro.`                                                 |
| categoria com `systemKind`                     | 400 `Esta categoria é do sistema: use o saldo inicial ou o entre contas.`            |
| `referenceMonths` fora da categoria mensal     | 400 `Mês de referência só vale para a contribuição mensal.`                          |
| categoria mensal sem `personId`                | 400 `Informe quem pagou.`                                                            |
| categoria mensal sem `referenceMonths`         | um mês: `mesDe(occurredAt ?? agora)`                                                 |
| categoria mensal abaixo do mínimo              | aceita (RN-22 continua recusando nas outras categorias)                              |
| sem `accountId`, `contaPorMetodo` ambígua      | 400 `Escolha a conta.`                                                               |
| `accountId` de outra equipe ou inativa         | 404 `Conta não encontrada.`                                                          |
| pedido de membro                               | conta `null`, como hoje                                                              |
| linhas                                         | uma por mês ou por parte, todas numa `banco.transaction`; auditoria por linha        |
| aviso à pessoa (entrada confirmada com pessoa) | **um** por pedido, com o total e, com vários meses, `(outubro/2026 a dezembro/2026)` |
| mensagem                                       | uma linha: a de hoje; várias: `3 lançamentos registrados no livro-caixa.`            |

- [ ] **Step 1: Escrever os testes**

Unidade (`tests/unit/financeiro-lancamento.test.ts`):

- `contaPorMetodo`:
  - "dinheiro vai para a espécie";
  - "pix vai para a conta";
  - "duas contas de banco ficam ambíguas";
  - "conta desativada não conta";
  - "sem contas, fica sem conta" (`{ contaId: null }`).
- `descricaoAutomatica`:
  - mensal com `'2026-12'` → `'Contribuição de dezembro/2026'`;
  - com evento → `'Vendas: Bazar de dezembro'`;
  - sem nada → `'Materiais'`.

Integração (`tests/integration/financeiro-lancamento.test.ts`, com `montarCenarioFinanceiro`; a
categoria mensal é "Contribuições", ligada por `salvarConfigContribuicao` com `inicio` = mês atual):

- "Pix vai para Conta e dinheiro para Espécie"
- "duas contas de banco: pede a conta" (400 `Escolha a conta.`)
- "contribuição de três meses cria três lançamentos e um aviso":
  - os três `referenceMonth` e 3000 em cada;
  - uma só notificação `financeiro` para a pessoa.
- "contribuição abaixo do mínimo é aceita na categoria mensal":
  - com regra mensal de 3000 para conselheiro, 1000 responde 201;
  - em "Inscrições e eventos" com regra de 3000, 1000 responde 400 `/O valor mínimo/`.
- "mês de referência vem da data, no fuso de Brasília": `occurredAt` `2026-12-01T01:30:00.000Z`
  dá `referenceMonth` `'2026-11'`.
- "mês de referência só na contribuição mensal" (em Vendas: 400)
- "venda em duas partes":
  - `partes` Pix 12000 e espécie 8000, com evento;
  - duas linhas, uma na Conta e outra na Espécie;
  - descrição `Vendas: <título do evento>`.
- "descrição em branco vira automática" (`'Contribuição de <mês atual por extenso>'`)
- "data no futuro é recusada"
- "categoria de sistema não se lança por aqui"
- "estorno de contribuição leva o mês de referência"

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/financeiro-lancamento.test.ts tests/integration/financeiro-lancamento.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar** conforme as Interfaces e a tabela acima.

- [ ] **Step 4: Rodar e ver passar, com a suíte**

Run: `npx vitest run tests/unit/financeiro-lancamento.test.ts tests/integration/financeiro-lancamento.test.ts tests/integration/api-financeiro.test.ts && npm test 2>&1 | tail -4`
Expected: PASS. O `api-financeiro.test.ts` de hoje continua verde sem mudança.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/financeiro src/routes/api/financeiro/movimentacoes src/lib/shared/financeiro/tipos.ts tests/unit/financeiro-lancamento.test.ts tests/integration/financeiro-lancamento.test.ts
git commit -m "feat(financeiro): lançar com conta pela forma de pagamento, meses de referência e vendas em duas partes"
```

---

### Task 6: Saldo inicial, entre contas e contas

**Files:**

- Create: `src/routes/api/financeiro/saldo-inicial/+server.ts` (POST)
- Create: `src/routes/api/financeiro/transferencias/+server.ts` (POST)
- Create: `src/routes/api/financeiro/contas/[id]/+server.ts` (PUT)
- Modify: `src/routes/api/financeiro/contas/+server.ts` (GET: `?todas=1` e `saldoInicial`)
- Modify: `src/routes/api/financeiro/movimentacoes/[id]/estornar/+server.ts` (entre contas)
- Test: `tests/integration/financeiro-contas.test.ts`

**Interfaces:**

- Consumes: `idCategoriaDeSistema` (Task 3); `podeGerenciarFinanceiro` (Task 4).
- Produces:
  - **POST `/api/financeiro/saldo-inicial`**, corpo `{ accountId, amountCents, occurredAt? }`:
    - só quem gerencia (403 para os demais);
    - cria entrada confirmada na categoria `saldo-inicial`, forma `outro`, descrição
      `Saldo inicial: <conta>`, nunca pendente;
    - 409 `Esta conta já tem saldo inicial. Para corrigir, estorne o lançamento e lance de novo.`
      quando já existe um sem estorno;
    - responde 201 `{ ok, movimentacao }`.
  - **POST `/api/financeiro/transferencias`**, corpo
    `{ deContaId, paraContaId, amountCents, occurredAt?, description? }`:
    - precisa de `finance.create` global (403);
    - 400 `Escolha duas contas diferentes.`;
    - cria a saída (`entre-contas-saida`) e a entrada (`entre-contas-entrada`) com o mesmo
      `transferId`, forma `transferencia`, confirmadas, numa `banco.transaction`;
    - descrição padrão `Entre contas: <de> → <para>`;
    - responde 201 `{ ok, movimentacoes: [saida, entrada] }`.
  - **PUT `/api/financeiro/contas/[id]`**, corpo `{ name?, active? }`:
    - só quem gerencia;
    - 400 `Já existe uma conta com este nome.`;
    - 404 para conta de outra equipe.
  - **GET `/api/financeiro/contas`:**
    - cada conta: `{ id, name, kind, active, saldoInicial: { movimentacaoId, amountCents, occurredAt } | null }`;
    - `?todas=1` inclui as inativas (só para quem gerencia).
  - **Estorno de um lado do entre contas:** estorna os dois numa transação; os dois estornos
    compartilham um `transferId` novo; responde `{ ok, estornos }`.

- [ ] **Step 1: Escrever os testes**

`tests/integration/financeiro-contas.test.ts`:

- **"saldo inicial: só quem gerencia, uma vez por conta":**
  - conselheira 403, líder 201;
  - segunda vez 409 com a mensagem;
  - depois do estorno, 201 de novo.
- **"saldo inicial não passa por aprovação":** com a flag `aprovacao_despesas` ligada, `status`
  `confirmada`.
- **"entre contas cria os dois lados ligados":**
  - saída e entrada, contas certas, mesmo `transferId`;
  - `calcularResumoFinanceiro` das duas dá tudo 0.
- **"entre contas com a mesma conta é recusado"** (400)
- **"estornar um lado do entre contas desfaz os dois":** 2 estornos; estornar o outro lado depois
  dá 400 `/já foi estornada/`.
- **"membro não cria entre contas"** (403)
- **"renomear e desativar conta":**
  - renomear para "Nubank": 200; nome repetido: 400;
  - desativada some do GET padrão e aparece em `?todas=1`;
  - `saldoInicial` aparece na conta que tem.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/integration/financeiro-contas.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar** conforme as Interfaces, com auditoria
      (`finance.opening_balance`, `finance.transfer_created`, `finance.account_updated`).

- [ ] **Step 4: Rodar e ver passar, com a suíte**

Run: `npx vitest run tests/integration/financeiro-contas.test.ts && npm test 2>&1 | tail -4`
Expected: PASS e suíte verde.

- [ ] **Step 5: Commit**

```bash
git add src/routes/api/financeiro tests/integration/financeiro-contas.test.ts
git commit -m "feat(financeiro): saldo inicial, entre contas e edição de contas"
```

---

### Task 7: Contribuições: configuração, lista e situação do mês (API)

**Files:**

- Create: `src/lib/server/financeiro/contribuicoes.ts`
- Create: `src/routes/api/financeiro/contribuicoes/+server.ts` (GET)
- Create: `src/routes/api/financeiro/contribuicoes/config/+server.ts` (GET, PUT)
- Create: `src/routes/api/financeiro/contribuintes/+server.ts` (POST)
- Create: `src/routes/api/financeiro/contribuintes/[id]/+server.ts` (PATCH)
- Modify: `src/lib/shared/financeiro/tipos.ts`
- Test: `tests/integration/financeiro-contribuicoes.test.ts`

**Interfaces:**

- Consumes: `resumoContribuinte`, `minimoDaPessoa`, meses (Task 2); `financeContributor` (Task 3);
  `escopoFinanceiro`, `podeGerenciarFinanceiro` (Task 4); `lerConfigContribuicao`,
  `salvarConfigContribuicao` (Task 5).
- Produces (`tipos.ts`):
  - `type CelulaMes = { pagoCents: number; situacao: SituacaoMes }`;
  - `type LinhaContribuinte`:
    - identificação: `contribuinteId`, `personId`, `nome`;
    - janela: `inicio: Mes` (o efetivo, o maior entre o geral e o da pessoa) e `fim: Mes | null`;
    - situação: `minimoCents: number | null` e os campos de `ResumoContribuinte` para o mês
      pedido;
    - `mesesEmAberto: Mes[]`: os meses passados não pagos desde o início, de qualquer ano (os que
      `mesesAtrasados` conta); a folha oferece esses meses;
    - `meses: Record<Mes, CelulaMes>`, os 12 meses do ano do mês pedido.
  - `type ContribuicoesDoMes`:
    - `config: ConfigContribuicao | null`, `mes: Mes`, `mesAtual: Mes`;
    - `linhas: LinhaContribuinte[]`: quem tem janela no ano do mês, em ordem de nome `pt-BR`;
    - `foraDaLista: { personId: string; nome: string }[]`;
    - `podeGerenciar` e `podeLancar` (`boolean`).
- Produces (`contribuicoes.ts`):
  - `montarContribuicoes(banco, actor, mes: Mes, agora = new Date()): Promise<ContribuicoesDoMes>`;
  - `semearContribuintes(banco, teamId, categoriaId, inicio: Mes, porPersonId): Promise<number>`:
    - inclui pessoas com papel `lider` ou `conselheiro`, sem o Master (`naoEhMaster`);
    - `onConflictDoNothing`;
  - `pagoPorMes(banco, teamId, categoriaId, personIds: string[], de: Mes, ate: Mes): Promise<Map<string, Record<Mes, number>>>`:
    - soma por `reference_month` as linhas confirmadas da categoria;
    - entrada soma e saída (o estorno) subtrai.
- Produces (rotas):
  - **GET `/api/financeiro/contribuicoes?mes=AAAA-MM`:** o mês padrão é o atual; 403 sem nenhuma
    permissão de financeiro.
    - Quem vê tudo: todas as linhas.
    - Os demais: só a própria (ou nenhuma), com `foraDaLista` vazio.
  - **GET `/config`:** `{ config }`.
  - **PUT `/config`**, corpo `{ categoriaId, inicio }`:
    - só quem gerencia;
    - a categoria precisa ser de entrada, ativa, sem doação e sem `systemKind`, senão 400
      `Escolha uma categoria de entrada que não seja doação.`;
    - semeia os contribuintes se a categoria ainda não tem nenhum;
    - responde `{ ok, config, incluidos }`.
  - **POST `/api/financeiro/contribuintes`**, corpo `{ personId, inicio? }`:
    - só quem gerencia;
    - 409 `Ligue a contribuição mensal nos Ajustes primeiro.` sem configuração;
    - 409 `Esta pessoa já está na lista.` se já estiver;
    - quem tinha saído volta (zera `fim`, 200); quem é novo entra (201);
    - o `inicio` padrão é o mês atual.
  - **PATCH `/api/financeiro/contribuintes/[id]`**, corpo `{ inicio?, fim? }`:
    - só quem gerencia;
    - 400 `O fim não pode ser antes do início.`

- [ ] **Step 1: Escrever os testes**

`tests/integration/financeiro-contribuicoes.test.ts`, com os meses relativos ao relógio real:
`const atual = mesDe(new Date())`.

- **"ligar a contribuição inclui conselheiros e líderes":** `incluidos` igual ao número de
  líderes e conselheiros do cenário; nenhum Master.
- **"só quem gerencia liga a contribuição":** a conselheira recebe 403.
- **"a situação do mês segue os pagamentos e o mínimo":**
  - regra mensal de 3000 para conselheiro;
  - pagamentos: 3000 da pessoa A e 1000 da pessoa B;
  - resultado: A `pago`; B `parcial` com `faltaCents` 2000; C `falta`.
- **"estorno reabre o mês":** estornar o pagamento de A deixa A `falta`.
- **"mês passado sem pagar vira atraso":** `inicio = somarMeses(atual, -2)` e nenhum pagamento
  dão `mesesAtrasados` 2 e `mesesEmAberto` igual a `[somarMeses(atual, -2), somarMeses(atual, -1)]`.
- **"membro vê só a própria linha":**
  - membro contribuinte recebe uma linha, a dele;
  - membro fora da lista recebe `linhas` e `foraDaLista` vazios.
- **"incluir e tirar contribuinte":**
  - POST com o membro: 201; de novo: 409;
  - PATCH com `fim` e depois `fim` antes do `inicio`: 400.
- **"fora da lista sugere quem virou conselheiro depois":** um conselheiro criado depois da
  configuração aparece em `foraDaLista` para a líder.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/integration/financeiro-contribuicoes.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar**

`montarContribuicoes`:

1. Lê a configuração, os contribuintes da categoria, os papéis de cada um e as regras mensais
   ativas da categoria.
2. Chama `pagoPorMes` do menor início até o maior entre dezembro do ano pedido e o mês atual.
3. Monta cada linha com `resumoContribuinte` e as células com `situacaoNoMes`, marcando `fora`
   onde cabe.

- [ ] **Step 4: Rodar e ver passar, com a suíte**

Run: `npx vitest run tests/integration/financeiro-contribuicoes.test.ts && npm test 2>&1 | tail -4`
Expected: PASS e suíte verde.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/financeiro/contribuicoes.ts src/routes/api/financeiro/contribuicoes src/routes/api/financeiro/contribuintes src/lib/shared/financeiro/tipos.ts tests/integration/financeiro-contribuicoes.test.ts
git commit -m "feat(financeiro): contribuição mensal com lista de contribuintes e situação do mês"
```

---

### Task 8: Painel e resultado por evento (API)

**Files:**

- Create: `src/lib/server/financeiro/painel.ts`
- Create: `src/routes/api/financeiro/painel/+server.ts` (GET)
- Create: `src/routes/api/financeiro/eventos/+server.ts` (GET)
- Create: `src/routes/api/financeiro/eventos/[id]/+server.ts` (GET)
- Modify: `src/lib/shared/financeiro/tipos.ts`
- Test: `tests/integration/financeiro-painel.test.ts`

**Interfaces:**

- Consumes: `calcularResumoFinanceiro`, `saldosPorConta`, `permissoesFinanceiro`,
  `escopoFinanceiro` (Task 4); `montarContribuicoes` (Task 7); `limitesDoMes`, `mesDe` (Task 2).
- Produces (`tipos.ts`):
  - `type SaldoConta = { contaId: string | null; nome: string; saldoCents: number }`;
  - `type ResultadoEvento = { eventoId: string; titulo: string; inicio: string; entradasCents: number; saidasCents: number; resultadoCents: number }`;
  - `type PainelFinanceiro`:
    - `permissoes: PermissoesFinanceiro`;
    - `saldo: { totalCents: number; contas: SaldoConta[] } | null`;
    - `mes: { mes: Mes; quantidade: number; entradasCents: number; saidasCents: number }`;
    - `contribuicoes`, um destes ou `null`:
      - `{ tipo: 'equipe'; mes: Mes; pagaram: number; total: number; atrasados: number }`;
      - `{ tipo: 'pessoal'; mes: Mes; situacao: SituacaoMes; faltaCents: number; mesesAtrasados: number }`;
    - `ultimoEvento: ResultadoEvento | null`;
    - `aprovacoesPendentes: number | null`;
    - `primeiroUso: boolean`.
- Produces (`painel.ts`):
  - `montarPainel(banco, actor, agora = new Date()): Promise<PainelFinanceiro>`;
  - `resultadosPorEvento(banco, teamId, eventoId?: string): Promise<ResultadoEvento[]>`:
    - linhas confirmadas, sem `systemKind`, com evento;
    - `calcularResumoFinanceiro` por evento;
    - ordem: início do evento, do mais recente para o mais antigo.
- Regras de `montarPainel`:

| Campo                 | Regra                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `saldo`               | só para quem vê tudo; `saldosPorConta` sobre todas as linhas confirmadas; todas as contas ativas, mesmo com 0; "Sem conta" só se diferente de 0 |
| `mes`                 | linhas confirmadas do mês atual, visíveis pelo escopo e sem `systemKind`: quantidade, arrecadado e despesas                                     |
| `contribuicoes`       | sem configuração: `null`; vê tudo: `equipe` (linhas fora de `fora`); contribuinte: `pessoal`; outros: `null`                                    |
| `ultimoEvento`        | só para quem vê tudo: o primeiro de `resultadosPorEvento`                                                                                       |
| `aprovacoesPendentes` | com aprovação ligada e quem revisa ou aprova: quantas linhas `pendente_aprovacao` na equipe; senão `null`                                       |
| `primeiroUso`         | quem gerencia e a equipe não tem nenhuma linha em `finance_transaction`                                                                         |

- Rotas:
  - **GET `/api/financeiro/painel`:** 403 sem nenhuma permissão de financeiro.
  - **GET `/api/financeiro/eventos`:** `{ eventos }`, só para quem vê tudo (403).
  - **GET `/api/financeiro/eventos/[id]`:** `{ evento, podeLancar }`, com zeros se não houver
    lançamentos.
    - 403 para quem não vê tudo;
    - 404 `Evento não encontrado.` para evento de outra equipe.
    - A lista de lançamentos do evento vem do GET `/movimentacoes?eventoId=`, que já existe.

- [ ] **Step 1: Escrever os testes**

`tests/integration/financeiro-painel.test.ts`:

- **"painel da líder: saldo por conta e total":**
  - lançamentos:
    - saldo inicial: Conta 10000 e Espécie 2000;
    - venda em espécie: 3000;
    - entre contas de Espécie para Conta: 4000;
  - resultado: total 15000; Conta 14000; Espécie 1000.
- **"o mês não conta saldo inicial nem entre contas":** `mes` com `entradasCents` 3000,
  `saidasCents` 0 e `quantidade` 1.
- **"membro não vê saldo nem evento":** `saldo` null e `ultimoEvento` null; eventos 403.
- **"primeiro uso só sem nenhum lançamento":**
  - em equipe vazia, `true` para a líder e `false` para a conselheira;
  - depois de um lançamento, `false`.
- **"resultado do evento: o que entrou menos o que saiu":**
  - lançamentos: vendas de 12000 e 8000, e saída de Materiais de 5000, todas no evento;
  - resultado: `resultadoCents` 15000;
  - o evento é o primeiro de `/eventos` e o `ultimoEvento` do painel.
- **"evento de outra equipe é 404"**
- **"aprovações pendentes só para quem decide":**
  - flag ligada e pedido do membro pendente;
  - líder recebe 1, membro recebe `null`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/integration/financeiro-painel.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar** conforme as Interfaces e a tabela.

- [ ] **Step 4: Rodar e ver passar, com a suíte**

Run: `npx vitest run tests/integration/financeiro-painel.test.ts && npm test 2>&1 | tail -4`
Expected: PASS e suíte verde.

- [ ] **Step 5: Commit**

```bash
git add src/lib/server/financeiro/painel.ts src/routes/api/financeiro/painel src/routes/api/financeiro/eventos src/lib/shared/financeiro/tipos.ts tests/integration/financeiro-painel.test.ts
git commit -m "feat(financeiro): painel com saldo por conta, mês, contribuições e resultado por evento"
```

---

### Task 9: Cliente e folha de lançamento

**Files:**

- Create: `src/lib/financeiro/cliente.ts`
- Create: `src/lib/financeiro/formulario.ts`
- Create: `src/lib/financeiro/FolhaLancamento.svelte`
- Create: `src/lib/financeiro/LancarFlutuante.svelte`
- Test: `tests/unit/financeiro-formulario.test.ts`

**Interfaces:**

- Consumes: tipos das Tasks 4, 7 e 8; `reaisParaCentavos`, `rotuloMesCurto` (Task 2).
- Produces (`cliente.ts`): funções sobre `apiFetch` que lançam `Error(corpo.erro ?? 'Não foi possível concluir. Tente de novo.')`:
  - leitura: `buscarPermissoes()`, `buscarPainel()`, `buscarContribuicoes(mes?)`,
    `buscarEventosFinanceiro()`, `buscarEventoFinanceiro(id)`,
    `buscarMovimentacoes(params: URLSearchParams)`;
  - contas: `buscarContas(todas = false)`, `criarConta(...)`, `atualizarConta(id, dados)`;
  - lançamentos: `lancar(rota, corpo)`, `lancarSaldoInicial(...)`, `estornar(id, motivo)`;
  - contribuição: `salvarConfigContribuicao(...)`, `incluirContribuinte(...)`,
    `atualizarContribuinte(...)`.
- Produces (`formulario.ts`):
  - `type EstadoFolha`, com os campos:

    | Grupo           | Campos                                                                                                                                                                                                                     |
    | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
    | sempre          | `tipo: 'entrada' \| 'saida' \| 'entre_contas'`; `valorTexto: string`; `categoriaId: string \| null`; `metodo: 'pix' \| 'especie' \| 'cartao' \| 'transferencia'`; `contaId: string \| null`; `data: string` (`AAAA-MM-DD`) |
    | contribuição    | `pessoaId: string \| null`; `meses: Mes[]`                                                                                                                                                                                 |
    | vendas          | `eventoId: string \| null`; `pixTexto: string`; `dinheiroTexto: string`                                                                                                                                                    |
    | "Mais detalhes" | `grupoId: string \| null`; `descricao: string`; `comprovanteUrl: string \| null`                                                                                                                                           |
    | entre contas    | `deContaId: string \| null`; `paraContaId: string \| null`                                                                                                                                                                 |

  - `type ContextoFolha = { categoriaMensalId: string | null; categoriaVendasId: string | null; hoje: string }`;
  - `estadoInicial(ctx, parcial?: Partial<EstadoFolha>): EstadoFolha`: entrada, Pix, hoje e, na
    mensal, o mês de hoje;
  - `montarPedido(estado, ctx): { ok: true; rota: '/api/financeiro/movimentacoes' | '/api/financeiro/transferencias'; corpo: Record<string, unknown> } | { ok: false; erro: string }`.
- Produces (`FolhaLancamento.svelte`):
  - props:
    `{ aberta = $bindable(false), permissoes: PermissoesFinanceiro, inicial?: Partial<EstadoFolha>, aoSalvar?: (r: { mensagem: string }) => void }`.
  - Seletores fixos (os E2E dependem deles):

    | Elemento                | Componente e nome                                                                                                                                               | Quando aparece                                           |
    | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
    | a folha                 | `Gaveta`, título `Novo lançamento` (no modo pedido, `Pedir reembolso`)                                                                                          | sempre                                                   |
    | tipo                    | `Segmentos` `Tipo` com `papel="radiogroup"` (o padrão é `group`): `Entrada`, `Saída`, `Entre contas`                                                            | `Entre contas` só para quem lança e com 2 contas ou mais |
    | valor                   | `Campo` `folha-valor` `Valor` (`inputmode="decimal"`)                                                                                                           | não em Vendas                                            |
    | categoria               | `Chips` `folha-categoria` `Categoria`, com o nome de cada categoria                                                                                             | ativas, do tipo, sem as de sistema                       |
    | forma de pagamento      | `Chips` `folha-metodo` `Como`: `Pix`, `Dinheiro`, `Cartão`, `Transferência`                                                                                     | não em Vendas nem em Entre contas                        |
    | conta                   | `Chips` `folha-conta` `Conta`                                                                                                                                   | só quando `contaPorMetodo` seria ambígua                 |
    | data                    | `Chips` `folha-data` `Data`: `Hoje`, `Ontem`, `Outra data` (esta abre o `Campo` `folha-data-outra` "Data do lançamento", com `max` = hoje)                      | sempre                                                   |
    | quem pagou              | `<select id="folha-pessoa">` "Quem pagou", com `<optgroup>` "Contribuintes" e "Outras pessoas"                                                                  | categoria mensal                                         |
    | meses                   | `Chips` múltiplo `folha-meses` `Mês`, rótulos `rotuloMesCurto`: os `mesesEmAberto` da pessoa, o atual e até 12 à frente                                         | categoria mensal                                         |
    | evento                  | `<select id="folha-evento">` "Evento": "Sem evento" e os eventos de 120 dias atrás a 30 dias à frente, cada opção `<título> · <dd/mm>`                          | Vendas e saídas                                          |
    | comprovante             | botão "Anexar comprovante": `<input type="file" accept="image/*">` sem `capture` (o celular oferece câmera e galeria), com o envio de hoje para `/api/arquivos` | saídas                                                   |
    | valores da venda        | `Campo` `folha-pix` `Pix` e `Campo` `folha-dinheiro` `Dinheiro`                                                                                                 | Vendas                                                   |
    | contas da transferência | `<select id="folha-de">` "De" e `<select id="folha-para">` "Para"                                                                                               | Entre contas                                             |
    | mais detalhes           | `<details>` "Mais detalhes", fechado: `<select id="folha-grupo">` "Subgrupo" e `Campo` `folha-descricao` "Descrição"                                            | sempre                                                   |
    | botões                  | `Salvar` e `Salvar e lançar outro`                                                                                                                              | sempre                                                   |

  - Na mensal:
    - a escolha da pessoa preenche `Valor` com o mínimo dela, quando há;
    - abaixo do mínimo aparece `Fica faltando R$ X.` (só aviso);
    - com vários meses aparece `Total: R$ Y`.
  - Ao salvar:
    - toast de sucesso com a `mensagem` da API e o `VistoDesenhado`;
    - chama `aoSalvar`;
    - "lançar outro" mantém tipo, categoria, data e evento.
  - Os dados vêm só ao abrir, uma vez por sessão:
    - `/api/financeiro/categorias` e `/api/financeiro/contas`;
    - `/api/pessoas` e `/api/financeiro/contribuicoes`, só se pode lançar;
    - `/api/eventos`.
  - `ContextoFolha`: `categoriaMensalId` vem de `config.categoriaId` das contribuições (`null` sem
    configuração); `categoriaVendasId`, da categoria de slug `vendas`.
- Produces (`LancarFlutuante.svelte`): o botão flutuante com a folha, para todas as telas do
  financeiro (a spec pede o [+] em qualquer uma delas).
  - props: `{ aoSalvar?: (r: { mensagem: string }) => void }`;
  - método `abrir(inicial?: Partial<EstadoFolha>): void`, por `bind:this`, para as telas abrirem a
    folha já preenchida;
  - lê `buscarPermissoes()` ao montar e passa à folha; sem `podeLancar` nem `podePedir`, não mostra
    nada;
  - o botão tem `aria-label` `Novo lançamento` (no modo pedido, `Pedir reembolso`).

- [ ] **Step 1: Escrever os testes**

```ts
// tests/unit/financeiro-formulario.test.ts
import { describe, expect, it } from 'vitest';
import { estadoInicial, montarPedido } from '../../src/lib/financeiro/formulario';

const ctx = {
	categoriaMensalId: 'cat-mensal',
	categoriaVendasId: 'cat-vendas',
	hoje: '2026-12-05'
};

describe('pedido da folha de lançamento', () => {
	it('contribuição de dois meses vira um pedido com os dois meses, sem data quando é hoje', () => {
		const r = montarPedido(
			{
				...estadoInicial(ctx),
				categoriaId: 'cat-mensal',
				valorTexto: '30,00',
				pessoaId: 'p1',
				meses: ['2026-11', '2026-12']
			},
			ctx
		);
		expect(r).toEqual({
			ok: true,
			rota: '/api/financeiro/movimentacoes',
			corpo: {
				kind: 'entrada',
				categoryId: 'cat-mensal',
				amountCents: 3000,
				paymentMethod: 'pix',
				personId: 'p1',
				referenceMonths: ['2026-11', '2026-12']
			}
		});
	});
	it('data de ontem vai ao meio-dia de Brasília', () => {
		const r = montarPedido(
			{ ...estadoInicial(ctx), categoriaId: 'cat-x', valorTexto: '10', data: '2026-12-04' },
			ctx
		);
		expect(r.ok && r.corpo.occurredAt).toBe('2026-12-04T15:00:00.000Z');
	});
	it('venda com Pix e dinheiro vira duas partes', () => {
		const r = montarPedido(
			{
				...estadoInicial(ctx),
				categoriaId: 'cat-vendas',
				pixTexto: '120,00',
				dinheiroTexto: '80,00',
				eventoId: 'ev1'
			},
			ctx
		);
		expect(r.ok && r.corpo).toMatchObject({
			partes: [
				{ paymentMethod: 'pix', amountCents: 12000 },
				{ paymentMethod: 'especie', amountCents: 8000 }
			],
			eventId: 'ev1'
		});
		expect(r.ok && 'amountCents' in r.corpo).toBe(false);
	});
	it('venda só em dinheiro vira uma parte', () => {
		const r = montarPedido(
			{ ...estadoInicial(ctx), categoriaId: 'cat-vendas', dinheiroTexto: '80' },
			ctx
		);
		expect(r.ok && r.corpo.partes).toEqual([{ paymentMethod: 'especie', amountCents: 8000 }]);
	});
	it('entre contas vai para a rota própria', () => {
		const r = montarPedido(
			{
				...estadoInicial(ctx),
				tipo: 'entre_contas',
				valorTexto: '80,00',
				deContaId: 'c-esp',
				paraContaId: 'c-conta'
			},
			ctx
		);
		expect(r).toEqual({
			ok: true,
			rota: '/api/financeiro/transferencias',
			corpo: { deContaId: 'c-esp', paraContaId: 'c-conta', amountCents: 8000 }
		});
	});
	it('valor com milhar e vírgula', () => {
		const r = montarPedido(
			{ ...estadoInicial(ctx), categoriaId: 'cat-x', valorTexto: '1.200,50' },
			ctx
		);
		expect(r.ok && r.corpo.amountCents).toBe(120050);
	});
	it('descrição em branco não vai no pedido', () => {
		const r = montarPedido(
			{ ...estadoInicial(ctx), categoriaId: 'cat-x', valorTexto: '5', descricao: '  ' },
			ctx
		);
		expect(r.ok && 'description' in r.corpo).toBe(false);
	});
	it.each([
		[{ valorTexto: '0', categoriaId: 'cat-x' }, 'Informe um valor maior que zero.'],
		[{ valorTexto: '10', categoriaId: null }, 'Escolha uma categoria.'],
		[{ valorTexto: '10', categoriaId: 'cat-mensal', pessoaId: null }, 'Informe quem pagou.'],
		[
			{ valorTexto: '10', categoriaId: 'cat-mensal', pessoaId: 'p1', meses: [] },
			'Marque pelo menos um mês.'
		],
		[
			{ categoriaId: 'cat-vendas', pixTexto: '', dinheiroTexto: '' },
			'Informe o valor em Pix ou em dinheiro.'
		],
		[
			{ valorTexto: '10', categoriaId: 'cat-x', data: '2026-12-06' },
			'A data não pode ser no futuro.'
		],
		[
			{ tipo: 'entre_contas', valorTexto: '10', deContaId: 'a', paraContaId: 'a' },
			'Escolha duas contas diferentes.'
		]
	] as const)('recusa %o com "%s"', (parcial, erro) => {
		expect(montarPedido({ ...estadoInicial(ctx), ...parcial }, ctx)).toEqual({ ok: false, erro });
	});
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/financeiro-formulario.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implementar `formulario.ts`, `cliente.ts`, a folha e o `LancarFlutuante`**

- **Data:** `data === ctx.hoje` não manda `occurredAt`. As outras datas vão como
  `new Date(`${data}T12:00:00-03:00`).toISOString()`.
- **Campos opcionais:** só entram no corpo se preenchidos: `eventId`, `groupId`, `receiptUrl`,
  `accountId` e `description` (sem espaços nas pontas).

- [ ] **Step 4: Rodar e ver passar, com `check`**

Run: `npx vitest run tests/unit/financeiro-formulario.test.ts && npm run check 2>&1 | tail -3`
Expected: PASS e `svelte-check found 0 errors`. A folha entra em uso e em E2E na Task 10.

- [ ] **Step 5: Commit**

```bash
git add src/lib/financeiro tests/unit/financeiro-formulario.test.ts
git commit -m "feat(financeiro): folha de lançamento rápido"
```

---

### Task 10: Lançamentos e Aprovações em telas próprias

A tela antiga (`/financeiro`) continua como está até a Task 13.

**Files:**

- Create: `src/lib/financeiro/agrupar.ts`
- Create: `src/routes/financeiro/lancamentos/+page.svelte`
- Create: `src/routes/financeiro/aprovacoes/+page.svelte`
- Move: `src/routes/financeiro/AprovacoesFila.svelte` → `src/lib/financeiro/AprovacoesFila.svelte`
  (o `+page.svelte` antigo passa a importar daí)
- Test: `tests/unit/financeiro-agrupar.test.ts`, `tests/e2e/09-financeiro.spec.ts` (novo)

**Interfaces:**

- Consumes: `LancarFlutuante`, `cliente.ts` (Task 9); `LinhaMovimentacao` (Task 4).
- Produces (`agrupar.ts`):
  - `type ItemLista = { tipo: 'movimentacao'; mov: LinhaMovimentacao } | { tipo: 'entre_contas'; de: string; para: string; amountCents: number; movs: [LinhaMovimentacao, LinhaMovimentacao] }`;
  - `agruparPorDia(movs: readonly LinhaMovimentacao[]): { dia: string; rotulo: string; itens: ItemLista[] }[]`:
    - dia em -03:00, do mais recente para o mais antigo;
    - os dois lados de um `transferId` viram um item só.
- Telas:
  - **`/financeiro/lancamentos`:**
    - link de volta "Financeiro";
    - título `Lançamentos`;
    - navegação `‹ <mês por extenso> ›`, com `?mes=AAAA-MM` (padrão: o atual), que vira `de`/`ate`;
    - totais do mês (`CardKpi`);
    - lista por dia: categoria, conta, quem pagou, evento, comprovante e valor com sinal;
    - "entre contas" numa linha `Espécie → Conta`;
    - filtros de hoje numa `Gaveta`, aberta pelo botão "Filtros";
    - estorno com motivo (`Confirmacao`), só com `podeEstornar`;
    - "Exportar CSV" e "Resumo para o WhatsApp", com a lógica da tela antiga; os totais do resumo
      vêm do `resumo` do GET (já sem saldo inicial e entre contas);
    - `LancarFlutuante`, que recarrega a lista ao salvar;
    - `Vazio` com águia `asas` quando o mês não tem lançamentos.
  - **`/financeiro/aprovacoes`:** link de volta, título `Aprovações`, `AprovacoesFila` e
    `LancarFlutuante`.

- [ ] **Step 1: Escrever os testes**

`tests/unit/financeiro-agrupar.test.ts`:

- "entre contas vira uma linha só";
- "dias do mais recente para o mais antigo";
- "dia no fuso de Brasília": `2026-12-06T01:00:00Z` fica no dia `2026-12-05`.

`tests/e2e/09-financeiro.spec.ts`:

```ts
import { expect, test } from '@playwright/test';
import { entrarComo, garantirFlagLigada, monitorarErros, verificarSemOverflow } from './helpers';

test.describe('E2E 09 — Financeiro com painel', () => {
	test('lançamentos: lançar pelo botão e ver no mês', async ({ page }) => {
		const erros = monitorarErros(page);
		await page.setViewportSize({ width: 360, height: 780 });
		await entrarComo(page, 'ana@eagles.local');
		await page.goto('/financeiro/lancamentos', { waitUntil: 'networkidle' });
		await expect(page.getByRole('heading', { level: 1, name: 'Lançamentos' })).toBeVisible();
		await page.getByRole('button', { name: 'Novo lançamento' }).click();
		const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
		await folha.getByRole('radio', { name: 'Entrada' }).click();
		await folha.getByLabel('Valor').fill('25,00');
		await folha.getByRole('radio', { name: 'Ofertas e doações' }).click();
		await folha.getByRole('radio', { name: 'Dinheiro' }).click();
		await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
		const linha = page.locator('.item-lancamento', { hasText: 'Ofertas e doações' }).first();
		await expect(linha).toContainText('Espécie');
		await expect(linha).toContainText('R$ 25,00');
		await verificarSemOverflow(page, 'lancamentos-360');
		erros.verificar();
	});

	test('aprovações em tela própria', async ({ page }) => {
		const erros = monitorarErros(page);
		await entrarComo(page, 'ana@eagles.local');
		await garantirFlagLigada(page, /Aprovação de despesas/i);
		await page.goto('/financeiro/aprovacoes', { waitUntil: 'networkidle' });
		await expect(page.getByText(/Aguardando sua decisão/i)).toBeVisible();
		erros.verificar();
	});
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/financeiro-agrupar.test.ts` e o E2E 09
Expected: FAIL (módulo e rotas não existem).

- [ ] **Step 3: Implementar** conforme as Interfaces; cada item da lista tem a classe
      `item-lancamento`.

- [ ] **Step 4: Rodar e ver passar**

Run: o unitário, o E2E 09 e o E2E 02 (a tela antiga continua funcionando)
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/financeiro src/routes/financeiro tests/unit/financeiro-agrupar.test.ts tests/e2e/09-financeiro.spec.ts
git commit -m "feat(financeiro): lançamentos mês a mês e aprovações em telas próprias"
```

---

### Task 11: Ajustes

**Files:**

- Create: `src/routes/financeiro/ajustes/+page.svelte`
- Create: `src/lib/financeiro/EtapasAprovacao.svelte`: a configuração de etapas, tirada de
  `AprovacoesFila`, que fica só com a fila.
- Modify: `tests/e2e/02-eventos-tarefas-financeiro.spec.ts`, passo 3:
  - "Aguardando sua decisão" agora em `/financeiro/aprovacoes`;
  - "Etapas de aprovação" agora em `/financeiro/ajustes`.
- Test: `tests/e2e/09-financeiro.spec.ts` (caso novo)

**Interfaces:**

- Consumes: `cliente.ts` e `LancarFlutuante` (Task 9); contas e saldo inicial (Task 6);
  configuração (Task 7).
- Tela `/financeiro/ajustes`: só para quem gerencia (`podeGerenciar` de `buscarPermissoes()`); os
  outros veem `Vazio` `Só a liderança mexe nos ajustes do financeiro.` Tem o `LancarFlutuante`.
  Seções, nesta ordem:
  1. **`Saldo inicial`:** uma `.linha-saldo-inicial` por conta ativa, com o nome da conta.
     - Sem saldo inicial: `Campo` "Valor" (`saldo-<id da conta>`), data (padrão hoje) e o botão
       `Lançar saldo inicial`.
     - Com saldo inicial: o valor e a data.
     - Aviso fixo: `Numa conta de pessoa física, informe só o dinheiro dos Eagles.`
  2. **`Contas`:**
     - lista com renomear, desativar e reativar;
     - "Nova conta": nome e tipo, `Banco` ou `Espécie`.
  3. **`Contribuição mensal`:**
     - `<select id="ajuste-categoria">` "Categoria" (entradas que não são doação nem de sistema;
       padrão: Contribuições);
     - `<input type="month" id="ajuste-inicio">` "Começa em" (padrão: o mês atual);
     - botão `Ligar contribuição mensal` (com configuração: `Salvar contribuição mensal`);
     - depois de salvar, toast `Contribuição mensal ligada. <incluidos> pessoas na lista.` quando
       alguém entrou na lista, ou `Contribuição mensal salva.`;
     - abaixo, "Mínimo por papel", com as regras de hoje fixas na categoria mensal e período
       `mensal`:
       - `<select id="regra-papel">` "Papel": "Para todos" e os papéis pelo nome (ex.:
         `Conselheiro`);
       - `Campo` `regra-minimo` "Mínimo" e o botão `Salvar mínimo`;
       - cada regra numa `.regra`, com o papel e o valor.
  4. **`Categorias`:** a lista e a criação da tela antiga, sem as de sistema.
  5. **`Aprovação de despesas`:** `EtapasAprovacao`.

- [ ] **Step 1: Escrever o teste (E2E 09)**

```ts
test('ajustes: saldo inicial e contribuição mensal', async ({ page }) => {
	const erros = monitorarErros(page);
	await entrarComo(page, 'ana@eagles.local');
	await page.goto('/financeiro/ajustes', { waitUntil: 'networkidle' });
	const conta = page.locator('.linha-saldo-inicial', { hasText: 'Conta' }).first();
	const lancar = conta.getByRole('button', { name: 'Lançar saldo inicial' });
	if (await lancar.count()) {
		await conta.getByLabel('Valor').fill('100,00');
		await lancar.click();
	}
	await expect(conta).toContainText('R$ 100,00');
	await page.locator('#ajuste-categoria').selectOption({ label: 'Contribuições' });
	await page.getByRole('button', { name: /^(Ligar|Salvar) contribuição mensal$/ }).click();
	await expect(page.getByText(/Contribuição mensal (ligada|salva)/)).toBeVisible();
	await page.locator('#regra-papel').selectOption({ label: 'Conselheiro' });
	await page.getByLabel('Mínimo').fill('30,00');
	await page.getByRole('button', { name: 'Salvar mínimo' }).click();
	await expect(page.locator('.regra', { hasText: 'Conselheiro' }).first()).toContainText(
		'R$ 30,00'
	);
	await verificarSemOverflow(page, 'ajustes');
	erros.verificar();
});
```

- [ ] **Step 2: Rodar e ver falhar** (o E2E 09)
      Expected: FAIL (rota não existe).

- [ ] **Step 3: Implementar** conforme as Interfaces. Ajustar o passo 3 do E2E 02.

- [ ] **Step 4: Rodar e ver passar**

Run: o E2E 09 e o E2E 02
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/routes/financeiro src/lib/financeiro tests/e2e/02-eventos-tarefas-financeiro.spec.ts tests/e2e/09-financeiro.spec.ts
git commit -m "feat(financeiro): ajustes com saldo inicial, contas, contribuição mensal e etapas"
```

---

### Task 12: Telas de Contribuições e Eventos

**Files:**

- Create: `src/routes/financeiro/contribuicoes/+page.svelte`
- Create: `src/routes/financeiro/eventos/+page.svelte`
- Create: `src/routes/financeiro/eventos/[id]/+page.svelte`
- Modify: `tests/e2e/helpers.ts`: recebe `criarEvento`, `daquiADias` e `valorLocal`, vindos do E2E
  08, que passa a importá-los daí.
- Test: `tests/e2e/09-financeiro.spec.ts` (dois casos novos)

**Interfaces:**

- Consumes: `buscarContribuicoes`, `incluirContribuinte`, `atualizarContribuinte`,
  `buscarEventosFinanceiro`, `buscarEventoFinanceiro`, `buscarMovimentacoes` e `LancarFlutuante`
  (Task 9); `agruparPorDia` (Task 10). As três telas têm o `LancarFlutuante`.
- **`/financeiro/contribuicoes`:**
  - **Topo:**
    - link de volta;
    - título `Contribuições`;
    - `‹ <mês> ›` (`?mes=`);
    - `Segmentos` `Ver` com `Mês` e `Ano`.
  - **Vista "Mês":** uma `.linha-contribuinte` por pessoa fora de `fora`, com:
    - o nome;
    - o selo `Pago`, `Parcial · falta R$ X` ou `Falta`;
    - `N meses atrasados`, quando há.
  - **Tocar na pessoa:** com `podeLancar`, a linha é um botão que chama
    `abrir({ tipo: 'entrada', categoriaId: config.categoriaId, pessoaId, meses: [mes] })`.
  - **Vista "Ano":** grade pessoa × 12 meses, uma pessoa por linha, rolando de lado no celular.
    Cada célula tem `aria-label` com `<mês>: <situação>`.
  - **Para quem gerencia:**
    - `Incluir pessoa`;
    - por linha, `Tirar da lista` e `Mudar início`;
    - o bloco `Fora da lista`, com `Incluir`.
  - **Sem configuração:**
    - `Vazio` com águia `asas`, `A contribuição mensal está desligada.`;
    - para quem gerencia, o link `Ligar nos Ajustes`.
- **`/financeiro/eventos`:**
  - lista com o `BlocoData` do evento, o título, o que entrou, o que saiu e o resultado;
  - cada evento leva a `/financeiro/eventos/<id>`;
  - `Vazio` quando não há nenhum.
- **`/financeiro/eventos/[id]`:**
  - o título do evento;
  - três `CardKpi`: Entrou, Saiu e Resultado;
  - os lançamentos do evento (lista da Task 10, só deste evento);
  - com `podeLancar`, os botões `Lançar venda` (`abrir` com entrada, Vendas e o evento) e
    `Lançar gasto` (`abrir` com saída e o evento).

- [ ] **Step 1: Escrever os testes (E2E 09)**

```ts
test('contribuições: tocar na pessoa e registrar o mês', async ({ page }) => {
	const erros = monitorarErros(page);
	await page.setViewportSize({ width: 360, height: 780 });
	await entrarComo(page, 'ana@eagles.local');
	// Mês de Brasília, como o app; o relógio da máquina de teste pode estar em UTC.
	const mes = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 7);
	// A API lê o Bearer (como no E2E 06), não só o cookie.
	const token = await page.evaluate(() => localStorage.getItem('eagles_token'));
	const headers = { Authorization: `Bearer ${token}` };
	const cats = await (await page.request.get('/api/financeiro/categorias', { headers })).json();
	const mensal = cats.categorias.find((c: { slug: string }) => c.slug === 'contribuicoes');
	const config = await page.request.put('/api/financeiro/contribuicoes/config', {
		headers,
		data: { categoriaId: mensal.id, inicio: mes }
	});
	expect(config.ok()).toBe(true);
	await page.goto('/financeiro/contribuicoes', { waitUntil: 'networkidle' });
	const marina = page.locator('.linha-contribuinte', { hasText: 'Marina' });
	await marina.click();
	const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
	await expect(folha.locator('#folha-pessoa')).toHaveValue(/.+/);
	await folha.getByLabel('Valor').fill('30,00');
	await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
	await expect(marina).toContainText('Pago');
	await verificarSemOverflow(page, 'contribuicoes-360');
	erros.verificar();
});

test('eventos: venda em Pix e dinheiro e o resultado', async ({ page }) => {
	const erros = monitorarErros(page);
	await entrarComo(page, 'ana@eagles.local');
	// Título único: uma nova tentativa (retries: 1) não acha o evento da anterior.
	const titulo = `Bazar E2E ${Date.now() % 100_000}`;
	await criarEvento(page, titulo, daquiADias(1, 15, 0));
	await page.goto('/financeiro/lancamentos', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Novo lançamento' }).click();
	const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
	await folha.getByRole('radio', { name: 'Vendas' }).click();
	// selectOption não aceita regex: pega o value da opção pelo texto.
	const opcao = folha.locator('#folha-evento option', { hasText: titulo });
	await folha.locator('#folha-evento').selectOption((await opcao.getAttribute('value'))!);
	await folha.getByLabel('Pix').fill('120,00');
	await folha.getByLabel('Dinheiro').fill('80,00');
	await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
	await page.goto('/financeiro/eventos', { waitUntil: 'networkidle' });
	await page.getByRole('link', { name: new RegExp(titulo) }).click();
	await expect(page.locator('.card-kpi', { hasText: 'Entrou' })).toContainText('R$ 200,00');
	await page.getByRole('button', { name: 'Lançar gasto' }).click();
	const gasto = page.getByRole('dialog', { name: 'Novo lançamento' });
	await gasto.getByLabel('Valor').fill('50,00');
	await gasto.getByRole('radio', { name: 'Materiais' }).click();
	await gasto.getByRole('button', { name: 'Salvar', exact: true }).click();
	await expect(page.locator('.card-kpi', { hasText: 'Resultado' })).toContainText('R$ 150,00');
	erros.verificar();
});
```

Acrescente `criarEvento` e `daquiADias` ao import de `./helpers` no topo do arquivo.

- [ ] **Step 2: Rodar e ver falhar** (o E2E 09)
      Expected: FAIL nos dois casos novos.

- [ ] **Step 3: Implementar** conforme as Interfaces, e mover os ajudantes de evento para
      `helpers.ts`.

- [ ] **Step 4: Rodar e ver passar**

Run: o E2E 09 e o E2E 08 (que agora importa os ajudantes)
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/routes/financeiro tests/e2e
git commit -m "feat(financeiro): telas de contribuições do mês e do ano e resultado por evento"
```

---

### Task 13: O painel no `/financeiro`

**Files:**

- Modify (reescrever): `src/routes/financeiro/+page.svelte`. Sai o código antigo (lista,
  categorias, formulários), que já vive nas telas novas.
- Modify: `src/routes/api/financeiro/movimentacoes/+server.ts` (sai `podeGerenciarCategorias`)
- Modify: `tests/e2e/02-eventos-tarefas-financeiro.spec.ts`, passo 4: lança pela folha:
  - botão `Novo lançamento` no painel;
  - Entrada, `Valor` `50,00`, `Ofertas e doações`;
  - `Mais detalhes` → `Descrição` `Oferta do PG (E2E)`;
  - `Salvar`;
  - depois `/financeiro/lancamentos` mostra o texto.
- Test: `tests/e2e/09-financeiro.spec.ts` (três casos novos)

**Interfaces:**

- Consumes: `buscarPainel` e `LancarFlutuante` (Task 9), `PainelFinanceiro` (Task 8).
- **Topo:**
  - título `Financeiro`;
  - link `Ajustes`, só para quem gerencia.
- **Primeiro uso:** cartão `Comece pelo saldo de hoje`, que leva aos Ajustes.
- **Saldo:**
  - `CardKpi` em destaque, rótulo `Saldo`, com o total;
  - o detalhe por conta: `Conta R$ X · Espécie R$ Y`.
- **Cartões (`CardKpi` com `href`):**
  - `Contribuições de <mês>`:
    - equipe: `<pagaram> de <total> pagaram`, mais `· <n> atrasados`;
    - pessoal: `Sua contribuição: paga`, `falta R$ X` ou `em aberto`.
  - O título do último evento, com `entrou · saiu · resultado`.
  - `Lançamentos de <mês>`: `<n> · +R$ · −R$`.
  - `Aprovações`: `<n> aguardando`, quando não é `null`.
- **Membro:**
  - sem saldo, sem cartão de evento e sem `Ajustes`;
  - os cartões dele: a contribuição, se é contribuinte, e `Seus lançamentos de <mês>`.
- **`LancarFlutuante`**, que recarrega o painel ao salvar.
- **Computador (≥ 960 px):** duas colunas, com saldo e contribuições à esquerda e o resto à
  direita.

- [ ] **Step 1: Escrever os testes (E2E 09)**

```ts
test('painel: saldo, cartões e caminho para os detalhes', async ({ page }) => {
	const erros = monitorarErros(page);
	await page.setViewportSize({ width: 360, height: 780 });
	await entrarComo(page, 'ana@eagles.local');
	await page.goto('/financeiro', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { level: 1, name: 'Financeiro' })).toBeVisible();
	await expect(page.locator('.card-kpi', { hasText: 'Saldo' })).toContainText('Espécie');
	await expect(page.getByRole('link', { name: 'Ajustes' })).toBeVisible();
	await page.getByRole('link', { name: /Lançamentos de/ }).click();
	await expect(page).toHaveURL(/\/financeiro\/lancamentos/);
	await verificarSemOverflow(page, 'painel-360');
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/financeiro', { waitUntil: 'networkidle' });
	await verificarSemOverflow(page, 'painel-1440');
	erros.verificar();
});

test('entre contas: o dinheiro da venda vai para a conta', async ({ page }) => {
	const erros = monitorarErros(page);
	await entrarComo(page, 'ana@eagles.local');
	await page.goto('/financeiro', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Novo lançamento' }).click();
	const folha = page.getByRole('dialog', { name: 'Novo lançamento' });
	await folha.getByRole('radio', { name: 'Entre contas' }).click();
	await folha.locator('#folha-de').selectOption({ label: 'Espécie' });
	await folha.locator('#folha-para').selectOption({ label: 'Conta' });
	await folha.getByLabel('Valor').fill('80,00');
	await folha.getByRole('button', { name: 'Salvar', exact: true }).click();
	await page.goto('/financeiro/lancamentos', { waitUntil: 'networkidle' });
	await expect(
		page.locator('.item-lancamento', { hasText: 'Espécie → Conta' }).first()
	).toContainText('R$ 80,00');
	erros.verificar();
});

test('membro: sem saldo da equipe e sem ajustes', async ({ page }) => {
	const erros = monitorarErros(page);
	await entrarComo(page, 'joao@eagles.local');
	await page.goto('/financeiro', { waitUntil: 'networkidle' });
	await expect(page.getByRole('heading', { level: 1, name: 'Financeiro' })).toBeVisible();
	await expect(page.locator('.card-kpi', { hasText: 'Saldo' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Ajustes' })).toHaveCount(0);
	erros.verificar();
});
```

- [ ] **Step 2: Rodar e ver falhar** (o E2E 09)
      Expected: FAIL nos três casos novos.

- [ ] **Step 3: Implementar** conforme as Interfaces e ajustar o passo 4 do E2E 02.

- [ ] **Step 4: Rodar e ver passar, com a suíte E2E inteira**

Run: o comando E2E sem arquivo, com `E2E_CONTAR_LOGINS=1`, e depois contar `login real`
Expected: todos passam; no máximo 10 logins reais.

- [ ] **Step 5: Commit**

```bash
git add src/routes/financeiro src/routes/api/financeiro/movimentacoes/+server.ts tests/e2e
git commit -m "feat(financeiro): painel com saldo por conta e cartões que abrem os detalhes"
```

---

### Task 14: Verificação final e documentos

**Files:**

- Modify: `docs/07-roadmap-proximas-ondas.md` (RF-08.7 implementado; saldo inicial, entre contas e
  painel na lista de entregas)
- Modify: `docs/superpowers/specs/2026-12-05-financeiro-painel-design.md` (status: aprovado em
  05/12/2026; implementado em <data>, com o caminho deste plano)

- [ ] **Step 1: Checagens da CI**

Run:
`npx prettier --check . '!.superpowers/**' && npm run check && npm test && npm run build && npm run build:api && node deploy/peso-inicial.mjs`
Expected: tudo passa, e o peso continua abaixo de 100 KB.

- [ ] **Step 2: Capturas (script no scratchpad, fora do repositório)**

- **O que fotografar:** `/financeiro`, `/financeiro/contribuicoes` (mês e ano),
  `/financeiro/eventos/<id>`, `/financeiro/lancamentos`, `/financeiro/ajustes` e a folha aberta.
- **Como:** 360, 390 e 1440 px; claro e escuro; um login só.
- **O que conferir:**
  - nenhum estouro horizontal;
  - nenhum erro no console;
  - números com `.tabular`;
  - movimento reduzido sem pop.

- [ ] **Step 3: Documentos e commit**

```bash
git add docs
git commit -m "docs: financeiro com painel implementado"
```
