import { describe, expect, it } from 'vitest';
import { textoPadraoConvite } from '../../src/lib/shared/convite';

/** Quinta-feira, 10/12/2026, 18h em Brasília. */
const AGORA = new Date('2026-12-10T21:00:00Z');
/** Sexta-feira, 11/12, 19h em Brasília. */
const SEXTA_19H = '2026-12-11T22:00:00Z';

const PG_DE_SEXTA = [
	'Boa noite minhas águias! Nesta sexta-feira temos mais um encontro especial do nosso PG! Vai ser um tempo leve e muito abençoado de comunhão, conversa boa e reflexão na Palavra. Tem um lugar esperando por você — e se quiser convidar um amigo, será super bem-vindo! 💛',
	'📅 Data: Sexta-feira, 11/12',
	'⏰ Horário: 19h',
	'📍 Local: Rua Exemplo, 100'
].join('\n');

function pg(inicio: string, extra: { agora?: Date; local?: string | null } = {}) {
	return textoPadraoConvite({
		titulo: 'PG na casa de Fulano',
		inicio,
		local: 'Rua Exemplo, 100',
		ehPg: true,
		agora: AGORA,
		...extra
	});
}

describe('texto padrão do convite', () => {
	it('PG de sexta às 19h, gerado na quinta à noite', () => {
		expect(pg(SEXTA_19H)).toBe(PG_DE_SEXTA);
	});

	it('saudação pela hora de Brasília', () => {
		expect(pg(SEXTA_19H, { agora: new Date('2026-12-10T12:00:00Z') })).toMatch(
			/^Bom dia minhas águias! /
		);
		expect(pg(SEXTA_19H, { agora: new Date('2026-12-10T14:59:00Z') })).toMatch(/^Bom dia /);
		expect(pg(SEXTA_19H, { agora: new Date('2026-12-10T15:00:00Z') })).toMatch(
			/^Boa tarde minhas águias! /
		);
		expect(pg(SEXTA_19H, { agora: new Date('2026-12-10T20:59:00Z') })).toMatch(/^Boa tarde /);
	});

	it('sábado → Neste sábado', () => {
		const texto = pg('2026-12-12T22:00:00Z');
		expect(texto).toContain('! Neste sábado temos mais um encontro especial');
		expect(texto).toContain('📅 Data: Sábado, 12/12');
	});

	it('até 6 dias usa o dia da semana; mais longe, a data', () => {
		expect(pg('2026-12-16T22:00:00Z')).toContain('! Nesta quarta-feira temos');
		expect(pg('2026-12-17T22:00:00Z')).toContain('! No dia 17/12 temos');
		const dia21 = pg('2026-12-21T22:00:00Z');
		expect(dia21).toContain('! No dia 21/12 temos mais um encontro especial');
		expect(dia21).toContain('📅 Data: Segunda-feira, 21/12');
	});

	it('o dia é o de Brasília, não o de UTC', () => {
		// 02h UTC de sábado = 23h de sexta em Brasília.
		const texto = pg('2026-12-12T02:00:00Z');
		expect(texto).toContain('! Nesta sexta-feira temos');
		expect(texto).toContain('📅 Data: Sexta-feira, 11/12');
		expect(texto).toContain('⏰ Horário: 23h');
	});

	it('19h30', () => {
		expect(pg('2026-12-11T22:30:00Z')).toContain('⏰ Horário: 19h30');
	});

	it('sem local, a linha do local sai', () => {
		for (const local of [null, '   ']) {
			const texto = pg(SEXTA_19H, { local });
			expect(texto).not.toContain('📍');
			expect(texto.split('\n')).toHaveLength(3);
		}
	});

	it('outros tipos: saudação e convite com o título', () => {
		const texto = textoPadraoConvite({
			titulo: 'Culto de Jovens',
			inicio: SEXTA_19H,
			local: 'Rua Exemplo, 100',
			ehPg: false,
			agora: AGORA
		});
		expect(texto).toBe(
			[
				'Boa noite! Fica o convite para Culto de Jovens.',
				'📅 Data: Sexta-feira, 11/12',
				'⏰ Horário: 19h',
				'📍 Local: Rua Exemplo, 100'
			].join('\n')
		);
	});
});
