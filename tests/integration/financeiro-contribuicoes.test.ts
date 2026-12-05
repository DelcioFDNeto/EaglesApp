/**
 * Contribuição mensal (spec do painel, seção 3): a liderança liga, a lista começa
 * com conselheiros e líderes, e cada pessoa tem a situação do mês (pago, parcial,
 * falta) e os meses que ficaram para trás.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { contributionRule, financeContributor, personRole } from '../../src/lib/server/db/schema';
import { mesDe, somarMeses } from '../../src/lib/shared/financeiro/meses';
import * as contribuicoesRoute from '../../src/routes/api/financeiro/contribuicoes/+server';
import * as configRoute from '../../src/routes/api/financeiro/contribuicoes/config/+server';
import * as contribuintesRoute from '../../src/routes/api/financeiro/contribuintes/+server';
import * as contribuinteRoute from '../../src/routes/api/financeiro/contribuintes/[id]/+server';
import * as movsRoute from '../../src/routes/api/financeiro/movimentacoes/+server';
import * as estornarRoute from '../../src/routes/api/financeiro/movimentacoes/[id]/estornar/+server';
import {
	criarPessoaComPapel,
	montarCenarioFinanceiro,
	req,
	type CenarioFinanceiro
} from './helpers/financeiro';

let c: CenarioFinanceiro;
let pedro: { id: string; token: string };
let master: { id: string; token: string };
const atual = mesDe(new Date());

type Rota = Record<string, (evento: any) => Promise<Response>>;

async function chamar(
	rota: Rota,
	metodo: 'GET' | 'POST' | 'PUT' | 'PATCH',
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

const situacao = (token: string, mes = atual) =>
	chamar(contribuicoesRoute, 'GET', `/api/financeiro/contribuicoes?mes=${mes}`, token);
const configurar = (token: string, corpo: unknown) =>
	chamar(configRoute, 'PUT', '/api/financeiro/contribuicoes/config', token, corpo);
const pagar = (personId: string, amountCents: number) =>
	chamar(movsRoute, 'POST', '/api/financeiro/movimentacoes', c.tokens.lider, {
		kind: 'entrada',
		categoryId: c.categorias['contribuicoes'],
		amountCents,
		paymentMethod: 'pix',
		personId
	});
const linhaDe = (corpo: any, personId: string) =>
	corpo.linhas.find((l: any) => l.personId === personId);

beforeAll(async () => {
	c = await montarCenarioFinanceiro();
	pedro = await criarPessoaComPapel(c.ctx, 'Conselheiro Pedro', 'pedro@eagles.test', 'conselheiro');
	// O Master também é líder aqui: mesmo assim não entra na lista.
	master = await criarPessoaComPapel(c.ctx, 'Master do Sistema', 'master@eagles.test', 'master');
	await c.ctx.db.insert(personRole).values({
		personId: master.id,
		roleId: c.ctx.papeis['lider']!,
		scopeType: 'global',
		scopeId: null
	});
}, 60_000);

afterAll(async () => {
	await c?.fechar();
});

describe('contribuição mensal: configuração, lista e situação do mês', () => {
	it('só quem gerencia liga a contribuição', async () => {
		const r = await configurar(c.tokens.conselheira, {
			categoriaId: c.categorias['contribuicoes'],
			inicio: atual
		});
		expect(r.status).toBe(403);
	});

	it('ligar a contribuição inclui conselheiros e líderes', async () => {
		const antes = await situacao(c.tokens.lider);
		expect(antes.status).toBe(200);
		expect(antes.corpo).toMatchObject({ config: null, linhas: [], foraDaLista: [] });

		const doacao = await configurar(c.tokens.lider, {
			categoriaId: c.categorias['ofertas-e-doacoes'],
			inicio: atual
		});
		expect(doacao.status).toBe(400);
		expect(doacao.corpo.erro).toBe('Escolha uma categoria de entrada que não seja doação.');

		const r = await configurar(c.tokens.lider, {
			categoriaId: c.categorias['contribuicoes'],
			inicio: atual
		});
		expect(r.status).toBe(200);
		expect(r.corpo.config).toEqual({ categoriaId: c.categorias['contribuicoes'], inicio: atual });
		// Ana (líder), Marina e Pedro (conselheiros); o Master não.
		expect(r.corpo.incluidos).toBe(3);

		const lista = await c.ctx.db
			.select({ personId: financeContributor.personId })
			.from(financeContributor)
			.where(eq(financeContributor.teamId, c.ctx.teamId));
		expect(lista.map((l) => l.personId).sort()).toEqual(
			[c.pessoas.lider, c.pessoas.conselheira, pedro.id].sort()
		);

		const config = await chamar(
			configRoute,
			'GET',
			'/api/financeiro/contribuicoes/config',
			c.tokens.lider
		);
		expect(config.corpo.config).toEqual(r.corpo.config);
	});

	it('a situação do mês segue os pagamentos e o mínimo', async () => {
		await c.ctx.db.insert(contributionRule).values({
			teamId: c.ctx.teamId,
			categoryId: c.categorias['contribuicoes']!,
			roleKey: 'conselheiro',
			minAmountCents: 3000,
			period: 'mensal'
		});
		expect((await pagar(c.pessoas.conselheira, 3000)).status).toBe(201);
		expect((await pagar(pedro.id, 1000)).status).toBe(201);

		const r = await situacao(c.tokens.lider);
		expect(r.status).toBe(200);
		expect(r.corpo).toMatchObject({
			mes: atual,
			mesAtual: atual,
			podeGerenciar: true,
			podeLancar: true
		});
		expect(r.corpo.linhas.map((l: any) => l.nome)).toEqual([
			'Conselheira Marina',
			'Conselheiro Pedro',
			'Líder Ana'
		]);
		expect(linhaDe(r.corpo, c.pessoas.conselheira)).toMatchObject({
			situacao: 'pago',
			pagoCents: 3000,
			minimoCents: 3000
		});
		expect(linhaDe(r.corpo, pedro.id)).toMatchObject({
			situacao: 'parcial',
			pagoCents: 1000,
			faltaCents: 2000
		});
		expect(linhaDe(r.corpo, c.pessoas.lider)).toMatchObject({
			situacao: 'falta',
			pagoCents: 0,
			minimoCents: null
		});
		expect(linhaDe(r.corpo, pedro.id).meses[atual]).toEqual({
			pagoCents: 1000,
			situacao: 'parcial'
		});
		expect(Object.keys(linhaDe(r.corpo, pedro.id).meses)).toHaveLength(12);
	});

	it('estorno reabre o mês', async () => {
		const lista = await chamar(
			movsRoute,
			'GET',
			`/api/financeiro/movimentacoes?categoriaId=${c.categorias['contribuicoes']}`,
			c.tokens.lider
		);
		const pagamento = lista.corpo.movimentacoes.find(
			(m: any) => m.personId === c.pessoas.conselheira && !m.reversesTransactionId
		);
		const estorno = await chamar(
			estornarRoute,
			'POST',
			`/api/financeiro/movimentacoes/${pagamento.id}/estornar`,
			c.tokens.lider,
			{ motivo: 'Valor errado' },
			{ id: pagamento.id }
		);
		expect(estorno.status).toBe(201);

		const r = await situacao(c.tokens.lider);
		expect(linhaDe(r.corpo, c.pessoas.conselheira)).toMatchObject({
			situacao: 'falta',
			pagoCents: 0
		});
	});

	it('mês passado sem pagar vira atraso', async () => {
		const doisAtras = somarMeses(atual, -2);
		expect(
			(
				await configurar(c.tokens.lider, {
					categoriaId: c.categorias['contribuicoes'],
					inicio: doisAtras
				})
			).corpo.incluidos
		).toBe(0);
		const [ana] = await c.ctx.db
			.select({ id: financeContributor.id })
			.from(financeContributor)
			.where(eq(financeContributor.personId, c.pessoas.lider));
		const patch = await chamar(
			contribuinteRoute,
			'PATCH',
			`/api/financeiro/contribuintes/${ana!.id}`,
			c.tokens.lider,
			{ inicio: doisAtras },
			{ id: ana!.id }
		);
		expect(patch.status).toBe(200);

		const r = await situacao(c.tokens.lider);
		expect(linhaDe(r.corpo, c.pessoas.lider)).toMatchObject({
			inicio: doisAtras,
			mesesAtrasados: 2,
			mesesEmAberto: [doisAtras, somarMeses(atual, -1)]
		});
		// Quem começou neste mês não tem atraso.
		expect(linhaDe(r.corpo, pedro.id)).toMatchObject({ inicio: atual, mesesAtrasados: 0 });
	});

	it('membro vê só a própria linha', async () => {
		const lucas = await criarPessoaComPapel(
			c.ctx,
			'Membro Lucas',
			'lucas@eagles.test',
			'membro',
			'self'
		);
		await c.ctx.db.insert(financeContributor).values({
			teamId: c.ctx.teamId,
			personId: lucas.id,
			categoryId: c.categorias['contribuicoes']!,
			startMonth: atual
		});

		const doLucas = await situacao(lucas.token);
		expect(doLucas.status).toBe(200);
		expect(doLucas.corpo.linhas.map((l: any) => l.personId)).toEqual([lucas.id]);
		expect(doLucas.corpo.foraDaLista).toEqual([]);
		expect(doLucas.corpo).toMatchObject({ podeGerenciar: false, podeLancar: false });

		const doJoao = await situacao(c.tokens.membro);
		expect(doJoao.corpo.linhas).toEqual([]);
		expect(doJoao.corpo.foraDaLista).toEqual([]);
	});

	it('incluir e tirar contribuinte', async () => {
		const incluir = () =>
			chamar(contribuintesRoute, 'POST', '/api/financeiro/contribuintes', c.tokens.lider, {
				personId: c.pessoas.membro
			});
		const primeiro = await incluir();
		expect(primeiro.status).toBe(201);
		expect(primeiro.corpo.contribuinte).toMatchObject({ startMonth: atual, endMonth: null });

		const repetido = await incluir();
		expect(repetido.status).toBe(409);
		expect(repetido.corpo.erro).toBe('Esta pessoa já está na lista.');

		const id = primeiro.corpo.contribuinte.id;
		const tirar = (fim: string) =>
			chamar(
				contribuinteRoute,
				'PATCH',
				`/api/financeiro/contribuintes/${id}`,
				c.tokens.lider,
				{ fim },
				{ id }
			);
		expect((await tirar(atual)).status).toBe(200);
		// O fim pode ficar um mês antes do início ("saiu antes de começar"), não mais que isso.
		const invertido = await tirar(somarMeses(atual, -2));
		expect(invertido.status).toBe(400);
		expect(invertido.corpo.erro).toBe('O fim não pode ser antes do início.');

		// Quem saiu volta pela mesma porta, sem fim.
		const volta = await incluir();
		expect(volta.status).toBe(200);
		expect(volta.corpo.contribuinte).toMatchObject({ id, endMonth: null });

		expect(
			(
				await chamar(
					contribuintesRoute,
					'POST',
					'/api/financeiro/contribuintes',
					c.tokens.conselheira,
					{
						personId: c.pessoas.membro
					}
				)
			).status
		).toBe(403);
	});

	it('fora da lista sugere quem virou conselheiro depois', async () => {
		const tiago = await criarPessoaComPapel(
			c.ctx,
			'Conselheiro Tiago',
			'tiago@eagles.test',
			'conselheiro'
		);
		const r = await situacao(c.tokens.lider);
		expect(r.corpo.foraDaLista).toEqual([{ personId: tiago.id, nome: 'Conselheiro Tiago' }]);
	});

	it('tirar da lista a partir do mês de início deixa a pessoa fora da lista', async () => {
		// No primeiro mês, todos começam no mês atual: tirar alguém é sair antes de começar.
		const caio = await criarPessoaComPapel(c.ctx, 'Membro Caio', 'caio@eagles.test', 'membro');
		const incluido = await chamar(
			contribuintesRoute,
			'POST',
			'/api/financeiro/contribuintes',
			c.tokens.lider,
			{ personId: caio.id }
		);
		expect(incluido.status).toBe(201);
		const id = incluido.corpo.contribuinte.id;
		const tirar = await chamar(
			contribuinteRoute,
			'PATCH',
			`/api/financeiro/contribuintes/${id}`,
			c.tokens.lider,
			{ fim: somarMeses(atual, -1) },
			{ id }
		);
		expect(tirar.status).toBe(200);
		expect(linhaDe((await situacao(c.tokens.lider)).corpo, caio.id)).toBeUndefined();
	});

	it('quem saiu antes do início geral não aparece na lista', async () => {
		// O início geral volta a ser o mês atual (um teste acima o mudou).
		expect(
			(
				await configurar(c.tokens.lider, {
					categoriaId: c.categorias['contribuicoes'],
					inicio: atual
				})
			).status
		).toBe(200);
		const davi = await criarPessoaComPapel(c.ctx, 'Membro Davi', 'davi@eagles.test', 'membro');
		// Início próprio antes do geral; sai antes de o geral começar: nenhum mês conta.
		const incluido = await chamar(
			contribuintesRoute,
			'POST',
			'/api/financeiro/contribuintes',
			c.tokens.lider,
			{ personId: davi.id, inicio: somarMeses(atual, -3) }
		);
		const id = incluido.corpo.contribuinte.id;
		const tirar = await chamar(
			contribuinteRoute,
			'PATCH',
			`/api/financeiro/contribuintes/${id}`,
			c.tokens.lider,
			{ fim: somarMeses(atual, -1) },
			{ id }
		);
		expect(tirar.status).toBe(200);
		expect(linhaDe((await situacao(c.tokens.lider)).corpo, davi.id)).toBeUndefined();
	});
});
