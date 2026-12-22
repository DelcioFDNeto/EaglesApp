import { describe, expect, it } from 'vitest';
import { recadoDeQuemFalta, recadoParaPessoa } from '../../src/lib/shared/recados-do-encontro';

/** Sexta-feira, 11/12, 19h30 em Brasília. */
const SEXTA = '2026-12-11T22:30:00Z';
const LINK = 'https://app.exemplo.test/eventos/018f0000-0000-7000-8000-000000000001';

describe('recado para o grupo', () => {
	it('diz quantas respostas faltam, quando é o encontro e onde responder', () => {
		expect(recadoDeQuemFalta({ titulo: 'PG de sexta', inicio: SEXTA, total: 8, link: LINK })).toBe(
			[
				'Oi, águias! Ainda faltam 8 respostas para *PG de sexta* (sexta-feira, 11/12, às 19h30).',
				`Você vai? Responda por aqui: ${LINK}`
			].join('\n')
		);
	});

	it('uma resposta só', () => {
		expect(recadoDeQuemFalta({ titulo: 'PG', inicio: SEXTA, total: 1, link: LINK })).toMatch(
			/^Oi, águias! Ainda falta 1 resposta para \*PG\* /
		);
	});

	it('o dia e a hora são os de Brasília', () => {
		// 02h UTC de sábado = 23h de sexta em Brasília.
		expect(
			recadoDeQuemFalta({ titulo: 'PG', inicio: '2026-12-12T02:00:00Z', total: 2, link: LINK })
		).toContain('(sexta-feira, 11/12, às 23h)');
	});
});

describe('recado para uma pessoa', () => {
	it('quem usa o app responde pelo link', () => {
		expect(
			recadoParaPessoa({ nome: 'Fulano', titulo: 'PG de sexta', inicio: SEXTA, link: LINK })
		).toBe(
			[
				'Oi, Fulano! Você vai participar de *PG de sexta* (sexta-feira, 11/12, às 19h30)?',
				`Responda por aqui: ${LINK}`
			].join('\n')
		);
	});

	it('quem ainda não tem acesso responde na conversa, sem link que não abre', () => {
		expect(
			recadoParaPessoa({ nome: 'Beltrano', titulo: 'PG de sexta', inicio: SEXTA, link: null })
		).toBe(
			[
				'Oi, Beltrano! Você vai participar de *PG de sexta* (sexta-feira, 11/12, às 19h30)?',
				'Pode responder por esta conversa mesmo.'
			].join('\n')
		);
	});
});
