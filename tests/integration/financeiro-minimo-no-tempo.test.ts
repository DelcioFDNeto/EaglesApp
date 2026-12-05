/**
 * Um mínimo vale a partir do mês em que foi definido: mudar o mínimo não reescreve os
 * meses que já passaram (revisão final, I1). Subir o mínimo não transforma mês pago em
 * atraso; baixar não transforma mês parcial em pago.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contributionRule } from '../../src/lib/server/db/schema';
import { mesDe, somarMeses } from '../../src/lib/shared/financeiro/meses';
import * as contribuicoesRoute from '../../src/routes/api/financeiro/contribuicoes/+server';
import * as configRoute from '../../src/routes/api/financeiro/contribuicoes/config/+server';
import * as movsRoute from '../../src/routes/api/financeiro/movimentacoes/+server';
import * as painelRoute from '../../src/routes/api/financeiro/painel/+server';
import * as regrasRoute from '../../src/routes/api/financeiro/regras/+server';
import { montarCenarioFinanceiro, req, type CenarioFinanceiro } from './helpers/financeiro';

let c: CenarioFinanceiro;
const atual = mesDe(new Date());
const doisAtras = somarMeses(atual, -2);
const passado = somarMeses(atual, -1);

type Rota = Record<string, (evento: any) => Promise<Response>>;

async function chamar(
	rota: Rota,
	metodo: 'GET' | 'POST' | 'PUT',
	caminho: string,
	corpo?: unknown
) {
	const res = await rota[metodo]!({
		request: req(metodo, caminho, c.tokens.lider, corpo),
		url: new URL(`https://app.eagles.test${caminho}`),
		params: {},
		locals: {},
		getClientAddress: () => '127.0.0.1'
	});
	return { status: res.status, corpo: await res.json() };
}

const pagar = async (amountCents: number, referenceMonths: string[]) => {
	const r = await chamar(movsRoute, 'POST', '/api/financeiro/movimentacoes', {
		kind: 'entrada',
		categoryId: c.categorias['contribuicoes'],
		amountCents,
		paymentMethod: 'pix',
		personId: c.pessoas.conselheira,
		referenceMonths
	});
	expect(r.status).toBe(201);
};

const definirMinimo = async (minAmountCents: number) => {
	const r = await chamar(regrasRoute, 'POST', '/api/financeiro/regras', {
		categoryId: c.categorias['contribuicoes'],
		roleKey: 'conselheiro',
		minAmountCents,
		period: 'mensal'
	});
	expect(r.status).toBe(201);
};

const linhaDaConselheira = async () => {
	const r = await chamar(contribuicoesRoute, 'GET', `/api/financeiro/contribuicoes?mes=${atual}`);
	expect(r.status).toBe(200);
	return r.corpo.linhas.find((l: any) => l.personId === c.pessoas.conselheira);
};

const atrasadosNoPainel = async () => {
	const r = await chamar(painelRoute, 'GET', '/api/financeiro/painel');
	expect(r.status).toBe(200);
	return r.corpo.contribuicoes.atrasados as number;
};

beforeAll(async () => {
	c = await montarCenarioFinanceiro();
	const config = await chamar(configRoute, 'PUT', '/api/financeiro/contribuicoes/config', {
		categoriaId: c.categorias['contribuicoes'],
		inicio: doisAtras
	});
	expect(config.status).toBe(200);
	// O mínimo de R$ 30,00 já valia nos meses passados (regra de antes do histórico).
	await c.ctx.db.insert(contributionRule).values({
		teamId: c.ctx.teamId,
		categoryId: c.categorias['contribuicoes']!,
		roleKey: 'conselheiro',
		minAmountCents: 3000,
		period: 'mensal'
	});
	await pagar(2000, [doisAtras]);
	await pagar(3000, [passado]);
}, 60_000);

afterAll(async () => {
	await c?.fechar();
});

describe('o mínimo vale a partir do mês em que foi definido', () => {
	it('antes da mudança: um mês parcial e um pago', async () => {
		expect(await linhaDaConselheira()).toMatchObject({
			minimoCents: 3000,
			mesesAtrasados: 1,
			mesesEmAberto: [doisAtras]
		});
	});

	it('subir o mínimo não transforma em atraso o mês pago com o mínimo de antes', async () => {
		const antes = await atrasadosNoPainel();
		await definirMinimo(4000);

		expect(await linhaDaConselheira()).toMatchObject({
			minimoCents: 4000,
			mesesAtrasados: 1,
			mesesEmAberto: [doisAtras]
		});
		expect(await atrasadosNoPainel()).toBe(antes);
	});

	it('o mínimo novo vale para o mês atual', async () => {
		await pagar(3000, [atual]);
		expect(await linhaDaConselheira()).toMatchObject({
			situacao: 'parcial',
			pagoCents: 3000,
			faltaCents: 1000
		});
	});

	it('baixar o mínimo não transforma em pago o mês que ficou parcial', async () => {
		await definirMinimo(1000);

		expect(await linhaDaConselheira()).toMatchObject({
			minimoCents: 1000,
			situacao: 'pago',
			mesesAtrasados: 1,
			mesesEmAberto: [doisAtras]
		});
	});
});
