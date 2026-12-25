/** As telas de quem cuida dos emblemas: a lista, as frases e o formulário. */
import { describe, expect, it } from 'vitest';
import {
	comRegra,
	conferirRascunho,
	emBranco,
	emGrupos,
	entregueA,
	paraReceber,
	quantasPessoas,
	quemEntrega,
	rascunhoDe
} from '../../src/lib/emblemas/gestao';
import type { EmblemaDaEquipe } from '../../src/lib/shared/emblemas';

const emblema = (dados: Partial<EmblemaDaEquipe> = {}): EmblemaDaEquipe => ({
	id: 'e-1',
	nome: 'De casa',
	descricao: 'Vir a 10 encontros.',
	simbolo: 'casa',
	forma: 'escudo',
	cor: 'dourado',
	regra: 'presencas',
	meta: 10,
	ativo: true,
	pessoas: 0,
	...dados
});

describe('a lista', () => {
	it('separa quem entrega, com os parados no fim, e não mostra grupo vazio', () => {
		const doApp = emblema();
		const daLideranca = emblema({ id: 'e-2', regra: null, meta: null });
		const parado = emblema({ id: 'e-3', ativo: false });
		expect(emGrupos([parado, daLideranca, doApp])).toEqual([
			{ titulo: 'O app entrega sozinho', emblemas: [doApp] },
			{ titulo: 'A liderança entrega', emblemas: [daLideranca] },
			{ titulo: 'Parados', emblemas: [parado] }
		]);
		expect(emGrupos([daLideranca]).map((g) => g.titulo)).toEqual(['A liderança entrega']);
	});

	it.each([
		[0, 'Ninguém ainda'],
		[1, '1 pessoa'],
		[12, '12 pessoas']
	])('%i: %s', (quantas, texto) => expect(quantasPessoas(quantas)).toBe(texto));

	it.each([
		[emblema(), 'O app entrega sozinho. Encontros a que veio: 10 ou mais.'],
		[emblema({ regra: 'foto', meta: null }), 'O app entrega sozinho. Foto no perfil.'],
		[emblema({ regra: null, meta: null }), 'Quem entrega é a liderança.']
	])('%#: diz quem entrega', (e, frase) => expect(quemEntrega(e)).toBe(frase));
});

describe('depois de entregar', () => {
	it.each([
		[1, 'Raízes entregue a 1 pessoa.'],
		[3, 'Raízes entregue a 3 pessoas.'],
		// Outra pessoa da liderança entregou antes, com a folha aberta.
		[0, 'Quem você escolheu já tinha este emblema.']
	])('%i', (novas, frase) => {
		expect(entregueA('Raízes', novas)).toBe(frase);
	});
});

describe('a quem entregar', () => {
	const [ana, joao, leticia] = ['Ana Dias', 'João Prado', 'Letícia Prado'].map((nome) => ({
		id: nome.split(' ')[0]!,
		nome
	})) as [Pessoa, Pessoa, Pessoa];
	type Pessoa = { id: string; nome: string };
	const equipe = [ana, joao, leticia];

	it('quem já tem não aparece', () => {
		expect(paraReceber(equipe, { jaTem: [joao.id] })).toEqual([ana, leticia]);
	});

	it.each([
		['leticia', [leticia]],
		[' PRADO ', [joao, leticia]],
		['', equipe],
		['ninguém', []]
	])('busca "%s"', (busca, achados) => {
		expect(paraReceber(equipe, { busca })).toEqual(achados);
	});

	it('quem já foi escolhido continua à vista na busca seguinte', () => {
		expect(paraReceber(equipe, { busca: 'joao', escolhidas: [leticia.id] })).toEqual([
			joao,
			leticia
		]);
	});
});

describe('o formulário', () => {
	it('a frase acompanha a regra e o número enquanto ninguém escreveu outra', () => {
		let r = comRegra(emBranco(), { regra: 'presencas' });
		expect(r.descricao).toBe('Vir a um encontro.');
		r = comRegra(r, { meta: '5' });
		expect(r.descricao).toBe('Vir a 5 encontros.');
		r = comRegra(r, { regra: 'foto' });
		expect(r.descricao).toBe('Colocar a foto no perfil.');
		r = comRegra(r, { regra: null });
		expect(r.descricao).toBe('');
	});

	it('a frase da liderança fica', () => {
		const escrita = { ...emBranco(), descricao: 'Chegar cedo para montar o som.' };
		expect(comRegra(escrita, { regra: 'servicos' }).descricao).toBe(escrita.descricao);
		expect(comRegra(escrita, { regra: null }).descricao).toBe(escrita.descricao);
	});

	it('número pela metade não estraga a frase', () => {
		const r = comRegra(rascunhoDe(emblema()), { meta: '' });
		expect(r.descricao).toBe('Vir a 10 encontros.');
		expect(comRegra(r, { meta: '3' }).descricao).toBe('Vir a 3 encontros.');
	});

	it('abrir e salvar sem mexer manda o mesmo emblema', () => {
		const { id: _, pessoas: __, ...igual } = emblema();
		expect(conferirRascunho(rascunhoDe(emblema()), true)).toEqual({ dados: igual });
	});

	it('sem regra, o número não vai', () => {
		const r = { ...rascunhoDe(emblema()), regra: null, meta: 'abc' };
		expect(conferirRascunho(r, true)).toMatchObject({ dados: { regra: null, meta: null } });
	});

	it.each([
		[{ nome: ' ' }, { nome: 'Dê um nome ao emblema.' }],
		[{ descricao: '' }, { descricao: 'Diga como se ganha.' }],
		[{ meta: '' }, { meta: 'Use um número inteiro.' }],
		[{ meta: '2,5' }, { meta: 'Use um número inteiro.' }],
		[{ meta: '0' }, { meta: 'Comece em 1.' }],
		[{ simbolo: 'do-futuro' }, { simbolo: 'Escolha o símbolo.' }]
	])('%j: diz o que falta no campo', (mudanca, erros) => {
		expect(conferirRascunho({ ...rascunhoDe(emblema()), ...mudanca }, true)).toEqual({ erros });
	});
});
