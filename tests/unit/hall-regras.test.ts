import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { formatoDaArte } from '../../src/lib/shared/hall/colecao';
import {
	anoAtual,
	ehTituloDireto,
	erroDoAno,
	escolherSelo,
	expandirVencedoresIndividuais,
	juntarNomes,
	nomeDoRegistro,
	problemasDaEdicao,
	type MembroRegra,
	type RegistroRegra
} from '../../src/lib/shared/hall/regras';
import {
	categoriaEntrada,
	registroEntrada,
	trofeuEntrada
} from '../../src/lib/shared/hall/esquemas';

describe('coleção', () => {
	it('o formato do quadro acompanha a arte', () => {
		expect(formatoDaArte(600, 800)).toBe('retrato');
		expect(formatoDaArte(890, 1000)).toBe('retrato');
		expect(formatoDaArte(900, 1000)).toBe('quadrado');
		expect(formatoDaArte(1080, 1000)).toBe('quadrado');
		expect(formatoDaArte(1600, 900)).toBe('paisagem');
	});
});

describe('ano', () => {
	const dezembro = new Date('2026-12-06T15:00:00Z');
	it('não aceita ano futuro', () => {
		expect(erroDoAno(2027, dezembro)).toBe('O ano não pode ser futuro.');
		expect(erroDoAno(2026, dezembro)).toBeNull();
	});
	it('recusa ano fora do razoável', () => {
		expect(erroDoAno(1989, dezembro)).toBe('Ano inválido.');
		expect(erroDoAno(2025.5, dezembro)).toBe('Ano inválido.');
	});
	it('o ano vira à meia-noite de Brasília', () => {
		expect(anoAtual(new Date('2027-01-01T01:00:00Z'))).toBe(2026);
	});
});

describe('registros da premiação', () => {
	const p = (id: string) => ({ pessoaId: id });
	const reg = (venceu: boolean, ...membros: MembroRegra[]) => ({ venceu, membros });
	const cat = (...registros: RegistroRegra[]) => ({ nome: 'Melhor amigo', registros });

	it('rascunho pode ter categoria vazia', () => {
		expect(problemasDaEdicao([cat()], 'salvar')).toEqual([]);
	});
	it('aceita múltiplos vencedores (empate) na mesma categoria', () => {
		expect(problemasDaEdicao([cat(reg(true, p('a')), reg(true, p('b')))], 'salvar')).toEqual([]);
		expect(problemasDaEdicao([cat(reg(true, p('a')), reg(true, p('b')))], 'publicar')).toEqual([]);
	});
	it('a mesma pessoa não aparece duas vezes na categoria', () => {
		expect(
			problemasDaEdicao([cat(reg(true, p('a')), reg(false, p('b'), p('a')))], 'salvar')
		).toEqual(['Melhor amigo: a mesma pessoa aparece duas vezes.']);
	});
	it('nomes digitados iguais podem ser pessoas diferentes', () => {
		expect(
			problemasDaEdicao([cat(reg(true, { nome: 'João' }), reg(false, { nome: 'João' }))], 'salvar')
		).toEqual([]);
	});
	it('até 6 registros e grupo de até 4', () => {
		const sete = Array.from({ length: 7 }, (_, i) => reg(i === 0, p(`p${i}`)));
		expect(problemasDaEdicao([cat(...sete)], 'salvar')).toEqual([
			'Melhor amigo: no máximo 6 registros.'
		]);
		const cinco = reg(true, p('a'), p('b'), p('c'), p('d'), p('e'));
		expect(problemasDaEdicao([cat(cinco)], 'salvar')).toEqual([
			'Melhor amigo: no máximo 4 pessoas por registro.'
		]);
	});
	it('publicar exige categoria, registro e vencedor', () => {
		expect(problemasDaEdicao([], 'publicar')).toEqual(['Cadastre ao menos uma categoria.']);
		expect(problemasDaEdicao([cat()], 'publicar')).toEqual([
			'Melhor amigo: cadastre ao menos um registro.'
		]);
		expect(problemasDaEdicao([cat(reg(false, p('a')), reg(false, p('b')))], 'publicar')).toEqual([
			'Melhor amigo: falta o vencedor.'
		]);
		expect(problemasDaEdicao([cat(reg(true, p('a')))], 'publicar')).toEqual([]);
	});
	it('título direto é a categoria com um registro só', () => {
		expect(ehTituloDireto({ registros: [1] })).toBe(true);
		expect(ehTituloDireto({ registros: [1, 2] })).toBe(false);
		expect(ehTituloDireto({ registros: [] })).toBe(false);
	});
	it('nomes ligados por "e", e o grupo pelo nome dele', () => {
		expect(juntarNomes(['Ana'])).toBe('Ana');
		expect(juntarNomes(['Ana', 'João'])).toBe('Ana e João');
		expect(juntarNomes(['Ana', 'João', 'Bia'])).toBe('Ana, João e Bia');
		const membros = [{ nome: 'Ana' }, { nome: 'João' }];
		expect(nomeDoRegistro({ nomeGrupo: 'Dupla dinâmica', membros })).toBe('Dupla dinâmica');
		expect(nomeDoRegistro({ nomeGrupo: null, membros })).toBe('Ana e João');
	});
	it('expande vencedores em itens individuais para grupo e empate', () => {
		const grupo = expandirVencedoresIndividuais([
			{
				nomeGrupo: 'Dupla dinâmica',
				venceu: true,
				membros: [{ nome: 'Letícia' }, { nome: 'Marina' }]
			}
		]);
		expect(grupo).toEqual([
			{
				indiceRegistro: 0,
				indiceMembro: 0,
				membro: { nome: 'Letícia' },
				nomeGrupo: 'Dupla dinâmica',
				ehEmpate: false,
				ehGrupo: true
			},
			{
				indiceRegistro: 0,
				indiceMembro: 1,
				membro: { nome: 'Marina' },
				nomeGrupo: 'Dupla dinâmica',
				ehEmpate: false,
				ehGrupo: true
			}
		]);

		const empate = expandirVencedoresIndividuais([
			{ nomeGrupo: null, venceu: true, membros: [{ nome: 'Ana' }] },
			{ nomeGrupo: null, venceu: false, membros: [{ nome: 'Bruno' }] },
			{ nomeGrupo: 'Trio', venceu: true, membros: [{ nome: 'Carla' }, { nome: 'Davi' }] }
		]);
		expect(empate.map((e) => [e.membro.nome, e.ehEmpate, e.ehGrupo, e.nomeGrupo])).toEqual([
			['Ana', true, false, null],
			['Carla', true, true, 'Trio'],
			['Davi', true, true, 'Trio']
		]);
	});
});

describe('selo', () => {
	it('fica o prêmio mais recente e, no mesmo ano, o que vem antes na cerimônia', () => {
		expect(
			escolherSelo([
				{ ano: 2024, posicaoCategoria: 0, categoria: 'A' },
				{ ano: 2025, posicaoCategoria: 3, categoria: 'B' },
				{ ano: 2025, posicaoCategoria: 1, categoria: 'C' }
			])
		).toEqual({ ano: 2025, categoria: 'C' });
		expect(escolherSelo([])).toBeNull();
	});
});

describe('esquemas', () => {
	const base = {
		nome: 'Campeões do Outside',
		ano: anoAtual() - 1,
		eventoId: null,
		eventoNome: 'Outside',
		forma: 'taca',
		emblema: 'barraca',
		metal: 'ouro',
		arte: null,
		texto: null,
		fotos: []
	};
	const mensagens = (r: { success: boolean; error?: z.ZodError }) =>
		r.error?.issues.map((i) => i.message) ?? [];

	it('troféu: até 8 fotos', () => {
		const nove = Array.from({ length: 9 }, () => crypto.randomUUID());
		expect(mensagens(trofeuEntrada.safeParse({ ...base, fotos: nove }))).toContain(
			'No máximo 8 fotos.'
		);
	});
	it('troféu: ano futuro, nome em branco e forma fora da coleção', () => {
		expect(mensagens(trofeuEntrada.safeParse({ ...base, ano: anoAtual() + 1 }))).toContain(
			'O ano não pode ser futuro.'
		);
		expect(mensagens(trofeuEntrada.safeParse({ ...base, nome: '   ' }))).toContain(
			'Dê um nome ao troféu.'
		);
		expect(trofeuEntrada.safeParse({ ...base, forma: 'coroa' }).success).toBe(false);
	});
	it('troféu: escolha fora da coleção e ano que não é número avisam em português', () => {
		for (const [campo, aviso] of [
			['forma', 'Escolha a forma.'],
			['emblema', 'Escolha o emblema.'],
			['metal', 'Escolha o metal.'],
			['ano', 'Ano inválido.']
		] as const) {
			const recusa = trofeuEntrada.safeParse({ ...base, [campo]: 'coroa' });
			expect(mensagens(recusa), campo).toEqual([aviso]);
		}
	});
	it('registro: nome em branco, membro vazio e grupo de 5', () => {
		const r = (membros: unknown[]) =>
			registroEntrada.safeParse({ nomeGrupo: null, venceu: false, membros });
		expect(mensagens(r([{ nome: '   ' }]))).toContain('Digite o nome.');
		expect(r([{}]).success).toBe(false);
		expect(r(Array.from({ length: 5 }, () => ({ nome: 'X' }))).success).toBe(false);
	});
	it('categoria: título temático opcional, sem espaços nas pontas e com até 60 caracteres', () => {
		const cat = (extra: object) =>
			categoriaEntrada.safeParse({ nome: 'Liderança', registros: [], ...extra });
		expect(cat({}).data?.tituloTematico).toBe('');
		expect(cat({ tituloTematico: '  A Grande Estreia  ' }).data?.tituloTematico).toBe(
			'A Grande Estreia'
		);
		expect(cat({ tituloTematico: '   ' }).data?.tituloTematico).toBe('');
		expect(mensagens(cat({ tituloTematico: 'x'.repeat(61) }))).toContain(
			'Use no máximo 60 caracteres.'
		);
	});
});
