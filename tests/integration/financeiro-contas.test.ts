/**
 * Saldo inicial, "entre contas" e a edição das contas (spec do painel, seções 7 e 8):
 * o saldo do app igual ao real desde o primeiro dia, com o dinheiro separado em
 * conta e espécie.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import {
	featureFlag,
	financeAccount,
	financeCategory,
	financeTransaction,
	group,
	team
} from '../../src/lib/server/db/schema';
import { calcularResumoFinanceiro } from '../../src/lib/server/financeiro/calculos';
import * as saldoInicialRoute from '../../src/routes/api/financeiro/saldo-inicial/+server';
import * as transferenciasRoute from '../../src/routes/api/financeiro/transferencias/+server';
import * as contasRoute from '../../src/routes/api/financeiro/contas/+server';
import * as contaRoute from '../../src/routes/api/financeiro/contas/[id]/+server';
import * as estornarRoute from '../../src/routes/api/financeiro/movimentacoes/[id]/estornar/+server';
import {
	criarPessoaComPapel,
	montarCenarioFinanceiro,
	req,
	type CenarioFinanceiro
} from './helpers/financeiro';

let c: CenarioFinanceiro;

type Rota = Record<string, (evento: any) => Promise<Response>>;

async function chamar(
	rota: Rota,
	metodo: 'GET' | 'POST' | 'PUT',
	caminho: string,
	token: string,
	corpo?: unknown,
	params: Record<string, string> = {}
) {
	const res = await rota[metodo]!({
		request: req(metodo, caminho, token, corpo),
		url: new URL(`https://app.eagles.test${caminho}`),
		params,
		locals: {}
	});
	return { status: res.status, corpo: await res.json() };
}

const lancarSaldoInicial = (token: string, corpo: unknown) =>
	chamar(saldoInicialRoute, 'POST', '/api/financeiro/saldo-inicial', token, corpo);
const transferir = (token: string, corpo: unknown) =>
	chamar(transferenciasRoute, 'POST', '/api/financeiro/transferencias', token, corpo);
const estornar = (token: string, id: string) =>
	chamar(
		estornarRoute,
		'POST',
		`/api/financeiro/movimentacoes/${id}/estornar`,
		token,
		{ motivo: 'Lançado errado' },
		{ id }
	);
const editarConta = (token: string, id: string, corpo: unknown) =>
	chamar(contaRoute, 'PUT', `/api/financeiro/contas/${id}`, token, corpo, { id });

async function ligarFlag(key: string, enabled: boolean) {
	const feitas = await c.ctx.db
		.update(featureFlag)
		.set({ enabled })
		.where(and(eq(featureFlag.teamId, c.ctx.teamId), eq(featureFlag.key, key)))
		.returning({ id: featureFlag.id });
	if (feitas.length === 0) {
		await c.ctx.db.insert(featureFlag).values({ teamId: c.ctx.teamId, key, enabled });
	}
}

beforeAll(async () => {
	c = await montarCenarioFinanceiro();
}, 60_000);

afterAll(async () => {
	await c?.fechar();
});

describe('saldo inicial, entre contas e contas', () => {
	it('saldo inicial: só quem gerencia, uma vez por conta', async () => {
		const corpo = { accountId: c.contas['Conta'], amountCents: 90000 };
		expect((await lancarSaldoInicial(c.tokens.conselheira, corpo)).status).toBe(403);

		const primeiro = await lancarSaldoInicial(c.tokens.lider, corpo);
		expect(primeiro.status).toBe(201);
		expect(primeiro.corpo.movimentacao).toMatchObject({
			kind: 'entrada',
			amountCents: 90000,
			accountId: c.contas['Conta'],
			paymentMethod: 'outro',
			description: 'Saldo inicial: Conta',
			status: 'confirmada'
		});

		const segundo = await lancarSaldoInicial(c.tokens.lider, corpo);
		expect(segundo.status).toBe(409);
		expect(segundo.corpo.erro).toBe(
			'Esta conta já tem saldo inicial. Para corrigir, estorne o lançamento e lance de novo.'
		);

		expect((await estornar(c.tokens.lider, primeiro.corpo.movimentacao.id)).status).toBe(201);
		const corrigido = await lancarSaldoInicial(c.tokens.lider, { ...corpo, amountCents: 95000 });
		expect(corrigido.status).toBe(201);
	});

	it('saldo inicial não passa por aprovação', async () => {
		await ligarFlag('aprovacao_despesas', true);
		try {
			const r = await lancarSaldoInicial(c.tokens.lider, {
				accountId: c.contas['Espécie'],
				amountCents: 35000
			});
			expect(r.status).toBe(201);
			expect(r.corpo.movimentacao.status).toBe('confirmada');
		} finally {
			await ligarFlag('aprovacao_despesas', false);
		}
	});

	it('entre contas cria os dois lados ligados', async () => {
		const r = await transferir(c.tokens.conselheira, {
			deContaId: c.contas['Espécie'],
			paraContaId: c.contas['Conta'],
			amountCents: 5000
		});
		expect(r.status).toBe(201);
		const [saida, entrada] = r.corpo.movimentacoes;
		const comum = {
			amountCents: 5000,
			paymentMethod: 'transferencia',
			status: 'confirmada',
			description: 'Entre contas: Espécie → Conta'
		};
		expect(saida).toMatchObject({ ...comum, kind: 'saida', accountId: c.contas['Espécie'] });
		expect(entrada).toMatchObject({ ...comum, kind: 'entrada', accountId: c.contas['Conta'] });
		expect(saida.transferId).toBeTruthy();
		expect(entrada.transferId).toBe(saida.transferId);

		const linhas = await c.ctx.db
			.select({
				kind: financeTransaction.kind,
				amountCents: financeTransaction.amountCents,
				status: financeTransaction.status,
				reversesTransactionId: financeTransaction.reversesTransactionId,
				systemKind: financeCategory.systemKind
			})
			.from(financeTransaction)
			.innerJoin(financeCategory, eq(financeCategory.id, financeTransaction.categoryId))
			.where(eq(financeTransaction.transferId, saida.transferId));
		expect(linhas).toHaveLength(2);
		expect(calcularResumoFinanceiro(linhas)).toMatchObject({
			arrecadadoCents: 0,
			despesasCents: 0,
			saldoInicialCents: 0,
			saldoCents: 0
		});
	});

	it('entre contas com a mesma conta é recusado', async () => {
		const r = await transferir(c.tokens.lider, {
			deContaId: c.contas['Conta'],
			paraContaId: c.contas['Conta'],
			amountCents: 5000
		});
		expect(r.status).toBe(400);
		expect(r.corpo.erro).toBe('Escolha duas contas diferentes.');
	});

	it('estornar um lado do entre contas desfaz os dois', async () => {
		const r = await transferir(c.tokens.lider, {
			deContaId: c.contas['Conta'],
			paraContaId: c.contas['Espécie'],
			amountCents: 2000
		});
		const [saida, entrada] = r.corpo.movimentacoes;

		const desfeito = await estornar(c.tokens.lider, entrada.id);
		expect(desfeito.status).toBe(201);
		const estornos = desfeito.corpo.estornos;
		expect(estornos).toHaveLength(2);
		expect(estornos.map((e: any) => e.reversesTransactionId).sort()).toEqual(
			[saida.id, entrada.id].sort()
		);
		expect(estornos[0].transferId).toBeTruthy();
		expect(estornos[1].transferId).toBe(estornos[0].transferId);
		expect(estornos[0].transferId).not.toBe(saida.transferId);

		const outroLado = await estornar(c.tokens.lider, saida.id);
		expect(outroLado.status).toBe(400);
		expect(outroLado.corpo.erro).toMatch(/já foi estornada/);
	});

	it('membro não cria entre contas', async () => {
		const r = await transferir(c.tokens.membro, {
			deContaId: c.contas['Conta'],
			paraContaId: c.contas['Espécie'],
			amountCents: 1000
		});
		expect(r.status).toBe(403);
	});

	it('renomear e desativar conta', async () => {
		const [poupanca] = await c.ctx.db
			.insert(financeAccount)
			.values({ teamId: c.ctx.teamId, name: 'Poupança', kind: 'banco' })
			.returning({ id: financeAccount.id });

		expect((await editarConta(c.tokens.conselheira, poupanca!.id, { name: 'X' })).status).toBe(403);

		const renomeada = await editarConta(c.tokens.lider, c.contas['Conta']!, { name: 'Nubank' });
		expect(renomeada.status).toBe(200);
		expect(renomeada.corpo.conta.name).toBe('Nubank');

		const repetido = await editarConta(c.tokens.lider, poupanca!.id, { name: 'Nubank' });
		expect(repetido.status).toBe(400);
		expect(repetido.corpo.erro).toBe('Já existe uma conta com este nome.');

		expect((await editarConta(c.tokens.lider, poupanca!.id, { active: false })).status).toBe(200);

		const [outraEquipe] = await c.ctx.db
			.insert(team)
			.values({ slug: 'outra-equipe-contas', name: 'Outra' })
			.returning({ id: team.id });
		const [deFora] = await c.ctx.db
			.insert(financeAccount)
			.values({ teamId: outraEquipe!.id, name: 'De fora', kind: 'banco' })
			.returning({ id: financeAccount.id });
		expect((await editarConta(c.tokens.lider, deFora!.id, { name: 'Minha' })).status).toBe(404);

		const padrao = await chamar(contasRoute, 'GET', '/api/financeiro/contas', c.tokens.lider);
		expect(padrao.corpo.contas.map((k: any) => k.name)).not.toContain('Poupança');

		const todas = await chamar(
			contasRoute,
			'GET',
			'/api/financeiro/contas?todas=1',
			c.tokens.lider
		);
		const porNome = new Map(todas.corpo.contas.map((k: any) => [k.name, k]));
		expect(porNome.get('Poupança')).toMatchObject({ active: false, saldoInicial: null });
		expect(porNome.get('Nubank')).toMatchObject({
			active: true,
			saldoInicial: { amountCents: 95000 }
		});
		expect(porNome.get('Espécie')).toMatchObject({ saldoInicial: { amountCents: 35000 } });
		expect((porNome.get('Nubank') as any).saldoInicial.movimentacaoId).toBeTruthy();

		// Quem não gerencia não vê as desativadas, mesmo pedindo.
		const daConselheira = await chamar(
			contasRoute,
			'GET',
			'/api/financeiro/contas?todas=1',
			c.tokens.conselheira
		);
		expect(daConselheira.corpo.contas.map((k: any) => k.name)).not.toContain('Poupança');
	});
	it('quem vê só um subgrupo não recebe o saldo inicial das contas (RN-24)', async () => {
		const nova = await chamar(contasRoute, 'POST', '/api/financeiro/contas', c.tokens.lider, {
			name: 'Cofre do acampamento',
			kind: 'especie'
		});
		expect(nova.status).toBe(201);
		const cofre: string = nova.corpo.conta.id;
		expect(
			(await lancarSaldoInicial(c.tokens.lider, { accountId: cofre, amountCents: 123456 })).status
		).toBe(201);

		const [pg] = await c.ctx.db
			.insert(group)
			.values({ teamId: c.ctx.teamId, name: 'PG Azul', slug: 'pg-azul' })
			.returning({ id: group.id });
		const doPg = await criarPessoaComPapel(
			c.ctx,
			'Conselheiro Caio',
			'caio@eagles.test',
			'conselheiro',
			{ grupo: pg!.id }
		);
		const vista = await chamar(contasRoute, 'GET', '/api/financeiro/contas', doPg.token);
		expect(vista.status).toBe(200);
		expect(vista.corpo.contas.find((k: { id: string }) => k.id === cofre)).toMatchObject({
			saldoInicial: null
		});

		const daLideranca = await chamar(contasRoute, 'GET', '/api/financeiro/contas', c.tokens.lider);
		expect(daLideranca.corpo.contas.find((k: { id: string }) => k.id === cofre)).toMatchObject({
			saldoInicial: { amountCents: 123456 }
		});
	});
});
