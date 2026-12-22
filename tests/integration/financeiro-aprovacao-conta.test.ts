/**
 * Reembolso pedido por membro (sem conta) ganha a conta na aprovação final: senão o
 * dinheiro aprovado fica para sempre em "Sem conta" e a conta do banco mostra mais do
 * que tem (spec do painel, seção 4: a forma de pagamento escolhe a conta).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { setTestDatabase } from '../../src/lib/server/db';
import { featureFlag, financeTransaction } from '../../src/lib/server/db/schema';
import * as movimentacoesRoute from '../../src/routes/api/financeiro/movimentacoes/+server';
import * as aprovarRoute from '../../src/routes/api/financeiro/movimentacoes/[id]/aprovar/+server';
import * as contasRoute from '../../src/routes/api/financeiro/contas/+server';
import { comCorrida, motivoDaRecusa } from './helpers/banco';
import { montarCenarioFinanceiro, req, type CenarioFinanceiro } from './helpers/financeiro';

let c: CenarioFinanceiro;

type Rota = Record<string, (evento: any) => Promise<Response>>;

async function chamar(
	rota: Rota,
	metodo: 'GET' | 'POST',
	caminho: string,
	token: string,
	corpo?: unknown,
	params: Record<string, string> = {}
) {
	const res = await rota[metodo]!({
		request: req(metodo, caminho, token, corpo),
		url: new URL(`https://app.eagles.test${caminho}`),
		params,
		locals: {},
		getClientAddress: () => '127.0.0.1'
	});
	return { status: res.status, corpo: await res.json() };
}

async function pedirReembolso(amountCents: number) {
	const r = await chamar(
		movimentacoesRoute,
		'POST',
		'/api/financeiro/movimentacoes',
		c.tokens.membro,
		{
			kind: 'saida',
			categoryId: c.categorias['materiais'],
			amountCents,
			paymentMethod: 'pix',
			description: 'Reembolso de materiais'
		}
	);
	expect(r.status).toBe(201);
	expect(r.corpo.movimentacao).toMatchObject({ status: 'pendente_aprovacao', accountId: null });
	return r.corpo.movimentacao.id as string;
}

const aprovar = (id: string, corpo: Record<string, unknown> = {}) =>
	chamar(
		aprovarRoute,
		'POST',
		`/api/financeiro/movimentacoes/${id}/aprovar`,
		c.tokens.lider,
		{ decisao: 'aprovar', ...corpo },
		{ id }
	);

beforeAll(async () => {
	c = await montarCenarioFinanceiro();
	await c.ctx.db
		.update(featureFlag)
		.set({ enabled: true })
		.where(and(eq(featureFlag.teamId, c.ctx.teamId), eq(featureFlag.key, 'aprovacao_despesas')));
	const [flag] = await c.ctx.db
		.select({ enabled: featureFlag.enabled })
		.from(featureFlag)
		.where(and(eq(featureFlag.teamId, c.ctx.teamId), eq(featureFlag.key, 'aprovacao_despesas')));
	if (!flag) {
		await c.ctx.db
			.insert(featureFlag)
			.values({ teamId: c.ctx.teamId, key: 'aprovacao_despesas', enabled: true });
	}
});

afterAll(async () => {
	await c.fechar();
});

describe('reembolso aprovado entra na conta da forma de pagamento', () => {
	it('com uma conta de banco, a aprovação final põe o Pix na Conta', async () => {
		const id = await pedirReembolso(5000);
		const r = await aprovar(id);
		expect(r.status).toBe(200);
		expect(r.corpo.movimentacao).toMatchObject({
			status: 'confirmada',
			accountId: c.contas['Conta']
		});
	});

	it('duas pessoas decidem ao mesmo tempo: a segunda recebe o aviso, não um erro', async () => {
		const id = await pedirReembolso(4000);
		setTestDatabase(comCorrida(c.ctx.db, async () => expect((await aprovar(id)).status).toBe(200)));
		try {
			const segunda = await aprovar(id, { decisao: 'rejeitar', motivo: 'Sem nota fiscal' });
			expect(segunda).toEqual({
				status: 409,
				corpo: { erro: 'Esta etapa já foi decidida por outra pessoa.' }
			});
		} finally {
			setTestDatabase(c.ctx.db);
		}
	});

	it('o gatilho não deixa a aprovação trocar uma conta que já existe', async () => {
		const [pendente] = await c.ctx.db
			.insert(financeTransaction)
			.values({
				teamId: c.ctx.teamId,
				categoryId: c.categorias['materiais']!,
				kind: 'saida',
				amountCents: 1200,
				occurredAt: new Date(),
				paymentMethod: 'pix',
				description: 'Despesa pendente com conta',
				responsiblePersonId: c.pessoas.conselheira,
				accountId: c.contas['Conta'],
				status: 'pendente_aprovacao'
			})
			.returning({ id: financeTransaction.id });
		const recusa = await motivoDaRecusa(
			c.ctx.db.execute(
				sql`UPDATE finance_transaction SET status = 'confirmada', account_id = ${c.contas['Espécie']} WHERE id = ${pendente!.id}`
			)
		);
		expect(recusa).toMatch(/imutável/);
	});

	it('com duas contas de banco, aprovar pede a conta e aceita a escolhida', async () => {
		const nova = await chamar(contasRoute, 'POST', '/api/financeiro/contas', c.tokens.lider, {
			name: 'Nubank',
			kind: 'banco'
		});
		expect(nova.status).toBe(201);
		const nubank: string = nova.corpo.conta.id;

		const id = await pedirReembolso(7000);
		const semConta = await aprovar(id);
		expect(semConta.status).toBe(400);
		expect(semConta.corpo.erro).toBe('Escolha a conta.');

		const deEspecie = await aprovar(id, { contaId: c.contas['Espécie'] });
		expect(deEspecie.status).toBe(400);

		const escolhida = await aprovar(id, { contaId: nubank });
		expect(escolhida.status).toBe(200);
		expect(escolhida.corpo.movimentacao).toMatchObject({
			status: 'confirmada',
			accountId: nubank
		});
	});
});
