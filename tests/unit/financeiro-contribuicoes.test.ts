import { describe, expect, it } from 'vitest';
import {
	minimoDaPessoa,
	regrasDoMes,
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

describe('o mínimo vale nos meses da regra', () => {
	const trocada = [
		{ roleKey: 'conselheiro', minAmountCents: 3000, deMes: null, ateMes: '2026-11' },
		{ roleKey: 'conselheiro', minAmountCents: 4000, deMes: '2026-12', ateMes: null }
	];
	it('a regra trocada vale até o mês antes da nova', () => {
		expect(regrasDoMes(trocada, '2026-11').map((r) => r.minAmountCents)).toEqual([3000]);
		expect(minimoDaPessoa(regrasDoMes(trocada, '2026-03'), ['conselheiro'])).toBe(3000);
	});
	it('a regra nova vale do mês dela em diante', () => {
		expect(regrasDoMes(trocada, '2026-12').map((r) => r.minAmountCents)).toEqual([4000]);
		expect(regrasDoMes(trocada, '2027-05').map((r) => r.minAmountCents)).toEqual([4000]);
	});
	it('regra trocada no mesmo mês em que nasceu não vale em mês nenhum', () => {
		const corrigida = [
			{ roleKey: null, minAmountCents: 2500, deMes: '2026-12', ateMes: '2026-11' },
			{ roleKey: null, minAmountCents: 2000, deMes: '2026-12', ateMes: null }
		];
		expect(regrasDoMes(corrigida, '2026-12').map((r) => r.minAmountCents)).toEqual([2000]);
		expect(regrasDoMes(corrigida, '2026-11')).toEqual([]);
	});
	it('regra sem meses vale sempre', () => {
		expect(regrasDoMes(regras, '2020-01')).toHaveLength(3);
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
	const base = { fim: null, minimoNoMes: () => 3000, mesAtual: '2026-12' };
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
	it('cada mês usa o mínimo que valia nele', () => {
		const r = resumoContribuinte({
			...base,
			minimoNoMes: (m) => (m < '2026-12' ? 3000 : 4000),
			inicio: '2026-10',
			pagoPorMes: { '2026-10': 3000, '2026-11': 3000, '2026-12': 3000 },
			mes: '2026-12'
		});
		expect(r).toEqual({
			situacao: 'parcial',
			pagoCents: 3000,
			faltaCents: 1000,
			mesesAtrasados: 0
		});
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
