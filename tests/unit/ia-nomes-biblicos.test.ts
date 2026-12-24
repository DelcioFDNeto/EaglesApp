/**
 * Chat do Assistente — perguntas sobre a Bíblia não viram código. A referência
 * com capítulo e o nome bíblico (ou palavra comum) sozinho passam; nome com
 * sobrenome e nome de menor continuam virando código (decisão de 07/12/2026).
 */
import { describe, expect, it } from 'vitest';
import { Pseudonimos } from '../../src/lib/server/ia/pseudonimos';

const ADULTO = '1990-01-01';
const MENOR = `${new Date().getFullYear() - 16}-01-01`;

function equipe() {
	const p = new Pseudonimos();
	return {
		p,
		joao: p.marcar('1', 'João Vitor Cavalcanti', ADULTO),
		camila: p.marcar('2', 'Camila Rodrigues Nascimento', ADULTO),
		pedro: p.marcar('3', 'Pedro Henrique Vasconcelos', ADULTO),
		timoteo: p.marcar('4', 'Timóteo Alves', MENOR)
	};
}

describe('limparTexto: a Bíblia e os nomes da equipe', () => {
	it('referência com capítulo nunca vira código, nem com nome de menor', () => {
		const { p } = equipe();
		expect(p.limparTexto('O que diz João 3:16?')).toBe('O que diz João 3:16?');
		expect(p.limparTexto('Leia 1 Timóteo 4:12 e 1 Pedro 5:7')).toBe(
			'Leia 1 Timóteo 4:12 e 1 Pedro 5:7'
		);
		expect(p.limparTexto('Resuma 2 Timóteo')).toBe('Resuma 2 Timóteo');
	});

	it('nome bíblico ou palavra comum sozinho passa', () => {
		const { p } = equipe();
		expect(p.limparTexto('Quem foi Pedro?')).toBe('Quem foi Pedro?');
		expect(p.limparTexto('Explique o nascimento de Jesus')).toBe('Explique o nascimento de Jesus');
	});

	it('nome com sobrenome vira um código só', () => {
		const { p, pedro, camila } = equipe();
		expect(p.limparTexto('O Pedro Henrique faltou')).toBe(`O ${pedro} faltou`);
		expect(p.limparTexto('Pedro Vasconcelos e Camila Nascimento vêm')).toBe(
			`${pedro} e ${camila} vêm`
		);
	});

	it('parte do nome fora da lista continua virando código', () => {
		const { p, joao } = equipe();
		expect(p.limparTexto('O Vitor vem?')).toBe(`O ${joao} vem?`);
	});

	it('nome de menor sempre vira código, mesmo bíblico', () => {
		const { p, timoteo } = equipe();
		expect(p.limparTexto('O Timóteo vem?')).toBe(`O ${timoteo} vem?`);
	});
});
