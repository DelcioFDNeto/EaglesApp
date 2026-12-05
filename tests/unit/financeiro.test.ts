import { describe, expect, it } from 'vitest';
import {
	calcularResumoFinanceiro,
	escaparCelulaCsv,
	formatarCentavos,
	formatarPrestacaoWhatsapp,
	gerarCsvPrestacaoDeContas,
	reaisParaCentavos,
	saldosPorConta,
	type MovimentacaoParaCalculo
} from '../../src/lib/server/financeiro/calculos';

describe('M09 — Cálculos financeiros em centavos inteiros e exportação', () => {
	it('converte reais em centavos inteiros sem float', () => {
		expect(reaisParaCentavos('1.250,50')).toBe(125050);
		expect(reaisParaCentavos('R$ 50,00')).toBe(5000);
		expect(reaisParaCentavos('0,01')).toBe(1);
		expect(reaisParaCentavos('19.99')).toBe(1999);
		expect(reaisParaCentavos('120')).toBe(12000);
		expect(reaisParaCentavos('0')).toBeNull();
		expect(reaisParaCentavos('-10,00')).toBeNull();
		expect(reaisParaCentavos('abc')).toBeNull();
	});

	it('formata centavos inteiros corretamente em pt-BR', () => {
		expect(formatarCentavos(0)).toBe('R$ 0,00');
		expect(formatarCentavos(125050)).toBe('R$ 1.250,50');
		expect(formatarCentavos(-755)).toBe('-R$ 7,55');
	});

	it('calcula Arrecadado → Despesas → Saldo tratando estornos e pendências (RN-21/RN-23)', () => {
		const resumo = calcularResumoFinanceiro([
			{ kind: 'entrada', amountCents: 10000, status: 'confirmada', systemKind: null },
			{ kind: 'entrada', amountCents: 5000, status: 'confirmada', systemKind: null },
			{ kind: 'saida', amountCents: 3000, status: 'confirmada', systemKind: null },
			// Estorno da entrada de 5000 (entra como saída vinculada → reduz arrecadado)
			{
				kind: 'saida',
				amountCents: 5000,
				status: 'confirmada',
				reversesTransactionId: 'tx-original',
				systemKind: null
			},
			// Despesa pendente não altera saldo
			{ kind: 'saida', amountCents: 2500, status: 'pendente_aprovacao', systemKind: null },
			// Despesa rejeitada é ignorada
			{ kind: 'saida', amountCents: 9999, status: 'rejeitada', systemKind: null }
		]);

		expect(resumo.arrecadadoCents).toBe(10000);
		expect(resumo.despesasCents).toBe(3000);
		expect(resumo.saldoCents).toBe(7000);
		expect(resumo.pendentesAprovacaoCents).toBe(2500);
		expect(resumo.totalMovimentacoes).toBe(4);
	});

	it('protege células CSV contra injeção de fórmulas e gera resumo WhatsApp', () => {
		expect(escaparCelulaCsv('=SUM(A1:A10)')).toBe("'=SUM(A1:A10)");
		expect(escaparCelulaCsv('Lanche; PG Azul')).toBe('"Lanche; PG Azul"');

		const csv = gerarCsvPrestacaoDeContas([
			{
				data: '26/11/2026',
				tipo: 'entrada',
				categoria: 'Contribuição',
				descricao: 'Mensalidade',
				metodo: 'pix',
				valorCents: 5000,
				status: 'confirmada',
				responsavel: 'Ana'
			}
		]);
		expect(csv.startsWith('\uFEFFData;Tipo;')).toBe(true);
		expect(csv).toContain('R$ 50,00');

		const texto = formatarPrestacaoWhatsapp({
			titulo: 'Acampamento',
			resumo: {
				arrecadadoCents: 50000,
				despesasCents: 32000,
				saldoCents: 18000,
				saldoInicialCents: 0,
				pendentesAprovacaoCents: 0,
				totalMovimentacoes: 5
			}
		});
		expect(texto).toContain('*Prestação de contas — Acampamento*');
		expect(texto).toContain('R$ 180,00');
	});
});

/** Movimento confirmado comum; `extra` muda o que o caso pede. */
function mov(
	kind: 'entrada' | 'saida',
	amountCents: number,
	extra: Partial<MovimentacaoParaCalculo> = {}
): MovimentacaoParaCalculo {
	return {
		kind,
		amountCents,
		status: 'confirmada',
		reversesTransactionId: null,
		systemKind: null,
		...extra
	};
}

describe('Saldo inicial e "entre contas" (spec do painel, seção 8)', () => {
	it('saldo inicial entra no saldo e não no arrecadado', () => {
		const r = calcularResumoFinanceiro([
			mov('entrada', 10000, { systemKind: 'saldo_inicial' }),
			mov('entrada', 3000),
			mov('saida', 1000)
		]);
		expect(r.arrecadadoCents).toBe(3000);
		expect(r.despesasCents).toBe(1000);
		expect(r.saldoInicialCents).toBe(10000);
		expect(r.saldoCents).toBe(12000);
	});

	it('entre contas não muda arrecadado, despesas nem saldo', () => {
		const r = calcularResumoFinanceiro([
			mov('saida', 5000, { systemKind: 'transferencia' }),
			mov('entrada', 5000, { systemKind: 'transferencia' })
		]);
		expect(r.arrecadadoCents).toBe(0);
		expect(r.despesasCents).toBe(0);
		expect(r.saldoInicialCents).toBe(0);
		expect(r.saldoCents).toBe(0);
	});

	it('estorno do saldo inicial zera o saldo inicial', () => {
		const r = calcularResumoFinanceiro([
			mov('entrada', 10000, { systemKind: 'saldo_inicial' }),
			mov('saida', 10000, { systemKind: 'saldo_inicial', reversesTransactionId: 'tx-saldo' })
		]);
		expect(r.saldoInicialCents).toBe(0);
		expect(r.saldoCents).toBe(0);
	});

	it('saldo por conta soma entradas e tira saídas, só confirmadas', () => {
		const saldos = saldosPorConta([
			{ accountId: 'A', kind: 'entrada', amountCents: 10000, status: 'confirmada' },
			{ accountId: 'A', kind: 'saida', amountCents: 5000, status: 'confirmada' },
			{ accountId: 'B', kind: 'saida', amountCents: 2000, status: 'confirmada' },
			{ accountId: 'B', kind: 'entrada', amountCents: 5000, status: 'confirmada' },
			{ accountId: 'A', kind: 'entrada', amountCents: 999, status: 'pendente_aprovacao' }
		]);
		expect(saldos.get('A')).toBe(5000);
		expect(saldos.get('B')).toBe(3000);
	});

	it('resumo do WhatsApp mostra o saldo inicial só quando há', () => {
		const base = {
			arrecadadoCents: 3000,
			despesasCents: 1000,
			pendentesAprovacaoCents: 0,
			totalMovimentacoes: 2
		};
		const comSaldoInicial = formatarPrestacaoWhatsapp({
			titulo: 'Eagles',
			resumo: { ...base, saldoInicialCents: 10000, saldoCents: 12000 }
		});
		expect(comSaldoInicial).toContain('• Saldo inicial: R$ 100,00');
		expect(comSaldoInicial).toContain('*Saldo: R$ 120,00*');

		const semSaldoInicial = formatarPrestacaoWhatsapp({
			titulo: 'Eagles',
			resumo: { ...base, saldoInicialCents: 0, saldoCents: 2000 }
		});
		expect(semSaldoInicial).not.toContain('Saldo inicial');
	});

	it('resumo do mês no WhatsApp: o resultado do mês, sem chamar de saldo', () => {
		const texto = formatarPrestacaoWhatsapp({
			titulo: 'Eagles',
			periodo: 'dezembro de 2026',
			resumo: {
				arrecadadoCents: 3000,
				despesasCents: 1000,
				saldoInicialCents: 10000,
				saldoCents: 12000,
				pendentesAprovacaoCents: 0,
				totalMovimentacoes: 3
			}
		});
		expect(texto).toContain('Período: dezembro de 2026');
		expect(texto).toContain('• Arrecadado: R$ 30,00');
		expect(texto).toContain('• Despesas: R$ 10,00');
		expect(texto).toContain('• *Resultado do mês: R$ 20,00*');
		expect(texto).not.toContain('Saldo');
	});

	it('CSV marca saldo inicial e entre contas, que não são entrada nem saída', () => {
		const linha = {
			data: '05/12/2026',
			categoria: 'Sistema',
			descricao: '',
			metodo: 'outro',
			valorCents: 5000,
			status: 'confirmada',
			responsavel: 'Ana'
		};
		const csv = gerarCsvPrestacaoDeContas([
			{ ...linha, tipo: 'entrada', sistema: 'saldo_inicial' },
			{ ...linha, tipo: 'saida', sistema: 'transferencia' },
			{ ...linha, tipo: 'entrada', sistema: null }
		]);
		const [, inicial, entreContas, comum] = csv.split('\r\n');
		expect(inicial!.split(';')[1]).toBe('Saldo inicial');
		expect(entreContas!.split(';')[1]).toBe('Entre contas');
		expect(comum!.split(';')[1]).toBe('Entrada');
	});
});
