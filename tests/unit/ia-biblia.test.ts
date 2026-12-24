import { describe, expect, it } from 'vitest';
import { LIVROS, passagensCitadas, responderSobreBiblia } from '$server/ia/biblia';

/** O modelo só indica passagens; quem confere se existem e abre o texto é o app. */

const lidas = (texto: string) => passagensCitadas(texto).achadas.map((p) => p.nome);
const url = (texto: string) => passagensCitadas(texto).achadas[0]?.url;

it('os 66 livros, 1.189 capítulos e 31.104 versículos', () => {
	const capitulos = LIVROS.flatMap((l) => l.versiculos);
	expect(LIVROS).toHaveLength(66);
	expect(capitulos).toHaveLength(1189);
	expect(capitulos.reduce((a, b) => a + b)).toBe(31_104);
	expect(new Set(LIVROS.map((l) => l.codigo)).size).toBe(66);
});

describe('passagens citadas', () => {
	it('acha a referência no meio do texto, na ordem e sem repetir', () => {
		expect(
			lidas(
				'Leia Filipenses 4:6-7 e 1 Pedro 5:7. Depois Mateus 6.25-34 e, de novo, Filipenses 4:6-7.'
			)
		).toEqual(['Filipenses 4:6-7', '1 Pedro 5:7', 'Mateus 6:25-34']);
	});

	it('os jeitos de escrever', () => {
		const CASOS: Array<[string, string]> = [
			['o que diz joão 3:16?', 'João 3:16'],
			['Jo 3,16', 'João 3:16'],
			['Jó 1:21', 'Jó 1:21'],
			['Sl 23', 'Salmo 23'],
			['Sl. 119:105', 'Salmo 119:105'],
			['o salmo 91', 'Salmo 91'],
			['salmo 119 versículo 105', 'Salmo 119:105'],
			['Romanos capítulo 8, versículo 28', 'Romanos 8:28'],
			['1Co 13', '1 Coríntios 13'],
			['I Coríntios 13:4–7', '1 Coríntios 13:4-7'],
			['II Timóteo 1:7', '2 Timóteo 1:7'],
			['1ª João 4:8', '1 João 4:8'],
			['Cântico dos Cânticos 8:6', 'Cânticos 8:6'],
			['Judas 24', 'Judas 1:24'],
			['Mateus 5-7', 'Mateus 5-7'],
			['Gênesis 1:1-2:3', 'Gênesis 1:1'],
			['GÊNESIS 1:1', 'Gênesis 1:1'],
			['Comece com João 3:16.', 'João 3:16'],
			['Lamentações de Jeremias 3:22-23', 'Lamentações 3:22-23'],
			['Cantares de Salomão 8:6', 'Cânticos 8:6'],
			['Cântico 8:6', 'Cânticos 8:6'],
			['Primeira Coríntios 13:4-7', '1 Coríntios 13:4-7'],
			['a primeira carta aos Coríntios 13', '1 Coríntios 13'],
			['Segunda Epístola a Timóteo 1:7', '2 Timóteo 1:7'],
			['1a Pedro 5:7', '1 Pedro 5:7'],
			['Mateus 6:25 a 34', 'Mateus 6:25-34'],
			['Gálatas 5:22,23', 'Gálatas 5:22-23'],
			['João 15, versículos 12 e 13', 'João 15:12-13'],
			['João 3v16', 'João 3:16'],
			['joao3:16', 'João 3:16'],
			['Rom 8:28', 'Romanos 8:28'],
			['Prov 3:5-6', 'Provérbios 3:5-6'],
			['Ecl 3:1', 'Eclesiastes 3:1'],
			['Fil 4:6', 'Filipenses 4:6'],
			['Judas 24-25', 'Judas 1:24-25'],
			['**Efésios 4:32**', 'Efésios 4:32']
		];
		for (const [texto, nome] of CASOS) expect([texto, lidas(texto)]).toEqual([texto, [nome]]);
	});

	it('vírgula antes de outro livro não junta os dois', () => {
		expect(lidas('João 3:16, 1 Pedro 5:7 e 2 Timóteo 1:7')).toEqual([
			'João 3:16',
			'1 Pedro 5:7',
			'2 Timóteo 1:7'
		]);
		expect(lidas('João 3:2, 3 João 2')).toEqual(['João 3:2', '3 João 1:2']);
	});

	it('o endereço abre a passagem na NVI', () => {
		const base = 'https://www.bible.com/pt/bible/129';
		expect(url('Filipenses 4:6-7')).toBe(`${base}/PHP.4.6-7.NVI`);
		expect(url('Salmo 23')).toBe(`${base}/PSA.23.NVI`);
		expect(url('1 João 4:8')).toBe(`${base}/1JN.4.8.NVI`);
		expect(url('Judas 24')).toBe(`${base}/JUD.1.24.NVI`);
		expect(url('Mateus 5-7')).toBe(`${base}/MAT.5.NVI`);
	});

	it('o intervalo que passa do fim do capítulo para no último versículo', () => {
		expect(lidas('Filipenses 4:6-70')).toEqual(['Filipenses 4:6-23']);
		expect(lidas('João 3:16-10')).toEqual(['João 3:16']);
	});

	it('gente, hora e quantidade não são passagem', () => {
		for (const texto of [
			'O Lucas 10 anos',
			'Daniel 2 vezes por semana',
			'Combinei com o Daniel 19:30',
			'Falar com o João 19:30',
			'os números 10 e 20',
			'Os 3 amigos',
			'Na 2 semana',
			'Pedro 3',
			'Os 3',
			'Na 2',
			'Rua das Acácias, 10, Ap 12',
			'CO2 no ar',
			'Li 3 capítulos de Romanos',
			'joão 3 mora perto',
			'O PG é às 19:30, 24/12'
		]) {
			expect([texto, passagensCitadas(texto)]).toEqual([texto, { achadas: [], inexistentes: [] }]);
		}
	});

	it('diz o que não existe', () => {
		const erros = (t: string) => passagensCitadas(t).inexistentes;
		expect(erros('Veja Salmos 54:22 e João 3:16')).toEqual([
			'Salmo 54:22 não existe: o Salmo 54 tem 7 versículos.'
		]);
		expect(erros('Filipenses 5:3')).toEqual([
			'Filipenses 5:3 não existe: Filipenses tem 4 capítulos.'
		]);
		expect(erros('Judas 2:1')).toEqual(['Judas 2:1 não existe: Judas tem 1 capítulo.']);
		expect(erros('Salmo 151')).toEqual(['Salmo 151 não existe: Salmos tem 150 capítulos.']);
	});
});

describe('resposta sem modelo', () => {
	const texto = (m: string) => responderSobreBiblia(m)?.texto ?? null;

	it('só a referência: abre para ler', () => {
		const r = responderSobreBiblia('joão 3:16');
		expect(r).toEqual({
			texto: 'Toque para ler João 3:16. Se quiser uma explicação, é só pedir.',
			passagens: [{ nome: 'João 3:16', url: 'https://www.bible.com/pt/bible/129/JHN.3.16.NVI' }]
		});
		expect(texto('Me mostra o Salmo 23, por favor')).toContain('Salmo 23');
		expect(texto('quero ler 1co 13')).toContain('1 Coríntios 13');
		expect(texto('O que diz João 3:16?')).toContain('João 3:16');
		expect(texto('o que está escrito em Tiago 1:5')).toContain('Tiago 1:5');
		expect(texto('me manda o salmo 91')).toContain('Salmo 91');
		expect(texto('Tiago 1')).toContain('Tiago 1');
		expect(texto('joão 3 16')).toContain('João 3:16');
		expect(texto('1 co 13 4-7')).toContain('1 Coríntios 13:4-7');
		expect(texto('João 3:16 e Romanos 8')).toBe(
			'Toque para ler cada passagem. Se quiser uma explicação, é só pedir.'
		);
	});

	it('a referência que não existe', () => {
		const r = responderSobreBiblia('O que significa Salmos 54:22?')!;
		expect(r.texto).toBe('Salmo 54:22 não existe: o Salmo 54 tem 7 versículos.');
		expect(r.passagens.map((p) => p.nome)).toEqual(['Salmo 54']);
		expect(responderSobreBiblia('Explica Filipenses 9:1')!.passagens).toEqual([]);
		expect(texto('Explica Tiago 6:10')).toBe('Tiago 6:10 não existe: Tiago tem 5 capítulos.');
		// Gente com hora marcada, e não a passagem que não existe.
		expect(texto('Combinei com Daniel 19:30')).toBeNull();
		expect(texto('Combinei com o Tiago 6:10')).toBeNull();
	});

	it('quantos capítulos e versículos', () => {
		expect(texto('Quantos capítulos tem Romanos?')).toBe('Romanos tem 16 capítulos.');
		expect(texto('quantos capitulos tem o livro de Judas')).toBe('Judas tem 1 capítulo.');
		expect(texto('Quantos versículos tem o Salmo 119?')).toBe('O Salmo 119 tem 176 versículos.');
		expect(texto('Quantos versículos tem João 3?')).toBe('João 3 tem 36 versículos.');
		expect(texto('Quantos versículos tem o capítulo 3 de João?')).toBe('João 3 tem 36 versículos.');
		expect(texto('Quantos capítulos tem o livro de Jó?')).toBe('Jó tem 42 capítulos.');
		expect(texto('quantos capítulos tem 1 Coríntios')).toBe('1 Coríntios tem 16 capítulos.');
		expect(texto('Quantos capítulos tem a primeira carta aos Coríntios?')).toBe(
			'1 Coríntios tem 16 capítulos.'
		);
		expect(texto('Quantos versículos tem Romanos 20?')).toBe(
			'Romanos 20 não existe: Romanos tem 16 capítulos.'
		);
	});

	it('pergunta de verdade fica para a conversa', () => {
		for (const m of [
			'O que significa João 3:16?',
			'Resume Romanos 8',
			'Quem escreveu Romanos?',
			'Quero ver os 3',
			'Os 3',
			'O que a Bíblia diz sobre ansiedade?',
			'Bom dia!'
		]) {
			expect([m, responderSobreBiblia(m)]).toEqual([m, null]);
		}
	});
});
