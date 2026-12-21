import { describe, expect, it } from 'vitest';
import {
	chaveDoNome,
	fotoAoDigitar,
	fotosPorNome,
	marcarVencedor,
	moverCategoria,
	paraBusca,
	paraEntrada,
	paraLocal,
	type CategoriaLocal,
	type EstadoFotoDoNome,
	type FotoLocal,
	type MembroLocal
} from '../../src/lib/hall/edicao-local';
import type { EdicaoApi } from '../../src/lib/shared/hall/tipos';

const PESSOA = '11111111-1111-4111-8111-111111111111';
const OUTRA = '22222222-2222-4222-8222-222222222222';
const F1 = '33333333-3333-4333-8333-333333333333';
const F2 = '44444444-4444-4444-8444-444444444444';
const F9 = '99999999-9999-4999-8999-999999999999';
const foto = (id: string): FotoLocal => ({ arquivoId: id, url: `/api/arquivos/${id}` });

const edicao: EdicaoApi = {
	ano: 2026,
	situacao: 'rascunho',
	publicadaEm: null,
	revisao: 2,
	visual: null,
	categorias: [
		{
			nome: 'Mais animado',
			tituloTematico: 'A Grande Estreia',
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
			tituloTematico: '',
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

	it('o título temático vai e volta intacto', () => {
		const local = paraLocal(edicao);
		expect(local.map((c) => c.tituloTematico)).toEqual(['A Grande Estreia', '']);
		expect(paraEntrada(local, 0).categorias.map((c) => c.tituloTematico)).toEqual([
			'A Grande Estreia',
			''
		]);
	});

	it('nome de grupo em branco vira null', () => {
		const local = paraLocal(edicao);
		local[1]!.registros[0]!.nomeGrupo = '   ';
		expect(paraEntrada(local, 0).categorias[1]!.registros[0]!.nomeGrupo).toBeNull();
	});

	it('marcarVencedor alterna o registro e permite múltiplos vencedores (empate)', () => {
		const [categoria] = paraLocal(edicao);
		const primeiro = categoria!.registros[0]!.chave;
		const segundo = categoria!.registros[1]!.chave;
		// Marca o primeiro mantendo o segundo já marcado (empate)
		const empate = marcarVencedor(categoria!, primeiro);
		expect(empate.registros.map((r) => r.venceu)).toEqual([true, true]);
		// Desmarca o segundo
		const soPrimeiro = marcarVencedor(empate, segundo);
		expect(soPrimeiro.registros.map((r) => r.venceu)).toEqual([true, false]);
		// A categoria original fica imutável.
		expect(categoria!.registros.map((r) => r.venceu)).toEqual([false, true]);
	});

	it('subir e descer categoria', () => {
		const [a, b, c] = ['A', 'B', 'C'].map((nome): CategoriaLocal => ({
			chave: nome,
			nome,
			tituloTematico: '',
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

	it('paraLocal e paraEntrada levam a foto do nome digitado, e da pessoa do app só o id', () => {
		const comFoto: EdicaoApi = {
			...edicao,
			categorias: [
				{
					nome: 'Revelação',
					tituloTematico: '',
					revelarDireto: false,
					aguia: 'padrao',
					efeitoSom: 'fanfarra',
					registros: [
						{
							nomeGrupo: null,
							venceu: true,
							membros: [
								{
									pessoaId: null,
									nome: 'Fulano Antigo',
									fotoId: F1,
									fotoUrl: `/api/arquivos/${F1}`
								}
							]
						},
						{
							nomeGrupo: 'Dupla',
							venceu: false,
							membros: [
								{
									pessoaId: PESSOA,
									nome: 'Beltrana',
									fotoId: null,
									fotoUrl: '/api/arquivos/perfil'
								},
								{ pessoaId: null, nome: 'Ciclano', fotoId: null, fotoUrl: null }
							]
						}
					]
				}
			]
		};
		const local = paraLocal(comFoto);
		expect(local[0]!.registros[0]!.membros[0]).toEqual({ nome: 'Fulano Antigo', foto: foto(F1) });
		expect(local[0]!.registros[1]!.membros).toEqual([
			{ pessoaId: PESSOA, nome: 'Beltrana' },
			{ nome: 'Ciclano', foto: null }
		]);
		const entrada = paraEntrada(local, 0).categorias[0]!;
		expect(entrada.registros[0]!.membros).toEqual([{ nome: 'Fulano Antigo', fotoId: F1 }]);
		expect(entrada.registros[1]!.membros).toEqual([{ pessoaId: PESSOA }, { nome: 'Ciclano' }]);
	});

	it('fotosPorNome ignora maiúsculas e espaços e fica com a primeira foto na ordem', () => {
		const categoria = (chave: string, ...membros: MembroLocal[]): CategoriaLocal => ({
			chave,
			nome: chave,
			tituloTematico: '',
			revelarDireto: false,
			aguia: 'padrao',
			efeitoSom: 'fanfarra',
			registros: [{ chave: `${chave}-r`, nomeGrupo: '', venceu: false, membros }]
		});
		const fotos = fotosPorNome([
			categoria('a', { nome: 'Beltrano', foto: null }, { nome: 'Fulano  Antigo', foto: foto(F1) }),
			categoria(
				'b',
				{ nome: 'fulano antigo', foto: foto(F2) },
				{ pessoaId: PESSOA, nome: 'Ciclano' }
			)
		]);
		expect(chaveDoNome(' FULANO   antigo ')).toBe('fulano antigo');
		expect(fotos.get(chaveDoNome(' FULANO antigo '))).toEqual(foto(F1));
		expect(fotos.has(chaveDoNome('Beltrano'))).toBe(false);
		expect(fotos.has(chaveDoNome('Ciclano'))).toBe(false);
	});

	it('fotoAoDigitar traz a foto do nome e respeita a enviada e a removida à mão', () => {
		const fotos = new Map([[chaveDoNome('Fulano Antigo'), foto(F1)]]);
		const vazio: EstadoFotoDoNome = { foto: null, origem: null, chave: '' };
		const reuso = fotoAoDigitar(vazio, 'Fulano Antigo', fotos);
		expect(reuso).toEqual({ foto: foto(F1), origem: 'reuso', chave: 'fulano antigo' });
		expect(fotoAoDigitar(reuso, 'Fulano Antig', fotos)).toEqual({
			foto: null,
			origem: null,
			chave: 'fulano antig'
		});

		const enviada: EstadoFotoDoNome = { foto: foto(F9), origem: 'enviada', chave: 'fulano' };
		expect(fotoAoDigitar(enviada, 'Fulano Antigo', fotos)).toEqual({
			foto: foto(F9),
			origem: 'enviada',
			chave: 'fulano antigo'
		});

		const removida: EstadoFotoDoNome = { foto: null, origem: 'removida', chave: 'fulano antigo' };
		expect(fotoAoDigitar(removida, 'Fulano Antigo ', fotos)).toEqual({
			foto: null,
			origem: 'removida',
			chave: 'fulano antigo'
		});
		expect(fotoAoDigitar(removida, 'Beltrano', fotos)).toEqual({
			foto: null,
			origem: null,
			chave: 'beltrano'
		});
	});
});
