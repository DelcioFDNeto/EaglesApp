import { describe, expect, it } from 'vitest';
import { NomesEscondidos, Pseudonimos } from '$server/ia/pseudonimos';

/** Nomes e contatos nunca vão à IA (ADR 0003). */

const menorDe16 = `${new Date().getFullYear() - 16}-01-01`;
const EQUIPE = [
	{ id: '1', nome: 'Fulano de Tal', nascimento: '1990-01-01' },
	{ id: '2', nome: 'Beltrana Rocha', nascimento: '1995-01-01' },
	{ id: '3', nome: 'Tomé Prado', nascimento: menorDe16 },
	{ id: '4', nome: 'Davi Moura', nascimento: '1992-01-01' }
];
const conversa = () => {
	const p = new Pseudonimos();
	p.conhecer(EQUIPE);
	return p;
};

describe('textos que a liderança escreve', () => {
	it('esconde todo nome e devolve como foi escrito, também o de menor', () => {
		const n = new NomesEscondidos(EQUIPE);
		const ata = 'BELTRANA pede o ônibus. Tomé e o Fulano de Tal cuidam da cozinha com o Davi.';
		const enviado = n.esconder(ata);
		expect(enviado).toBe('[P2] pede o ônibus. [P3] e o [P1] cuidam da cozinha com o [P4].');
		expect(n.mostrar(enviado)).toBe(ata);
	});

	it('nome bíblico sozinho também sai; a referência fica', () => {
		const n = new NomesEscondidos(EQUIPE);
		expect(n.esconder('Davi lê 1 Samuel 16 e Salmos 23, de Davi 3')).toBe(
			'[P4] lê 1 Samuel 16 e Salmos 23, de Davi 3'
		);
	});

	it('usa o jeito mais completo quando a pessoa aparece de dois jeitos', () => {
		const n = new NomesEscondidos(EQUIPE);
		n.esconder('Beltrana Rocha leva a lista. Falar com a Beltrana.');
		expect(n.mostrar('Responsável: [P2]')).toBe('Responsável: Beltrana Rocha');
	});

	it('entende o código que o modelo escreveu sem colchetes ou em lista', () => {
		const n = new NomesEscondidos(EQUIPE);
		n.esconder('Beltrana e Fulano');
		expect(n.mostrar('P2 e [P1], os dois')).toBe('Beltrana e Fulano, os dois');
		expect(n.mostrar('Com [P2, P1].')).toBe('Com Beltrana, Fulano.');
	});

	it('"P2" escrito pela própria pessoa continua sendo só texto', () => {
		const n = new NomesEscondidos(EQUIPE);
		n.esconder('Beltrana fica na sala P2.');
		expect(n.mostrar('[P2] fica na sala P2.')).toBe('Beltrana fica na sala P2.');
	});

	it('código que não saiu daqui: a resposta não serve', () => {
		const n = new NomesEscondidos(EQUIPE);
		n.esconder('Beltrana leva a lista.');
		expect(n.mostrar('[P2] e [P9] levam a lista.')).toBeNull();
	});

	it('código digitado não vira nome', () => {
		const n = new NomesEscondidos(EQUIPE);
		expect(n.esconder('Falar com [P2] e Beltrana')).toBe('Falar com (P2) e [P2]');
	});

	it('telefone, e-mail, CPF e link também não saem, e voltam iguais', () => {
		const n = new NomesEscondidos(EQUIPE);
		const texto = [
			'Confirme com a Beltrana: (91) 9 8888-1234, 91988881234 ou +55 91 98888-1234.',
			'Fixo 3222-1234. E-mail beltrana.rocha@exemplo.org.',
			'CPF 123.456.789-09. Mapa: https://maps.exemplo.org/a?b=1.'
		].join('\n');
		const enviado = n.esconder(texto);
		expect(enviado).toBe(
			[
				'Confirme com a [P2]: [C1], [C2] ou [C3].',
				'Fixo [C4]. E-mail [C5].',
				'CPF [C6]. Mapa: [C7].'
			].join('\n')
		);
		expect(n.mostrar(enviado)).toBe(texto);
		expect(n.mostrar('Veja [C9].')).toBeNull();
	});

	it.each([
		['CPF', '12345678909'],
		['CPF', '123 456 789 09'],
		['CNPJ', '12.345.678/0001-95'],
		['RG', '1.234.567-8'],
		['CEP', '66010-120'],
		['CEP', '66.010-120'],
		['conta', '00123456'],
		['chave Pix', '123e4567-e89b-12d3-a456-426614174000'],
		['celular sem DDD', '98888 1234'],
		['perfil', '@fulano.detal'],
		['link sem https', 'wa.me/5591988881234'],
		['link sem https', 'instagram.com/fulano.detal'],
		['endereço', 'Rua das Acácias, 100'],
		['endereço', 'av. Beira Rio, nº 45'],
		['endereço', 'Travessa Um n° 7']
	])('%s também não sai: %s', (_, contato) => {
		const n = new NomesEscondidos(EQUIPE);
		const enviado = n.esconder(`O dado é ${contato}, confere?`);
		expect(enviado).toBe('O dado é [C1], confere?');
		expect(n.mostrar(enviado)).toBe(`O dado é ${contato}, confere?`);
	});

	it('o mesmo contato é sempre o mesmo código', () => {
		const n = new NomesEscondidos(EQUIPE);
		expect(n.esconder('a@b.org e a@b.org')).toBe('[C1] e [C1]');
	});

	it('data, hora, valor, ano e versículo não são contato', () => {
		const n = new NomesEscondidos(EQUIPE);
		for (const texto of [
			'Dia 24/12/2026, das 19h30 às 21h. R$ 1.200,00 em 12 vezes. Temporada 2026-2027. Salmos 119:105-112.',
			'Saldo de R$ 1.200.000,00. Somos 120.000 no estado. 1 Crônicas 29:10-13 e Atos 9.',
			'Encontro na rua de trás, 19h30, ou na rua da igreja, 26/12 às 9h, e na rua do lado, 10 de janeiro.',
			'Na estrada de Damasco, Paulo ouviu a voz. E a rua de ouro, em Apocalipse 21?',
			'Traga e/ou doe: água, pão etc. Sábado @ 19h.'
		]) {
			expect(n.esconder(texto)).toBe(texto);
		}
	});

	it('texto sem nomes passa igual', () => {
		const n = new NomesEscondidos(EQUIPE);
		expect(n.esconder('Sábado, 9h, no salão.')).toBe('Sábado, 9h, no salão.');
		expect(n.mostrar('Sábado, 9h, no salão.')).toBe('Sábado, 9h, no salão.');
	});
});

describe('a conversa', () => {
	it('o nome volta como a pessoa disse, com a grafia do cadastro', () => {
		const p = conversa();
		p.limparTexto('a beltrana vem?');
		// "Beltrana", e não "Beltrana Rocha": pode haver outra Beltrana.
		expect(p.revelar('[P2] vem.')).toBe('Beltrana vem.');
		p.limparTexto('E a BELTRANA ROCHA?');
		expect(p.revelar('[P2] vem.')).toBe('Beltrana Rocha vem.');
	});

	it('quem está nos dados volta com o nome inteiro', () => {
		const p = conversa();
		p.limparTexto('E o davi?');
		expect(p.codigoDe('4', 'Davi Moura', '1992-01-01')).toBe('[P4]');
		expect(p.revelar('[P4] está no louvor.')).toBe('Davi Moura está no louvor.');
	});

	it('menor é "participante" até para quem escreveu o nome', () => {
		const p = conversa();
		expect(p.limparTexto('O Tomé vem?')).toBe('O [P3] vem?');
		expect(p.revelar('[P3] vem.')).toBe('participante P3 vem.');
	});

	it('contato digitado vira código e volta', () => {
		const p = conversa();
		expect(p.limparTexto('Manda para 91 98888-1234')).toBe('Manda para [C1]');
		expect(p.revelar('Envie para [C1].', new Set(['[C1]']))).toBe('Envie para 91 98888-1234.');
	});

	it('nome inteiro ou duas partes dele não escapam, e o código do servidor fica', () => {
		expect(conversa().semNomesInteiros('Conta da Beltrana Rocha: [P1], em março')).toBe(
			'Conta da [P2]: [P1], em março'
		);
	});

	it('o código sem colchetes também volta como nome, só se foi enviado', () => {
		const p = conversa();
		const enviados = new Set(['[P1]', '[P3]']);
		expect(p.revelar('P1 e [P3] vão. P2 não.', enviados)).toBe(
			'Fulano de Tal e participante P3 vão. P2 não.'
		);
		expect(p.revelar('O participante P3 vai.', enviados)).toBe('O participante P3 vai.');
	});

	it('nome digitado na escala: só o inteiro, para "louvor" continuar sendo louvor', () => {
		const p = new Pseudonimos();
		p.conhecer([
			{ id: 'escala:1', nome: 'Banda de Louvor Alfa', nascimento: null, digitado: true },
			{ id: 'escala:2', nome: 'Ciclano Dutra', nascimento: null, digitado: true }
		]);
		expect(p.limparTexto('O louvor é com a Banda de Louvor Alfa e o Ciclano Dutra')).toBe(
			'O louvor é com a [P1] e o [P2]'
		);
	});

	it('apelido é a mesma pessoa, e volta como foi dito', () => {
		const p = new Pseudonimos();
		p.conhecer([{ id: '1', nome: 'Beltrana Rocha', nascimento: null, apelido: 'Bibi' }]);
		expect(p.limparTexto('A bibi e a Beltrana Rocha são uma só')).toBe(
			'A [P1] e a [P1] são uma só'
		);
		const outra = new Pseudonimos();
		outra.conhecer([{ id: '1', nome: 'Beltrana Rocha', nascimento: null, apelido: 'Bibi' }]);
		outra.limparTexto('A bibi vem?');
		expect(outra.revelar('[P1] vem.')).toBe('Bibi vem.');
	});

	it('apelido de menor também não aparece para ninguém', () => {
		const p = new Pseudonimos();
		p.conhecer([{ id: '1', nome: 'Tomé Prado', nascimento: menorDe16, apelido: 'Tom/Tominho' }]);
		expect(p.semMenores('Aniversário do Tominho')).toBe('Aniversário do participante P1');
		expect(p.limparTexto('O Tom vem?')).toBe('O [P1] vem?');
		expect(p.revelar('[P1] vem.')).toBe('participante P1 vem.');
	});

	it('apelido curto ou com palavra comum só conta com a maiúscula', () => {
		const p = new Pseudonimos();
		p.conhecer([
			{ id: '1', nome: 'Juliana Prado', nascimento: null, apelido: 'ju' },
			{ id: '2', nome: 'José Lima', nascimento: null, apelido: 'Zé do Louvor' }
		]);
		expect(p.limparTexto('A Ju e o Zé do louvor já ensaiaram? O Zé cuida do louvor.')).toBe(
			'A [P1] e o [P2] já ensaiaram? O [P2] cuida do louvor.'
		);
	});

	it('o nome de quem é da equipe vale mais que o de quem é só citado', () => {
		const p = new Pseudonimos();
		p.conhecer([
			{ id: 'fora:1', nome: 'Roberta Sales', nascimento: null, deFora: true },
			{ id: '2', nome: 'Roberta Prado', nascimento: null }
		]);
		expect(p.limparTexto('Falei com a Roberta e com a Roberta Sales')).toBe(
			'Falei com a [P2] e com a [P1]'
		);
	});

	it('uma equipe grande não deixa a conversa lenta', () => {
		const p = new Pseudonimos();
		p.conhecer(
			Array.from({ length: 200 }, (_, i) => ({
				id: String(i),
				nome: `Pessoa${i} Sobrenome${i} Terceiro${i}`,
				nascimento: null
			}))
		);
		const texto = 'Uma frase comum sobre o encontro de sábado. '.repeat(60);
		const antes = performance.now();
		for (let i = 0; i < 12; i++) p.limparTexto(texto);
		expect(performance.now() - antes).toBeLessThan(250);
	});
});
