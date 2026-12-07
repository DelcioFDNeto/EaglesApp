/**
 * A carta de jogador do Perfil reaproveita o CartaoEagles do cadastro. Esta
 * conversão leva o que a API do perfil devolve para a Ficha que a carta lê.
 */
import { describe, expect, it } from 'vitest';
import type { Perfil } from '../../src/lib/api';
import { fichaDoPerfil } from '../../src/lib/cadastro/ficha-do-perfil';
import { ehMenor } from '../../src/lib/cadastro/estado';
import { ATRIBUTOS_VAZIOS } from '../../src/lib/shared/atributos';

const perfilCompleto: Pick<Perfil, 'nome' | 'dataNascimento' | 'perfil' | 'atributos'> = {
	nome: 'Ana Beatriz Nogueira',
	dataNascimento: '2001-05-20',
	perfil: {
		telefone: '(91) 98888-1234',
		whatsapp: null,
		email: 'ana@eagles.local',
		dataNascimento: '2001-05-20',
		fotoUrl: '/api/arquivos/foto.webp',
		relacionamento: null,
		irmaos: null,
		vinculosFamiliares: null,
		status: 'membro',
		dataEntrada: null,
		frequencia: 0,
		apelido: 'Bia',
		observacoes: null
	},
	atributos: {
		...ATRIBUTOS_VAZIOS,
		alturaCm: 178,
		pesoKg: 72.5,
		lateralidade: 'destro',
		tamanhoCamiseta: 'M',
		pontosFortes: 'Visão de jogo',
		autoavaliacao: {
			fisico: 7,
			biblico: 9,
			mental: 8,
			coordenacaoMotora: 6,
			em: '2026-11-30T12:00:00.000Z'
		}
	}
};

describe('fichaDoPerfil', () => {
	it('leva o perfil para a carta', () => {
		expect(fichaDoPerfil(perfilCompleto)).toMatchObject({
			nome: 'Ana Beatriz Nogueira',
			apelido: 'Bia',
			nascimento: '2001-05-20',
			fotoUrl: '/api/arquivos/foto.webp',
			regiao: null,
			talentos: [],
			alturaCm: '178',
			pesoKg: '72,5',
			lateralidade: 'destro',
			tamanhoCamiseta: 'M',
			pontosFortes: 'Visão de jogo',
			auto: { fisico: 7, biblico: 9, mental: 8, coordenacaoMotora: 6 }
		});
	});

	it('leva bairro, cidade, uf e talentos para o cartão', () => {
		const f = fichaDoPerfil({
			...perfilCompleto,
			perfil: {
				...perfilCompleto.perfil!,
				bairro: 'Marco',
				cidade: 'Belém',
				uf: 'PA',
				talentos: ['musica', 'esporte']
			}
		});
		expect(f.regiao).toEqual({ bairro: 'Marco', cidade: 'Belém', uf: 'PA' });
		expect(f.talentos).toEqual(['musica', 'esporte']);
	});

	it('perfil vazio vira carta vazia', () => {
		const f = fichaDoPerfil({ nome: 'Rui', dataNascimento: null, perfil: null });
		expect(f).toMatchObject({
			nome: 'Rui',
			apelido: '',
			nascimento: '',
			fotoUrl: null,
			alturaCm: ''
		});
		expect(Object.values(f.auto)).toEqual([null, null, null, null]);
	});

	it('data com hora vira só a data', () => {
		expect(
			fichaDoPerfil({
				...perfilCompleto,
				perfil: { ...perfilCompleto.perfil!, dataNascimento: '2001-05-20T00:00:00.000Z' }
			}).nascimento
		).toBe('2001-05-20');
	});

	it('menor de 18 continua menor na carta', () => {
		const menor = fichaDoPerfil({ nome: 'Leo', dataNascimento: '2010-03-02', perfil: null });
		expect(ehMenor(menor, new Date('2026-12-04T12:00:00'))).toBe(true);
	});
});
