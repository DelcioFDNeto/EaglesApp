/**
 * O painel do financeiro (spec do painel, seção 1): saldo por conta, o mês, as
 * contribuições, o último evento e as aprovações, cada um para quem pode ver.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import {
	event as eventTable,
	eventType as eventTypeTable,
	featureFlag,
	team
} from '../../src/lib/server/db/schema';
import { mesDe } from '../../src/lib/shared/financeiro/meses';
import * as painelRoute from '../../src/routes/api/financeiro/painel/+server';
import * as eventosRoute from '../../src/routes/api/financeiro/eventos/+server';
import * as eventoRoute from '../../src/routes/api/financeiro/eventos/[id]/+server';
import * as saldoInicialRoute from '../../src/routes/api/financeiro/saldo-inicial/+server';
import * as transferenciasRoute from '../../src/routes/api/financeiro/transferencias/+server';
import * as movsRoute from '../../src/routes/api/financeiro/movimentacoes/+server';
import * as configRoute from '../../src/routes/api/financeiro/contribuicoes/config/+server';
import * as contribuintesRoute from '../../src/routes/api/financeiro/contribuintes/+server';
import { montarCenarioFinanceiro, req, type CenarioFinanceiro } from './helpers/financeiro';

let c: CenarioFinanceiro;
let tipoEventoId: string;
const atual = mesDe(new Date());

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

const painel = async (token: string) => {
	const r = await chamar(painelRoute, 'GET', '/api/financeiro/painel', token);
	expect(r.status).toBe(200);
	return r.corpo;
};
const lancar = (corpo: Record<string, unknown>, token = c.tokens.lider) =>
	chamar(movsRoute, 'POST', '/api/financeiro/movimentacoes', token, corpo);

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

async function criarEvento(titulo: string, teamId = c.ctx.teamId) {
	const [ev] = await c.ctx.db
		.insert(eventTable)
		.values({
			teamId,
			eventTypeId: tipoEventoId,
			title: titulo,
			startsAt: new Date(Date.now() - 86_400_000)
		})
		.returning({ id: eventTable.id });
	return ev!.id;
}

beforeAll(async () => {
	c = await montarCenarioFinanceiro();
	const [tipo] = await c.ctx.db
		.insert(eventTypeTable)
		.values({ teamId: c.ctx.teamId, name: 'Feira', slug: 'feira' })
		.returning({ id: eventTypeTable.id });
	tipoEventoId = tipo!.id;
}, 60_000);

afterAll(async () => {
	await c?.fechar();
});

describe('painel do financeiro', () => {
	it('primeiro uso só sem nenhum lançamento', async () => {
		expect((await painel(c.tokens.lider)).primeiroUso).toBe(true);
		expect((await painel(c.tokens.conselheira)).primeiroUso).toBe(false);

		const r = await chamar(
			saldoInicialRoute,
			'POST',
			'/api/financeiro/saldo-inicial',
			c.tokens.lider,
			{
				accountId: c.contas['Conta'],
				amountCents: 10000
			}
		);
		expect(r.status).toBe(201);
		expect((await painel(c.tokens.lider)).primeiroUso).toBe(false);
	});

	it('painel da líder: saldo por conta e total', async () => {
		await chamar(saldoInicialRoute, 'POST', '/api/financeiro/saldo-inicial', c.tokens.lider, {
			accountId: c.contas['Espécie'],
			amountCents: 2000
		});
		expect(
			(
				await lancar({
					kind: 'entrada',
					categoryId: c.categorias['vendas'],
					amountCents: 3000,
					paymentMethod: 'especie'
				})
			).status
		).toBe(201);
		expect(
			(
				await chamar(
					transferenciasRoute,
					'POST',
					'/api/financeiro/transferencias',
					c.tokens.lider,
					{
						deContaId: c.contas['Espécie'],
						paraContaId: c.contas['Conta'],
						amountCents: 4000
					}
				)
			).status
		).toBe(201);

		const p = await painel(c.tokens.lider);
		expect(p.saldo.totalCents).toBe(15000);
		expect(p.saldo.contas).toEqual([
			{ contaId: c.contas['Conta'], nome: 'Conta', saldoCents: 14000 },
			{ contaId: c.contas['Espécie'], nome: 'Espécie', saldoCents: 1000 }
		]);
		expect(p.contribuicoes).toBeNull();
		expect(p.permissoes).toMatchObject({ veTudo: true, podeGerenciar: true });
	});

	it('o mês não conta saldo inicial nem entre contas', async () => {
		const p = await painel(c.tokens.lider);
		expect(p.mes).toEqual({ mes: atual, quantidade: 1, entradasCents: 3000, saidasCents: 0 });
	});

	it('membro não vê saldo nem evento', async () => {
		const p = await painel(c.tokens.membro);
		expect(p.saldo).toBeNull();
		expect(p.ultimoEvento).toBeNull();
		expect(p.mes).toEqual({ mes: atual, quantidade: 0, entradasCents: 0, saidasCents: 0 });
		expect(
			(await chamar(eventosRoute, 'GET', '/api/financeiro/eventos', c.tokens.membro)).status
		).toBe(403);
	});

	it('resultado do evento: o que entrou menos o que saiu', async () => {
		const bazar = await criarEvento('Bazar de dezembro');
		expect(
			(
				await lancar({
					kind: 'entrada',
					categoryId: c.categorias['vendas'],
					eventId: bazar,
					partes: [
						{ paymentMethod: 'pix', amountCents: 12000 },
						{ paymentMethod: 'especie', amountCents: 8000 }
					]
				})
			).status
		).toBe(201);
		expect(
			(
				await lancar({
					kind: 'saida',
					categoryId: c.categorias['materiais'],
					amountCents: 5000,
					paymentMethod: 'pix',
					eventId: bazar
				})
			).status
		).toBe(201);

		const lista = await chamar(eventosRoute, 'GET', '/api/financeiro/eventos', c.tokens.lider);
		expect(lista.status).toBe(200);
		expect(lista.corpo.eventos[0]).toMatchObject({
			eventoId: bazar,
			titulo: 'Bazar de dezembro',
			entradasCents: 20000,
			saidasCents: 5000,
			resultadoCents: 15000
		});
		expect((await painel(c.tokens.lider)).ultimoEvento).toEqual(lista.corpo.eventos[0]);

		const detalhe = await chamar(
			eventoRoute,
			'GET',
			`/api/financeiro/eventos/${bazar}`,
			c.tokens.lider,
			undefined,
			{
				id: bazar
			}
		);
		expect(detalhe.status).toBe(200);
		expect(detalhe.corpo).toEqual({ evento: lista.corpo.eventos[0], podeLancar: true });

		const semNada = await criarEvento('Vigília');
		const vazio = await chamar(
			eventoRoute,
			'GET',
			`/api/financeiro/eventos/${semNada}`,
			c.tokens.lider,
			undefined,
			{
				id: semNada
			}
		);
		expect(vazio.corpo.evento).toMatchObject({
			eventoId: semNada,
			titulo: 'Vigília',
			entradasCents: 0,
			saidasCents: 0,
			resultadoCents: 0
		});
		expect(
			(
				await chamar(
					eventoRoute,
					'GET',
					`/api/financeiro/eventos/${bazar}`,
					c.tokens.membro,
					undefined,
					{
						id: bazar
					}
				)
			).status
		).toBe(403);
	});

	it('evento de outra equipe é 404', async () => {
		const [outra] = await c.ctx.db
			.insert(team)
			.values({ slug: 'outra-equipe-painel', name: 'Outra' })
			.returning({ id: team.id });
		const [tipo] = await c.ctx.db
			.insert(eventTypeTable)
			.values({ teamId: outra!.id, name: 'Feira', slug: 'feira' })
			.returning({ id: eventTypeTable.id });
		const [deFora] = await c.ctx.db
			.insert(eventTable)
			.values({ teamId: outra!.id, eventTypeId: tipo!.id, title: 'De fora', startsAt: new Date() })
			.returning({ id: eventTable.id });
		const r = await chamar(
			eventoRoute,
			'GET',
			`/api/financeiro/eventos/${deFora!.id}`,
			c.tokens.lider,
			undefined,
			{
				id: deFora!.id
			}
		);
		expect(r.status).toBe(404);
		expect(r.corpo.erro).toBe('Evento não encontrado.');
	});

	it('aprovações pendentes só para quem decide', async () => {
		await ligarFlag('aprovacao_despesas', true);
		try {
			const pedido = await lancar(
				{
					kind: 'saida',
					categoryId: c.categorias['materiais'],
					amountCents: 2500,
					paymentMethod: 'pix'
				},
				c.tokens.membro
			);
			expect(pedido.status).toBe(201);
			expect(pedido.corpo.movimentacao.status).toBe('pendente_aprovacao');

			expect((await painel(c.tokens.lider)).aprovacoesPendentes).toBe(1);
			expect((await painel(c.tokens.membro)).aprovacoesPendentes).toBeNull();
		} finally {
			await ligarFlag('aprovacao_despesas', false);
		}
		expect((await painel(c.tokens.lider)).aprovacoesPendentes).toBeNull();
	});

	it('contribuições no painel: a equipe para quem vê tudo, a própria para quem contribui', async () => {
		const ligar = await chamar(
			configRoute,
			'PUT',
			'/api/financeiro/contribuicoes/config',
			c.tokens.lider,
			{
				categoriaId: c.categorias['contribuicoes'],
				inicio: atual
			}
		);
		expect(ligar.corpo.incluidos).toBe(2);

		expect((await painel(c.tokens.lider)).contribuicoes).toEqual({
			tipo: 'equipe',
			mes: atual,
			pagaram: 0,
			total: 2,
			atrasados: 0
		});
		expect((await painel(c.tokens.membro)).contribuicoes).toBeNull();

		await chamar(contribuintesRoute, 'POST', '/api/financeiro/contribuintes', c.tokens.lider, {
			personId: c.pessoas.membro
		});
		expect((await painel(c.tokens.membro)).contribuicoes).toEqual({
			tipo: 'pessoal',
			mes: atual,
			situacao: 'falta',
			faltaCents: 0,
			mesesAtrasados: 0
		});
	});
});
