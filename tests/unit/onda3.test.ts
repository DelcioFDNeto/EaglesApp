/**
 * Onda 3 — regras puras: menor × consentimento, RN-35, valores de campos
 * personalizados, pendências, nomes em texto externo e visibilidade de avisos.
 */

import { describe, expect, it } from 'vitest';
import {
	MENSAGEM_FOTO_MENOR,
	MENSAGEM_MENOR,
	validarIdade
} from '../../src/lib/server/pessoas/menores';
import {
	estadoDosConsentimentos,
	iniciais,
	nomeParaCompartilhar,
	type LinhaConsentimento
} from '../../src/lib/server/pessoas/consentimento';
import {
	calcularPendencias,
	chaveDoRotulo,
	validarValorCampo,
	type DefinicaoCampo
} from '../../src/lib/server/cadastro/campos';
import { anuncioVisivel } from '../../src/lib/server/comunicacao/publico';
import { podeMudarEstagio, type EstagioDef } from '../../src/lib/server/pessoas/jornada';
import type { Actor, RoleAssignment } from '../../src/lib/server/policy/policy';
import { ALL_PERMISSIONS, type Permission } from '../../src/lib/server/policy/permissions';

const HOJE = new Date(2026, 10, 30);

function atribuicao(
	roleKey: string,
	scopeType: 'global' | 'group' | 'self',
	permissoes: Permission[],
	scopeId: string | null = null
): RoleAssignment {
	return { roleKey, scopeType, scopeId, permissions: new Set(permissoes) };
}

describe('validarIdade com consentimentos (ADR 0003)', () => {
	const menor = '2009-06-10'; // 17 anos em 30/11/2026
	it('menor sem consentimento: só nome e presença', () => {
		expect(validarIdade(menor, ['telefone'], false, HOJE)).toBe(MENSAGEM_MENOR);
		expect(validarIdade(menor, [], true, HOJE)).toBe(MENSAGEM_MENOR);
		expect(validarIdade(menor, [], false, HOJE)).toBeNull();
	});
	it('dados_cadastrais libera contato e conta; foto pede o consentimento próprio', () => {
		const dados = new Set(['dados_cadastrais']);
		expect(validarIdade(menor, ['telefone'], true, HOJE, dados)).toBeNull();
		expect(validarIdade(menor, ['foto'], false, HOJE, dados)).toBe(MENSAGEM_FOTO_MENOR);
		expect(
			validarIdade(menor, ['foto'], false, HOJE, new Set(['dados_cadastrais', 'foto']))
		).toBeNull();
		// Só o de foto, sem o cadastral, não basta.
		expect(validarIdade(menor, ['foto'], false, HOJE, new Set(['foto']))).toBe(MENSAGEM_MENOR);
	});
	it('piso de 16 anos não se abre com consentimento', () => {
		expect(validarIdade('2012-01-01', [], false, HOJE, new Set(['dados_cadastrais']))).toContain(
			'16'
		);
	});
});

describe('estadoDosConsentimentos', () => {
	const base = {
		id: 'x',
		teamId: 't',
		personId: 'p',
		guardianName: 'Mãe',
		guardianRelation: null,
		evidenceFileId: null,
		notes: null,
		collectedByPersonId: 'c'
	};
	const linha = (
		kind: string,
		action: string,
		grantedBy: string,
		dia: number
	): LinhaConsentimento => ({
		...base,
		kind,
		action,
		grantedBy,
		occurredAt: new Date(2026, 0, dia)
	});

	it('o ato mais recente decide, em qualquer ordem', () => {
		const h = [
			linha('foto', 'revogado', 'responsavel', 5),
			linha('foto', 'concedido', 'responsavel', 1)
		];
		const foto = estadoDosConsentimentos(h, '2009-06-10', HOJE).find((e) => e.kind === 'foto')!;
		expect(foto.vigente).toBe(false);
		expect(foto.ultimo?.action).toBe('revogado');
	});

	it('RN-35: parental não migra aos 18; titular continua valendo', () => {
		const h = [
			linha('uso_ia', 'concedido', 'responsavel', 1),
			linha('foto', 'concedido', 'titular', 2)
		];
		const estados = estadoDosConsentimentos(h, '2008-01-01', HOJE);
		expect(estados.find((e) => e.kind === 'uso_ia')).toMatchObject({
			vigente: false,
			recoletar: true
		});
		expect(estados.find((e) => e.kind === 'foto')).toMatchObject({
			vigente: true,
			recoletar: false
		});
	});
});

describe('nome em texto externo (WhatsApp)', () => {
	it('menor sem compartilhamento_externo aparece por iniciais', () => {
		expect(iniciais('Lucas da Silva Souza')).toBe('L. S. S.');
		expect(nomeParaCompartilhar('Lucas da Silva', '2009-06-10', new Set(), HOJE)).toBe('L. S.');
		expect(
			nomeParaCompartilhar(
				'Lucas da Silva',
				'2009-06-10',
				new Set(['compartilhamento_externo']),
				HOJE
			)
		).toBe('Lucas da Silva');
		expect(nomeParaCompartilhar('Ana Lima', '1990-01-01', undefined, HOJE)).toBe('Ana Lima');
	});
});

describe('campos personalizados', () => {
	const def = (fieldType: string, options: unknown = null) =>
		({ label: 'Campo', fieldType, options }) as Pick<
			DefinicaoCampo,
			'label' | 'fieldType' | 'options'
		>;

	it('normaliza e valida por tipo', () => {
		expect(validarValorCampo(def('texto'), '  oi ')).toEqual({ ok: true, valor: 'oi' });
		expect(validarValorCampo(def('texto'), '')).toEqual({ ok: true, valor: null });
		expect(validarValorCampo(def('numero'), '3,5')).toEqual({ ok: true, valor: 3.5 });
		expect(validarValorCampo(def('numero'), 'abc').ok).toBe(false);
		expect(validarValorCampo(def('selecao', ['P', 'M']), 'M')).toEqual({ ok: true, valor: 'M' });
		expect(validarValorCampo(def('selecao', ['P', 'M']), 'G').ok).toBe(false);
		expect(validarValorCampo(def('booleano'), false)).toEqual({ ok: true, valor: false });
		expect(validarValorCampo(def('booleano'), 'sim').ok).toBe(false);
		expect(validarValorCampo(def('data'), '2027-02-30').ok).toBe(false);
		expect(validarValorCampo(def('data'), '2027-02-28')).toEqual({ ok: true, valor: '2027-02-28' });
	});

	it('gera chaves estáveis a partir do rótulo', () => {
		expect(chaveDoRotulo('Igreja de origem')).toBe('igreja_de_origem');
		expect(chaveDoRotulo('Nº do calçado')).toBe('n_do_calcado');
		expect(chaveDoRotulo('2º contato')).toBe('c_2_contato');
	});

	it('pendências respeitam o regime de menor', () => {
		const campo = {
			id: 'f1',
			label: 'Igreja',
			required: true,
			archivedAt: null
		} as DefinicaoCampo;
		const comum = calcularPendencias({
			obrigatoriosPadrao: ['telefone', 'dataNascimento'],
			valoresPadrao: { telefone: null, dataNascimento: '2009-01-01' },
			campos: [campo],
			valores: new Map(),
			restritoMenor: false
		});
		expect(comum.map((p) => p.campo)).toEqual(['telefone', 'f1']);

		const menor = calcularPendencias({
			obrigatoriosPadrao: ['telefone', 'dataNascimento'],
			valoresPadrao: { telefone: null, dataNascimento: null },
			campos: [campo],
			valores: new Map(),
			restritoMenor: true
		});
		expect(menor.map((p) => p.campo)).toEqual(['dataNascimento']);
	});
});

describe('podeMudarEstagio com estágios configuráveis', () => {
	const est = (key: string, baseRole: 'visitante' | 'membro', leaderOnly = false): EstagioDef => ({
		id: key,
		key,
		label: key,
		description: null,
		position: 0,
		color: '#000000',
		baseRole,
		leaderOnly,
		isSystem: false,
		archivedAt: null
	});
	const mapa = new Map([
		['visitante', est('visitante', 'visitante')],
		['recorrente', est('recorrente', 'visitante')],
		['outside', est('outside', 'visitante', true)],
		['membro', est('membro', 'membro', true)],
		['velho', { ...est('velho', 'visitante'), archivedAt: new Date() }]
	]);
	const conselheiro: Actor = {
		personId: 'c',
		teamId: 't',
		assignments: [atribuicao('conselheiro', 'group', ['person.update'], 'g1')]
	};
	const lider: Actor = {
		personId: 'l',
		teamId: 't',
		assignments: [atribuicao('lider', 'global', ALL_PERMISSIONS)]
	};

	it('conselheiro move entre estágios comuns do próprio PG', () => {
		expect(podeMudarEstagio(conselheiro, 'visitante', 'recorrente', 'g1', mapa)).toBe(true);
		expect(podeMudarEstagio(conselheiro, 'visitante', 'recorrente', 'g2', mapa)).toBe(false);
	});
	it('"só líderes" e estágios de membro exigem líder', () => {
		expect(podeMudarEstagio(conselheiro, 'recorrente', 'outside', 'g1', mapa)).toBe(false);
		expect(podeMudarEstagio(conselheiro, 'outside', 'recorrente', 'g1', mapa)).toBe(false);
		expect(podeMudarEstagio(lider, 'recorrente', 'membro', null, mapa)).toBe(true);
	});
	it('ninguém entra em estágio arquivado ou inexistente', () => {
		expect(podeMudarEstagio(lider, 'visitante', 'velho', null, mapa)).toBe(false);
		expect(podeMudarEstagio(lider, 'visitante', 'nao_existe', null, mapa)).toBe(false);
	});
});

describe('anuncioVisivel — escopo por papel', () => {
	const conselheiroGlobal: Actor = {
		personId: 'c',
		teamId: 't',
		assignments: [atribuicao('conselheiro', 'global', ['announcement.create'])]
	};
	const ctx = {
		actor: conselheiroGlobal,
		meuGrupoId: null,
		meuStatus: 'membro',
		podeCriarGlobal: true,
		gruposGerenciados: []
	};
	const aviso = (targetRoleKey: string, status = 'published') => ({
		status,
		audienceScope: 'role',
		groupId: null,
		targetStatus: null,
		targetRoleKey,
		authorPersonId: 'outro'
	});

	it('quem cria avisos globais não lê aviso de papel que não tem', () => {
		expect(anuncioVisivel(aviso('lider'), ctx)).toBe(false);
		expect(anuncioVisivel(aviso('conselheiro'), ctx)).toBe(true);
		expect(anuncioVisivel(aviso('conselheiro', 'draft'), ctx)).toBe(false);
	});
	it('o autor sempre vê o próprio aviso', () => {
		expect(anuncioVisivel({ ...aviso('lider', 'draft'), authorPersonId: 'c' }, ctx)).toBe(true);
	});
});
