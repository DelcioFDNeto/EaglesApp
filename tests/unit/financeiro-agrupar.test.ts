import { describe, expect, it } from 'vitest';
import { agruparPorDia, detalhesDaLinha, metaEntreContas } from '../../src/lib/financeiro/agrupar';
import type { LinhaMovimentacao } from '../../src/lib/shared/financeiro/tipos';

function mov(parcial: Partial<LinhaMovimentacao>): LinhaMovimentacao {
	return {
		id: 'm',
		kind: 'entrada',
		amountCents: 1000,
		occurredAt: '2026-12-05T15:00:00.000Z',
		paymentMethod: 'pix',
		description: '',
		status: 'confirmada',
		receiptUrl: null,
		reversesTransactionId: null,
		rejectionReason: null,
		categoryId: 'cat',
		categoryName: 'Ofertas e doações',
		accountId: 'c-conta',
		accountName: 'Conta',
		responsiblePersonId: 'p',
		responsibleName: 'Ana',
		personId: null,
		contributorName: null,
		eventId: null,
		eventTitle: null,
		groupId: null,
		groupName: null,
		createdAt: '2026-12-05T15:00:00.000Z',
		systemKind: null,
		referenceMonth: null,
		transferId: null,
		jaEstornada: false,
		...parcial
	};
}

describe('lista de lançamentos por dia', () => {
	it('entre contas vira uma linha só', () => {
		const saida = mov({
			id: 's',
			kind: 'saida',
			amountCents: 8000,
			accountName: 'Espécie',
			systemKind: 'transferencia',
			transferId: 't1'
		});
		const entrada = mov({
			id: 'e',
			kind: 'entrada',
			amountCents: 8000,
			accountName: 'Conta',
			systemKind: 'transferencia',
			transferId: 't1'
		});
		const dias = agruparPorDia([entrada, saida]);
		expect(dias).toHaveLength(1);
		expect(dias[0]!.itens).toEqual([
			{
				tipo: 'entre_contas',
				de: 'Espécie',
				para: 'Conta',
				amountCents: 8000,
				movs: [saida, entrada]
			}
		]);
	});

	it('dias do mais recente para o mais antigo', () => {
		const dias = agruparPorDia([
			mov({ id: 'a', occurredAt: '2026-12-01T15:00:00.000Z' }),
			mov({ id: 'b', occurredAt: '2026-12-04T15:00:00.000Z' }),
			mov({ id: 'c', occurredAt: '2026-12-02T15:00:00.000Z' })
		]);
		expect(dias.map((d) => d.dia)).toEqual(['2026-12-04', '2026-12-02', '2026-12-01']);
	});

	it('dia no fuso de Brasília', () => {
		const dias = agruparPorDia([mov({ occurredAt: '2026-12-06T01:00:00Z' })]);
		expect(dias[0]!.dia).toBe('2026-12-05');
		expect(dias[0]!.rotulo).toBe('Sábado, 5 de dezembro');
	});
});

describe('o que cada linha mostra abaixo do título', () => {
	it('saldo inicial não repete o texto automático', () => {
		const m = mov({
			categoryName: 'Saldo inicial',
			accountName: 'Espécie',
			systemKind: 'saldo_inicial',
			description: 'Saldo inicial: Espécie'
		});
		expect(detalhesDaLinha(m)).toBe('Espécie');
	});

	it('o estorno do saldo inicial mostra o motivo', () => {
		const m = mov({
			categoryName: 'Saldo inicial',
			accountName: 'Espécie',
			systemKind: 'saldo_inicial',
			description: 'Estorno: Saldo inicial: Espécie (valor errado)'
		});
		expect(detalhesDaLinha(m)).toBe('Espécie · Estorno: Saldo inicial: Espécie (valor errado)');
	});

	it('venda num evento não repete "<categoria>: <evento>"', () => {
		const m = mov({
			categoryName: 'Vendas',
			eventTitle: 'Bazar',
			description: 'Vendas: Bazar'
		});
		expect(detalhesDaLinha(m)).toBe('Conta · Bazar');
		expect(detalhesDaLinha(m, true)).toBe('Conta');
	});

	it('a descrição escrita por quem lançou aparece', () => {
		const m = mov({ description: 'Oferta do PG' });
		expect(detalhesDaLinha(m)).toBe('Conta · Oferta do PG');
	});

	it('entre contas sem descrição escrita mostra só "Entre contas"', () => {
		const lados = [
			mov({ id: 's', kind: 'saida', description: 'Entre contas: Espécie → Conta' }),
			mov({ id: 'e', kind: 'entrada', description: 'Entre contas: Espécie → Conta' })
		];
		expect(metaEntreContas(lados)).toBe('Entre contas');
	});

	it('entre contas com descrição escrita mostra a descrição depois do ponto', () => {
		const lados = [mov({ id: 's', kind: 'saida', description: 'Depósito do bazar' })];
		expect(metaEntreContas(lados)).toBe('Entre contas · Depósito do bazar');
	});
});
