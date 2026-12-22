import { describe, expect, it } from 'vitest';
import { incluirLink, semLink, temLink, textoPadraoConvite } from '../../src/lib/shared/convite';

/** Quinta-feira, 10/12/2026, 18h em Brasília. */
const AGORA = new Date('2026-12-10T21:00:00Z');
/** Sexta-feira, 11/12, 19h em Brasília. */
const SEXTA_19H = '2026-12-11T22:00:00Z';
const LINK = 'https://app.exemplo.test/eventos/018f0000-0000-7000-8000-000000000001';
const LINHA_DO_LINK = `✅ Confirme sua presença: ${LINK}`;

const PG_DE_SEXTA = [
	'Boa noite minhas águias! Nesta sexta-feira temos mais um encontro especial do nosso PG! Vai ser um tempo leve e muito abençoado de comunhão, conversa boa e reflexão na Palavra. Tem um lugar esperando por você — e se quiser convidar um amigo, será super bem-vindo! 💛',
	'📅 Data: Sexta-feira, 11/12',
	'⏰ Horário: 19h',
	'📍 Local: Rua Exemplo, 100'
].join('\n');

function pg(
	inicio: string,
	extra: { agora?: Date; local?: string | null; localUrl?: string; link?: string | null } = {}
) {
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

	it('com o link, a última linha leva à confirmação', () => {
		expect(pg(SEXTA_19H, { link: LINK })).toBe(`${PG_DE_SEXTA}\n${LINHA_DO_LINK}`);
		const comMapa = pg(SEXTA_19H, { localUrl: 'https://maps.app.goo.gl/abc', link: LINK });
		expect(comMapa.split('\n').slice(-2)).toEqual([
			'🗺️ Mapa: https://maps.app.goo.gl/abc',
			LINHA_DO_LINK
		]);
	});

	it('sem link (encontro que não pede confirmação), o texto fica como era', () => {
		expect(pg(SEXTA_19H, { link: null })).toBe(PG_DE_SEXTA);
	});
});

describe('link do encontro no texto do convite', () => {
	it('incluir põe a linha no fim, uma vez só', () => {
		const texto = incluirLink('Venham todos!\n\n', LINK);
		expect(texto).toBe(`Venham todos!\n${LINHA_DO_LINK}`);
		expect(incluirLink(texto, LINK)).toBe(texto);
		expect(incluirLink('   ', LINK)).toBe(LINHA_DO_LINK);
	});

	it('reconhece o link escrito de outro jeito e não repete', () => {
		const texto = `Responde aqui: ${LINK} até sexta`;
		expect(temLink(texto, LINK)).toBe(true);
		expect(incluirLink(texto, LINK)).toBe(texto);
		expect(temLink('Venham todos!', LINK)).toBe(false);
	});

	it('link de outro encontro não conta', () => {
		const outro = LINK.replace(/1$/, '2');
		expect(temLink(`Confirme: ${outro}`, LINK)).toBe(false);
		expect(temLink(`Confirme: ${LINK}0`, LINK)).toBe(false);
	});

	it('para a IA, a linha do link sai e o resto do texto fica', () => {
		expect(semLink(`${PG_DE_SEXTA}\n${LINHA_DO_LINK}`, LINK)).toBe(PG_DE_SEXTA);
		expect(semLink('Venham todos!', LINK)).toBe('Venham todos!');
	});
});
