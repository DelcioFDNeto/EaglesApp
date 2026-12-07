/**
 * Lançar com o financeiro em painel: a conta vem da forma de pagamento, a
 * contribuição mensal leva o mês de referência (um lançamento por mês) e a venda
 * pode vir em duas partes, Pix e dinheiro.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import {
	contributionRule,
	event as eventTable,
	eventType as eventTypeTable,
	featureFlag,
	financeAccount,
	notification,
	personRole,
	team
} from '../../src/lib/server/db/schema';
import { mesDe, rotuloMes, somarMeses } from '../../src/lib/shared/financeiro/meses';
import { salvarConfigContribuicao } from '../../src/lib/server/financeiro/config-contribuicao';
import * as movsRoute from '../../src/routes/api/financeiro/movimentacoes/+server';
import * as estornarRoute from '../../src/routes/api/financeiro/movimentacoes/[id]/estornar/+server';
import {
	criarPessoaComPapel,
	montarCenarioFinanceiro,
	req,
	type CenarioFinanceiro
} from './helpers/financeiro';

let c: CenarioFinanceiro;
const mesAtual = mesDe(new Date());

async function lancar(corpo: Record<string, unknown>, token = c.tokens.lider) {
	const res = await movsRoute.POST({
		request: req('POST', '/api/financeiro/movimentacoes', token, corpo),
		locals: {}
	} as any);
	return { status: res.status, corpo: await res.json() };
}

/** Uma entrada comum, sem pessoa nem mês, para os casos que só olham a conta. */
const oferta = (extra: Record<string, unknown> = {}) => ({
	kind: 'entrada',
	categoryId: c.categorias['ofertas-e-doacoes'],
	amountCents: 5000,
	paymentMethod: 'pix',
	...extra
});

const contribuicao = (extra: Record<string, unknown> = {}) => ({
	kind: 'entrada',
	categoryId: c.categorias['contribuicoes'],
	amountCents: 3000,
	paymentMethod: 'pix',
	personId: c.pessoas.conselheira,
	...extra
});

beforeAll(async () => {
	c = await montarCenarioFinanceiro();
	await salvarConfigContribuicao(
		c.ctx.db,
		c.ctx.teamId,
		{ categoriaId: c.categorias['contribuicoes']!, inicio: mesAtual },
		c.pessoas.lider
	);
	const ligadas = await c.ctx.db
		.update(featureFlag)
		.set({ enabled: true })
		.where(and(eq(featureFlag.teamId, c.ctx.teamId), eq(featureFlag.key, 'notificacoes_ativas')))
		.returning({ id: featureFlag.id });
	if (ligadas.length === 0) {
		await c.ctx.db
			.insert(featureFlag)
			.values({ teamId: c.ctx.teamId, key: 'notificacoes_ativas', enabled: true });
	}
}, 60_000);

afterAll(async () => {
	await c?.fechar();
});

describe('lançar com conta pela forma de pagamento, meses e vendas em duas partes', () => {
	it('Pix vai para Conta e dinheiro para Espécie', async () => {
		const pix = await lancar(oferta());
		expect(pix.status).toBe(201);
		expect(pix.corpo.movimentacao.accountId).toBe(c.contas['Conta']);

		const dinheiro = await lancar(oferta({ paymentMethod: 'especie' }));
		expect(dinheiro.status).toBe(201);
		expect(dinheiro.corpo.movimentacao.accountId).toBe(c.contas['Espécie']);
	});

	it('duas contas de banco: pede a conta', async () => {
		const [nubank] = await c.ctx.db
			.insert(financeAccount)
			.values({ teamId: c.ctx.teamId, name: 'Nubank', kind: 'banco' })
			.returning({ id: financeAccount.id });
		try {
			const semConta = await lancar(oferta());
			expect(semConta.status).toBe(400);
			expect(semConta.corpo.erro).toBe('Escolha a conta.');

			const escolhida = await lancar(oferta({ accountId: nubank!.id }));
			expect(escolhida.status).toBe(201);
			expect(escolhida.corpo.movimentacao.accountId).toBe(nubank!.id);

			// O dinheiro continua indo sozinho para a Espécie.
			const dinheiro = await lancar(oferta({ paymentMethod: 'especie' }));
			expect(dinheiro.corpo.movimentacao.accountId).toBe(c.contas['Espécie']);
		} finally {
			await c.ctx.db
				.update(financeAccount)
				.set({ active: false })
				.where(eq(financeAccount.id, nubank!.id));
		}
	});

	it('conta de outra equipe ou desativada não serve', async () => {
		const [outraEquipe] = await c.ctx.db
			.insert(team)
			.values({ slug: 'outra-equipe', name: 'Outra' })
			.returning({ id: team.id });
		const [deFora] = await c.ctx.db
			.insert(financeAccount)
			.values({ teamId: outraEquipe!.id, name: 'Conta de fora', kind: 'banco' })
			.returning({ id: financeAccount.id });
		const [desativada] = await c.ctx.db
			.insert(financeAccount)
			.values({ teamId: c.ctx.teamId, name: 'Antiga', kind: 'banco', active: false })
			.returning({ id: financeAccount.id });

		for (const accountId of [deFora!.id, desativada!.id]) {
			const r = await lancar(oferta({ accountId }));
			expect(r.status).toBe(404);
			expect(r.corpo.erro).toBe('Conta não encontrada.');
		}
	});

	it('contribuição de três meses cria três lançamentos e um aviso', async () => {
		const meses = [somarMeses(mesAtual, -2), somarMeses(mesAtual, -1), mesAtual];
		const r = await lancar(contribuicao({ personId: c.pessoas.membro, referenceMonths: meses }));
		expect(r.status).toBe(201);
		expect(r.corpo.movimentacoes.map((m: any) => m.referenceMonth)).toEqual(meses);
		expect(r.corpo.movimentacoes.map((m: any) => m.amountCents)).toEqual([3000, 3000, 3000]);
		expect(r.corpo.movimentacao.id).toBe(r.corpo.movimentacoes[0].id);
		expect(r.corpo.mensagem).toBe('3 lançamentos registrados no livro-caixa.');

		const avisos = await c.ctx.db
			.select()
			.from(notification)
			.where(and(eq(notification.personId, c.pessoas.membro), eq(notification.kind, 'financeiro')));
		expect(avisos).toHaveLength(1);
		expect(avisos[0]!.body).toContain('R$ 90,00');
		expect(avisos[0]!.body).toContain(`(${rotuloMes(meses[0]!)} a ${rotuloMes(mesAtual)})`);
	});

	it('contribuição abaixo do mínimo é aceita na categoria mensal', async () => {
		await c.ctx.db.insert(contributionRule).values([
			{
				teamId: c.ctx.teamId,
				categoryId: c.categorias['contribuicoes']!,
				roleKey: 'conselheiro',
				minAmountCents: 3000,
				period: 'mensal'
			},
			{
				teamId: c.ctx.teamId,
				categoryId: c.categorias['inscricoes-e-eventos']!,
				roleKey: null,
				minAmountCents: 3000,
				period: 'avulso'
			}
		]);

		const mensal = await lancar(contribuicao({ amountCents: 1000 }));
		expect(mensal.status).toBe(201);

		const inscricao = await lancar(
			oferta({
				categoryId: c.categorias['inscricoes-e-eventos'],
				amountCents: 1000,
				personId: c.pessoas.conselheira
			})
		);
		expect(inscricao.status).toBe(400);
		expect(inscricao.corpo.erro).toMatch(/O valor mínimo/);
	});

	it('mês de referência vem da data, no fuso de Brasília', async () => {
		const r = await lancar(contribuicao({ occurredAt: '2026-12-01T01:30:00.000Z' }));
		expect(r.status).toBe(201);
		expect(r.corpo.movimentacao.referenceMonth).toBe('2026-11');
	});

	it('contribuição mensal pede quem pagou', async () => {
		const r = await lancar(contribuicao({ personId: null }));
		expect(r.status).toBe(400);
		expect(r.corpo.erro).toBe('Informe quem pagou.');
	});

	it('mês de referência só na contribuição mensal', async () => {
		const r = await lancar(
			oferta({ categoryId: c.categorias['vendas'], referenceMonths: [mesAtual] })
		);
		expect(r.status).toBe(400);
		expect(r.corpo.erro).toBe('Mês de referência só vale para a contribuição mensal.');
	});

	it('venda em duas partes', async () => {
		const [tipo] = await c.ctx.db
			.insert(eventTypeTable)
			.values({ teamId: c.ctx.teamId, name: 'Feira', slug: 'feira' })
			.returning({ id: eventTypeTable.id });
		const [bazar] = await c.ctx.db
			.insert(eventTable)
			.values({
				teamId: c.ctx.teamId,
				eventTypeId: tipo!.id,
				title: 'Bazar de dezembro',
				startsAt: new Date('2026-12-01T18:00:00.000Z')
			})
			.returning({ id: eventTable.id });

		const r = await lancar({
			kind: 'entrada',
			categoryId: c.categorias['vendas'],
			eventId: bazar!.id,
			partes: [
				{ paymentMethod: 'pix', amountCents: 12000 },
				{ paymentMethod: 'especie', amountCents: 8000 }
			]
		});
		expect(r.status).toBe(201);
		expect(
			r.corpo.movimentacoes.map((m: any) => [m.paymentMethod, m.amountCents, m.accountId])
		).toEqual([
			['pix', 12000, c.contas['Conta']],
			['especie', 8000, c.contas['Espécie']]
		]);
		for (const m of r.corpo.movimentacoes) {
			expect(m.description).toBe('Vendas: Bazar de dezembro');
			expect(m.eventId).toBe(bazar!.id);
		}
		expect(r.corpo.mensagem).toBe('2 lançamentos registrados no livro-caixa.');
	});

	it('descrição em branco vira automática', async () => {
		const r = await lancar(contribuicao({ description: '   ' }));
		expect(r.status).toBe(201);
		expect(r.corpo.movimentacao.description).toBe(`Contribuição de ${rotuloMes(mesAtual)}`);
	});

	it('data no futuro é recusada', async () => {
		const daquiACincoMinutos = new Date(Date.now() + 5 * 60_000).toISOString();
		const r = await lancar(oferta({ occurredAt: daquiACincoMinutos }));
		expect(r.status).toBe(400);
		expect(r.corpo.erro).toBe('A data não pode ser no futuro.');
	});

	it('categoria de sistema não se lança por aqui', async () => {
		const r = await lancar(oferta({ categoryId: c.categorias['saldo-inicial'] }));
		expect(r.status).toBe(400);
		expect(r.corpo.erro).toBe(
			'Esta categoria é do sistema: use o saldo inicial ou o entre contas.'
		);
	});

	it('estorno de contribuição leva o mês de referência', async () => {
		const mesPassado = somarMeses(mesAtual, -1);
		const r = await lancar(contribuicao({ referenceMonths: [mesPassado] }));
		const id = r.corpo.movimentacao.id;
		const res = await estornarRoute.POST({
			request: req('POST', `/api/financeiro/movimentacoes/${id}/estornar`, c.tokens.lider, {
				motivo: 'Lançado em dobro'
			}),
			params: { id },
			locals: {}
		} as any);
		expect(res.status).toBe(201);
		expect((await res.json()).estorno.referenceMonth).toBe(mesPassado);
	});

	it('aviso de meses não consecutivos lista os meses com "e" em vez de intervalo contínuo', async () => {
		const m1 = somarMeses(mesAtual, -4);
		const m2 = somarMeses(mesAtual, -1);
		const r = await lancar(
			contribuicao({ personId: c.pessoas.conselheira, referenceMonths: [m1, m2] })
		);
		expect(r.status).toBe(201);

		const avisos = await c.ctx.db
			.select()
			.from(notification)
			.where(
				and(
					eq(notification.personId, c.pessoas.conselheira),
					eq(notification.dedupeKey, `financeiro:mov:${r.corpo.movimentacao.id}`)
				)
			);
		expect(avisos).toHaveLength(1);
		expect(avisos[0]!.body).toContain(`(${rotuloMes(m1)} e ${rotuloMes(m2)})`);
	});

	it('valor mínimo usa o maior mínimo entre papéis ativos e ignora papéis expirados', async () => {
		const pessoaMulti = await criarPessoaComPapel(
			c.ctx,
			'Membro Multi',
			'multi@eagles.test',
			'membro',
			'self'
		);
		// Adiciona conselheiro ativo + papel lider expirado.
		await c.ctx.db.insert(personRole).values([
			{
				personId: pessoaMulti.id,
				roleId: c.ctx.papeis.conselheiro!,
				scopeType: 'global'
			},
			{
				personId: pessoaMulti.id,
				roleId: c.ctx.papeis.lider!,
				scopeType: 'global',
				expiresAt: new Date(Date.now() - 86_400_000)
			}
		]);
		await c.ctx.db.insert(contributionRule).values([
			{
				teamId: c.ctx.teamId,
				categoryId: c.categorias['inscricoes-e-eventos']!,
				roleKey: 'membro',
				minAmountCents: 2000,
				period: 'avulso'
			},
			{
				teamId: c.ctx.teamId,
				categoryId: c.categorias['inscricoes-e-eventos']!,
				roleKey: 'conselheiro',
				minAmountCents: 4500,
				period: 'avulso'
			},
			{
				teamId: c.ctx.teamId,
				categoryId: c.categorias['inscricoes-e-eventos']!,
				roleKey: 'lider',
				minAmountCents: 9000,
				period: 'avulso'
			}
		]);

		// Abaixo de R$ 45,00 (conselheiro ativo) deve ser recusado, mesmo sendo >= R$ 20,00 (membro).
		const baixo = await lancar(
			oferta({
				categoryId: c.categorias['inscricoes-e-eventos'],
				amountCents: 3500,
				personId: pessoaMulti.id
			})
		);
		expect(baixo.status).toBe(400);
		expect(baixo.corpo.erro).toContain('45,00');

		// R$ 45,00 passa porque o papel 'lider' (R$ 90,00) está expirado.
		const ok = await lancar(
			oferta({
				categoryId: c.categorias['inscricoes-e-eventos'],
				amountCents: 4500,
				personId: pessoaMulti.id
			})
		);
		expect(ok.status).toBe(201);
	});

	it('recusa vincular movimentação ao Master (invisibilidade)', async () => {
		const master = await criarPessoaComPapel(
			c.ctx,
			'Master Lançamento',
			'master-lanc@eagles.test',
			'master'
		);
		const r = await lancar(oferta({ personId: master.id }));
		expect(r.status).toBe(404);
		expect(r.corpo.erro).toBe('Pessoa não encontrada.');
	});
});
