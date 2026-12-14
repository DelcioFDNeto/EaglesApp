import { describe, expect, it } from 'vitest';
import {
	marcarVencedor,
	moverCategoria,
	paraBusca,
	paraEntrada,
	paraLocal,
	type CategoriaLocal
} from '../../src/lib/hall/edicao-local';
import type { EdicaoApi } from '../../src/lib/shared/hall/tipos';

const PESSOA = '11111111-1111-4111-8111-111111111111';
const OUTRA = '22222222-2222-4222-8222-222222222222';

const edicao: EdicaoApi = {
	ano: 2026,
	situacao: 'rascunho',
	publicadaEm: null,
	revisao: 2,
	categorias: [
		{
			nome: 'Mais animado',
			revelarDireto: true,
			aguia: 'estrela',
			efeitoSom: 'hype',
			registros: [
				{
					nomeGrupo: null,
					venceu: false,
					membros: [{ pessoaId: PESSOA, nome: 'João Vitor', fotoUrl: null, fotoId: null }]
				},
				{
					nomeGrupo: null,
					venceu: true,
					membros: [{ pessoaId: null, nome: 'Pedro Antigo', fotoUrl: null, fotoId: null }]
				}
			]
		},
		{
			nome: 'Melhor dupla',
			revelarDireto: false,
			aguia: 'padrao',
			efeitoSom: 'fanfarra',
			registros: [
				{
					nomeGrupo: 'Dupla dinâmica',
					venceu: true,
					membros: [
						{ pessoaId: OUTRA, nome: 'Letícia', fotoUrl: '/api/arquivos/x', fotoId: null },
						{ pessoaId: null, nome: 'Marina', fotoUrl: null, fotoId: null }
					]
				}
			]
		}
	]
};

describe('edição local do Eagles Awards', () => {
	it('ida e volta mantém a ordem e o tipo de cada membro', () => {
		const entrada = paraEntrada(paraLocal(edicao), 3);
		expect(entrada.revisao).toBe(3);
		expect(entrada.categorias.map((c) => c.nome)).toEqual(['Mais animado', 'Melhor dupla']);
		expect(entrada.categorias[0]!.registros).toEqual([
			{ nomeGrupo: null, venceu: false, membros: [{ pessoaId: PESSOA }] },
			{ nomeGrupo: null, venceu: true, membros: [{ nome: 'Pedro Antigo' }] }
		]);
		expect(entrada.categorias[1]!.registros).toEqual([
			{
				nomeGrupo: 'Dupla dinâmica',
				venceu: true,
				membros: [{ pessoaId: OUTRA }, { nome: 'Marina' }]
			}
		]);
	});

	it('a escolha de revelar direto, águia e efeito sonoro vai e volta intacta', () => {
		const local = paraLocal(edicao);
		expect(local.map((c) => c.revelarDireto)).toEqual([true, false]);
		expect(local.map((c) => c.aguia)).toEqual(['estrela', 'padrao']);
		expect(local.map((c) => c.efeitoSom)).toEqual(['hype', 'fanfarra']);
		const saida = paraEntrada(local, 0).categorias;
		expect(saida.map((c) => c.revelarDireto)).toEqual([true, false]);
		expect(saida.map((c) => c.aguia)).toEqual(['estrela', 'padrao']);
		expect(saida.map((c) => c.efeitoSom)).toEqual(['hype', 'fanfarra']);
	});

	it('nome de grupo em branco vira null', () => {
		const local = paraLocal(edicao);
		local[1]!.registros[0]!.nomeGrupo = '   ';
		expect(paraEntrada(local, 0).categorias[1]!.registros[0]!.nomeGrupo).toBeNull();
	});

	it('marcar um vencedor desmarca o outro', () => {
		const [categoria] = paraLocal(edicao);
		const primeiro = categoria!.registros[0]!.chave;
		const marcada = marcarVencedor(categoria!, primeiro);
		expect(marcada.registros.map((r) => r.venceu)).toEqual([true, false]);
		// A categoria de antes fica como estava.
		expect(categoria!.registros.map((r) => r.venceu)).toEqual([false, true]);
	});

	it('subir e descer categoria', () => {
		const [a, b, c] = ['A', 'B', 'C'].map((nome): CategoriaLocal => ({
			chave: nome,
			nome,
			revelarDireto: false,
			aguia: 'padrao',
			efeitoSom: 'fanfarra',
			registros: []
		}));
		expect(moverCategoria([a!, b!, c!], 2, 1).map((x) => x.nome)).toEqual(['A', 'C', 'B']);
		expect(moverCategoria([a!, b!, c!], 0, 1).map((x) => x.nome)).toEqual(['B', 'A', 'C']);
		// Fora da lista, nada muda.
		expect(moverCategoria([a!, b!, c!], 0, -1).map((x) => x.nome)).toEqual(['A', 'B', 'C']);
	});

	it('cada categoria e cada registro ganham uma chave própria', () => {
		const local = paraLocal(edicao);
		const chaves = local.flatMap((c) => [c.chave, ...c.registros.map((r) => r.chave)]);
		expect(new Set(chaves).size).toBe(chaves.length);
	});

	it('a busca ignora acento e maiúsculas', () => {
		expect(paraBusca('João Vitor').includes(paraBusca('joao'))).toBe(true);
		expect(paraBusca('Letícia').includes(paraBusca('LETICIA'))).toBe(true);
		expect(paraBusca('Marina').includes(paraBusca('joão'))).toBe(false);
	});
});
