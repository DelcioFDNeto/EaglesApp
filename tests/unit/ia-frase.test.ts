/** A frase em palavras simples, sem esquecer como a pessoa escreveu cada uma. */
import { describe, expect, it } from 'vitest';
import { Frase, normalizar, re } from '$server/ia/frase';

/** Tira as expressões, na ordem, e devolve o que sobrou como foi escrito. */
function sobra(texto: string, ...tirar: string[]): string {
	const f = new Frase(texto);
	for (const x of tirar) expect(f.tirar(re(x)), x).not.toBeNull();
	return f.escrito();
}

describe('frase', () => {
	it('devolve o resto com acento, maiúscula e pontuação', () => {
		expect(
			sobra(
				'Cria uma tarefa para sábado: Comprar pão de queijo (2 kg)!',
				'cria uma tarefa para sabado'
			)
		).toBe('Comprar pão de queijo (2 kg)');
		expect(sobra('tarefa: levar o som, a mesa e os cabos', 'tarefa')).toBe(
			'levar o som, a mesa e os cabos'
		);
		expect(sobra('tarefa "Noite de jogos" sexta', 'tarefa', 'sexta')).toBe('Noite de jogos');
	});

	it('o que sai do meio não deixa buraco', () => {
		expect(sobra('comprar pão, sábado, de manhã', 'sabado')).toBe('comprar pão de manhã');
		expect(sobra('pagar R$ 50,00 hoje ao Zé', 'hoje')).toBe('pagar R$ 50,00 ao Zé');
	});

	it('sem nada para devolver, texto vazio', () => {
		expect(sobra('Tarefa!', 'tarefa')).toBe('');
		expect(new Frase('?!').escrito()).toBe('');
	});

	it('a mesma palavra duas vezes: sai a primeira', () => {
		expect(sobra('sábado é dia de sábado', 'sabado')).toBe('é dia de sábado');
	});

	it('parte a frase num ponto do texto', () => {
		const texto = 'tarefa para o Fulano: comprar gelo';
		const [antes, depois] = new Frase(texto).partir(texto.indexOf(':'));
		expect([antes.escrito(), depois.escrito()]).toEqual(['tarefa para o Fulano', 'comprar gelo']);
	});

	it.each([
		'Quem prega no culto de domingo, 27/12?',
		'e/ou 26 / 12 às 19:30 ½ m² 1º março',
		'MARÇO, Marco e "março"',
		'  olá…   tudo—bem?  ',
		'coração de Belém/PA - R$ 1.250,00',
		''
	])('as palavras são as do texto normalizado: %j', (texto) => {
		const f = new Frase(texto);
		expect(f.resto().join(' ')).toBe(normalizar(texto));
	});
});
