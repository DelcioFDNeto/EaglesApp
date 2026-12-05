/**
 * Mínimo por papel (tela de Ajustes): salvar o mínimo de novo troca o anterior, em vez de
 * somar uma segunda regra (entre as regras do papel vale a maior, e baixar seria impossível).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as regrasRoute from '../../src/routes/api/financeiro/regras/+server';
import { montarCenarioFinanceiro, req, type CenarioFinanceiro } from './helpers/financeiro';

let c: CenarioFinanceiro;

async function salvarMinimo(roleKey: string | null, minAmountCents: number) {
	const res = await regrasRoute.POST({
		request: req('POST', '/api/financeiro/regras', c.tokens.lider, {
			categoryId: c.categorias['contribuicoes'],
			roleKey,
			minAmountCents,
			period: 'mensal'
		}),
		locals: {}
	} as any);
	return res.status;
}

async function regrasAtivas() {
	const res = await regrasRoute.GET({
		request: req('GET', '/api/financeiro/regras', c.tokens.lider),
		locals: {}
	} as any);
	return ((await res.json()).regras as any[]).filter(
		(r) => r.categoryId === c.categorias['contribuicoes'] && r.period === 'mensal'
	);
}

beforeAll(async () => {
	c = await montarCenarioFinanceiro();
});

afterAll(async () => {
	await c.fechar();
});

describe('mínimo por papel', () => {
	it('salvar o mínimo de novo troca o anterior', async () => {
		expect(await salvarMinimo('conselheiro', 3000)).toBe(201);
		expect(await salvarMinimo('conselheiro', 2000)).toBe(201);
		const doConselheiro = (await regrasAtivas()).filter((r) => r.roleKey === 'conselheiro');
		expect(doConselheiro.map((r) => r.minAmountCents)).toEqual([2000]);
	});

	it('o mínimo para todos não troca o de um papel', async () => {
		expect(await salvarMinimo(null, 1000)).toBe(201);
		const regras = await regrasAtivas();
		expect(regras.find((r) => r.roleKey === 'conselheiro')?.minAmountCents).toBe(2000);
		expect(regras.filter((r) => r.roleKey === null).map((r) => r.minAmountCents)).toEqual([1000]);
	});

	it('a lista de regras traz os papéis pelo nome, sem o Master', async () => {
		const res = await regrasRoute.GET({
			request: req('GET', '/api/financeiro/regras', c.tokens.lider),
			locals: {}
		} as any);
		const { papeis } = await res.json();
		expect(papeis).toContainEqual({ key: 'conselheiro', name: 'Conselheiro' });
		expect(papeis.map((p: { key: string }) => p.key)).not.toContain('master');
	});
});
