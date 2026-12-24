/** O mesmo nome escrito de outro jeito. Quem fala com o Asa não escolhe a grafia. */
import { describe, expect, it } from 'vitest';
import { outrasGrafias, somDe } from '$server/ia/grafia';
import { NomesEscondidos, Pseudonimos } from '$server/ia/pseudonimos';

describe('o som de um nome', () => {
	it.each([
		['Vitor', 'Victor'],
		['Tiago', 'Thiago', 'Thyago'],
		['Luís', 'Luiz', 'Luys'],
		['Mateus', 'Matheus'],
		['Marcos', 'Marcus'],
		['Felipe', 'Filipe', 'Phelipe', 'Fellipe'],
		['Rafael', 'Raphael'],
		['Caio', 'Kaio', 'Cayo'],
		['Érica', 'Erika', 'Hérica'],
		['Erick', 'Eric', 'Erik'],
		['Yasmin', 'Iasmin', 'Yasmim'],
		['Wagner', 'Vagner'],
		['Rute', 'Ruth'],
		['Elisabete', 'Elizabeth'],
		['Sara', 'Sarah'],
		['Isabela', 'Izabella', 'Isabella'],
		['Sousa', 'Souza'],
		['Cíntia', 'Cinthia', 'Cynthia'],
		['Miriam', 'Mirian', 'Myriam'],
		['Jeferson', 'Geferson', 'Jefferson'],
		['Jéssica', 'Gessica', 'Jessyka'],
		['Cristina', 'Christina', 'Kristina'],
		['Manuel', 'Manoel'],
		['Henrique', 'Enrique', 'Henrike'],
		['Raíssa', 'Rayssa', 'Rhayssa'],
		['Daniele', 'Danielle', 'Danielly'],
		['Estela', 'Stella'],
		['Jaqueline', 'Jackeline', 'Jacqueline'],
		['Otávio', 'Octavio'],
		['Heloísa', 'Eloiza']
	])('é o mesmo em %s, %s e nas outras grafias', (...grafias) => {
		expect(new Set(grafias.map(somDe)).size).toBe(1);
	});

	it.each([
		['Célia', 'Zélia'],
		['João', 'Joana'],
		['Paulo', 'Paula'],
		['Daniel', 'Daniele'],
		['Alexandre', 'Alessandro'],
		['Carlos', 'Karla'],
		['Luís', 'Luísa'],
		['Sena', 'cena'],
		['Serra', 'será'],
		['Barros', 'baros'],
		['Ben', 'bem']
	])('não é o mesmo em %s e %s', (um, outro) => {
		expect(somDe(um)).not.toBe(somDe(outro));
	});
});

describe('achar no texto', () => {
	const cadastro = ['Vitor', 'Almeida', 'Bella', 'Souza', 'Ana'];

	it('só a palavra com maiúscula que o cadastro não tem', () => {
		expect(outrasGrafias('O Victor Sousa e a Anna vêm?', cadastro)).toEqual([
			['Victor', 'Vitor'],
			['Sousa', 'Souza'],
			['Anna', 'Ana']
		]);
		expect(outrasGrafias('Que bela noite com o vitor e o Vítor', cadastro)).toEqual([]);
	});

	it('serve a mais de um nome com o mesmo som', () => {
		expect(outrasGrafias('O Luys vem?', ['Luís', 'Luiz'])).toEqual([
			['Luys', 'Luís'],
			['Luys', 'Luiz']
		]);
	});
});

describe('o que vai à IA', () => {
	const menorDe16 = `${new Date().getUTCFullYear() - 16}-01-01`;
	const conhecendo = (...pessoas: Parameters<Pseudonimos['conhecer']>[0]) => {
		const p = new Pseudonimos();
		p.conhecer(pessoas);
		return p;
	};
	const vitor = { id: '1', nome: 'Vitor Souza Almeida', nascimento: null };

	it('o nome com outra grafia também vira código, inteiro ou sozinho', () => {
		const p = conhecendo(vitor, { id: '2', nome: 'Beltrana Rocha', nascimento: null });
		expect(p.limparTexto('O Victor vem com a Beltrana?')).toBe('O [P1] vem com a [P2]?');
		expect(p.limparTexto('O Victor Sousa vem?')).toBe('O [P1] vem?');
		expect(p.limparTexto('O Victor Sousa Almeida e o Vitor Souza vêm?')).toBe(
			'O [P1] e o [P1] vêm?'
		);
		expect(p.semNomesInteiros('Conta do Victor Sousa')).toBe('Conta do [P1]');
	});

	it('na conversa, volta com a grafia do cadastro; no texto de quem escreveu, com a dele', () => {
		const p = conhecendo(vitor);
		const enviado = p.limparTexto('O Victor vem?');
		expect(enviado).toBe('O [P1] vem?');
		expect(p.revelar('O [P1] vem.')).toBe('O Vitor vem.');
		const escondidos = new NomesEscondidos([vitor]);
		expect(escondidos.esconder('Quem prega é o Victor, da outra igreja.')).toBe(
			'Quem prega é o [P1], da outra igreja.'
		);
		expect(escondidos.mostrar('Hoje quem prega é o [P1]!')).toBe('Hoje quem prega é o Victor!');
	});

	it('quem está no cadastro com a mesma grafia vem antes', () => {
		const p = conhecendo(vitor, { id: '2', nome: 'Victor Prado', nascimento: null });
		expect(p.limparTexto('O Victor vem?')).toBe('O [P2] vem?');
	});

	it('de menor também, menos numa referência bíblica', () => {
		const p = conhecendo({ id: '1', nome: 'Thiago Prado', nascimento: menorDe16 });
		expect(p.limparTexto('O Tiago vem?')).toBe('O [P1] vem?');
		expect(p.semMenores('Aniversário do Tiago')).toBe('Aniversário do participante P1');
		expect(p.limparTexto('O que diz Tiago 1:5?')).toBe('O que diz Tiago 1:5?');
	});

	it('de adulto, o nome bíblico sozinho continua passando', () => {
		const p = conhecendo({ id: '1', nome: 'Thiago Prado', nascimento: null });
		expect(p.limparTexto('O que Tiago ensina sobre a fé?')).toBe('O que Tiago ensina sobre a fé?');
		expect(p.limparTexto('O Tiago Prado vem?')).toBe('O [P1] vem?');
	});

	it('apelido com outra grafia é a mesma pessoa', () => {
		const p = conhecendo({ id: '1', nome: 'Beltrana Rocha', nascimento: null, apelido: 'Kakau' });
		expect(p.limparTexto('A Cacau vem?')).toBe('A [P1] vem?');
	});
});
